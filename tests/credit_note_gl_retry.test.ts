import test from "node:test";
import assert from "node:assert/strict";
import {
  canRetryDebitNoteGl,
  executeSingleDebitNoteGlRetry,
  getDebitNoteGlStatusBadge,
  type DebitNoteWithGlStatus,
} from "../lib/utils/debitNoteGlRecovery.ts";

const failedCreditNote: DebitNoteWithGlStatus = {
  id: "cn_1",
  noteNumber: "CN-2026-00001",
  status: "ISSUED",
  glPosting: {
    eventId: "evt_cn_failed_1",
    status: "FAILED",
    errorMessage: "MISSING_SALES_ACCOUNT_MAPPING",
    retryCount: 1,
    journalEntryId: null,
    journalNumber: null,
  },
};

test("credit note displays Pending, Failed, and Posted GL statuses", () => {
  assert.deepEqual(getDebitNoteGlStatusBadge(failedCreditNote), {
    key: "FAILED",
    label: "Failed",
    journalNumber: null,
    errorMessage: "MISSING_SALES_ACCOUNT_MAPPING",
  });
  assert.deepEqual(
    getDebitNoteGlStatusBadge({ ...failedCreditNote, glPosting: { eventId: "e2", status: "PENDING" } }),
    { key: "PENDING", label: "Pending", journalNumber: null, errorMessage: null }
  );
  assert.deepEqual(
    getDebitNoteGlStatusBadge({
      ...failedCreditNote,
      glPosting: { eventId: "e3", status: "PROCESSED", journalEntryId: "jv_9", journalNumber: "JV-2026-00009" },
    }),
    { key: "POSTED", label: "Posted", journalNumber: "JV-2026-00009", errorMessage: null }
  );
});

test("credit note retry enforces permission, locks while running, and surfaces failure", async () => {
  assert.equal(canRetryDebitNoteGl(failedCreditNote, false, false), false);
  assert.equal(canRetryDebitNoteGl(failedCreditNote, true, true), false);
  assert.equal(canRetryDebitNoteGl(failedCreditNote, true, false), true);

  const locked = await executeSingleDebitNoteGlRetry({
    note: failedCreditNote,
    hasPermission: true,
    retryingEventId: "evt_cn_failed_1",
    retryFn: async () => ({ success: true }),
  });
  assert.deepEqual(locked, { skipped: true, reason: "RETRY_IN_PROGRESS" });

  const failed = await executeSingleDebitNoteGlRetry({
    note: failedCreditNote,
    hasPermission: true,
    retryingEventId: null,
    retryFn: async () => {
      const err: any = new Error("Request failed");
      err.response = { data: { message: "GL mapping 'outputCgstAccountId' is required." } };
      throw err;
    },
  });
  assert.equal(failed.skipped, false);
  if (!failed.skipped && !failed.ok) {
    assert.equal(failed.errorMessage, "GL mapping 'outputCgstAccountId' is required.");
  } else {
    assert.fail("Expected failed retry");
  }
});

test("credit note already-processed and success outcomes use generic wording without saying Debit note", async () => {
  const alreadyRes = await executeSingleDebitNoteGlRetry({
    note: failedCreditNote,
    hasPermission: true,
    retryingEventId: null,
    retryFn: async (eventId) => ({
      success: true,
      data: {
        eventId,
        status: "PROCESSED",
        journalEntryId: "jv_cn_existing",
        journalNumber: "JV-2026-00009",
        alreadyProcessed: true,
      },
    }),
  });
  assert.equal(alreadyRes.skipped, false);
  if (!alreadyRes.skipped && alreadyRes.ok) {
    assert.equal(alreadyRes.outcome.level, "info");
    assert.equal(alreadyRes.outcome.message, "This document is already posted to GL (JV-2026-00009).");
    assert.doesNotMatch(alreadyRes.outcome.message, /debit note/i);
  } else {
    assert.fail("Expected already-processed outcome");
  }

  const okRes = await executeSingleDebitNoteGlRetry({
    note: failedCreditNote,
    hasPermission: true,
    retryingEventId: null,
    retryFn: async (eventId) => ({
      success: true,
      data: {
        eventId,
        status: "PROCESSED",
        journalEntryId: "jv_cn_new",
        journalNumber: "JV-2026-00010",
        alreadyProcessed: false,
      },
    }),
  });
  assert.equal(okRes.skipped, false);
  if (!okRes.skipped && okRes.ok) {
    assert.equal(okRes.outcome.level, "success");
    assert.equal(okRes.outcome.message, "GL posting succeeded (JV-2026-00010).");
  } else {
    assert.fail("Expected success outcome");
  }
});
