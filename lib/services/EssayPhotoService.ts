// Anh bai tu luan: sau khi nop, hoc sinh chup toi da 3 anh bai lam tren giay roi bam "Hoan thanh tu luan".
//   - Han nop anh = gio bat dau + thoi gian de + 5 phut an han (= gio nop + thoi gian con lai + 5 phut)
//   - Chi chu bai (dung ten thi sinh) moi nop / xoa / hoan thanh; hoan thanh roi hoac het han thi khoa
//   - Chi giu anh cua 5 NGAY GAN NHAT CO ANH (gio Viet Nam): co ngay thu 6 thi xoa het anh ngay xa nhat (file + dong)
// File anh o PhotoStorage (Supabase Storage, bucket rieng tu); trinh duyet chi xem qua link ky san co han.
import crypto from "node:crypto";
import { ConflictError, ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError } from "../errors.ts";
import type { PhotoStorage } from "../infra/storage/PhotoStorage.ts";
import type { EssayPhotoRow, EssayPhotoStore, EssayResultRow } from "../repositories/EssayPhotoRepository.ts";
import type { UntrustedBody } from "../types.ts";
import { cleanString, isId } from "../utils/input.ts";

export const MAX_ESSAY_PHOTOS = 3;
export const PHOTO_GRACE_MINUTES = 5;
export const PHOTO_KEEP_DAYS = 5;
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const DEFAULT_EXAM_MINUTES = 45;
const SIGNED_URL_SECONDS = 3600;
const CLEANUP_EVERY_MS = 3600 * 1000;
const CLEANUP_BATCH = 500;
const VN_OFFSET_MS = 7 * 3600 * 1000;
const MAX_STATUS_IDS = 30;

export interface EssayPhotoView {
  id: number;
  url: string | null;
  size_bytes: number;
  created_at: string;
}

export interface EssayStatus {
  result_id: number;
  deadline: string;              // ISO: han nop anh
  completed_at: string | null;   // luc bam "Hoan thanh tu luan"
  can_upload: boolean;           // chua hoan thanh + chua het han
  photo_count: number;
  max_photos: number;
}

export interface EssayDetail extends EssayStatus {
  photos: EssayPhotoView[];
}

export interface EssayPhotoServiceDeps {
  photos: EssayPhotoStore;
  storage: PhotoStorage;
  now?: () => Date;
  randomId?: () => string;
}

// Loai anh nhan dien theo byte dau file (khong tin Content-Type client gui)
function sniffImage(bytes: Uint8Array): { type: string; ext: string } | null {
  const b = bytes;
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: "image/png", ext: "png" };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

// Bai co cau tu luan (giao vien cham) khong
export function hasEssay(result: Pick<EssayResultRow, "answers">): boolean {
  return (Array.isArray(result.answers) ? result.answers : []).some(e => e && e.type === "essay_manual");
}

// Han nop anh: da ghi luc nop bai (photo_deadline_at) thi dung; bai cu chua co thi tinh
// = gio nop + (thoi gian de - thoi gian da lam) + 5 phut an han
export function photoDeadline(result: Pick<EssayResultRow, "submitted_at" | "duration_minutes" | "photo_deadline_at">, examMinutes: number | null): Date {
  if (result.photo_deadline_at) return new Date(result.photo_deadline_at);
  const submitted = result.submitted_at ? Date.parse(result.submitted_at) : 0;
  const total = examMinutes || DEFAULT_EXAM_MINUTES;
  const left = Math.max(0, total - (Number(result.duration_minutes) || 0));
  return new Date(submitted + (left + PHOTO_GRACE_MINUTES) * 60000);
}

// Han nop anh tinh luc nop bai: gio nop + thoi gian con lai tren dong ho (giay, toi da thoi gian de) + 5 phut
export function photoDeadlineAtSubmit(submittedAt: Date, remainingSecondsRaw: unknown, spentMinutes: number, examMinutes: number | null): Date {
  const totalSeconds = (examMinutes || DEFAULT_EXAM_MINUTES) * 60;
  const reported = Number(remainingSecondsRaw);
  const left = Number.isFinite(reported) ? Math.min(totalSeconds, Math.max(0, Math.floor(reported))) : Math.max(0, totalSeconds - spentMinutes * 60);
  return new Date(submittedAt.getTime() + left * 1000 + PHOTO_GRACE_MINUTES * 60000);
}

// "2026-12-11" theo gio Viet Nam
export function vnDay(at: Date): string {
  return new Date(at.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export class EssayPhotoService {
  private readonly photos: EssayPhotoStore;
  private readonly storage: PhotoStorage;
  private readonly now: () => Date;
  private readonly randomId: () => string;
  private lastCleanupAt = 0;

  constructor({ photos, storage, now = () => new Date(), randomId = () => crypto.randomBytes(6).toString("hex") }: EssayPhotoServiceDeps) {
    this.photos = photos;
    this.storage = storage;
    this.now = now;
    this.randomId = randomId;
  }

  // ------------------------------------------------------------ Hoc sinh
  // Trang thai nop anh cua nhieu bai (the de / lich su): { [result_id]: EssayStatus }. Bai khong co tu luan: bo qua
  async statuses(studentRaw: unknown, idsRaw: unknown): Promise<Record<string, EssayStatus>> {
    const student = this.student(studentRaw);
    const ids = String(idsRaw ?? "").split(",").filter(isId).map(Number).slice(0, MAX_STATUS_IDS);
    const results = (await this.photos.resultsOf(student, ids)).filter(hasEssay);
    if (!results.length) return {};
    const [durations, counts] = await Promise.all([
      this.photos.examDurations(results.flatMap(r => (r.exam_id === null ? [] : [Number(r.exam_id)]))),
      this.photos.countByResults(results.map(r => Number(r.id)))
    ]);
    return Object.fromEntries(results.map(r => [String(r.id), this.statusOf(r, durations.get(Number(r.exam_id)) ?? null, counts.get(Number(r.id)) ?? 0)]));
  }

  // Chi tiet 1 bai (man nop anh): trang thai + anh da nop (link xem co han)
  async detail(resultIdRaw: unknown, studentRaw: unknown): Promise<EssayDetail> {
    const { result, examMinutes } = await this.ownedResult(resultIdRaw, studentRaw);
    return this.detailOf(result, examMinutes);
  }

  // body: { result_id, student, image: "data:image/jpeg;base64,..." }
  async upload(body: UntrustedBody): Promise<EssayDetail> {
    const { result, examMinutes } = await this.ownedResult(body.result_id, body.student);
    this.assertOpen(result, examMinutes);
    const bytes = EssayPhotoService.decodeImage(body.image);
    const image = sniffImage(bytes);
    if (!image) throw new ValidationError("File không phải ảnh (chỉ nhận JPG, PNG, WEBP).");
    const existing = await this.photos.listByResult(result.id);
    if (existing.length >= MAX_ESSAY_PHOTOS) throw new ConflictError(`Mỗi bài chỉ nộp tối đa ${MAX_ESSAY_PHOTOS} ảnh. Xoá bớt ảnh cũ nếu muốn chụp lại.`);

    const now = this.now();
    const day = vnDay(now);
    const path = `${day}/${result.id}/${now.getTime()}-${this.randomId()}.${image.ext}`;
    await this.storage.upload(path, bytes, image.type);
    let saved: EssayPhotoRow;
    try {
      saved = await this.photos.create({
        result_id: result.id, exam_id: result.exam_id, student_name: result.student_name, storage_path: path, size_bytes: bytes.length, day
      });
    } catch (err) {
      await this.storage.remove([path]).catch(() => undefined); // khong de file mo coi (don anh chi doc bang)
      throw err;
    }
    // 2 lan tai len cung luc co the vuot 3 anh / vua bam Hoan thanh o tab khac: kiem lai, sai thi bo anh vua them
    const [after, fresh] = await Promise.all([this.photos.listByResult(result.id), this.photos.findResult(result.id)]);
    if (fresh?.essay_completed_at) {
      await this.dropPhotos([saved]);
      throw new ConflictError("Bạn đã bấm Hoàn thành tự luận, không sửa ảnh được nữa.");
    }
    if (after.length > MAX_ESSAY_PHOTOS && after.findIndex(p => Number(p.id) === Number(saved.id)) >= MAX_ESSAY_PHOTOS) {
      await this.dropPhotos([saved]);
      throw new ConflictError(`Mỗi bài chỉ nộp tối đa ${MAX_ESSAY_PHOTOS} ảnh.`);
    }
    await this.cleanupIfDue();
    return this.detailOf(result, examMinutes);
  }

  // body: { result_id, student, photo_id } - xoa 1 anh de chup lai (truoc khi hoan thanh)
  async removePhoto(body: UntrustedBody): Promise<EssayDetail> {
    const { result, examMinutes } = await this.ownedResult(body.result_id, body.student);
    this.assertOpen(result, examMinutes);
    const photo = (await this.photos.listByResult(result.id)).find(p => String(p.id) === String(body.photo_id));
    if (!photo) throw new NotFoundError("Không tìm thấy ảnh.");
    await this.dropPhotos([photo]);
    return this.detailOf(result, examMinutes);
  }

  // body: { result_id, student } - bam "Hoan thanh tu luan": can it nhat 1 anh, sau do khong sua duoc nua
  async complete(body: UntrustedBody): Promise<EssayDetail> {
    const { result, examMinutes } = await this.ownedResult(body.result_id, body.student);
    this.assertOpen(result, examMinutes);
    const count = (await this.photos.listByResult(result.id)).length;
    if (!count) throw new ValidationError("Hãy chụp ít nhất 1 ảnh bài làm trước khi bấm Hoàn thành tự luận.");
    const at = this.now().toISOString();
    await this.photos.markCompleted(result.id, at);
    return this.detailOf({ ...result, essay_completed_at: at }, examMinutes);
  }

  // ------------------------------------------------------------ Admin (da kiem tra token o controller)
  async adminDetail(resultIdRaw: unknown): Promise<EssayDetail & { has_essay: boolean }> {
    if (!isId(resultIdRaw)) throw new ValidationError("Mã bài không hợp lệ.");
    const result = await this.photos.findResult(Number(resultIdRaw));
    if (!result) throw new NotFoundError("Không tìm thấy bài làm.");
    await this.cleanupIfDue();
    const examMinutes = await this.examMinutesOf(result);
    return { has_essay: hasEssay(result), ...(await this.detailOf(result, examMinutes)) };
  }

  // ------------------------------------------------------------ Don anh cu
  // Giu anh cua PHOTO_KEEP_DAYS ngay gan nhat co anh, xoa anh cua cac ngay cu hon. Tra ve so anh da xoa.
  async cleanup(): Promise<number> {
    let day: string | null = null;
    for (let i = 0; i < PHOTO_KEEP_DAYS; i++) {
      day = await this.photos.latestDay(day ?? undefined);
      if (!day) return 0; // chua du 5 ngay co anh
    }
    let removed = 0;
    for (;;) {
      const old = await this.photos.olderThan(day!, CLEANUP_BATCH);
      if (!old.length) return removed;
      await this.dropPhotos(old);
      removed += old.length;
      if (old.length < CLEANUP_BATCH) return removed;
    }
  }

  // Chay don toi da 1 lan / gio moi may chu; loi don anh khong lam hong thao tac chinh
  private async cleanupIfDue(): Promise<void> {
    const now = this.now().getTime();
    if (now - this.lastCleanupAt < CLEANUP_EVERY_MS) return;
    this.lastCleanupAt = now;
    try {
      await this.cleanup();
    } catch (err) {
      console.warn("Không dọn được ảnh tự luận cũ:", (err as Error).message);
    }
  }

  // ------------------------------------------------------------ Noi bo
  private student(raw: unknown): string {
    const student = cleanString(raw);
    if (!student) throw new ValidationError("Thiếu tên thí sinh.");
    return student;
  }

  private async ownedResult(resultIdRaw: unknown, studentRaw: unknown): Promise<{ result: EssayResultRow; examMinutes: number | null }> {
    const student = this.student(studentRaw);
    if (!isId(resultIdRaw)) throw new ValidationError("Mã bài không hợp lệ.");
    const result = await this.photos.findResult(Number(resultIdRaw));
    if (!result || result.student_name !== student) throw new NotFoundError("Không tìm thấy bài làm của bạn.");
    if (!hasEssay(result)) throw new ValidationError("Bài này không có câu tự luận.");
    return { result, examMinutes: await this.examMinutesOf(result) };
  }

  private async examMinutesOf(result: EssayResultRow): Promise<number | null> {
    if (result.exam_id === null) return null;
    return (await this.photos.examDurations([Number(result.exam_id)])).get(Number(result.exam_id)) ?? null;
  }

  private assertOpen(result: EssayResultRow, examMinutes: number | null): void {
    if (result.essay_completed_at) throw new ConflictError("Bạn đã bấm Hoàn thành tự luận, không sửa ảnh được nữa.");
    if (this.now() > photoDeadline(result, examMinutes)) throw new ForbiddenError("Đã hết hạn nộp ảnh tự luận (hết giờ làm bài + 5 phút).");
  }

  private statusOf(result: EssayResultRow, examMinutes: number | null, photoCount: number): EssayStatus {
    const deadline = photoDeadline(result, examMinutes);
    return {
      result_id: Number(result.id),
      deadline: deadline.toISOString(),
      completed_at: result.essay_completed_at ?? null,
      can_upload: !result.essay_completed_at && this.now() <= deadline,
      photo_count: photoCount,
      max_photos: MAX_ESSAY_PHOTOS
    };
  }

  private async detailOf(result: EssayResultRow, examMinutes: number | null): Promise<EssayDetail> {
    const rows = await this.photos.listByResult(result.id);
    const urls = await this.storage.signedUrls(rows.map(r => r.storage_path), SIGNED_URL_SECONDS);
    return {
      ...this.statusOf(result, examMinutes, rows.length),
      photos: rows.map((r, i) => ({ id: Number(r.id), url: urls[i] ?? null, size_bytes: Number(r.size_bytes) || 0, created_at: r.created_at }))
    };
  }

  // Xoa file truoc, dong sau: xoa file loi thi dong con lai, lan don sau thu lai
  private async dropPhotos(rows: EssayPhotoRow[]): Promise<void> {
    await this.storage.remove(rows.map(r => r.storage_path));
    await this.photos.remove(rows.map(r => Number(r.id)));
  }

  // "data:image/jpeg;base64,...." (hoac chuoi base64 tran) -> byte. Qua MAX_PHOTO_BYTES -> 413
  static decodeImage(raw: unknown): Uint8Array {
    if (typeof raw !== "string" || !raw) throw new ValidationError("Thiếu ảnh.");
    const base64 = raw.replace(/^data:[^;,]*;base64,/, "");
    if (base64.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 4) throw new PayloadTooLargeError("Ảnh quá lớn (tối đa 3 MB).");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new ValidationError("Dữ liệu ảnh không hợp lệ.");
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
}
