import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canRetryDebitNoteGl,
  executeSingleDebitNoteGlRetry,
  formatGlRetryOutcome,
  getDebitNoteGlStatusBadge,
  type DebitNoteWithGlStatus,
} from "../lib/utils/debitNoteGlRecovery.ts";

const failedIssuedNote: DebitNoteWithGlStatus = {
  id: "dn_1",
  noteNumber: "DN-2026-00001",
  status: "ISSUED",
  glPosting: {
    eventId: "evt_dn_failed_1",
    status: "FAILED",
    errorMessage: "No accounting period covers date 2026-12-30.",
    retryCount: 1,
    journalEntryId: null,
    journalNumber: null,
  },
};

test("status badge maps ISSUED debit notes to Posted, Pending, or Failed and hides for DRAFT/CANCELLED", () => {
  assert.equal(getDebitNoteGlStatusBadge({ id: "d1", noteNumber: "DN-1", status: "DRAFT" }), null);
  assert.equal(getDebitNoteGlStatusBadge({ id: "d2", noteNumber: "DN-2", status: "CANCELLED" }), null);

  assert.deepEqual(getDebitNoteGlStatusBadge(failedIssuedNote), {
    key: "FAILED",
    label: "Failed",
    journalNumber: null,
    errorMessage: "No accounting period covers date 2026-12-30.",
  });

  assert.deepEqual(
    getDebitNoteGlStatusBadge({
      id: "d3",
      noteNumber: "DN-3",
      status: "ISSUED",
      glPosting: {
        eventId: "evt_3",
        status: "PROCESSED",
        journalEntryId: "jv_3",
        journalNumber: "JV-2026-00002",
      },
    }),
    {
      key: "POSTED",
      label: "Posted",
      journalNumber: "JV-2026-00002",
      errorMessage: null,
    }
  );

  assert.deepEqual(
    getDebitNoteGlStatusBadge({
      id: "d4",
      noteNumber: "DN-4",
      status: "ISSUED",
      glPosting: { eventId: "evt_4", status: "PENDING" },
    }),
    {
      key: "PENDING",
      label: "Pending",
      journalNumber: null,
      errorMessage: null,
    }
  );

  assert.deepEqual(
    getDebitNoteGlStatusBadge({ id: "d5", noteNumber: "DN-5", status: "ISSUED", glPosting: null }),
    {
      key: "PENDING",
      label: "Pending",
      journalNumber: null,
      errorMessage: null,
    }
  );
});

test("canRetryDebitNoteGl allows retry only for ISSUED + FAILED + eventId + permission + idle", () => {
  assert.equal(canRetryDebitNoteGl(failedIssuedNote, true, false), true);
  assert.equal(canRetryDebitNoteGl(failedIssuedNote, false, false), false);
  assert.equal(canRetryDebitNoteGl(failedIssuedNote, true, true), false);
  assert.equal(
    canRetryDebitNoteGl({ ...failedIssuedNote, status: "DRAFT" }, true, false),
    false
  );
  assert.equal(
    canRetryDebitNoteGl(
      { ...failedIssuedNote, glPosting: { eventId: "evt_1", status: "PROCESSED" } },
      true,
      false
    ),
    false
  );
  assert.equal(
    canRetryDebitNoteGl(
      { ...failedIssuedNote, glPosting: { eventId: "evt_1", status: "PENDING" } },
      true,
      false
    ),
    false
  );
  assert.equal(
    canRetryDebitNoteGl(
      { ...failedIssuedNote, glPosting: { eventId: "", status: "FAILED" } },
      true,
      false
    ),
    false
  );
});

test("successful single-event retry invokes exact eventId and returns journal reference", async () => {
  const calledIds: string[] = [];
  const res = await executeSingleDebitNoteGlRetry({
    note: failedIssuedNote,
    hasPermission: true,
    retryingEventId: null,
    retryFn: async (eventId) => {
      calledIds.push(eventId);
      return {
        success: true,
        data: {
          eventId,
          status: "PROCESSED",
          journalEntryId: "jv_dn_1",
          journalNumber: "JV-2026-00002",
          alreadyProcessed: false,
        },
      };
    },
  });

  assert.deepEqual(calledIds, ["evt_dn_failed_1"]);
  assert.equal(res.skipped, false);
  if (!res.skipped && res.ok) {
    assert.equal(res.outcome.level, "success");
    assert.equal(res.outcome.message, "GL posting succeeded (JV-2026-00002).");
  } else {
    assert.fail("Expected successful retry result");
  }
});

test("failed retry returns exact backend error message", async () => {
  const res = await executeSingleDebitNoteGlRetry({
    note: failedIssuedNote,
    hasPermission: true,
    retryingEventId: null,
    retryFn: async () => {
      const err: any = new Error("Request failed");
      err.response = { data: { message: "GL mapping 'arAccountId' is required." } };
      throw err;
    },
  });

  assert.equal(res.skipped, false);
  if (!res.skipped && !res.ok) {
    assert.equal(res.errorMessage, "GL mapping 'arAccountId' is required.");
  } else {
    assert.fail("Expected failed retry result");
  }
});

test("loading state prevents repeated clicks while retry is in flight", async () => {
  let calls = 0;
  const res = await executeSingleDebitNoteGlRetry({
    note: failedIssuedNote,
    hasPermission: true,
    retryingEventId: "evt_dn_failed_1",
    retryFn: async () => {
      calls += 1;
      return { success: true };
    },
  });

  assert.equal(calls, 0);
  assert.deepEqual(res, { skipped: true, reason: "RETRY_IN_PROGRESS" });
});

test("already-processed response is handled safely with generic wording and journal reference", () => {
  assert.deepEqual(
    formatGlRetryOutcome({
      eventId: "evt_dn_failed_1",
      status: "PROCESSED",
      journalEntryId: "jv_existing_1",
      journalNumber: "JV-2026-00002",
      alreadyProcessed: true,
    }),
    {
      level: "info",
      message: "This document is already posted to GL (JV-2026-00002).",
    }
  );
  assert.deepEqual(
    formatGlRetryOutcome({
      eventId: "evt_dn_failed_2",
      status: "PROCESSED",
      journalEntryId: null,
      journalNumber: null,
      alreadyProcessed: true,
    }),
    {
      level: "info",
      message: "This document is already posted to GL.",
    }
  );
});

test("arOperationsApi uses single-event retry endpoint only and never calls bulk retry-pending", () => {
  const apiSource = fs.readFileSync(
    path.join(process.cwd(), "lib/api/arOperationsApi.ts"),
    "utf8"
  );
  assert.match(
    apiSource,
    /\/finance\/invoices\/gl-events\/\$\{encodeURIComponent\(eventId\)\}\/retry/
  );
  assert.doesNotMatch(apiSource, /retry-pending/);
});
