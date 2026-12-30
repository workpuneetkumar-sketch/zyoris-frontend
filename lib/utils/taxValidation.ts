export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export interface GstSetupFormInput {
  gstin?: string;
  legalName?: string;
  filingFrequency?: string;
}

export type GstSetupValidationResult =
  | {
      valid: true;
      normalized: {
        gstin: string;
        legalName: string;
        filingFrequency: "MONTHLY" | "QUARTERLY";
      };
    }
  | {
      valid: false;
      error: string;
    };

export function validateGstSetupInput(input: GstSetupFormInput): GstSetupValidationResult {
  const gstin = typeof input.gstin === "string" ? input.gstin.trim().toUpperCase() : "";
  if (!gstin) {
    return { valid: false, error: "GSTIN is required to save company GST setup." };
  }
  if (!GSTIN_REGEX.test(gstin)) {
    return {
      valid: false,
      error: `Invalid GSTIN '${gstin}'. Expected a 15-character GSTIN format (e.g. 29ABCDE1234F1Z5).`,
    };
  }

  const legalName = typeof input.legalName === "string" ? input.legalName.trim() : "";
  if (!legalName) {
    return {
      valid: false,
      error: "Registered legal name is required for GST-registered businesses.",
    };
  }

  const filingFrequency =
    typeof input.filingFrequency === "string"
      ? input.filingFrequency.trim().toUpperCase()
      : "";
  if (filingFrequency !== "MONTHLY" && filingFrequency !== "QUARTERLY") {
    return {
      valid: false,
      error: `Invalid filing frequency '${filingFrequency || ""}'. Expected MONTHLY or QUARTERLY.`,
    };
  }

  return {
    valid: true,
    normalized: {
      gstin,
      legalName,
      filingFrequency,
    },
  };
}

export async function submitGstSetup<T>(
  input: GstSetupFormInput,
  saveFn: (normalized: { gstin: string; legalName: string; filingFrequency: "MONTHLY" | "QUARTERLY" }) => Promise<T>
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const validation = validateGstSetupInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }
  try {
    const data = await saveFn(validation.normalized);
    return { ok: true, data };
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message ? err.message : "Failed to update GST setup.";
    return { ok: false, error: message };
  }
}
