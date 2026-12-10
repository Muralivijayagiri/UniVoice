-- Match the live source schema: these columns are varchar, not custom enums.
ALTER TABLE public.college_admissions
  ALTER COLUMN quota_type TYPE varchar USING quota_type::text,
  ALTER COLUMN status TYPE varchar USING status::text;
