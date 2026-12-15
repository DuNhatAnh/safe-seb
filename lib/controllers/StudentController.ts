// API cong khai cho thi sinh: chi doi HTTP <-> service, khong chua nghiep vu
import { RawResponse, type RouteContext, type Router } from "../http/Router.ts";
import type { EssayPhotoService } from "../services/EssayPhotoService.ts";
import type { ExamService } from "../services/ExamService.ts";
import type { ProctorService } from "../services/ProctorService.ts";
import type { AppDownloadService } from "../services/AppDownloadService.ts";
import type { SebConfigService } from "../services/SebConfigService.ts";
import type { SubmissionService } from "../services/SubmissionService.ts";
import { UnauthorizedError } from "../errors.ts";
import { cleanString } from "../utils/input.ts";
import { APP_VERSION } from "../version.ts";
import type { VersionService } from "../services/VersionService.ts";
import type { AuthService } from "../services/AuthService.ts";
import type { StudentAccountService } from "../services/StudentAccountService.ts";

export interface StudentControllerDeps {
  examService: ExamService;
  submissionService: SubmissionService;
  proctorService: ProctorService;
  sebConfigService: SebConfigService;
  appDownloadService?: AppDownloadService;
  versionService?: VersionService;
  essayPhotoService?: EssayPhotoService;
  // Dang nhap hoc sinh bang ten + mat khau -> ve dang nhap (khong truyen = chi kiem tra noi duoc phep, test cu)
  authService?: AuthService;
  studentAccountService?: StudentAccountService;
}

export class StudentController {
  private readonly examService: ExamService;
  private readonly submissionService: SubmissionService;
  private readonly proctorService: ProctorService;
  private readonly sebConfigService: SebConfigService;
  private readonly appDownloadService?: AppDownloadService;
  private readonly versionService?: VersionService;
  private readonly essayPhotoService?: EssayPhotoService;
  private readonly authService?: AuthService;
  private readonly studentAccountService?: StudentAccountService;

  constructor({ examService, submissionService, proctorService, sebConfigService, appDownloadService, versionService, essayPhotoService, authService, studentAccountService }: StudentControllerDeps) {
    this.authService = authService;
    this.studentAccountService = studentAccountService;
    this.essayPhotoService = essayPhotoService;
    this.versionService = versionService;
    this.appDownloadService = appDownloadService;
    this.sebConfigService = sebConfigService;
    this.examService = examService;
    this.submissionService = submissionService;
    this.proctorService = proctorService;
  }

  private static header(v: string | string[] | undefined): string | undefined {
    return (Array.isArray(v) ? v[0] : v) || undefined;
  }

  private async studentLogin(body: RouteContext["body"], client: RouteContext["client"], ip: string): Promise<object> {
    const access = this.examService.checkStudentAccess(body.student, client);
    if (!this.authService || !this.studentAccountService) return access;
    const { student } = await this.studentAccountService.verifyLogin(body.student, body.password, ip);
    return { ...access, student, token: this.authService.issueStudentToken(student) };
  }

  // Ten thi sinh LAY TU VE DANG NHAP (header X-Student-Token), khong tin ten client gui (?student= / body).
  // Khong co / sai / het han ve -> 401 { needsLogin: true }. Khong cau hinh dang nhap (test cu) -> dung ten client gui.
  private studentOf(req: RouteContext["req"], claimed: unknown): string {
    if (!this.authService) return cleanString(claimed);
    const student = this.authService.studentFromToken(StudentController.header(req.headers["x-student-token"]));
    if (!student) throw new UnauthorizedError("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.", { needsLogin: true });
    return student;
  }

  register(router: Router): void {
    router
      // Phien ban dang chay (hien o cuoi trang) + phien ban app Android toi thieu (app cu -> yeu cau tai ban moi)
      .get("version", () => this.versionService
        ? this.versionService.info()
        : { version: APP_VERSION, commit: "dev", min_app_version: null })
      // Link tai app co dinh (/tai-app) -> file .apk moi nhat co ten kem phien ban
      .get("app-download", async () => RawResponse.redirect(
        this.appDownloadService ? await this.appDownloadService.latestUrl() : "https://github.com/DuNhatAnh/safe-seb/releases/download/apk-latest/safe-exam.apk"
      ))
      // Dang nhap hoc sinh: truoc het kiem tra noi duoc phep (web thuong chi tai khoan duoc phep -> 403 needsApp;
      // app / SEB cho moi nguoi), roi kiem tra ten + mat khau -> { via, student (ten hien thi), token (ve dang nhap) }
      .post("student-login", ({ body, client, ip }) => this.studentLogin(body, client, ip))
      .get("exams", ({ req, query, client }) => this.examService.listExams({
        q: query.get("q"), page: query.get("page"), size: query.get("size"), student: this.studentOf(req, query.get("student")), resume: query.get("resume"), subject: query.get("subject")
      }, client))
      // Mat khau vao de / ve vao de gui qua header (khong de trong URL de khong luu vao log)
      .get("exam", ({ req, query, client, ip }) => this.examService.getExamForStudent(query.get("id"), this.studentOf(req, query.get("student")), client, {
        password: StudentController.header(req.headers["x-exam-password"]),
        token: StudentController.header(req.headers["x-exam-entry"]),
        attemptTicket: StudentController.header(req.headers["x-exam-attempt"]),
        submissionKey: StudentController.header(req.headers["x-exam-submission"]),
        ip
      }))
      .get("history", ({ req, query }) => this.submissionService.history(this.studentOf(req, query.get("student")), query.get("page"), query.get("size"), query.get("exam_id")))
      .post("submit", ({ req, body, client }) => this.submissionService.submit({ ...body, student_name: this.studentOf(req, body.student_name) }, client))
      .post("proctor-exit", ({ req, body, ip }) => this.proctorService.authorizeExit({ ...body, student_name: this.studentOf(req, body.student_name) }, ip))
      // File cau hinh SEB cua de (cong khai: SEB tai qua link sebs://)
      .get("seb-config", async ({ query, client }) => new RawResponse(
        await this.sebConfigService.configFile(query.get("exam_id"), client.origin),
        { "Content-Type": "application/seb", "Content-Disposition": `attachment; filename="safe-exam-de-${Number(query.get("exam_id"))}.seb"` }
      ))
      .post("retake", ({ req, body, ip }) => this.proctorService.grantRetake({ ...body, student_name: this.studentOf(req, body.student_name) }, ip));

    // Anh bai tu luan (sau khi nop): trang thai nhieu bai, chi tiet 1 bai, tai len / xoa 1 anh, hoan thanh
    const essay = this.essayPhotoService;
    if (!essay) return;
    router
      .get("essay-status", ({ req, query }) => essay.statuses(this.studentOf(req, query.get("student")), query.get("ids")))
      .get("essay-photos", ({ req, query }) => essay.detail(query.get("result_id"), this.studentOf(req, query.get("student"))))
      .post("essay-photos/upload", ({ req, body }) => essay.upload({ ...body, student: this.studentOf(req, body.student) }))
      .post("essay-photos/delete", ({ req, body }) => essay.removePhoto({ ...body, student: this.studentOf(req, body.student) }))
      .post("essay-photos/complete", ({ req, body }) => essay.complete({ ...body, student: this.studentOf(req, body.student) }));
  }
}
