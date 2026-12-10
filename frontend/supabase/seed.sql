-- Synthetic local-only records. No real student data is included.

INSERT INTO public.departments (dept_id, dept_name)
VALUES
  ('ENG', 'Engineering'),
  ('SCI', 'Science')
ON CONFLICT (dept_id) DO NOTHING;

INSERT INTO public.branches (branch_id, branch_name, dept_id)
VALUES
  ('CSE', 'Computer Science and Engineering', 'ENG'),
  ('ECE', 'Electronics and Communication Engineering', 'ENG'),
  ('PHY', 'Physics', 'SCI')
ON CONFLICT (branch_id) DO NOTHING;

INSERT INTO public.students (
  roll_number,
  first_name,
  last_name,
  phone_number,
  branch_id,
  current_semester,
  section,
  attendance_percentage
)
VALUES
  ('DEV-CSE-001', 'Sam', 'Example', '+15555550101', 'CSE', 3, 1, 92.5),
  ('DEV-ECE-001', 'Alex', 'Sample', '+15555550102', 'ECE', 5, 2, 88.0),
  ('DEV-PHY-001', 'Casey', 'Demo', '+15555550103', 'PHY', 2, 1, 76.0)
ON CONFLICT (roll_number) DO NOTHING;

INSERT INTO public.student_fees (
  fee_id,
  roll_number,
  academic_year,
  semester,
  fee_type,
  amount_due,
  status
)
VALUES
  (900001, 'DEV-CSE-001', '2026-2027', 3, 'Tuition', 25000, 'Pending'),
  (900002, 'DEV-ECE-001', '2026-2027', 5, 'Tuition', 0, 'Paid')
ON CONFLICT (fee_id) DO NOTHING;

INSERT INTO public.library_transactions (
  transaction_id,
  roll_number,
  book_title,
  issue_date,
  due_date,
  status
)
VALUES
  (900101, 'DEV-CSE-001', 'Sample Algorithms Book', '2026-10-01', '2026-10-21', 'Overdue'),
  (900102, 'DEV-ECE-001', 'Sample Circuits Book', '2026-11-20', '2026-12-20', 'Issued')
ON CONFLICT (transaction_id) DO NOTHING;

INSERT INTO public.scholarship_applications (
  application_id,
  roll_number,
  academic_year,
  application_type,
  status,
  missing_documents
)
VALUES
  (900201, 'DEV-CSE-001', '2026-2027', 'Merit', 'Pending Clerk Verification', 'Income certificate'),
  (900202, 'DEV-ECE-001', '2026-2027', 'Need-based', 'Approved by College', NULL)
ON CONFLICT (application_id) DO NOTHING;

INSERT INTO public.college_admissions (
  application_number,
  first_name,
  last_name,
  phone_number,
  email,
  branch_id,
  entrance_rank,
  quota_type,
  status,
  original_docs_submitted,
  created_at
)
VALUES
  (900301, 'Jordan', 'Demo', '+15555550104', 'admissions-demo@example.invalid', 'CSE', 1200,
   'Convener (EAMCET)', 'Documents Verified', true, '2026-07-15 10:00:00'),
  (900302, 'Riley', 'Sample', '+15555550105', 'admissions-sample@example.invalid', 'ECE', 2400,
   'Lateral Entry (ECET)', 'Registered', false, '2026-07-16 10:00:00')
ON CONFLICT (application_number) DO NOTHING;

INSERT INTO public.call_logs (
  call_id,
  roll_number,
  call_timestamp,
  call_status,
  ai_summary,
  recording_url
)
VALUES
  (900501, 'DEV-CSE-001', '2026-12-01 10:00:00', 'completed',
   'Synthetic local demo call; no real call was placed.', NULL)
ON CONFLICT (call_id) DO NOTHING;

INSERT INTO public.attendance (
  attendance_id,
  roll_number,
  attendance_date,
  attendance_percentage,
  is_present
)
VALUES
  (900401, 'DEV-CSE-001', '2026-12-01', 92.5, true),
  (900402, 'DEV-ECE-001', '2026-12-01', 88.0, false)
ON CONFLICT (attendance_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.student_fees', 'fee_id'), GREATEST((SELECT max(fee_id) FROM public.student_fees), 1));
SELECT setval(pg_get_serial_sequence('public.library_transactions', 'transaction_id'), GREATEST((SELECT max(transaction_id) FROM public.library_transactions), 1));
SELECT setval(pg_get_serial_sequence('public.scholarship_applications', 'application_id'), GREATEST((SELECT max(application_id) FROM public.scholarship_applications), 1));
SELECT setval(pg_get_serial_sequence('public.college_admissions', 'application_number'), GREATEST((SELECT max(application_number) FROM public.college_admissions), 1));
SELECT setval(pg_get_serial_sequence('public.call_logs', 'call_id'), GREATEST((SELECT max(call_id) FROM public.call_logs), 1));
SELECT setval(pg_get_serial_sequence('public.attendance', 'attendance_id'), GREATEST((SELECT max(attendance_id) FROM public.attendance), 1));
