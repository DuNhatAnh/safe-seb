// Mat khau tai khoan hoc sinh: luu dang bam scrypt "scrypt$<N>$<salt base64url>$<hash base64url>" (khong luu mat khau goc).
// Ten dang nhap so sanh khong phan biet hoa / thuong, bo khoang trang thua (giu dau tieng Viet).
import crypto from "node:crypto";

const SCRYPT_N = 16384;
const KEY_LENGTH = 32;

export const STUDENT_NAME_MAX = 60;
export const STUDENT_PASSWORD_MIN = 4;
export const STUDENT_PASSWORD_MAX = 50;

// "  Nguyên   Nguyền " -> "nguyên nguyền" (NFC: chu go bang bo go khac nhau van trung)
export function normalizeStudentName(name: unknown): string {
  return String(name ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

// Ten hien thi (ghi vao bai lam): giu hoa / thuong, bo khoang trang thua
export function cleanDisplayName(name: unknown): string {
  return String(name ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
}

export function hashStudentPassword(password: string, salt: Buffer = crypto.randomBytes(16)): string {
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH, { N: SCRYPT_N });
  return `scrypt$${SCRYPT_N}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export function verifyStudentPassword(password: string, stored: string | null | undefined): boolean {
  const [scheme, n, saltText, hashText] = String(stored ?? "").split("$");
  if (scheme !== "scrypt" || !saltText || !hashText || !/^\d+$/.test(n)) return false;
  const expected = Buffer.from(hashText, "base64url");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = crypto.scryptSync(password, Buffer.from(saltText, "base64url"), KEY_LENGTH, { N: Number(n) });
  return crypto.timingSafeEqual(actual, expected);
}
