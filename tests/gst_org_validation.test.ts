import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidGstin,
  resolveGstStateCode,
  validateGstinStateConsistency,
} from "../lib/utils/gstValidation.ts";

// Synthetic format-only test GSTINs (not real company registrations)
const SAMPLE_MH_GSTIN = "27ABCDE1234F1Z5";
const SAMPLE_INVALID_STATE_GSTIN = "99ABCDE1234F1Z5";

test("isValidGstin validates both format and GST state code", () => {
  assert.equal(isValidGstin(SAMPLE_MH_GSTIN), true);
  assert.equal(isValidGstin(SAMPLE_INVALID_STATE_GSTIN), false);
  assert.equal(isValidGstin("INVALID"), false);
  assert.equal(isValidGstin(""), false);
});

test("resolveGstStateCode resolves codes and state names without guessing", () => {
  assert.equal(resolveGstStateCode("27"), "27");
  assert.equal(resolveGstStateCode("Maharashtra"), "27");
  assert.equal(resolveGstStateCode("karnataka"), "29");
  assert.equal(resolveGstStateCode("UnknownState"), null);
  assert.equal(resolveGstStateCode(""), null);
});

test("validateGstinStateConsistency rejects invalid codes and GSTIN/state mismatch", () => {
  assert.deepEqual(validateGstinStateConsistency("", ""), { valid: true });
  assert.deepEqual(validateGstinStateConsistency(SAMPLE_MH_GSTIN, "Maharashtra"), { valid: true });
  assert.deepEqual(validateGstinStateConsistency(SAMPLE_MH_GSTIN, "27"), { valid: true });

  const invalidCode = validateGstinStateConsistency(SAMPLE_INVALID_STATE_GSTIN, "Maharashtra");
  assert.equal(invalidCode.valid, false);
  if (!invalidCode.valid) {
    assert.equal(invalidCode.field, "gstNumber");
    assert.match(invalidCode.message, /Invalid GST state code/i);
  }

  const mismatch = validateGstinStateConsistency(SAMPLE_MH_GSTIN, "Karnataka");
  assert.equal(mismatch.valid, false);
  if (!mismatch.valid) {
    assert.equal(mismatch.field, "state");
    assert.match(mismatch.message, /does not match registered state/i);
  }
});
