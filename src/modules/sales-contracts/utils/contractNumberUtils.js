const AUTO_CONTRACT_SELLER_CONFIG = {
  "AGRICOM IMPEX": { sellerCode: "A", includeBuyerInitial: true },
  "AGRICOM IMPEX PVT LTD": { sellerCode: "AGPL", includeBuyerInitial: false },
};

const AUTO_CONTRACT_SELLER_NAMES = new Set(
  Object.keys(AUTO_CONTRACT_SELLER_CONFIG),
);

/**
 * Normalize a company or partner entity name so minor punctuation or legal-suffix
 * variations (e.g. "Pvt. Ltd." vs "Private Limited") compare consistently.
 */
export function normalizeEntityName(name) {
  if (!name || typeof name !== "string") return "";
  return name
    .trim()
    .toUpperCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .replace(/\bPRIVATE LIMITED\b/g, "PVT LTD");
}

/**
 * Returns true if the given seller entity name is configured for auto-generated
 * Sales Contract numbers on the backend.
 */
export function isAutoContractSellerName(name) {
  const normalized = normalizeEntityName(name);
  return AUTO_CONTRACT_SELLER_NAMES.has(normalized);
}

/**
 * Deduplicate partner option arrays while preserving list priority order
 * (e.g. EXPORTER/SELLER role partners before general partner fallbacks).
 */
export function mergeSellerOptions(...lists) {
  const seen = new Set();
  const merged = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || item.id === undefined || item.id === null) continue;
      const key = Number(item.id);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Resolve the Seller partner (id, linkedCompanyId, entityName) when creating a
 * Sales Contract from a linked Enquiry.
 */
export function resolveSellerFromEnquiry(
  enquiry,
  sellers = [],
  partners = [],
  activeCompany = null,
  activeCompanyId = null,
) {
  const candidates = mergeSellerOptions(sellers, partners);

  const explicitSellerId = enquiry?.sellerId || enquiry?.seller?.id;
  if (explicitSellerId) {
    const matched = candidates.find(
      (p) => Number(p.id) === Number(explicitSellerId),
    );
    return {
      sellerId: Number(explicitSellerId),
      sellerCompanyId:
        enquiry?.seller?.linkedCompanyId ?? matched?.linkedCompanyId ?? null,
      sellerName:
        enquiry?.seller?.entityName ||
        enquiry?.seller?.name ||
        matched?.entityName ||
        matched?.name ||
        "",
    };
  }

  // 1. Prefer exact linkedCompanyId match against active workspace or enquiry company.
  const companyIds = [
    activeCompany?.id,
    activeCompanyId,
    enquiry?.company?.id,
    enquiry?.companyId,
  ]
    .map((id) => (id !== undefined && id !== null && id !== "" ? Number(id) : null))
    .filter((id) => Number.isInteger(id) && id > 0);

  for (const companyId of companyIds) {
    const matched = candidates.find(
      (p) =>
        p.linkedCompanyId !== null &&
        p.linkedCompanyId !== undefined &&
        Number(p.linkedCompanyId) === companyId,
    );
    if (matched) {
      return {
        sellerId: Number(matched.id),
        sellerCompanyId: matched.linkedCompanyId ?? companyId,
        sellerName: matched.entityName || matched.name || "",
      };
    }
  }

  // 2. Fallback to normalized company/seller name matching.
  const rawNames = [
    enquiry?.sellerCompany,
    activeCompany?.legalName,
    activeCompany?.name,
    enquiry?.company?.legalName,
    enquiry?.company?.name,
  ]
    .map(normalizeEntityName)
    .filter(Boolean);

  for (const normalizedTarget of rawNames) {
    const exact = candidates.find(
      (p) => normalizeEntityName(p.entityName || p.name) === normalizedTarget,
    );
    if (exact) {
      return {
        sellerId: Number(exact.id),
        sellerCompanyId: exact.linkedCompanyId ?? null,
        sellerName: exact.entityName || exact.name || "",
      };
    }
  }

  for (const normalizedTarget of rawNames) {
    const prefixMatch = candidates.find((p) => {
      const candidateName = normalizeEntityName(p.entityName || p.name);
      return (
        candidateName &&
        (candidateName.startsWith(normalizedTarget) ||
          normalizedTarget.startsWith(candidateName))
      );
    });
    if (prefixMatch) {
      return {
        sellerId: Number(prefixMatch.id),
        sellerCompanyId: prefixMatch.linkedCompanyId ?? null,
        sellerName: prefixMatch.entityName || prefixMatch.name || "",
      };
    }
  }

  return {
    sellerId: null,
    sellerCompanyId: null,
    sellerName: "",
  };
}

/**
 * In edit mode, lock Contract No. as read-only for enquiry-linked contracts
 * belonging to configured Agricom auto-number sellers, while keeping manual
 * contracts editable.
 */
export function isContractNumberLockedForEdit({
  isEdit,
  enquiryId,
  sellerName,
}) {
  return Boolean(isEdit && enquiryId && isAutoContractSellerName(sellerName));
}

/**
 * Returns true if the given contract number matches the expected auto-generation
 * prefix/pattern and financial year for the specified Seller name.
 */
export function doesContractNumberMatchSeller(
  contractNumber,
  sellerName,
  financialYear,
) {
  const normalizedSeller = normalizeEntityName(sellerName);
  const config = AUTO_CONTRACT_SELLER_CONFIG[normalizedSeller];
  if (!config || !contractNumber || !financialYear) return false;
  if (!/^\d{4}-\d{4}$/.test(String(financialYear).trim())) return false;
  const [startYear, endYear] = String(financialYear).trim().split("-");
  const fySuffix = startYear.slice(2) + endYear.slice(2);
  const prefixPattern = config.includeBuyerInitial
    ? `^[A-Z]${config.sellerCode}`
    : `^${config.sellerCode}`;
  const pattern = new RegExp(`${prefixPattern}\\.?\\d+${fySuffix}$`);
  return pattern.test(String(contractNumber).trim().toUpperCase());
}
