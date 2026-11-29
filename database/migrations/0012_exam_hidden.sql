-- An / hien de voi hoc sinh (admin bat / tat trong menu thao tac cua de, MAC DINH HIEN).
--   false: hien binh thuong
--   true:  hoc sinh khong thay de trong danh sach, khong bat dau luot moi duoc;
--          ai dang lam do (co ve luot hop le) van lam tiep va nop duoc. Ket qua da nop van giu nguyen.
alter table exams add column if not exists is_hidden boolean not null default false;
