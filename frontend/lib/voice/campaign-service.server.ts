import "server-only";

import type { CampaignPreviewData, CampaignStudent } from "@/lib/campaign";
import { getMockCampaign } from "@/lib/campaign";
import { type RoleId, UNIVERSITY_ROLES } from "@/lib/roles";
import { fetchLocalStudentRecords } from "@/lib/student-records/local-queries.server";
import { fetchStudentRecordsByRole } from "@/lib/student-records/supabase-queries";
import {
  isLocalSupabaseDevelopment,
  isSupabaseConfigured,
  isSupabaseRlsResolved,
} from "@/lib/supabase";
import { getDemoRecordsByRole } from "@/modules/students/data/demo-records";
import type {
  AdmissionsRecord,
  ClassTeacherStudentRecord,
  FinanceStudentRecord,
  LibraryStudentRecord,
  ScholarshipStudentRecord,
  StudentRecord,
} from "@/modules/students/domain/types";
import { getVoiceRuntimeConfig } from "./config.server";
import type { CreateCampaignRequest, SelectedRecipient } from "./contracts";
import { digestValue } from "./crypto.server";

export type ResolvedCampaignRecipient = {
  preview: CampaignStudent;
  record: unknown;
};

export type CampaignApprovalSnapshot = {
  agent: {
    id: string;
    language: "en" | "hi" | "te";
    versionId: string;
  } | null;
  createdBy: string;
  preview: CampaignPreviewData;
  source: "student-records" | "template";
};

export class CampaignDraftError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function text(value: unknown, fallback = "") {
  return value === null || value === undefined ? fallback : String(value);
}

function getRoleName(roleId: RoleId) {
  return UNIVERSITY_ROLES.find((role) => role.id === roleId)?.name ?? roleId;
}

function getRecordIdentity(roleId: RoleId, record: StudentRecord): string {
  if (roleId === "admissions") {
    return text((record as AdmissionsRecord).application_number).trim();
  }
  return text((record as { roll_number?: string }).roll_number).trim();
}

function getRecordStorageIdentity(roleId: RoleId, record: StudentRecord) {
  return roleId === "library"
    ? text((record as LibraryStudentRecord).transaction_id).trim()
    : getRecordIdentity(roleId, record);
}

function getAcademicProgram(roleId: RoleId, record: StudentRecord) {
  const branch = text(
    (record as { branch_name?: string; branch_id?: string }).branch_name ??
      (record as { branch_id?: string }).branch_id,
    "—"
  );
  if (roleId === "admissions" || roleId === "library") {
    return branch;
  }

  const academicRecord = record as {
    current_semester?: number | string;
    section?: string | number;
    semester?: number | string;
  };
  const semester = academicRecord.semester ?? academicRecord.current_semester;
  const semesterLabel = semester ? `Sem ${semester}` : "";
  const sectionLabel = academicRecord.section
    ? `Sec ${academicRecord.section}`
    : "";
  const parts = [branch, semesterLabel, sectionLabel].filter(Boolean);
  return roleId === "scholarship"
    ? [branch, semesterLabel].filter(Boolean).join(" | ")
    : parts.join(" | ");
}

function toCampaignStudent(
  roleId: RoleId,
  record: StudentRecord,
  index: number
): CampaignStudent {
  const idNumber = getRecordIdentity(roleId, record);
  const student: CampaignStudent = {
    id: `${roleId}-${idNumber || index + 1}`,
    idNumber: idNumber || `row-${index + 1}`,
    name: `${text((record as { first_name?: string }).first_name)} ${text(
      (record as { last_name?: string }).last_name
    )}`.trim(),
    phone: text((record as { phone_number?: string }).phone_number, "—"),
    program: getAcademicProgram(roleId, record),
  };

  if (roleId === "finance") {
    const row = record as FinanceStudentRecord;
    const amount = Number(row.amount_due);
    student.balance = Number.isFinite(amount)
      ? new Intl.NumberFormat("en-IN", {
          currency: "INR",
          maximumFractionDigits: 0,
          style: "currency",
        }).format(amount)
      : text(row.amount_due);
    student.deadline = row.academic_year;
  } else if (roleId === "admissions") {
    const row = record as AdmissionsRecord;
    student.admissionStatus = text(row.status);
  } else if (roleId === "scholarship") {
    const row = record as ScholarshipStudentRecord;
    student.missingDocs = Array.isArray(row.missing_documents)
      ? row.missing_documents.join(", ")
      : text(row.missing_documents, "None");
  } else if (roleId === "library") {
    const row = record as LibraryStudentRecord;
    student.overdueItem = text(row.book_title);
    student.deadline = text(row.due_date);
  } else {
    const row = record as ClassTeacherStudentRecord;
    student.attendancePercentage = text(row.attendance_percentage, "Unknown");
  }

  return student;
}

function resolveRecords(roleId: RoleId) {
  const useLocalDatabase = isLocalSupabaseDevelopment();
  const useDemo =
    !isSupabaseConfigured() ||
    ((roleId === "scholarship" ||
      roleId === "admissions" ||
      roleId === "library") &&
      !isSupabaseRlsResolved() &&
      !useLocalDatabase);

  if (useDemo) {
    return Promise.resolve(getDemoRecordsByRole(roleId));
  }

  if (useLocalDatabase) {
    return fetchLocalStudentRecords(roleId);
  }

  return fetchStudentRecordsByRole(roleId).then((result) => {
    if (result.error || !result.data) {
      throw new CampaignDraftError(
        "Student records could not be verified. Reload Student Records and try again.",
        503
      );
    }
    return result.data;
  });
}

function normalizedPhone(value: string) {
  return value.replace(/[\s().-]/g, "");
}

function normalizedNumeric(value: string | number | undefined) {
  if (value === undefined) {
    return null;
  }
  const numeric = Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : null;
}

function hasMatchingDetails(
  roleId: RoleId,
  target: SelectedRecipient,
  record: StudentRecord
) {
  const authoritativePreview = toCampaignStudent(roleId, record, 0);
  if (
    target.balance !== undefined &&
    normalizedNumeric(target.balance) !==
      normalizedNumeric(authoritativePreview.balance)
  ) {
    return false;
  }
  if (
    target.admissionStatus !== undefined &&
    target.admissionStatus !== authoritativePreview.admissionStatus
  ) {
    return false;
  }
  if (
    target.missingDocs !== undefined &&
    target.missingDocs !== authoritativePreview.missingDocs
  ) {
    return false;
  }
  if (
    target.overdueItem !== undefined &&
    target.overdueItem !== authoritativePreview.overdueItem
  ) {
    return false;
  }
  if (
    target.attendancePercentage !== undefined &&
    normalizedNumeric(target.attendancePercentage) !==
      normalizedNumeric(authoritativePreview.attendancePercentage)
  ) {
    return false;
  }
  if (
    target.program !== undefined &&
    target.program !== authoritativePreview.program
  ) {
    return false;
  }
  return true;
}

function resolveSelectedRecords(
  roleId: RoleId,
  selected: SelectedRecipient[],
  records: StudentRecord[]
) {
  const resolved: ResolvedCampaignRecipient[] = [];
  const usedPhones = new Set<string>();
  const roleDataset = records as StudentRecord[];

  for (const target of selected) {
    const candidates = roleDataset
      .filter((record) => {
        const key = getRecordIdentity(roleId, record);
        const name =
          `${text((record as { first_name?: string }).first_name)} ${text(
            (record as { last_name?: string }).last_name
          )}`.trim();
        const phone = text((record as { phone_number?: string }).phone_number);
        return (
          key === target.idNumber &&
          name === target.name &&
          normalizedPhone(phone) === normalizedPhone(target.phone)
        );
      })
      .filter((record) => hasMatchingDetails(roleId, target, record));

    if (candidates.length !== 1) {
      throw new CampaignDraftError(
        "A selected recipient is no longer uniquely verifiable. Reload Student Records and select the recipient again.",
        409
      );
    }

    const phone = normalizedPhone(
      text((candidates[0] as { phone_number?: string }).phone_number)
    );
    if (usedPhones.has(phone)) {
      throw new CampaignDraftError(
        "The selected rows contain the same recipient more than once. Keep one row per phone number.",
        409
      );
    }
    usedPhones.add(phone);
    resolved.push({
      preview: toCampaignStudent(roleId, candidates[0], resolved.length),
      record: candidates[0],
    });
  }

  return resolved;
}

function campaignFromRecords(
  roleId: RoleId,
  audienceDescription: string | undefined,
  targets: ResolvedCampaignRecipient[]
): CampaignPreviewData {
  const roleName = getRoleName(roleId);
  const typeKey: CampaignPreviewData["typeKey"] =
    roleId === "finance"
      ? "tuition"
      : roleId === "class_teacher"
        ? "class_teacher"
        : roleId;
  const extraColumnHeader =
    roleId === "finance"
      ? "Outstanding Balance"
      : roleId === "admissions"
        ? "Admission Status"
        : roleId === "scholarship"
          ? "Missing Document"
          : roleId === "library"
            ? "Overdue Item"
            : "Attendance %";
  const count = targets.length;
  const criteria =
    audienceDescription?.trim() ||
    `Explicitly selected ${count} server-verified ${roleName} record${count === 1 ? "" : "s"}`;

  return {
    callRecommended: true,
    createdAt: new Date().toISOString(),
    dataOverview: `Server-verified ${count} selected recipient${count === 1 ? "" : "s"} from Student Records.`,
    dataSources: ["student_records"],
    department: roleName,
    extraColumnHeader,
    id: "pending-campaign-id",
    recommendationReason:
      "Recipients were resolved against the current server-side Student Records dataset.",
    roleId,
    selectionCriteria: criteria,
    status: "pending_review",
    students: targets.map((target) => target.preview),
    summary: `Prepared a review draft for ${count} selected ${roleName} recipient${count === 1 ? "" : "s"}. No call is placed by draft creation.`,
    targetCount: count,
    title: `${roleName} Outreach — Draft Preview`,
    typeKey,
  };
}

function makeSnapshot(
  preview: CampaignPreviewData,
  source: CampaignApprovalSnapshot["source"],
  createdBy: string
): CampaignApprovalSnapshot {
  const config = getVoiceRuntimeConfig();
  const canUseBolna =
    config.provider === "bolna" &&
    config.externalCallsEnabled &&
    config.bolnaReady;

  return {
    agent: canUseBolna
      ? {
          id: config.bolnaAgentId as string,
          language: config.bolnaLanguage,
          versionId: config.bolnaAgentVersionId as string,
        }
      : null,
    createdBy,
    preview,
    source,
  };
}

export async function prepareCampaignDraft(
  input: CreateCampaignRequest,
  userId: string
) {
  if (input.kind === "template") {
    const preview = getMockCampaign(input.templateKey);
    const { roleId } = preview;
    const targets = preview.students.map((student) => ({
      preview: student,
    }));
    const recipients = targets.map((target) => ({
      identityDigest: digestValue({
        key: target.preview.idNumber,
        phone: normalizedPhone(target.preview.phone),
      }),
      value: target.preview,
    }));
    return {
      preview,
      provider: getVoiceRuntimeConfig().provider,
      recipients,
      roleId,
      snapshot: makeSnapshot(preview, "template", userId),
    };
  }

  const records = await resolveRecords(input.roleId);
  const targets = resolveSelectedRecords(
    input.roleId,
    input.recipients,
    records
  );
  const preview = campaignFromRecords(
    input.roleId,
    input.audienceDescription,
    targets
  );
  const recipients = targets.map((target) => ({
    identityDigest: digestValue({
      key: getRecordStorageIdentity(
        input.roleId,
        target.record as StudentRecord
      ),
      phone: normalizedPhone(target.preview.phone),
    }),
    value: target.preview,
  }));

  return {
    preview,
    provider: getVoiceRuntimeConfig().provider,
    recipients,
    roleId: input.roleId,
    snapshot: makeSnapshot(preview, "student-records", userId),
  };
}
