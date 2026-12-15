// Dang nhap admin + token ky HMAC: "<payload base64url>.<chu ky base64url>"
// Cung kieu token cho hoc sinh (role "student", sub = ten hien thi): ve dang nhap, server lay ten thi sinh tu day.
// Token hoc sinh khong dung duoc cho API admin (assertAdmin kiem role).
import crypto from "node:crypto";
import type { Config } from "../config.ts";
import { UnauthorizedError } from "../errors.ts";
import type { RateLimiter } from "../security/RateLimiter.ts";
import { secureCompare } from "../security/secureCompare.ts";
import { cleanString } from "../utils/input.ts";

const TOKEN_TTL_MS = 12 * 3600 * 1000;
// Hoc sinh: 24 gio (ca thi dai + nop anh tu luan sau do khong bi het han giua chung)
export const STUDENT_TOKEN_TTL_MS = 24 * 3600 * 1000;

export interface TokenPayload {
  role: "admin" | "student";
  exp: number;
  sub?: string; // hoc sinh: ten hien thi
}

export interface AuthServiceDeps {
  config: Config;
  limiter: RateLimiter;
  now?: () => number;
}

export class AuthService {
  private readonly config: Config;
  private readonly limiter: RateLimiter;
  private readonly now: () => number;

  constructor({ config, limiter, now = Date.now }: AuthServiceDeps) {
    this.config = config;
    this.limiter = limiter;
    this.now = now;
  }

  login(password: unknown, clientIp: string): { token: string } {
    this.limiter.assertNotLocked(clientIp);
    if (!secureCompare(cleanString(password, 100), this.config.adminPassword)) {
      const left = this.limiter.recordFailure(clientIp);
      throw new UnauthorizedError(left
        ? `Mật khẩu quản trị viên không chính xác! Còn ${left} lần thử.`
        : `Sai quá nhiều lần, tạm khoá ${this.limiter.lockMinutes} phút.`);
    }
    this.limiter.reset(clientIp);
    return { token: this.sign({ role: "admin", exp: this.now() + TOKEN_TTL_MS }) };
  }

  // Header "Authorization: Bearer <token>" -> nem loi neu khong phai admin hop le
  assertAdmin(authorizationHeader: string | undefined): TokenPayload {
    const m = /^Bearer (.+)$/.exec(authorizationHeader ?? "");
    const payload = m ? this.verify(m[1]) : null;
    if (!payload || payload.role !== "admin") throw new UnauthorizedError("Phiên quản trị hết hạn, vui lòng đăng nhập lại.");
    return payload;
  }

  // Ve dang nhap cua hoc sinh (sau khi dung ten + mat khau)
  issueStudentToken(student: string): string {
    return this.sign({ role: "student", sub: student, exp: this.now() + STUDENT_TOKEN_TTL_MS });
  }

  // Ten hoc sinh trong ve hop le, khong thi null
  studentFromToken(token: string | undefined): string | null {
    const payload = token ? this.verify(token) : null;
    return payload?.role === "student" && payload.sub ? payload.sub : null;
  }

  sign(payload: TokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${body}.${this.signature(body)}`;
  }

  verify(token: string): TokenPayload | null {
    const [body, sig] = String(token ?? "").split(".");
    if (!body || !sig || !secureCompare(sig, this.signature(body))) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as Partial<TokenPayload>;
      if (typeof payload.exp !== "number" || payload.exp <= this.now()) return null;
      if (payload.role === "admin") return { role: "admin", exp: payload.exp };
      if (payload.role === "student" && typeof payload.sub === "string" && payload.sub) return { role: "student", exp: payload.exp, sub: payload.sub };
      return null;
    } catch {
      return null;
    }
  }

  private signature(body: string): string {
    return crypto.createHmac("sha256", this.config.sessionSecret).update(body).digest("base64url");
  }
}
