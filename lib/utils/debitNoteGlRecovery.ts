export type DebitNoteGlPostingStatus = "PENDING" | "PROCESSED" | "FAILED";

export interface DebitNoteGlPostingInfo {
  eventId: string;
  status: DebitNoteGlPostingStatus | string;
  errorMessage?: string | null;
  retryCount?: number;
  journalEntryId?: string | null;
  journalNumber?: string | null;
  journalStatus?: string | null;
  processedAt?: string | null;
}

export interface DebitNoteWithGlStatus {
  id: string;
  noteNumber: string;
  status: string;
  glPosting?: DebitNoteGlPostingInfo | null;
}

export interface GlEventRetryResponse {
  eventId: string;
  status: string;
  journalEntryId: string | null;
  journalNumber: string | null;
  alreadyProcessed: boolean;
}

export interface DebitNoteGlStatusBadge {
  key: "PENDING" | "POSTED" | "FAILED";
  label: "Pending" | "Posted" | "Failed";
  journalNumber: string | null;
  errorMessage: string | null;
}

/** One wording for every background event. "Completed" appears only once the server says the work is done. */
export function getEventStatusLabel(status: string | null | undefined, retrying = false): string {
  if (retrying) return "Retrying";
  switch (status?.toUpperCase()) {
    case "PROCESSED":
      return "Completed";
    case "PROCESSING":
      return "Processing";
    case "FAILED":
      return "Failed";
    case "DEAD_LETTER":
      return "Failed, needs attention";
    case "IGNORED":
      return "Ignored";
    default:
      return "Pending";
  }
}

export function getDebitNoteGlStatusBadge(
  note: DebitNoteWithGlStatus
): DebitNoteGlStatusBadge | null {
  if (note.status !== "ISSUED") {
    return null;
  }
  const glStatus = note.glPosting?.status?.toUpperCase();
  if (glStatus === "PROCESSED") {
    return {
      key: "POSTED",
      label: "Posted",
      journalNumber: note.glPosting?.journalNumber ?? null,
      errorMessage: null,
    };
  }
  if (glStatus === "FAILED") {
    return {
      key: "FAILED",
      label: "Failed",
      journalNumber: null,
      errorMessage: note.glPosting?.errorMessage ?? null,
    };
  }
  return {
    key: "PENDING",
    label: "Pending",
    journalNumber: null,
    errorMessage: null,
  };
}

export function canRetryDebitNoteGl(
  note: DebitNoteWithGlStatus,
  hasPermission: boolean,
  isRetrying: boolean
): boolean {
  if (!hasPermission || isRetrying) return false;
  if (note.status !== "ISSUED") return false;
  if (note.glPosting?.status?.toUpperCase() !== "FAILED") return false;
  return Boolean(note.glPosting?.eventId && note.glPosting.eventId.trim().length > 0);
}

export function formatGlRetryOutcome(result: GlEventRetryResponse): {
  level: "success" | "info" | "warning";
  message: string;
} {
  const ref = result.journalNumber || result.journalEntryId || null;
  if (result.alreadyProcessed) {
    return {
      level: "info",
      message: ref
        ? `This document is already posted to GL (${ref}).`
        : "This document is already posted to GL.",
    };
  }
  if (result.status === "PROCESSED") {
    return {
      level: "success",
      message: ref
        ? `GL posting succeeded (${ref}).`
        : "GL posting succeeded.",
    };
  }
  return {
    level: "warning",
    message: `GL posting status: ${result.status || "UNKNOWN"}.`,
  };
}

export function extractGlRetryError(err: unknown): string {
  const e = err as { response?: { data?: { message?: string } }; message?: string } | null;
  return e?.response?.data?.message || e?.message || "Failed to retry GL posting.";
}

export async function executeSingleDebitNoteGlRetry(params: {
  note: DebitNoteWithGlStatus;
  hasPermission: boolean;
  retryingEventId: string | null;
  retryFn: (eventId: string) => Promise<{ success?: boolean; data?: GlEventRetryResponse }>;
}): Promise<
  | { skipped: true; reason: string }
  | { skipped: false; ok: true; outcome: ReturnType<typeof formatGlRetryOutcome>; data: GlEventRetryResponse }
  | { skipped: false; ok: false; errorMessage: string }
> {
  const { note, hasPermission, retryingEventId, retryFn } = params;
  if (retryingEventId) {
    return { skipped: true, reason: "RETRY_IN_PROGRESS" };
  }
  if (!canRetryDebitNoteGl(note, hasPermission, false)) {
    return { skipped: true, reason: "NOT_ELIGIBLE" };
  }
  const eventId = note.glPosting!.eventId;
  try {
    const res = await retryFn(eventId);
    const data = res?.data;
    if (!data) {
      return { skipped: false, ok: false, errorMessage: "Unexpected empty response from retry endpoint." };
    }
    return {
      skipped: false,
      ok: true,
      outcome: formatGlRetryOutcome(data),
      data,
    };
  } catch (err) {
    return {
      skipped: false,
      ok: false,
      errorMessage: extractGlRetryError(err),
    };
  }
}
