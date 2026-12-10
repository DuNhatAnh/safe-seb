// Noi luu file anh (anh bai tu luan). Service chi biet interface nay, khong biet Supabase Storage.
//   - SupabaseStorage: Supabase Storage bang khoa service_role (chay that)
//   - MemoryStorage:   trong bo nho (test nghiep vu)
export interface PhotoStorage {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  // Xoa nhieu file; file khong ton tai thi bo qua
  remove(paths: readonly string[]): Promise<void>;
  // Link xem tam (het han sau expiresSeconds), cung thu tu voi paths; file khong co -> null
  signedUrls(paths: readonly string[], expiresSeconds: number): Promise<(string | null)[]>;
}
