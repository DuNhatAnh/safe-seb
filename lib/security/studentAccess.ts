// Ai duoc vao thi o dau:
//   - App Android (WebView) va Safe Exam Browser: moi thi sinh.
//   - Trinh duyet web thuong: CHI cac tai khoan trong WEB_STUDENT_ACCOUNTS (mac dinh "anh123", de giao vien thu).
//     Tai khoan admin dang nhap o trang quan tri, khong qua day.
// Kiem tra theo User-Agent (muc co ban, gia mao duoc bang cong cu chuyen dung). Trang dang nhap con kiem tra them
// window.KioskBridge de chan trinh duyet trong Zalo / Facebook (cung la WebView).
import { ForbiddenError } from "../errors.ts";
import type { ClientInfo } from "../types.ts";

export const DEFAULT_WEB_STUDENT_ACCOUNTS = ["anh123"];
export const WEB_BLOCKED_MESSAGE =
  "Trên trình duyệt web chỉ tài khoản quản trị được đăng nhập. Học sinh hãy làm bài bằng app Safe Exam (Android) hoặc Safe Exam Browser (máy tính, iPhone/iPad).";

export type StudentAccessVia = "app" | "seb" | "account";

// Android WebView luon co "; wv)" trong User-Agent (Chrome thuong khong co). App Safe Exam la WebView.
export function isAndroidWebViewUserAgent(userAgent: string | undefined): boolean {
  return /;\s*wv\)/.test(userAgent ?? "");
}

// "anh123, Lop10A" -> ["anh123", "lop10a"]; "*" = moi tai khoan (chi dung cho test tu dong)
export function parseWebStudentAccounts(value: string | undefined): string[] {
  if (value === undefined || value.trim() === "") return DEFAULT_WEB_STUDENT_ACCOUNTS;
  return value.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

export function studentAccessVia(student: string, client: ClientInfo, webAccounts: string[]): StudentAccessVia | null {
  if (client.isSeb) return "seb";
  if (client.isAndroidApp) return "app";
  const name = student.trim().toLowerCase();
  if (webAccounts.includes("*") || (name && webAccounts.includes(name))) return "account";
  return null;
}

export function assertStudentAccess(student: string, client: ClientInfo, webAccounts: string[]): StudentAccessVia {
  const via = studentAccessVia(student, client, webAccounts);
  if (!via) throw new ForbiddenError(WEB_BLOCKED_MESSAGE, { needsApp: true });
  return via;
}
