// API quan tri: dang nhap lay token, proxy du lieu (bat buoc token)
import type { RouteContext, Router } from "../http/Router.ts";
import type { AdminDataService } from "../services/AdminDataService.ts";
import type { AuthService } from "../services/AuthService.ts";
import type { EntryPasswordService } from "../services/EntryPasswordService.ts";
import type { EssayPhotoService } from "../services/EssayPhotoService.ts";
import type { ProctorCodeService } from "../services/ProctorCodeService.ts";
import type { SebConfigService } from "../services/SebConfigService.ts";
import type { StudentAccountService } from "../services/StudentAccountService.ts";

export interface AdminControllerDeps {
  authService: AuthService;
  adminDataService: AdminDataService;
  proctorCodeService: ProctorCodeService;
  sebConfigService: SebConfigService;
  entryPasswordService: EntryPasswordService;
  essayPhotoService?: EssayPhotoService;
  studentAccountService?: StudentAccountService;
}

export class AdminController {
  private readonly authService: AuthService;
  private readonly adminDataService: AdminDataService;
  private readonly proctorCodeService: ProctorCodeService;
  private readonly sebConfigService: SebConfigService;
  private readonly entryPasswordService: EntryPasswordService;
  private readonly essayPhotoService?: EssayPhotoService;
  private readonly studentAccountService?: StudentAccountService;

  constructor({ authService, adminDataService, proctorCodeService, sebConfigService, entryPasswordService, essayPhotoService, studentAccountService }: AdminControllerDeps) {
    this.studentAccountService = studentAccountService;
    this.essayPhotoService = essayPhotoService;
    this.entryPasswordService = entryPasswordService;
    this.sebConfigService = sebConfigService;
    this.authService = authService;
    this.adminDataService = adminDataService;
    this.proctorCodeService = proctorCodeService;
  }

  register(router: Router): void {
    router
      .post("admin/login", ({ body, ip }) => this.authService.login(body.password, ip))
      .post("admin/rest", ({ req, body }) => {
        this.authService.assertAdmin(req.headers.authorization);
        return this.adminDataService.query(body);
      })
      // Xem mat khau de: ma rieng 6 so cua de + mat khau chung; regenerate=true -> doi ma rieng
      .post("admin/proctor-code", ({ req, body }) => {
        this.authService.assertAdmin(req.headers.authorization);
        return this.proctorCodeService.getCode(body.exam_id, body.regenerate === true);
      })
      // Bat / tat mat khau vao de: { exam_id, enabled?: boolean }
      .post("admin/entry-password", ({ req, body }) => {
        this.authService.assertAdmin(req.headers.authorization);
        return this.entryPasswordService.settings(body.exam_id, {
          enabled: typeof body.enabled === "boolean" ? body.enabled : undefined
        });
      })
      // Cai dat SEB cua de: { exam_id, require_seb?: boolean, regenerate_password?: true }
      .post("admin/seb", ({ req, body, client }) => {
        this.authService.assertAdmin(req.headers.authorization);
        return this.sebConfigService.settings(body.exam_id, client.origin, {
          require: typeof body.require_seb === "boolean" ? body.require_seb : undefined,
          regenerate: body.regenerate_password === true
        });
      });
    // Tai khoan hoc sinh (trang "Hoc sinh"): danh sach phan trang, them, nhap danh sach, dat lai mat khau, khoa, xoa
    const students = this.studentAccountService;
    if (students) {
      const admin = (handler: (body: RouteContext["body"]) => unknown) =>
        ({ req, body }: RouteContext) => {
          this.authService.assertAdmin(req.headers.authorization);
          return handler(body);
        };
      router
        .post("admin/students", admin(b => students.list(b.q, b.page, b.size)))
        .post("admin/students/create", admin(b => students.create(b.name, b.password)))
        .post("admin/students/import", admin(b => students.importList(b.text)))
        .post("admin/students/reset-password", admin(b => students.resetPassword(b.id, b.password)))
        .post("admin/students/lock", admin(b => students.setLocked(b.id, b.locked)))
        .post("admin/students/delete", admin(b => students.remove(b.id)));
    }
    // Anh bai tu luan cua 1 bai: { result_id } -> trang thai + link xem anh (co han 1 gio)
    const essay = this.essayPhotoService;
    if (essay) {
      router.post("admin/essay-photos", ({ req, body }) => {
        this.authService.assertAdmin(req.headers.authorization);
        return essay.adminDetail(body.result_id);
      });
    }
  }
}
