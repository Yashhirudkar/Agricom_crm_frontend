import {
  areRowsSameBuyerAndProduct,
  areRowsSameSalesContract,
  getRowInvoiceInfo,
  isRowEligibleForInvoiceSelection,
  isStuffingRowCancelled,
  isStuffingRowCompleted,
} from "./stuffingInvoiceSelection";

export const COMBINED_PACKING_LIST_BUYER_PRODUCT_ERROR =
  "Combined Packing List can only be generated for same Buyer and same Product.";

export const COMBINED_PACKING_LIST_SALES_CONTRACT_ERROR =
  "Combined Packing List is allowed only for shipments belonging to the same Sales Contract.";

export const COMBINED_DOCUMENT_BUYER_PRODUCT_ERROR =
  "Combined document selection is allowed only for same Buyer and same Product.";

export const COMBINED_DOCUMENT_SALES_CONTRACT_ERROR =
  "Combined document selection is allowed only for shipments belonging to the same Sales Contract.";

export function getRowPackingListInfo(row) {
  if (!row) {
    return {
      packingListId: null,
      packingListNumber: null,
      hasPackingList: false,
    };
  }
  const packingListId =
    row.packingListId ?? row.stuffingGroupPackingListId ?? null;
  const packingListNumber =
    row.packingListNumber ?? row.stuffingGroupPackingListNumber ?? null;
  return {
    packingListId: packingListId ? Number(packingListId) : null,
    packingListNumber: packingListNumber || null,
    hasPackingList: Boolean(packingListId),
  };
}

export function isRowEligibleForPackingListSelection(row) {
  if (!row) return false;
  if (getRowPackingListInfo(row).hasPackingList) return false;
  if (isStuffingRowCancelled(row)) return false;
  return isStuffingRowCompleted(row);
}

export function isRowEligibleForDocumentSelection(row) {
  if (!row) return false;
  if (isStuffingRowCancelled(row)) return false;
  if (!isStuffingRowCompleted(row)) return false;
  return (
    !getRowInvoiceInfo(row).hasInvoice ||
    !getRowPackingListInfo(row).hasPackingList
  );
}

export function canSelectCandidateForDocuments(selectedRows = [], candidateRow) {
  if (!isRowEligibleForDocumentSelection(candidateRow)) {
    return { allowed: false, reason: "ineligible", message: "" };
  }
  if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
    return { allowed: true };
  }
  const combined = [...selectedRows, candidateRow];
  if (!areRowsSameBuyerAndProduct(combined)) {
    return {
      allowed: false,
      reason: "mismatch",
      message: COMBINED_DOCUMENT_BUYER_PRODUCT_ERROR,
    };
  }
  if (!areRowsSameSalesContract(combined)) {
    return {
      allowed: false,
      reason: "salesContractMismatch",
      message: COMBINED_DOCUMENT_SALES_CONTRACT_ERROR,
    };
  }
  return { allowed: true };
}

export function validateCombinedPackingListSelection(selectedRows = []) {
  if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
    return { valid: false, reason: "empty", message: "" };
  }

  const alreadyPacked = selectedRows.find(
    (s) => getRowPackingListInfo(s).hasPackingList,
  );
  if (alreadyPacked) {
    const info = getRowPackingListInfo(alreadyPacked);
    return {
      valid: false,
      reason: "alreadyPacked",
      message: `Packing List (${info.packingListNumber || `#${info.packingListId}`}) has already been generated for selected stuffing execution.`,
    };
  }

  const ineligible = selectedRows.find(
    (s) => !isRowEligibleForPackingListSelection(s),
  );
  if (ineligible) {
    return {
      valid: false,
      reason: "ineligible",
      message:
        "Only completed, non-cancelled stuffing executions without an existing packing list can be selected.",
    };
  }

  if (selectedRows.length === 1) {
    return { valid: true };
  }

  if (!areRowsSameBuyerAndProduct(selectedRows)) {
    return {
      valid: false,
      reason: "mismatch",
      message: COMBINED_PACKING_LIST_BUYER_PRODUCT_ERROR,
    };
  }

  const salesContractIds = new Set(
    selectedRows.map((s) => Number(s.salesContractId || s.salesContract?.id || 0)),
  );
  if (salesContractIds.has(0) || salesContractIds.size !== 1) {
    return {
      valid: false,
      reason: "salesContractMismatch",
      message: COMBINED_PACKING_LIST_SALES_CONTRACT_ERROR,
    };
  }

  const stuffingIds = Array.from(
    new Set(
      selectedRows
        .map((s) => Number(s.stuffingExecution?.id))
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  );
  if (stuffingIds.length !== selectedRows.length) {
    return {
      valid: false,
      reason: "missingStuffing",
      message: "Could not resolve stuffing execution records for all selected rows.",
    };
  }

  return { valid: true, stuffingIds };
}

export { isRowEligibleForInvoiceSelection };
