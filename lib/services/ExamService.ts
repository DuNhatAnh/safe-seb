// De thi phia thi sinh: danh sach, lay de da loc dap an
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { hasEssay } from "./EssayPhotoService.ts";
import type { Page } from "../infra/database/Database.ts";
import type { ExamStore } from "../repositories/ExamRepository.ts";
import type { ResultStore } from "../repositories/ResultRepository.ts";
import { parsePage } from "../utils/paging.ts";
import type { ClientInfo, EntryCredentials, ExamRow, ExamSummary, StudentQuestion } from "../types.ts";
import { cleanString, isId } from "../utils/input.ts";
import { assertStudentAccess, type StudentAccessVia } from "../security/studentAccess.ts";
import type { AttemptService } from "./AttemptService.ts";
import type { EntryPasswordService } from "./EntryPasswordService.ts";
import type { GradingService } from "./GradingService.ts";

export interface StudentExam {
  id: number;
  title: string;
  duration_minutes: number | null;
  questions: StudentQuestion[];
  lock_on_leave: boolean; // roi trang -> khoa bai (true) / chi canh bao (false)
  entry_token?: string;   // de co mat khau: ve vao de (gui lai khi tai lai trang / nop bai)
  attempt_ticket?: string; // ve luot dang lam (gui lai khi tai lai trang / nop bai)
  draft_submitted?: boolean; // ban nhap tren may (theo khoa chong nop trung) da duoc nop -> bo ban nhap, lam luot moi
}

// 1 de trong danh sach cho thi sinh: kem lan nop gan nhat cua thi sinh (neu co)
export interface ExamListItem extends ExamSummary {
  my_result?: { id: number; score: number; pending: number; has_essay: boolean; submitted_at: string | null };
}

export interface ListExamsQuery {
  q?: unknown;
  page?: unknown;
  size?: unknown;
  student?: unknown;
  // Ma cac de hoc sinh dang lam do tren may (ban nhap), vd "12,34": de AN trong so nay van tra ve (resuming)
  resume?: unknown;
  // Mon (tab): "toan" | "vat_li" | "hoa_hoc". Khong gui = moi mon (app / trang cu)
  subject?: unknown;
}

// Toi da bao nhieu de dang lam do duoc hoi kem (chong gui danh sach qua dai)
const MAX_RESUME_IDS = 20;

export interface ExamServiceDeps {
  exams: ExamStore;
  attempts: AttemptService;
  grading: GradingService;
  entryPasswords?: EntryPasswordService;
  results?: ResultStore;
  // Tai khoan hoc sinh duoc thi tren web thuong (app / SEB: moi nguoi). Khong truyen = khong chan (test)
  webStudentAccounts?: string[];
}

export class ExamService {
  private readonly exams: ExamStore;
  private readonly attempts: AttemptService;
  private readonly grading: GradingService;
  readonly entryPasswords?: EntryPasswordService;
  private readonly results?: ResultStore;
  private readonly webStudentAccounts?: string[];

  constructor({ exams, attempts, grading, entryPasswords, results, webStudentAccounts }: ExamServiceDeps) {
    this.webStudentAccounts = webStudentAccounts;
    this.entryPasswords = entryPasswords;
    this.results = results;
    this.exams = exams;
    this.attempts = attempts;
    this.grading = grading;
  }

  // Dang nhap hoc sinh: web thuong chi cho tai khoan trong danh sach; app Android / SEB cho moi nguoi.
  // Bi chan -> 403 { needsApp: true }. Khong cau hinh danh sach / khong co thong tin may -> khong chan.
  checkStudentAccess(student: unknown, client?: ClientInfo): { via: StudentAccessVia | "open" } {
    if (!this.webStudentAccounts || !client) return { via: "open" };
    return { via: assertStudentAccess(cleanString(student) || "", client, this.webStudentAccounts) };
  }

  // 1 trang danh sach de (mac dinh 3 de / trang, moi nhat truoc), tim theo ten; co student -> kem lan nop gan nhat
  // De an khong co trong danh sach (phan trang chi tinh de dang hien). Rieng de an ma hoc sinh dang lam do
  // tren may (resume) tra kem o "resuming" de con nut "Tiep tuc lam bai" (moi tab deu tra, de khong mat bai dang lam).
  // subject: chi de cua mon do (loc + phan trang o server); mon khong hop le -> 400.
  async listExams({ q, page, size, student, resume, subject }: ListExamsQuery = {}, client?: ClientInfo): Promise<Page<ExamListItem> & { resuming: ExamListItem[] }> {
    this.checkStudentAccess(student, client);
    const req = parsePage(page, size);
    const subjectId = cleanString(subject, 20) || undefined;
    if (subjectId && !this.grading.isSubject(subjectId)) throw new ValidationError("Môn học không hợp lệ.");
    const [{ items, total }, resuming] = await Promise.all([
      this.exams.page({ q: cleanString(q, 100), subject: subjectId, offset: req.offset, limit: req.size }),
      this.exams.hiddenAmong(ExamService.resumeIds(resume))
    ]);
    const name = cleanString(student);
    const all = [...items, ...resuming];
    const mine = name && this.results && all.length ? await this.results.listByStudentForExams(name, all.map(e => e.id)) : [];
    const latest = new Map<number, (typeof mine)[number]>();
    for (const r of mine) if (r.exam_id !== null && !latest.has(r.exam_id)) latest.set(r.exam_id, r); // da sap moi nhat truoc
    const withResult = (e: ExamSummary): ExamListItem => {
      const r = latest.get(e.id);
      return r ? { ...e, my_result: { id: r.id, score: Number(r.score), pending: this.grading.summarize(r.answers).pending, has_essay: hasEssay(r), submitted_at: r.submitted_at } } : e;
    };
    return {
      items: items.map(withResult),
      resuming: resuming.map(withResult),
      total,
      page: req.page,
      size: req.size
    };
  }

  private static resumeIds(value: unknown): number[] {
    return String(cleanString(value, 400) || "").split(",").filter(isId).map(Number).slice(0, MAX_RESUME_IDS);
  }

  titles(ids: number[]): Promise<Map<number, string>> {
    return this.exams.titles(ids);
  }

  // De day du (kem dap an) - chi dung noi bo server
  async getExamOrThrow(id: unknown): Promise<ExamRow> {
    if (!isId(id)) throw new ValidationError("Mã đề không hợp lệ.");
    const exam = await this.exams.findById(String(id));
    if (!exam) throw new NotFoundError("Không tìm thấy đề thi.");
    return exam;
  }

  // De bat buoc Safe Exam Browser: trinh duyet thuong khong lay de / nop bai duoc
  assertClientAllowed(exam: ExamRow, client?: ClientInfo): void {
    if (exam.require_seb && !client?.isSeb) {
      throw new ForbiddenError("Đề này bắt buộc làm trên Safe Exam Browser.", { needsSeb: true });
    }
  }

  // De gui cho thi sinh: bo dap an (va ma giam thi). Het luot -> phai nho giam thi nhap ma cho lam lai.
  // Thu tu kiem tra: SEB -> con luot lam bai -> mat khau vao de (neu de bat)
  async getExamForStudent(id: unknown, studentName: string, client?: ClientInfo, entry?: EntryCredentials): Promise<StudentExam> {
    this.checkStudentAccess(studentName, client);
    const exam = await this.getExamOrThrow(id);
    this.assertClientAllowed(exam, client);
    const status = studentName ? await this.attempts.status(exam, studentName) : null;
    // Het luot -> can giam thi; tru khi dang lam do 1 luot da duoc vao (ve luot con hop le: tai lai trang)
    if (status && !status.canStart && !this.attempts.isValidTicket(exam.id, studentName, status.used, entry?.attemptTicket)) {
      throw new ConflictError("Bạn đã nộp bài thi này rồi. Muốn làm lại cần giám thị nhập mật khẩu đề.", { needsProctor: true });
    }
    // De dang an: khong cho bat dau luot moi; ai dang lam do (ve luot hop le) van vao lai / nop duoc
    if (exam.is_hidden && !(status && this.attempts.isValidTicket(exam.id, studentName, status.used, entry?.attemptTicket))) {
      throw new ConflictError("Đề thi này hiện không mở. Vui lòng hỏi giáo viên.", { hidden: true });
    }
    const token = this.entryPasswords ? await this.entryPasswords.admit(exam, studentName, entry) : null;
    const ticket = status ? this.attempts.ticketFor(exam.id, studentName, status.used) : null;
    const key = cleanString(entry?.submissionKey, 64);
    const draftSubmitted = !!(key && studentName && this.results && await this.results.findBySubmissionKey(exam.id, studentName, key));
    return {
      id: exam.id,
      title: exam.title,
      duration_minutes: exam.duration_minutes,
      questions: (exam.questions ?? []).map(q => this.grading.sanitizeQuestion(q)),
      lock_on_leave: !!exam.lock_on_leave,
      ...(token ? { entry_token: token } : {}),
      ...(ticket ? { attempt_ticket: ticket } : {}),
      ...(draftSubmitted ? { draft_submitted: true } : {})
    };
  }
}
