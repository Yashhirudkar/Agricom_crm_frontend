export const COMBINED_INVOICE_BUYER_PRODUCT_ERROR =
  "Combined Export Invoice can only be generated for same Buyer and same Product.";

export const COMBINED_INVOICE_SALES_CONTRACT_ERROR =
  "Combined Export Invoice is allowed only for shipments belonging to the same Sales Contract.";

export function getRowInvoiceInfo(row) {
  if (!row) {
    return { invoiceId: null, invoiceNumber: null, hasInvoice: false };
  }
  const invoiceId =
    row.exportInvoiceId ?? row.stuffingGroupExportInvoiceId ?? null;
  const invoiceNumber =
    row.exportInvoiceNumber ?? row.stuffingGroupExportInvoiceNumber ?? null;
  return {
    invoiceId: invoiceId ? Number(invoiceId) : null,
    invoiceNumber: invoiceNumber || null,
    hasInvoice: Boolean(invoiceId),
  };
}

export function isStuffingRowCancelled(row) {
  if (!row) return false;
  const statuses = [
    row.status,
    row.executionStatus,
    row.stuffingExecution?.stuffingStatus,
    row.stuffingExecution?.executionStatus,
  ];
  return statuses.some(
    (st) => String(st || "").trim().toLowerCase() === "cancelled",
  );
}

export function isStuffingRowCompleted(row) {
  if (!row || !row.stuffingExecution?.id) return false;
  if (row.stuffingCompleted === true) return true;
  const stStatus = String(row.stuffingExecution?.stuffingStatus || "")
    .trim()
    .toLowerCase();
  const exStatus = String(row.stuffingExecution?.executionStatus || "")
    .trim()
    .toLowerCase();
  return (
    ["completed", "stuffed"].includes(stStatus) ||
    ["executed", "loading completed", "completed", "dispatched"].includes(
      exStatus,
    )
  );
}

export function isRowEligibleForInvoiceSelection(row) {
  if (!row) return false;
  if (getRowInvoiceInfo(row).hasInvoice) return false;
  if (isStuffingRowCancelled(row)) return false;
  return isStuffingRowCompleted(row);
}

export function getShipmentBuyerKey(row) {
  const contract = row?.salesContract || {};
  const buyerId = contract?.buyer?.id ?? contract?.buyerId ?? null;
  if (buyerId && Number(buyerId) > 0) {
    return `id:${Number(buyerId)}`;
  }
  const buyerName = String(contract?.buyer?.entityName || row?.buyer || "")
    .trim()
    .toUpperCase();
  if (!buyerName || buyerName === "—") return "";
  return `name:${buyerName}`;
}

export function getShipmentProductKeys(row) {
  const keys = new Set();
  const contractItems = Array.isArray(row?.salesContract?.items)
    ? row.salesContract.items
    : [];
  for (const item of contractItems) {
    const pId = item?.productId ?? item?.product?.id ?? null;
    if (pId && Number(pId) > 0) {
      keys.add(`id:${Number(pId)}`);
    } else {
      const pName = String(item?.product?.name || "")
        .trim()
        .toUpperCase();
      if (pName && pName !== "—") keys.add(`name:${pName}`);
    }
  }

  if (keys.size === 0 && Array.isArray(row?.products)) {
    for (const p of row.products) {
      const pId = p?.id ?? null;
      if (pId && Number(pId) > 0) {
        keys.add(`id:${Number(pId)}`);
      } else {
        const pName = String(p?.name || "")
          .trim()
          .toUpperCase();
        if (pName && pName !== "—") keys.add(`name:${pName}`);
      }
    }
  }

  if (keys.size === 0) {
    const pcPid = row?.purchaseContract?.productId ?? null;
    if (pcPid && Number(pcPid) > 0) {
      keys.add(`id:${Number(pcPid)}`);
    } else {
      const pcPName = String(
        row?.purchaseContract?.productName || row?.commodity || "",
      )
        .trim()
        .toUpperCase();
      if (pcPName && pcPName !== "—") keys.add(`name:${pcPName}`);
    }
  }

  return Array.from(keys);
}

export function areRowsSameBuyerAndProduct(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  if (rows.length === 1) return true;

  const firstBuyer = getShipmentBuyerKey(rows[0]);
  const firstProducts = getShipmentProductKeys(rows[0]);
  if (!firstBuyer || firstProducts.length !== 1) {
    return false;
  }

  return rows.every((row) => {
    const buyerKey = getShipmentBuyerKey(row);
    const productKeys = getShipmentProductKeys(row);
    return (
      buyerKey === firstBuyer &&
      productKeys.length === 1 &&
      productKeys[0] === firstProducts[0]
    );
  });
}

export function getRowSalesContractId(row) {
  const raw = row?.salesContractId ?? row?.salesContract?.id ?? null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function areRowsSameSalesContract(rows = []) {
  if (!Array.isArray(rows) || rows.length <= 1) return true;
  const contractIds = rows
    .map(getRowSalesContractId)
    .filter((id) => id !== null);
  if (contractIds.length <= 1) return true;
  return new Set(contractIds).size === 1;
}

export function canSelectCandidateWithSelection(
  selectedRows = [],
  candidateRow,
) {
  if (!isRowEligibleForInvoiceSelection(candidateRow)) {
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
      message: COMBINED_INVOICE_BUYER_PRODUCT_ERROR,
    };
  }
  if (!areRowsSameSalesContract(combined)) {
    return {
      allowed: false,
      reason: "salesContractMismatch",
      message: COMBINED_INVOICE_SALES_CONTRACT_ERROR,
    };
  }
  return { allowed: true };
}

export function validateCombinedSelection(selectedRows = []) {
  if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
    return { valid: false, reason: "empty", message: "" };
  }

  const alreadyInvoiced = selectedRows.find(
    (s) => getRowInvoiceInfo(s).hasInvoice,
  );
  if (alreadyInvoiced) {
    const info = getRowInvoiceInfo(alreadyInvoiced);
    return {
      valid: false,
      reason: "alreadyInvoiced",
      message: `Invoice (${info.invoiceNumber || `#${info.invoiceId}`}) has already been generated for selected stuffing execution.`,
    };
  }

  const ineligible = selectedRows.find(
    (s) => !isRowEligibleForInvoiceSelection(s),
  );
  if (ineligible) {
    return {
      valid: false,
      reason: "ineligible",
      message:
        "Only completed, non-cancelled stuffing executions without an existing invoice can be selected.",
    };
  }

  if (selectedRows.length === 1) {
    return { valid: true };
  }

  if (!areRowsSameBuyerAndProduct(selectedRows)) {
    return {
      valid: false,
      reason: "mismatch",
      message: COMBINED_INVOICE_BUYER_PRODUCT_ERROR,
    };
  }

  const salesContractIds = new Set(
    selectedRows.map((s) => Number(s.salesContractId || s.salesContract?.id || 0)),
  );
  if (salesContractIds.has(0) || salesContractIds.size !== 1) {
    return {
      valid: false,
      reason: "salesContractMismatch",
      message: COMBINED_INVOICE_SALES_CONTRACT_ERROR,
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
