import "server-only";

import postgres from "postgres";
import type { RoleId } from "@/lib/roles";
import type { StudentRecord } from "@/modules/students/domain/types";

function createLocalConnection() {
  const connectionString = process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error("The local database is not configured.");
  }

  const url = new URL(connectionString);
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "54322"
  ) {
    throw new Error(
      "Student records can only be read from local Supabase in development."
    );
  }

  return postgres(connectionString, { connect_timeout: 5, max: 1 });
}

function admissionStatus(value: string | null) {
  const key = (value ?? "registered")
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/_/g, " ")
    .replace(/\s*-[\s]*/g, " - ")
    .replace(/\s+/g, " ");
  const compact = key.replace(/\s*-\s*/g, " ");
  const values: Record<string, string> = {
    "admission canceled": "Cancelled",
    "admission cancelled": "Cancelled",
    allotted: "Seat Allotted",
    canceled: "Cancelled",
    cancelled: "Cancelled",
    confirmed: "Fee Paid - Confirmed",
    "docs verified": "Documents Verified",
    "document verified": "Documents Verified",
    "documents verification": "Documents Verified",
    "documents verified": "Documents Verified",
    "fee paid": "Fee Paid - Confirmed",
    "fee paid - confirmed": "Fee Paid - Confirmed",
    "fee paid confirmed": "Fee Paid - Confirmed",
    paid: "Fee Paid - Confirmed",
    registered: "Registered",
    "seat allotment": "Seat Allotted",
    "seat allotted": "Seat Allotted",
    verified: "Documents Verified",
  };
  return values[key] ?? values[compact] ?? "Registered";
}

function scholarshipStatus(value: string | null) {
  const key = (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const values: Record<string, string> = {
    "action required": "Rejected / Action Required",
    approved: "Approved by College",
    "approved by college": "Approved by College",
    draft: "Draft Saved",
    "draft saved": "Draft Saved",
    "not applied": "Not Applied",
    pending: "Pending Clerk Verification",
    "pending clerk verification": "Pending Clerk Verification",
    rejected: "Rejected / Action Required",
    "rejected / action required": "Rejected / Action Required",
    submitted: "Submitted to Portal",
    "submitted to portal": "Submitted to Portal",
  };
  return values[key] ?? null;
}

function libraryStatus(value: string | null) {
  const key = (value ?? "").trim().toLowerCase();
  if (["returned", "return", "submitted"].includes(key)) {
    return "Submitted";
  }
  if (key === "overdue") {
    return "Overdue";
  }
  return "Issued";
}

export async function fetchLocalStudentRecords(
  role: RoleId
): Promise<StudentRecord[]> {
  const db = createLocalConnection();
  try {
    if (role === "finance") {
      const rows = await db`
        SELECT f.academic_year, f.balance_due, f.fee_type, f.roll_number,
          f.semester, f.status, s.branch_code, s.current_semester, s.first_name,
          s.last_name, s.phone_number, s.section, b.branch_name, b.dept_code
        FROM public.student_fees f
        LEFT JOIN public.students s ON s.roll_number = f.roll_number
        LEFT JOIN public.branches b ON b.branch_code = s.branch_code
        ORDER BY f.fee_id
      `;
      return rows.map((row) => {
        const rawStatus = String(row.status ?? "")
          .trim()
          .toLowerCase();
        return {
          academic_year: row.academic_year ?? undefined,
          amount_due: row.balance_due ?? 0,
          branch_id: row.branch_code ?? "",
          branch_name: row.branch_name ?? undefined,
          current_semester: row.current_semester ?? undefined,
          dept_id: row.dept_code ?? undefined,
          fee_type: row.fee_type ?? "Tuition",
          first_name: row.first_name ?? "",
          last_name: row.last_name ?? "",
          phone_number: row.phone_number ?? "",
          roll_number: row.roll_number ?? "",
          section: row.section === null ? undefined : String(row.section),
          semester: row.semester ?? row.current_semester ?? "",
          status:
            rawStatus === "paid"
              ? "Paid"
              : rawStatus === "unpaid" || rawStatus === "not paid"
                ? "Unpaid"
                : "Pending",
        };
      });
    }

    if (role === "admissions") {
      const rows = await db`
        SELECT a.allotted_roll_number, a.application_number, a.branch_code,
          a.entrance_rank, a.first_name, a.last_name,
          a.original_docs_submitted, a.phone_number, a.quota_type, a.status,
          b.branch_name, b.dept_code
        FROM public.college_admissions a
        LEFT JOIN public.branches b ON b.branch_code = a.branch_code
        ORDER BY a.application_number
      `;
      return rows.map((row) => ({
        allotted_roll_number: row.allotted_roll_number ?? null,
        application_number: String(row.application_number ?? ""),
        branch_id: row.branch_code ?? "",
        branch_name: row.branch_name ?? undefined,
        dept_id: row.dept_code ?? undefined,
        entrance_rank: row.entrance_rank ?? "—",
        first_name: row.first_name ?? "",
        last_name: row.last_name ?? "",
        original_docs_submitted: row.original_docs_submitted ?? false,
        phone_number: row.phone_number ?? "",
        quota_type: row.quota_type ?? "General",
        status: admissionStatus(row.status),
      }));
    }

    if (role === "scholarship") {
      const rows = await db`
        SELECT s.attendance_percentage, s.branch_code, s.current_semester,
          s.first_name, s.last_name, s.phone_number, s.roll_number, s.section,
          b.branch_name, b.dept_code, a.academic_year, a.application_type,
          a.missing_documents, a.status AS application_status
        FROM public.students s
        LEFT JOIN public.branches b ON b.branch_code = s.branch_code
        LEFT JOIN LATERAL (
          SELECT academic_year, application_type, missing_documents, status
          FROM public.scholarship_applications
          WHERE roll_number = s.roll_number
          ORDER BY academic_year DESC NULLS LAST, application_id DESC
          LIMIT 1
        ) a ON true
        ORDER BY s.roll_number
      `;
      return rows.map((row) => ({
        academic_year: row.academic_year ?? undefined,
        application_type: row.application_type ?? undefined,
        attendance_percentage:
          row.attendance_percentage === null
            ? undefined
            : Number(row.attendance_percentage),
        branch_id: row.branch_code ?? "",
        branch_name: row.branch_name ?? undefined,
        current_semester: row.current_semester ?? undefined,
        dept_id: row.dept_code ?? undefined,
        first_name: row.first_name ?? "",
        last_name: row.last_name ?? "",
        missing_documents: row.missing_documents ?? null,
        phone_number: row.phone_number ?? "",
        roll_number: row.roll_number ?? "",
        section: row.section === null ? undefined : String(row.section),
        semester: row.current_semester ?? "",
        status: row.application_status
          ? (scholarshipStatus(row.application_status) ??
            "Pending Clerk Verification")
          : "Not Applied",
      }));
    }

    if (role === "library") {
      const rows = await db`
        SELECT l.book_title, l.due_date::text AS due_date,
          l.issue_date::text AS issue_date, l.roll_number, l.status,
          l.transaction_id, s.branch_code, s.current_semester, s.first_name,
          s.last_name, s.phone_number, s.section, b.branch_name, b.dept_code
        FROM public.library_transactions l
        LEFT JOIN public.students s ON s.roll_number = l.roll_number
        LEFT JOIN public.branches b ON b.branch_code = s.branch_code
        ORDER BY l.transaction_id
      `;
      return rows.map((row) => ({
        book_title: row.book_title ?? "—",
        branch_id: row.branch_code ?? "",
        branch_name: row.branch_name ?? undefined,
        current_semester: row.current_semester ?? undefined,
        dept_id: row.dept_code ?? undefined,
        due_date: row.due_date ?? "",
        first_name: row.first_name ?? "",
        issue_date: row.issue_date ?? "",
        last_name: row.last_name ?? "",
        phone_number: row.phone_number ?? "",
        roll_number: row.roll_number ?? "",
        section: row.section === null ? undefined : String(row.section),
        semester: row.current_semester ?? "",
        status: libraryStatus(row.status),
        transaction_id: row.transaction_id,
      }));
    }

    if (role === "class_teacher") {
      const rows = await db`
        SELECT a.attendance_date::text AS attendance_date,
          a.attendance_id, a.attendance_percentage, a.is_present, a.roll_number,
          s.branch_code, s.current_semester, s.first_name, s.last_name,
          s.phone_number, s.section, b.branch_name, b.dept_code
        FROM public.attendance a
        JOIN public.students s ON s.roll_number = a.roll_number
        LEFT JOIN public.branches b ON b.branch_code = s.branch_code
        ORDER BY a.attendance_date DESC, a.attendance_id
      `;
      return rows.map((row) => {
        const isPresent = Boolean(row.is_present);
        return {
          attendance_date: row.attendance_date ?? "",
          attendance_id: row.attendance_id,
          attendance_percentage: row.attendance_percentage ?? undefined,
          branch_id: row.branch_code ?? "",
          branch_name: row.branch_name ?? undefined,
          current_semester: row.current_semester ?? undefined,
          dept_id: row.dept_code ?? undefined,
          first_name: row.first_name ?? "",
          is_present: isPresent,
          last_name: row.last_name ?? "",
          phone_number: row.phone_number ?? "",
          roll_number: row.roll_number ?? "",
          section: row.section === null ? undefined : String(row.section),
          semester: row.current_semester ?? "",
          status: isPresent ? "Present" : "Absent",
        };
      });
    }

    const rows = await db`
      SELECT s.attendance_percentage, s.branch_code, s.current_semester,
        s.first_name, s.last_name, s.phone_number, s.roll_number, s.section,
        b.branch_name, b.dept_code
      FROM public.students s
      LEFT JOIN public.branches b ON b.branch_code = s.branch_code
      ORDER BY s.roll_number
    `;
    return rows.map((row) => ({
      attendance_percentage:
        row.attendance_percentage === null
          ? undefined
          : Number(row.attendance_percentage),
      branch_id: row.branch_code ?? "",
      branch_name: row.branch_name ?? undefined,
      current_semester: row.current_semester ?? undefined,
      dept_id: row.dept_code ?? undefined,
      first_name: row.first_name ?? "",
      last_name: row.last_name ?? "",
      phone_number: row.phone_number ?? "",
      roll_number: row.roll_number ?? "",
      section: row.section === null ? undefined : String(row.section),
      semester: row.current_semester ?? "",
    }));
  } finally {
    await db.end();
  }
}
