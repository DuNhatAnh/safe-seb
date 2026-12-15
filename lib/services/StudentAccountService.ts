// Tai khoan hoc sinh: admin them / nhap danh sach / dat lai mat khau / khoa / xoa; hoc sinh dang nhap bang ten + mat khau.
// Mat khau chi luu dang bam (lib/security/studentPassword.ts). Admin khong xem duoc mat khau cu, chi dat mat khau moi.
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from "../errors.ts";
import type { Page } from "../infra/database/Database.ts";
import type { StudentAccountStore, StudentAccountSummary } from "../repositories/StudentAccountRepository.ts";
import type { RateLimiter } from "../security/RateLimiter.ts";
import {
  cleanDisplayName, hashStudentPassword, normalizeStudentName, STUDENT_NAME_MAX, STUDENT_PASSWORD_MAX, STUDENT_PASSWORD_MIN,
  verifyStudentPassword
} from "../security/studentPassword.ts";
import { cleanString, isId } from "../utils/input.ts";
import { parsePage } from "../utils/paging.ts";

// Nhap danh sach: toi da bao nhieu dong / lan
export const STUDENT_IMPORT_MAX_LINES = 500;
// Ten danh rieng cho trang quan tri
const RESERVED_NAMES = new Set(["admin"]);

export interface StudentImportResult {
  created: number;
  updated: number;
  errors: string[]; // "Dòng 3: ..."
}

export interface StudentAccountServiceDeps {
  accounts: StudentAccountStore;
  limiter: RateLimiter;    // sai mat khau theo tai khoan
  ipLimiter?: RateLimiter; // sai mat khau theo may (dung chung voi o mat khau de)
}

export class StudentAccountService {
  private readonly accounts: StudentAccountStore;
  private readonly limiter: RateLimiter;
  private readonly ipLimiter?: RateLimiter;

  constructor({ accounts, limiter, ipLimiter }: StudentAccountServiceDeps) {
    this.accounts = accounts;
    this.limiter = limiter;
    this.ipLimiter = ipLimiter;
  }

  // ------------------------------------------------------------ Dang nhap hoc sinh
  // Dung ten + mat khau, tai khoan khong bi khoa -> ten hien thi (ghi vao bai lam). Sai 5 lan / tai khoan -> khoa 5 phut.
  async verifyLogin(nameRaw: unknown, passwordRaw: unknown, ip: string): Promise<{ student: string }> {
    const key = normalizeStudentName(cleanString(nameRaw, STUDENT_NAME_MAX * 2));
    const password = String(passwordRaw ?? "").trim().slice(0, STUDENT_PASSWORD_MAX * 2);
    if (!key) throw new ValidationError("Nhập tên tài khoản.");
    if (!password) throw new ValidationError("Nhập mật khẩu.");
    const limitKey = `student:${key}`;
    this.limiter.assertNotLocked(limitKey);
    this.ipLimiter?.assertNotLocked(ip);
    const account = await this.accounts.findByKey(key);
    if (!account || !verifyStudentPassword(password, account.password_hash)) {
      const left = this.limiter.recordFailure(limitKey);
      this.ipLimiter?.recordFailure(ip);
      throw new UnauthorizedError(left
        ? `Sai tên tài khoản hoặc mật khẩu. Còn ${left} lần thử.`
        : `Sai quá nhiều lần, tạm khoá ${this.limiter.lockMinutes} phút.`);
    }
    if (account.is_locked) throw new UnauthorizedError("Tài khoản đang bị khoá. Hỏi giáo viên để mở.");
    this.limiter.reset(limitKey);
    this.ipLimiter?.reset(ip);
    return { student: account.display_name };
  }

  // ------------------------------------------------------------ Admin
  async list(q: unknown, page: unknown, size: unknown): Promise<Page<StudentAccountSummary>> {
    const req = parsePage(page, size, 20);
    const { items, total } = await this.accounts.page({ q: normalizeStudentName(cleanString(q, 100)), offset: req.offset, limit: req.size });
    return { items, total, page: req.page, size: req.size };
  }

  async create(nameRaw: unknown, passwordRaw: unknown): Promise<StudentAccountSummary> {
    const { key, display } = StudentAccountService.validName(nameRaw);
    const password = StudentAccountService.validPassword(passwordRaw);
    if (await this.accounts.findByKey(key)) throw new ConflictError(`Đã có tài khoản "${display}".`);
    return this.accounts.create({ username_key: key, display_name: display, password_hash: hashStudentPassword(password) });
  }

  // Moi dong "Tên, mật khẩu" (dau phay / tab / dau ;). Ten da co -> dat lai mat khau. Dong loi bo qua, bao lai.
  async importList(textRaw: unknown): Promise<StudentImportResult> {
    const lines = String(textRaw ?? "").split(/\r?\n/);
    const filled = lines.map((line, i) => ({ line: line.trim(), n: i + 1 })).filter(l => l.line);
    if (!filled.length) throw new ValidationError("Danh sách trống.");
    if (filled.length > STUDENT_IMPORT_MAX_LINES) throw new ValidationError(`Tối đa ${STUDENT_IMPORT_MAX_LINES} dòng mỗi lần.`);
    const result: StudentImportResult = { created: 0, updated: 0, errors: [] };
    const seen = new Set<string>();
    for (const { line, n } of filled) {
      try {
        const sep = /[\t;,]/.exec(line);
        if (!sep) throw new ValidationError("thiếu mật khẩu (viết: Tên, mật khẩu).");
        const { key, display } = StudentAccountService.validName(line.slice(0, sep.index));
        const password = StudentAccountService.validPassword(line.slice(sep.index + 1).trim());
        if (seen.has(key)) throw new ValidationError(`"${display}" bị lặp trong danh sách.`);
        seen.add(key);
        const existing = await this.accounts.findByKey(key);
        if (existing) {
          await this.accounts.update(existing.id, { display_name: display, password_hash: hashStudentPassword(password) });
          result.updated++;
        } else {
          await this.accounts.create({ username_key: key, display_name: display, password_hash: hashStudentPassword(password) });
          result.created++;
        }
      } catch (err) {
        result.errors.push(`Dòng ${n}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return result;
  }

  async resetPassword(idRaw: unknown, passwordRaw: unknown): Promise<StudentAccountSummary> {
    const id = StudentAccountService.validId(idRaw);
    const password = StudentAccountService.validPassword(passwordRaw);
    return this.mustExist(await this.accounts.update(id, { password_hash: hashStudentPassword(password) }));
  }

  async setLocked(idRaw: unknown, locked: unknown): Promise<StudentAccountSummary> {
    const id = StudentAccountService.validId(idRaw);
    if (typeof locked !== "boolean") throw new ValidationError("Thiếu trạng thái khoá.");
    return this.mustExist(await this.accounts.update(id, { is_locked: locked }));
  }

  // Xoa tai khoan: bai lam / lich su cu giu nguyen (luu theo ten)
  async remove(idRaw: unknown): Promise<{ ok: true }> {
    const id = StudentAccountService.validId(idRaw);
    this.mustExist(await this.accounts.findById(id));
    await this.accounts.remove(id);
    return { ok: true };
  }

  private mustExist(row: StudentAccountSummary | null): StudentAccountSummary {
    if (!row) throw new NotFoundError("Không tìm thấy tài khoản.");
    return row;
  }

  private static validId(v: unknown): number {
    if (!isId(v)) throw new ValidationError("Mã tài khoản không hợp lệ.");
    return Number(v);
  }

  private static validName(v: unknown): { key: string; display: string } {
    const display = cleanDisplayName(v);
    if (!display) throw new ValidationError("Thiếu tên tài khoản.");
    if (display.length > STUDENT_NAME_MAX) throw new ValidationError(`Tên tối đa ${STUDENT_NAME_MAX} ký tự.`);
    const key = normalizeStudentName(display);
    if (RESERVED_NAMES.has(key)) throw new ValidationError(`Không dùng được tên "${display}".`);
    return { key, display };
  }

  private static validPassword(v: unknown): string {
    const password = String(v ?? "").trim();
    if (password.length < STUDENT_PASSWORD_MIN || password.length > STUDENT_PASSWORD_MAX) {
      throw new ValidationError(`Mật khẩu ${STUDENT_PASSWORD_MIN}–${STUDENT_PASSWORD_MAX} ký tự.`);
    }
    return password;
  }
}
