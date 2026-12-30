export const GST_STATE_NAMES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
};

const GSTIN_FORMAT_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export function resolveGstStateCode(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const padded = trimmed.padStart(2, "0");
  if (GST_STATE_NAMES[padded]) return padded;
  const plain = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
  return (
    Object.keys(GST_STATE_NAMES).find(
      (code) => plain(GST_STATE_NAMES[code]) === plain(trimmed)
    ) ?? null
  );
}

export function isValidGstin(value?: string | null): boolean {
  const normalized = value?.trim().toUpperCase();
  if (!normalized || !GSTIN_FORMAT_REGEX.test(normalized)) return false;
  return Boolean(GST_STATE_NAMES[normalized.slice(0, 2)]);
}

export function validateGstinStateConsistency(
  gstNumber?: string | null,
  state?: string | null
): { valid: true } | { valid: false; field: "gstNumber" | "state"; message: string } {
  const normalizedGstin = gstNumber?.trim().toUpperCase() || "";
  const normalizedState = state?.trim() || "";

  if (!normalizedGstin) {
    return { valid: true };
  }

  if (!GSTIN_FORMAT_REGEX.test(normalizedGstin)) {
    return {
      valid: false,
      field: "gstNumber",
      message: "Invalid GST number. Expected 15-character GSTIN format (e.g. 29ABCDE1234F1Z5).",
    };
  }

  const gstinStateCode = normalizedGstin.slice(0, 2);
  if (!GST_STATE_NAMES[gstinStateCode]) {
    return {
      valid: false,
      field: "gstNumber",
      message: `Invalid GST state code '${gstinStateCode}' in GSTIN.`,
    };
  }

  if (normalizedState) {
    const resolvedState = resolveGstStateCode(normalizedState);
    if (!resolvedState) {
      return {
        valid: false,
        field: "state",
        message: `Unrecognized registered state '${normalizedState}'.`,
      };
    }
    if (resolvedState !== gstinStateCode) {
      return {
        valid: false,
        field: "state",
        message: `GSTIN state code '${gstinStateCode}' (${GST_STATE_NAMES[gstinStateCode]}) does not match registered state '${normalizedState}' (${resolvedState}).`,
      };
    }
  }

  return { valid: true };
}
