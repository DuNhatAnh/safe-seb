// Tai khoan hoc sinh: bam / kiem tra mat khau, dang nhap (khoa khi sai nhieu), admin them / nhap danh sach / dat lai / khoa / xoa
import assert from "node:assert/strict";
import test from "node:test";
import type { AppError } from "../lib/errors.ts";
import { MemoryDatabase } from "../lib/infra/database/MemoryDatabase.ts";
import { StudentAccountRepository } from "../lib/repositories/StudentAccountRepository.ts";
import { RateLimiter } from "../lib/security/RateLimiter.ts";
import { hashStudentPassword, normalizeStudentName, verifyStudentPassword } from "../lib/security/studentPassword.ts";
import { StudentAccountService } from "../lib/services/StudentAccountService.ts";

function setup() {
  const db = new MemoryDatabase();
  const service = new StudentAccountService({
    accounts: new StudentAccountRepository(db),
    limiter: new RateLimiter(),
    ipLimiter: new RateLimiter({ maxFails: 30 })
  });
  return { db, service };
}

const status = (code: number) => (e: AppError) => e.status === code;

test("mật khẩu: lưu dạng băm có salt, kiểm đúng / sai, chuỗi hỏng không qua", () => {
  const a = hashStudentPassword("1201");
  const b = hashStudentPassword("1201");
  assert.match(a, /^scrypt\$16384\$[\w-]+\$[\w-]+$/);
  assert.notEqual(a, b); // salt khac nhau
  assert.ok(!a.includes("1201"));
  assert.equal(verifyStudentPassword("1201", a), true);
  assert.equal(verifyStudentPassword("1202", a), false);
  assert.equal(verifyStudentPassword("1201", ""), false);
  assert.equal(verifyStudentPassword("1201", "scrypt$16384$abc$def"), false);
  assert.equal(verifyStudentPassword("1201", null), false);
});

test("tên đăng nhập: không phân biệt hoa / thường, bỏ khoảng trắng thừa, NFC", () => {
  assert.equal(normalizeStudentName("  Nguyên   Nguyền "), "nguyên nguyền");
  assert.equal(normalizeStudentName("Nguyên Nguyền"), "nguyên nguyền"); // to hop dau kieu khac
  assert.equal(normalizeStudentName("ANH123"), "anh123");
});

test("đăng nhập: đúng tên + mật khẩu → tên hiển thị; sai → 401; sai 5 lần → khoá 429; tài khoản bị khoá → 401", async () => {
  const { service } = setup();
  const acc = await service.create("Nguyên Nguyền", "1201");
  assert.equal(acc.display_name, "Nguyên Nguyền");
  assert.equal((acc as Record<string, unknown>).password_hash, undefined); // khong tra hash cho admin

  assert.deepEqual(await service.verifyLogin("nguyên  nguyền", "1201", "ip"), { student: "Nguyên Nguyền" });
  await assert.rejects(service.verifyLogin("Nguyên Nguyền", "0000", "ip"), status(401));
  await assert.rejects(service.verifyLogin("khong_co", "1201", "ip"), status(401));
  await assert.rejects(service.verifyLogin("", "1201", "ip"), status(400));
  await assert.rejects(service.verifyLogin("Nguyên Nguyền", "", "ip"), status(400));

  for (let i = 0; i < 4; i++) await assert.rejects(service.verifyLogin("Nguyên Nguyền", "sai", "ip"), status(401));
  // Da sai 5 lan (1 lan o tren + 4) -> khoa ca khi nhap dung
  await assert.rejects(service.verifyLogin("Nguyên Nguyền", "1201", "ip"), status(429));

  const { service: s2 } = setup();
  const b = await s2.create("hs_khoa", "abcd");
  await s2.setLocked(b.id, true);
  await assert.rejects(s2.verifyLogin("hs_khoa", "abcd", "ip"), (e: AppError) => e.status === 401 && /bị khoá/.test(e.message));
  await s2.setLocked(b.id, false);
  assert.deepEqual(await s2.verifyLogin("hs_khoa", "abcd", "ip"), { student: "hs_khoa" });
});

test("admin: thêm tài khoản kiểm tra tên trùng / tên admin / mật khẩu quá ngắn", async () => {
  const { service } = setup();
  await service.create("anh123", "123456");
  await assert.rejects(service.create("ANH123", "999999"), status(409));
  await assert.rejects(service.create("Admin", "123456"), status(400));
  await assert.rejects(service.create("", "123456"), status(400));
  await assert.rejects(service.create("hs", "123"), status(400));
  await assert.rejects(service.create("x".repeat(61), "123456"), status(400));
});

test("admin: nhập danh sách — tạo mới, tên đã có thì đặt lại mật khẩu, dòng lỗi báo lại", async () => {
  const { service } = setup();
  await service.create("Lan", "1111");
  const r = await service.importList("Lan, 2222\nMinh\t3333\nHoa;4444\n\nthieu_mat_khau\nMinh, 5555\nNgắn, 12");
  assert.equal(r.created, 2);
  assert.equal(r.updated, 1);
  assert.deepEqual(r.errors.map(e => e.split(":")[0]), ["Dòng 5", "Dòng 6", "Dòng 7"]);
  assert.deepEqual(await service.verifyLogin("lan", "2222", "ip"), { student: "Lan" });
  assert.deepEqual(await service.verifyLogin("minh", "3333", "ip"), { student: "Minh" });
  await assert.rejects(service.importList("  \n "), status(400));
  await assert.rejects(service.importList(Array.from({ length: 501 }, (_, i) => `hs${i}, 1234`).join("\n")), status(400));
});

test("admin: danh sách phân trang + tìm; đặt lại mật khẩu; xoá", async () => {
  const { service } = setup();
  for (const n of ["An", "Bình", "Chi", "Dũng"]) await service.create(n, "1234");
  const p1 = await service.list("", 1, 3);
  assert.deepEqual(p1.items.map(i => i.display_name), ["An", "Bình", "Chi"]);
  assert.equal(p1.total, 4);
  assert.deepEqual((await service.list("", 2, 3)).items.map(i => i.display_name), ["Dũng"]);
  assert.deepEqual((await service.list("BÌN", 1, 20)).items.map(i => i.display_name), ["Bình"]);
  assert.ok(p1.items.every(i => !("password_hash" in i)));

  const chi = p1.items[2];
  await service.resetPassword(chi.id, "9999");
  await assert.rejects(service.verifyLogin("chi", "1234", "ip"), status(401));
  assert.deepEqual(await service.verifyLogin("chi", "9999", "ip"), { student: "Chi" });
  await assert.rejects(service.resetPassword(chi.id, "1"), status(400));
  await assert.rejects(service.resetPassword(12345, "9999"), status(404));

  await service.remove(chi.id);
  await assert.rejects(service.verifyLogin("chi", "9999", "ip"), status(401));
  await assert.rejects(service.remove(chi.id), status(404));
  await assert.rejects(service.setLocked("abc", true), status(400));
  await assert.rejects(service.setLocked(1, "yes"), status(400));
});

test("vé học sinh: ký HMAC, mang tên hiển thị, hết hạn sau 24 giờ, sửa vé / vé admin không thành vé học sinh", async () => {
  const { AuthService, STUDENT_TOKEN_TTL_MS } = await import("../lib/services/AuthService.ts");
  const { Config } = await import("../lib/config.ts");
  let now = 1_000_000;
  const auth = new AuthService({ config: new Config({ SESSION_SECRET: "s", ADMIN_PASSWORD: "admin-pass" }), limiter: new RateLimiter(), now: () => now });
  const token = auth.issueStudentToken("Nguyên Nguyền");
  assert.equal(auth.studentFromToken(token), "Nguyên Nguyền");
  // Ve hoc sinh khong qua duoc assertAdmin
  assert.throws(() => auth.assertAdmin(`Bearer ${token}`), (e: AppError) => e.status === 401);
  // Ve admin khong phai ve hoc sinh
  const { token: adminToken } = auth.login("admin-pass", "ip");
  assert.equal(auth.studentFromToken(adminToken), null);
  // Sua ten trong ve -> chu ky sai
  const [, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ role: "student", sub: "Người khác", exp: now + 1000 })).toString("base64url");
  assert.equal(auth.studentFromToken(`${forged}.${sig}`), null);
  assert.equal(auth.studentFromToken(undefined), null);
  assert.equal(auth.studentFromToken("rac"), null);
  now += STUDENT_TOKEN_TTL_MS + 1;
  assert.equal(auth.studentFromToken(token), null);
});
