// Anh bai tu luan: han nop (gio de + 5 phut), toi da 3 anh, chi chu bai, hoan thanh thi khoa, giu 5 ngay co anh.
// Chay bang repository + storage trong bo nho (khong can Supabase).
import test from "node:test";
import assert from "node:assert/strict";
import { MemoryDatabase } from "../lib/infra/database/MemoryDatabase.ts";
import { MemoryStorage } from "../lib/infra/storage/MemoryStorage.ts";
import { SupabaseStorage } from "../lib/infra/storage/SupabaseStorage.ts";
import { Config } from "../lib/config.ts";
import { EssayPhotoRepository } from "../lib/repositories/EssayPhotoRepository.ts";
import { EssayPhotoService, MAX_ESSAY_PHOTOS, photoDeadline, photoDeadlineAtSubmit, vnDay } from "../lib/services/EssayPhotoService.ts";
import { EssayPhotoRepository as Repo } from "../lib/repositories/EssayPhotoRepository.ts";
import type { AppError } from "../lib/errors.ts";

const JPEG = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]).toString("base64");
const SUBMITTED = "2026-12-11T02:00:00.000Z"; // 9:00 gio VN

// De 30 phut, lam 10 phut roi nop luc SUBMITTED -> han nop anh = nop + 20 phut con lai + 5 phut an han
function setup(at = SUBMITTED, answers: unknown[] = [{ type: "single" }, { type: "essay_manual", pending: true }]) {
  const db = new MemoryDatabase({
    exams: [{ id: 1, title: "Đề", duration_minutes: 30, questions: [] }],
    exam_results: [
      { id: 1, exam_id: 1, student_name: "an", answers, duration_minutes: 10, submitted_at: SUBMITTED, essay_completed_at: null },
      { id: 2, exam_id: 1, student_name: "binh", answers: [{ type: "single" }], duration_minutes: 10, submitted_at: SUBMITTED, essay_completed_at: null }
    ]
  });
  const clock = { now: new Date(at) };
  const storage = new MemoryStorage();
  const service = new EssayPhotoService({ photos: new EssayPhotoRepository(db), storage, now: () => clock.now });
  return { db, storage, service, clock };
}

const minutesAfter = (iso: string, m: number): Date => new Date(Date.parse(iso) + m * 60000);

async function rejects(p: Promise<unknown>, status: number, text?: RegExp): Promise<void> {
  await assert.rejects(p, (err: AppError) => {
    assert.equal(err.status, status, err.message);
    if (text) assert.match(err.message, text);
    return true;
  });
}

test("hạn nộp ảnh = giờ bắt đầu + thời gian đề + 5 phút ân hạn", () => {
  // Bat dau 8:50 (nop 9:00 sau 10 phut), de 30 phut -> het gio 9:20 -> han 9:25
  assert.equal(photoDeadline({ submitted_at: SUBMITTED, duration_minutes: 10 }, 30).toISOString(), "2026-12-11T02:25:00.000Z");
  // Lam het gio: chi con 5 phut an han
  assert.equal(photoDeadline({ submitted_at: SUBMITTED, duration_minutes: 31 }, 30).toISOString(), "2026-12-11T02:05:00.000Z");
});

test("ngày lưu ảnh tính theo giờ Việt Nam", () => {
  assert.equal(vnDay(new Date("2026-12-10T17:30:00Z")), "2026-12-11"); // 0:30 sang 11/12 gio VN
  assert.equal(vnDay(new Date("2026-12-10T16:59:00Z")), "2026-12-10");
});

test("học sinh nộp tối đa 3 ảnh, ảnh thứ 4 bị chặn; xoá 1 ảnh thì chụp lại được", async () => {
  const { service, storage } = setup();
  for (let i = 0; i < MAX_ESSAY_PHOTOS; i++) await service.upload({ result_id: 1, student: "an", image: JPEG });
  const detail = await service.detail(1, "an");
  assert.equal(detail.photo_count, 3);
  assert.equal(storage.files.size, 3);
  assert.ok(detail.photos.every(p => p.url));
  assert.ok([...storage.files.keys()].every(k => k.startsWith("2026-12-11/1/") && k.endsWith(".jpg")));
  await rejects(service.upload({ result_id: 1, student: "an", image: JPEG }), 409, /tối đa 3 ảnh/);

  const after = await service.removePhoto({ result_id: 1, student: "an", photo_id: detail.photos[0].id });
  assert.equal(after.photo_count, 2);
  assert.equal(storage.files.size, 2);
  await service.upload({ result_id: 1, student: "an", image: PNG }); // base64 tran, PNG cung nhan
  assert.equal((await service.detail(1, "an")).photo_count, 3);
});

test("chỉ nhận file ảnh thật, chặn ảnh quá 3 MB", async () => {
  const { service } = setup();
  await rejects(service.upload({ result_id: 1, student: "an", image: "data:image/jpeg;base64," + Buffer.from("<script>").toString("base64") }), 400, /không phải ảnh/);
  await rejects(service.upload({ result_id: 1, student: "an", image: "" }), 400);
  const big = "data:image/jpeg;base64," + Buffer.alloc(3 * 1024 * 1024 + 10, 0xff).toString("base64");
  await rejects(service.upload({ result_id: 1, student: "an", image: big }), 413);
});

test("chỉ chủ bài nộp được; bài không có tự luận thì không nộp ảnh", async () => {
  const { service } = setup();
  await rejects(service.upload({ result_id: 1, student: "binh", image: JPEG }), 404);
  await rejects(service.detail(1, "khach"), 404);
  await rejects(service.upload({ result_id: 2, student: "binh", image: JPEG }), 400, /không có câu tự luận/);
  await rejects(service.upload({ result_id: "1 or 1=1", student: "an", image: JPEG }), 400);
});

test("quá hạn (hết giờ đề + 5 phút) thì không nộp / xoá / hoàn thành được", async () => {
  const { service, clock } = setup();
  clock.now = minutesAfter(SUBMITTED, 25); // dung han: van nop duoc
  await service.upload({ result_id: 1, student: "an", image: JPEG });
  clock.now = minutesAfter(SUBMITTED, 25.1);
  await rejects(service.upload({ result_id: 1, student: "an", image: JPEG }), 403, /hết hạn/);
  await rejects(service.complete({ result_id: 1, student: "an" }), 403);
  const status = (await service.statuses("an", "1"))["1"];
  assert.equal(status.can_upload, false);
  assert.equal(status.photo_count, 1);
});

test("Hoàn thành tự luận: cần ít nhất 1 ảnh, xong thì khoá", async () => {
  const { service, db } = setup();
  await rejects(service.complete({ result_id: 1, student: "an" }), 400, /ít nhất 1 ảnh/);
  await service.upload({ result_id: 1, student: "an", image: JPEG });
  const done = await service.complete({ result_id: 1, student: "an" });
  assert.ok(done.completed_at);
  assert.equal(done.can_upload, false);
  assert.ok((await db.select<{ essay_completed_at: string }>("exam_results", { filter: { id: 1 } }))[0].essay_completed_at);
  await rejects(service.upload({ result_id: 1, student: "an", image: JPEG }), 409, /Hoàn thành/);
  await rejects(service.removePhoto({ result_id: 1, student: "an", photo_id: done.photos[0].id }), 409);
});

test("trạng thái nhiều bài: bỏ bài không có tự luận và bài của người khác", async () => {
  const { service } = setup();
  const map = await service.statuses("an", "1,2,abc");
  assert.deepEqual(Object.keys(map), ["1"]);
  assert.equal(map["1"].deadline, "2026-12-11T02:25:00.000Z");
  assert.equal(map["1"].can_upload, true);
  assert.deepEqual(await service.statuses("binh", "1"), {});
});

test("admin xem ảnh của bài; bài đã hoàn thành mà ảnh bị xoá vẫn biết", async () => {
  const { service } = setup();
  await service.upload({ result_id: 1, student: "an", image: JPEG });
  const detail = await service.adminDetail(1);
  assert.equal(detail.has_essay, true);
  assert.equal(detail.photos.length, 1);
  await rejects(service.adminDetail(99), 404);
});

test("chỉ giữ ảnh của 5 ngày gần nhất có ảnh: có ngày thứ 6 thì xoá ngày xa nhất", async () => {
  const { service, storage, db, clock } = setup();
  // 6 ngay co anh, cach nhau (khong lien tiep: nghi le van giu du 5 ngay co anh)
  const days = ["2026-12-01", "2026-12-03", "2026-12-04", "2026-12-08", "2026-12-09", "2026-12-11"];
  for (const d of days.slice(0, 5)) {
    for (const n of [1, 2]) {
      const path = `${d}/1/${n}.jpg`;
      await storage.upload(path, new Uint8Array([1]), "image/jpeg");
      await db.insert("essay_photos", { result_id: 50, exam_id: 1, student_name: "cu", storage_path: path, size_bytes: 1, day: d });
    }
  }
  assert.equal(await service.cleanup(), 0, "mới 5 ngày có ảnh: chưa xoá gì");
  clock.now = new Date("2026-12-11T02:01:00Z");
  await service.upload({ result_id: 1, student: "an", image: JPEG }); // ngay thu 6 -> tu don ngay 01/12
  const left = await db.select<{ day: string }>("essay_photos", {});
  assert.deepEqual([...new Set(left.map(r => r.day))].sort(), days.slice(1));
  assert.ok(![...storage.files.keys()].some(k => k.startsWith("2026-12-01/")), "file ngày xa nhất đã xoá");
  assert.equal(storage.files.size, 9);
});

test("SupabaseStorage gọi đúng API Storage (tải lên, ký link, xoá)", async () => {
  const calls: { url: string; method: string; body: unknown }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: String(init.method), body: init.body instanceof Blob ? "blob" : init.body });
    const text = url.includes("/object/sign/") ? JSON.stringify([{ path: "d/1/a.jpg", signedURL: "/object/sign/essay-photos/d/1/a.jpg?token=t", error: null }]) : "{}";
    return new Response(text, { status: 200 });
  }) as typeof fetch;
  const config = new Config({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: "k" });
  const s = new SupabaseStorage(config, "essay-photos", fakeFetch);
  await s.upload("d/1/a b.jpg", new Uint8Array([1]), "image/jpeg");
  assert.deepEqual(await s.signedUrls(["d/1/a.jpg", "d/1/missing.jpg"], 60), ["https://x.supabase.co/storage/v1/object/sign/essay-photos/d/1/a.jpg?token=t", null]);
  await s.remove(["d/1/a.jpg"]);
  assert.equal(calls[0].url, "https://x.supabase.co/storage/v1/object/essay-photos/d/1/a%20b.jpg");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[1].url, "https://x.supabase.co/storage/v1/object/sign/essay-photos");
  assert.deepEqual(JSON.parse(String(calls[1].body)), { expiresIn: 60, paths: ["d/1/a.jpg", "d/1/missing.jpg"] });
  assert.equal(calls[2].method, "DELETE");
  assert.deepEqual(JSON.parse(String(calls[2].body)), { prefixes: ["d/1/a.jpg"] });
});

test("hạn nộp ảnh ghi lúc nộp bài: dùng giây còn lại trên đồng hồ (tối đa thời gian đề), đổi thời gian đề sau đó không xê dịch", () => {
  const at = new Date(SUBMITTED);
  assert.equal(photoDeadlineAtSubmit(at, 1200, 10, 30).toISOString(), "2026-12-11T02:25:00.000Z");
  assert.equal(photoDeadlineAtSubmit(at, 99999, 10, 30).toISOString(), "2026-12-11T02:35:00.000Z", "không quá thời gian đề");
  assert.equal(photoDeadlineAtSubmit(at, -5, 10, 30).toISOString(), "2026-12-11T02:05:00.000Z");
  assert.equal(photoDeadlineAtSubmit(at, undefined, 10, 30).toISOString(), "2026-12-11T02:25:00.000Z", "client cũ: tính theo phút đã làm");
  // Da ghi han -> uu tien, khong tinh lai theo thoi gian de hien tai
  assert.equal(photoDeadline({ submitted_at: SUBMITTED, duration_minutes: 10, photo_deadline_at: "2026-12-11T02:30:00.000Z" }, 5).toISOString(), "2026-12-11T02:30:00.000Z");
});

test("vừa bấm Hoàn thành ở nơi khác trong lúc tải ảnh: bỏ ảnh vừa thêm (không thêm ảnh sau khi khoá)", async () => {
  const { db, storage } = setup();
  const repo = new Repo(db);
  // Gia lap: kiem tra luc dau chua hoan thanh, nhung truoc khi ghi xong thi bai da hoan thanh
  let calls = 0;
  const racing = Object.create(repo) as Repo;
  racing.findResult = async (id: number) => {
    const r = await repo.findResult(id);
    return r && ++calls > 1 ? { ...r, essay_completed_at: "2026-12-11T02:01:00Z" } : r;
  };
  const service = new EssayPhotoService({ photos: racing, storage, now: () => new Date(SUBMITTED) });
  await rejects(service.upload({ result_id: 1, student: "an", image: JPEG }), 409);
  assert.equal(storage.files.size, 0);
  assert.equal((await db.select("essay_photos", {})).length, 0);
});

test("ghi dòng ảnh lỗi thì xoá file vừa tải lên (không để file mồ côi)", async () => {
  const { db, storage } = setup();
  const repo = new Repo(db);
  const broken = Object.create(repo) as Repo;
  broken.create = async () => { throw new Error("Supabase lỗi"); };
  const service = new EssayPhotoService({ photos: broken, storage, now: () => new Date(SUBMITTED) });
  await assert.rejects(service.upload({ result_id: 1, student: "an", image: JPEG }), /Supabase lỗi/);
  assert.equal(storage.files.size, 0);
});
