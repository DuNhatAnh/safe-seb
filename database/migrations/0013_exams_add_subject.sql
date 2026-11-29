-- Mon hoc cua de: hoc sinh xem de theo tab Toan / Vat li / Hoa hoc (loc + phan trang o server).
--   'toan' (mac dinh, moi de cu thanh de Toan) | 'vat_li' | 'hoa_hoc'
-- Danh sach mon dung chung o public/js/question-types.js (EXAM_SUBJECTS) - them mon moi phai sua ca rang buoc nay.
-- Viet lenh co the chay lai an toan (if not exists / if exists).
alter table exams add column if not exists subject text not null default 'toan';

alter table exams drop constraint if exists exams_subject_valid;
alter table exams add constraint exams_subject_valid check (subject in ('toan', 'vat_li', 'hoa_hoc'));

-- Danh sach de cua hoc sinh: loc theo mon + de dang hien, moi nhat truoc
create index if not exists exams_subject_created_at_idx on exams (subject, is_hidden, created_at desc);
