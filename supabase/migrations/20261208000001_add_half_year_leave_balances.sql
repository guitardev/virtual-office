-- แยกยอดยกมาของลาป่วยและลากิจตามรอบประเมิน 6 เดือน
-- รอบที่ 1: 1 ต.ค.–31 มี.ค. (H1), รอบที่ 2: 1 เม.ย.–30 ก.ย. (H2)
-- เพื่อใช้คำนวณเกณฑ์ 23 วันทำการ (กิจ+ป่วย) ได้อย่างแม่นยำเมื่อเริ่มใช้งานกลางปีงบประมาณ

ALTER TABLE public.leave_balances
  ADD COLUMN IF NOT EXISTS sick_days_carried_h1 numeric(5,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sick_days_carried_h2 numeric(5,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS personal_days_carried_h1 numeric(5,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS personal_days_carried_h2 numeric(5,1) NOT NULL DEFAULT 0;
