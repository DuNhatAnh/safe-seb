// =====================================================================
// CAU HINH PHAN TRANG + BO LOC DUNG CHUNG (1 noi duy nhat)
// Trang nao can so muc / trang thi lay o day, khong tu dat so rieng.
// Server van gioi han toi da 50 muc / lan (lib/utils/paging.ts) de chong goi lay qua nhieu.
// =====================================================================

const PAGING = Object.freeze({
  studentExams: 3,    // danh sach de cua hoc sinh
  studentHistory: 3,  // lich su lam bai trong modal cua hoc sinh
  adminExams: 10,     // "Cac de thi da tao" (admin)
  adminResults: 20,   // bang Ket qua (admin)
  adminEvents: 10,    // bang Su co phong thi (admin)
  adminStudents: 20,  // trang Hoc sinh (admin)
  actionLogs: 30      // nhat ky thao tac trong cua so Xem chi tiet (admin)
});

// Trang "Ket qua & nhat ky": mo ra mac dinh loc N ngay gan nhat (tinh ca hom nay)
const RESULT_FILTER_DEFAULT_DAYS = 3;
