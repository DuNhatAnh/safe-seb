// Cai dat PhotoStorage trong bo nho, cung hanh vi voi SupabaseStorage. Dung cho test nghiep vu.
import type { PhotoStorage } from "./PhotoStorage.ts";

export class MemoryStorage implements PhotoStorage {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();

  async upload(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    if (this.files.has(path)) throw new Error(`File đã tồn tại: ${path}`);
    this.files.set(path, { bytes, contentType });
  }

  async remove(paths: readonly string[]): Promise<void> {
    for (const p of paths) this.files.delete(p);
  }

  async signedUrls(paths: readonly string[], expiresSeconds: number): Promise<(string | null)[]> {
    return paths.map(p => (this.files.has(p) ? `memory://${p}?expires=${expiresSeconds}` : null));
  }
}
