// Truy van bang student_accounts - tai khoan hoc sinh (qua interface Database, khong biet Supabase)
import type { Database } from "../infra/database/Database.ts";

export interface StudentAccountRow {
  id: number;
  username_key: string;
  display_name: string;
  password_hash: string;
  is_locked: boolean;
  created_at?: string;
  updated_at?: string;
}

// Dong tra cho trang admin: KHONG co password_hash
export type StudentAccountSummary = Omit<StudentAccountRow, "password_hash">;

const SUMMARY_COLUMNS = ["id", "username_key", "display_name", "is_locked", "created_at", "updated_at"] as const;

export interface StudentAccountStore {
  findByKey(usernameKey: string): Promise<StudentAccountRow | null>;
  findById(id: number): Promise<StudentAccountSummary | null>;
  page(options: { q?: string; offset: number; limit: number }): Promise<{ items: StudentAccountSummary[]; total: number }>;
  create(row: Pick<StudentAccountRow, "username_key" | "display_name" | "password_hash">): Promise<StudentAccountSummary>;
  update(id: number, patch: Partial<Pick<StudentAccountRow, "display_name" | "password_hash" | "is_locked">>): Promise<StudentAccountSummary | null>;
  remove(id: number): Promise<void>;
}

export class StudentAccountRepository implements StudentAccountStore {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async findByKey(usernameKey: string): Promise<StudentAccountRow | null> {
    const [row] = await this.db.select<StudentAccountRow>("student_accounts", { filter: { username_key: usernameKey }, limit: 1 });
    return row ?? null;
  }

  async findById(id: number): Promise<StudentAccountSummary | null> {
    const [row] = await this.db.select<StudentAccountSummary>("student_accounts", { columns: SUMMARY_COLUMNS, filter: { id }, limit: 1 });
    return row ?? null;
  }

  async page({ q, offset, limit }: { q?: string; offset: number; limit: number }): Promise<{ items: StudentAccountSummary[]; total: number }> {
    const search = q ? { column: "username_key", term: q } : undefined;
    const [items, total] = await Promise.all([
      this.db.select<StudentAccountSummary>("student_accounts", { columns: SUMMARY_COLUMNS, search, orderBy: { column: "username_key", ascending: true }, offset, limit }),
      this.db.count("student_accounts", { search })
    ]);
    return { items, total };
  }

  async create(row: Pick<StudentAccountRow, "username_key" | "display_name" | "password_hash">): Promise<StudentAccountSummary> {
    const saved = await this.db.insert<StudentAccountRow>("student_accounts", { ...row, is_locked: false });
    return StudentAccountRepository.summary(saved);
  }

  async update(id: number, patch: Partial<Pick<StudentAccountRow, "display_name" | "password_hash" | "is_locked">>): Promise<StudentAccountSummary | null> {
    const [row] = await this.db.update<StudentAccountRow>("student_accounts", { id }, { ...patch, updated_at: new Date().toISOString() });
    return row ? StudentAccountRepository.summary(row) : null;
  }

  remove(id: number): Promise<void> {
    return this.db.remove("student_accounts", { id });
  }

  private static summary(row: StudentAccountRow): StudentAccountSummary {
    const { password_hash: _hidden, ...rest } = row;
    return rest;
  }
}
