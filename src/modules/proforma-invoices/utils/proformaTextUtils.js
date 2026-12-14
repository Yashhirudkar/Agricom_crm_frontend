/**
 * Sanitizes Proforma Invoice footer text fields so legacy auto-generated origin
 * certifications and Sales Contract cancellation clauses are omitted from PIs.
 */

const LEGACY_ORIGIN_CERT_PATTERN =
  /^WE HEREBY CERTIFY THAT THE GOODS SUPPLIED ARE OF 100%\s+.+?\s+ORIGIN\.?$/i;

const LEGACY_CONTRACT_CANCELLATION_NOTE =
  "IF BUYER CANCEL THE CONTRACT, THE MARKET PRICE DIFFERENCE WILL BE PAID BY BUYER TO SELLER ACCOUNT WITHIN 2 DAYS OF CANCELLATION OF THE CONTRACT";

function normalizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export function sanitizePiDeclaration(value) {
  const cleaned = normalizeText(value);
  if (!cleaned) return "";
  if (LEGACY_ORIGIN_CERT_PATTERN.test(cleaned.replace(/\s+/g, " "))) {
    return "";
  }
  return cleaned;
}

export function sanitizePiRemarks(value) {
  const cleaned = normalizeText(value);
  if (!cleaned) return "";
  const normalized = cleaned
    .replace(/\s+/g, " ")
    .replace(/^REMARKS:\s*/i, "")
    .replace(/\.$/, "")
    .toUpperCase();
  if (normalized === LEGACY_CONTRACT_CANCELLATION_NOTE) {
    return "";
  }
  return cleaned;
}
