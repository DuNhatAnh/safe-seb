// Cai dat PhotoStorage bang Supabase Storage (REST /storage/v1) + khoa service_role. Bucket rieng tu:
// trinh duyet khong doc / ghi truc tiep, chi xem qua link ky san co han (signedUrls).
import type { Config } from "../../config.ts";
import { UpstreamError } from "../../errors.ts";
import type { PhotoStorage } from "./PhotoStorage.ts";

export class SupabaseStorage implements PhotoStorage {
  private readonly config: Config;
  private readonly bucket: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: Config, bucket: string, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.bucket = bucket;
    this.fetchImpl = fetchImpl;
  }

  async upload(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    await this.send(`object/${this.bucket}/${SupabaseStorage.encodePath(path)}`, {
      method: "POST", body: bytes, headers: { "Content-Type": contentType, "x-upsert": "false" }
    });
  }

  async remove(paths: readonly string[]): Promise<void> {
    if (!paths.length) return;
    await this.send(`object/${this.bucket}`, { method: "DELETE", json: { prefixes: paths } });
  }

  async signedUrls(paths: readonly string[], expiresSeconds: number): Promise<(string | null)[]> {
    if (!paths.length) return [];
    const text = await this.send(`object/sign/${this.bucket}`, { method: "POST", json: { expiresIn: expiresSeconds, paths } });
    const rows = (text ? JSON.parse(text) : []) as { path?: string; signedURL?: string | null; error?: string | null }[];
    const byPath = new Map(rows.map(r => [r.path, r.signedURL && !r.error ? `${this.config.supabaseUrl}/storage/v1${r.signedURL}` : null]));
    return paths.map(p => byPath.get(p) ?? null);
  }

  private async send(route: string, { method, body, json, headers = {} }: { method: string; body?: Uint8Array; json?: unknown; headers?: Record<string, string> }): Promise<string> {
    const key = this.config.supabaseServiceKey;
    const res = await this.fetchImpl(`${this.config.supabaseUrl}/storage/v1/${route}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${key}`, ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : body ? new Blob([body as Uint8Array<ArrayBuffer>]) : undefined
    });
    const text = await res.text();
    if (!res.ok) throw new UpstreamError(`Lỗi Supabase Storage (${res.status}): ${text}`);
    return text;
  }

  // "2026-12-11/5/a.jpg" -> giu dau "/", ma hoa tung doan
  private static encodePath(path: string): string {
    return path.split("/").map(encodeURIComponent).join("/");
  }
}
