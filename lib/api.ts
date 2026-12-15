// Diem lap rap backend (composition root): tao cac doi tuong va noi phu thuoc.
// Dung chung cho server.ts (chay local) va api/index.js (Vercel, ban da build trong dist/).
//
//   http/Router -> controllers/* -> services/* -> repositories/* -> infra/database/Database (interface)
//                                                                     -> SupabaseDatabase (cai dat that)
//
// Muon test 1 service: tao service voi repository gia (khong can server hay Supabase).
import { Config } from "./config.ts";
import { AdminController } from "./controllers/AdminController.ts";
import { StudentController } from "./controllers/StudentController.ts";
import { Router } from "./http/Router.ts";
import { SupabaseDatabase } from "./infra/database/SupabaseDatabase.ts";
import { SupabaseStorage } from "./infra/storage/SupabaseStorage.ts";
import { EssayPhotoRepository } from "./repositories/EssayPhotoRepository.ts";
import { EventRepository } from "./repositories/EventRepository.ts";
import { ExamRepository } from "./repositories/ExamRepository.ts";
import { ResultRepository } from "./repositories/ResultRepository.ts";
import { StudentAccountRepository } from "./repositories/StudentAccountRepository.ts";
import { RateLimiter } from "./security/RateLimiter.ts";
import { AdminDataService } from "./services/AdminDataService.ts";
import { AppDownloadService } from "./services/AppDownloadService.ts";
import { AttemptService } from "./services/AttemptService.ts";
import { AuthService } from "./services/AuthService.ts";
import { EntryPasswordService } from "./services/EntryPasswordService.ts";
import { EssayPhotoService } from "./services/EssayPhotoService.ts";
import { ExamService } from "./services/ExamService.ts";
import { GradingService } from "./services/GradingService.ts";
import { ProctorCodeService } from "./services/ProctorCodeService.ts";
import { VersionService } from "./services/VersionService.ts";
import { ProctorService } from "./services/ProctorService.ts";
import { SebConfigService } from "./services/SebConfigService.ts";
import { StudentAccountService } from "./services/StudentAccountService.ts";
import { SubmissionService } from "./services/SubmissionService.ts";

export interface CreateApiOptions {
  config?: Config;
  fetchImpl?: typeof fetch;
}

export function createApi({ config = new Config(), fetchImpl }: CreateApiOptions = {}): Router {
  const db = new SupabaseDatabase(config, fetchImpl);

  const exams = new ExamRepository(db);
  const results = new ResultRepository(db);
  const events = new EventRepository(db);

  const grading = new GradingService();
  const attempts = new AttemptService({ results, events, ticketSecret: () => config.sessionSecret });
  // 1 mat khau chung cho moi de -> them gioi han theo may (IP) dung chung cho moi cho nhap mat khau.
  // Nguong cao + chi dem sai trong 10 phut + nhap dung la xoa dem, vi ca truong co the chung 1 IP (wifi).
  const passwordIpLimiter = new RateLimiter({ maxFails: 30, lockMs: 10 * 60 * 1000, windowMs: 10 * 60 * 1000 });
  const entryPasswordService = new EntryPasswordService({ config, exams, events, limiter: new RateLimiter(), ipLimiter: passwordIpLimiter });
  const examService = new ExamService({ exams, attempts, grading, entryPasswords: entryPasswordService, results, webStudentAccounts: config.webStudentAccounts });
  const sebQuitUrlOf = (examId: number, origin: string): string => sebConfigService.quitUrl(examId, origin);
  const submissionService = new SubmissionService({ examService, results, attempts, grading, sebQuitUrl: sebQuitUrlOf });
  const sebConfigService = new SebConfigService({ config, exams });
  const proctorService = new ProctorService({
    config, exams, events, attempts, limiter: new RateLimiter(), ipLimiter: passwordIpLimiter
  });
  const proctorCodeService = new ProctorCodeService({ config, exams });
  const authService = new AuthService({ config, limiter: new RateLimiter() });
  const adminDataService = new AdminDataService({ db });
  // Anh bai tu luan: bang essay_photos + file o Supabase Storage (bucket rieng tu essay-photos, tao boi migration 0014)
  const essayPhotoService = new EssayPhotoService({ photos: new EssayPhotoRepository(db), storage: new SupabaseStorage(config, "essay-photos", fetchImpl) });

  // Tai khoan hoc sinh (migration 0015): sai mat khau 5 lan / tai khoan khoa 5 phut + gioi han chung theo may
  const studentAccountService = new StudentAccountService({ accounts: new StudentAccountRepository(db), limiter: new RateLimiter(), ipLimiter: passwordIpLimiter });

  const router = new Router();
  const appDownloadService = new AppDownloadService({ repo: process.env.APP_RELEASE_REPO || undefined });
  const versionService = new VersionService({ db, latestApkVersion: () => appDownloadService.latestVersion() });
  new StudentController({ examService, submissionService, proctorService, sebConfigService, appDownloadService, versionService, essayPhotoService, authService, studentAccountService }).register(router);
  new AdminController({ authService, adminDataService, proctorCodeService, sebConfigService, entryPasswordService, essayPhotoService, studentAccountService }).register(router);
  return router;
}

export const handle = createApi().handle;
