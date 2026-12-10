// Truy van anh bai tu luan (bang essay_photos) + cot essay_completed_at cua exam_results (qua interface Database)
import type { Database } from "../infra/database/Database.ts";
import type { GradedEntry } from "../types.ts";

export interface EssayPhotoRow {
  id: number;
  result_id: number;
  exam_id: number | null;
  student_name: string;
  storage_path: string;
  size_bytes: number;
  day: string;
  created_at: string;
}

export type NewEssayPhoto = Omit<EssayPhotoRow, "id" | "created_at">;

// Phan cua 1 bai da nop can de kiem tra quyen nop anh
export interface EssayResultRow {
  id: number;
  exam_id: number | null;
  student_name: string;
  answers: GradedEntry[] | null;
  duration_minutes: number | null;
  submitted_at: string | null;
  photo_deadline_at?: string | null;
  essay_completed_at: string | null;
}

const RESULT_COLUMNS = ["id", "exam_id", "student_name", "answers", "duration_minutes", "submitted_at", "photo_deadline_at", "essay_completed_at"] as const;

export interface EssayPhotoStore {
  findResult(id: number): Promise<EssayResultRow | null>;
  // Cac bai cua 1 thi sinh theo ma (toi da vai chuc, danh sach de / lich su dang hien)
  resultsOf(student: string, ids: number[]): Promise<EssayResultRow[]>;
  markCompleted(resultId: number, at: string): Promise<void>;
  // Thoi gian lam bai (phut) cua cac de - tinh han nop anh
  examDurations(examIds: number[]): Promise<Map<number, number | null>>;
  listByResult(resultId: number): Promise<EssayPhotoRow[]>;
  countByResults(resultIds: number[]): Promise<Map<number, number>>;
  create(photo: NewEssayPhoto): Promise<EssayPhotoRow>;
  remove(ids: number[]): Promise<void>;
  // Ngay co anh moi nhat, nho hon `before` (khong co before = moi nhat). Khong con -> null
  latestDay(before?: string): Promise<string | null>;
  // Anh cua cac ngay truoc `day` (cu nhat truoc), toi da limit dong
  olderThan(day: string, limit: number): Promise<EssayPhotoRow[]>;
}

export class EssayPhotoRepository implements EssayPhotoStore {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async findResult(id: number): Promise<EssayResultRow | null> {
    const rows = await this.db.select<EssayResultRow>("exam_results", { columns: RESULT_COLUMNS, filter: { id }, limit: 1 });
    return rows[0] ?? null;
  }

  resultsOf(student: string, ids: number[]): Promise<EssayResultRow[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.db.select<EssayResultRow>("exam_results", { columns: RESULT_COLUMNS, filter: { student_name: student, id: [...new Set(ids)] } });
  }

  async markCompleted(resultId: number, at: string): Promise<void> {
    await this.db.update("exam_results", { id: resultId }, { essay_completed_at: at });
  }

  async examDurations(examIds: number[]): Promise<Map<number, number | null>> {
    if (!examIds.length) return new Map();
    const rows = await this.db.select<{ id: number; duration_minutes: number | null }>("exams", { columns: ["id", "duration_minutes"], filter: { id: [...new Set(examIds)] } });
    return new Map(rows.map(r => [Number(r.id), r.duration_minutes]));
  }

  listByResult(resultId: number): Promise<EssayPhotoRow[]> {
    return this.db.select<EssayPhotoRow>("essay_photos", { filter: { result_id: resultId }, orderBy: { column: "id" } });
  }

  async countByResults(resultIds: number[]): Promise<Map<number, number>> {
    const out = new Map<number, number>();
    if (!resultIds.length) return out;
    const rows = await this.db.select<{ result_id: number }>("essay_photos", { columns: ["result_id"], filter: { result_id: [...new Set(resultIds)] } });
    for (const r of rows) out.set(Number(r.result_id), (out.get(Number(r.result_id)) ?? 0) + 1);
    return out;
  }

  create(photo: NewEssayPhoto): Promise<EssayPhotoRow> {
    return this.db.insert<EssayPhotoRow>("essay_photos", photo);
  }

  async remove(ids: number[]): Promise<void> {
    if (ids.length) await this.db.remove("essay_photos", { id: ids });
  }

  async latestDay(before?: string): Promise<string | null> {
    const rows = await this.db.select<{ day: string }>("essay_photos", {
      columns: ["day"], filter: before ? { day: { lt: before } } : {}, orderBy: { column: "day", ascending: false }, limit: 1
    });
    return rows[0]?.day ?? null;
  }

  olderThan(day: string, limit: number): Promise<EssayPhotoRow[]> {
    return this.db.select<EssayPhotoRow>("essay_photos", { filter: { day: { lt: day } }, orderBy: { column: "day" }, limit });
  }
}
