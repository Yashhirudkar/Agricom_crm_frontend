/**
 * Shared frontend utilities for parsing and calculating percentage-based
 * Advance Payment breakdowns for Sales Contracts and Proforma Invoices.
 */

export function parseAdvancePaymentTerm(paymentTermName) {
  const raw = String(paymentTermName || "").trim();
  if (!raw) {
    return { isAdvance: false, advancePercentage: 0 };
  }

  const lower = raw.toLowerCase();
  if (!/\badv(?:ance)?\b/i.test(lower)) {
    return { isAdvance: false, advancePercentage: 0 };
  }

  if (/\b(?:no|zero|without)\s+adv(?:ance)?\b/i.test(lower)) {
    return { isAdvance: false, advancePercentage: 0 };
  }

  const beforeMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*%\s*(?:[a-z\s]*\b)?adv(?:ance)?\b/i,
  );
  const afterMatch = lower.match(
    /\badv(?:ance)?\b[^0-9%]*(\d+(?:\.\d+)?)\s*%/i,
  );
  const pctStr = beforeMatch?.[1] ?? afterMatch?.[1];

  if (pctStr != null) {
    const pct = Number(pctStr);
    if (!Number.isFinite(pct) || pct <= 0) {
      return { isAdvance: false, advancePercentage: 0 };
    }
    return {
      isAdvance: true,
      advancePercentage: Math.min(100, Math.round(pct * 100) / 100),
    };
  }

  return { isAdvance: true, advancePercentage: 100 };
}

export function calculateAdvanceAmounts(totalAmountInput, advancePercentageInput) {
  const totalAmount = Math.round((Number(totalAmountInput) || 0) * 100) / 100;
  const advancePercentage = Math.max(
    0,
    Math.min(100, Math.round((Number(advancePercentageInput) || 0) * 100) / 100),
  );
  const balancePercentage =
    Math.round(Math.max(0, 100 - advancePercentage) * 100) / 100;
  const advanceAmount =
    Math.round(((totalAmount * advancePercentage) / 100) * 100) / 100;
  const balanceAmount =
    Math.round(Math.max(0, totalAmount - advanceAmount) * 100) / 100;

  return {
    totalAmount,
    advancePercentage,
    balancePercentage,
    advanceAmount,
    balanceAmount,
  };
}

export function formatMoneyAmount(value) {
  const num = Number(value || 0);
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercentageLabel(pct) {
  const num = Number(pct || 0);
  if (!Number.isFinite(num)) return "0";
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}
