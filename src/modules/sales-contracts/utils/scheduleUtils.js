export const getScheduleStatus = (contractDate) => {
  if (!contractDate) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const targetDate = new Date(contractDate);
  targetDate.setHours(0, 0, 0, 0);

  const timeDiff = targetDate.getTime() - today.getTime();
  const daysDiff = Math.round(timeDiff / (1000 * 3600 * 24));

  return daysDiff;
};

/**
 * Checks whether Product Qty is an exact multiple of Qty Per Count.
 * Handles floating point precision cleanly.
 *
 * @param {number|string} totalProductQty
 * @param {number|string} qtyPerCount
 * @returns {boolean}
 */
export function isDivisible(totalProductQty, qtyPerCount) {
  const total = parseFloat(totalProductQty) || 0;
  const perCount = parseFloat(qtyPerCount) || 0;
  if (total <= 0 || perCount <= 0) return false;
  const quotient = Math.round((total / perCount) * 1000000) / 1000000;
  return Number.isInteger(quotient) || Math.abs(quotient - Math.round(quotient)) < 0.0001;
}

export const CENTI_SCALE = 100;
export const QUANTITY_PRECISION_DECIMALS = 2;

/**
 * Converts a numeric or string MT quantity into integer hundredths (1 MT = 100 units)
 * without binary floating-point rounding drift.
 *
 * @param {number|string} value
 * @returns {number} Integer centi-MT (>= 0)
 */
export function toCentiUnits(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return toCentiUnits(value.toFixed(6));
  }

  const raw = String(value).trim();
  if (!raw) return 0;

  const match = raw.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * CENTI_SCALE);
  }
  if (match[1] === "-") return 0;

  const whole = Number(match[2]);
  const frac = (match[3] || "").padEnd(3, "0");
  const cents = whole * CENTI_SCALE + Number(frac.slice(0, 2));
  const roundDigit = Number(frac[2] || "0");
  return roundDigit >= 5 ? cents + 1 : cents;
}

/**
 * Converts integer centi-MT back to a numeric MT value (exact to 2 decimals).
 *
 * @param {number} cents
 * @returns {number}
 */
export function fromCentiUnits(cents) {
  return Math.trunc(cents) / CENTI_SCALE;
}

/**
 * Formats a shipment or product MT quantity strictly to 2 decimal places without
 * binary floating-point rounding errors (e.g. 25.33, 25.34, 16.70, 12.50, 76.00).
 *
 * @param {number|string} value
 * @returns {string}
 */
export function formatShipmentQtyTwoDecimals(value) {
  if (value === null || value === undefined || value === "") return "";
  const raw = typeof value === "string" ? value.trim() : String(value);
  if (!raw) return "";
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  const cents = num < 0 ? -toCentiUnits(Math.abs(num)) : toCentiUnits(num);
  const sign = cents < 0 ? "-" : "";
  const absCents = Math.abs(cents);
  const whole = Math.floor(absCents / CENTI_SCALE);
  const frac = String(absCents % CENTI_SCALE).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

/**
 * Distributes total product quantity across a fixed number of shipments using
 * exact 2-decimal integer arithmetic matching DECIMAL(12, 2) DB storage.
 *
 * Every shipment except the last receives floor(totalQty / shipmentCount, 2),
 * and the last shipment receives the exact remaining quantity:
 *   lastShipmentQty = totalQty - sum(previous shipment quantities)
 *
 * @param {number|string} totalProductQty
 * @param {number|string} numShipments
 * @returns {number[]}
 */
export function distributeEqualQuantities(totalProductQty, numShipments) {
  const count = Math.max(1, parseInt(numShipments, 10) || 1);
  const totalCents = toCentiUnits(totalProductQty);

  if (totalCents <= 0) {
    return Array.from({ length: count }, () => 0);
  }

  const baseCents = Math.floor(totalCents / count);
  const quantities = [];
  let sumPreviousCents = 0;

  for (let i = 0; i < count - 1; i++) {
    quantities.push(fromCentiUnits(baseCents));
    sumPreviousCents += baseCents;
  }

  const lastCents = Math.max(0, totalCents - sumPreviousCents);
  quantities.push(fromCentiUnits(lastCents));
  return quantities;
}

/**
 * Checks whether stored shipment rows already match the expected auto-distributed quantities.
 *
 * @param {Array} shipments
 * @param {number[]} expectedQuantities
 * @returns {boolean}
 */
export function doShipmentQuantitiesMatch(shipments = [], expectedQuantities = []) {
  if (!Array.isArray(shipments) || !Array.isArray(expectedQuantities)) return false;
  if (shipments.length !== expectedQuantities.length) return false;
  return expectedQuantities.every((expectedQty, idx) => {
    return toCentiUnits(shipments[idx]?.quantity) === toCentiUnits(expectedQty);
  });
}

/**
 * Distributes total product quantity across shipments at 2-decimal MT precision.
 *
 * - Non-Rail modes: computes shipment count from Qty Per Count (or options.numShipments
 *   when qtyPerCount <= 0) without requiring exact-multiple divisibility, rounds down
 *   shipments 1..N-1 to 2 decimals, and assigns totalQty - sum(previous) to the last row.
 * - Rail Freight / Wagon (allowRemainder: true): full chunks of Qty Per Count followed by
 *   any positive remainder at 2-decimal precision.
 *
 * @param {number|string} totalProductQty
 * @param {number|string} qtyPerCount
 * @param {Object} [options={}]
 * @param {boolean} [options.allowRemainder=false]
 * @param {number|string} [options.numShipments]
 * @returns {number[]}
 */
export function distributeShipmentQuantities(totalProductQty, qtyPerCount, options = {}) {
  const totalCents = toCentiUnits(totalProductQty);
  const perCountCents = toCentiUnits(qtyPerCount);

  if (totalCents === 0) {
    return [];
  }

  if (perCountCents === 0) {
    if (options.numShipments != null && parseInt(options.numShipments, 10) >= 1) {
      return distributeEqualQuantities(fromCentiUnits(totalCents), options.numShipments);
    }
    return [];
  }

  if (!options.allowRemainder) {
    const count = Math.max(1, Math.round(totalCents / perCountCents));
    return distributeEqualQuantities(fromCentiUnits(totalCents), count);
  }

  const fullCount = Math.floor(totalCents / perCountCents);
  const quantities = Array.from({ length: fullCount }, () => fromCentiUnits(perCountCents));
  const sumPreviousCents = fullCount * perCountCents;
  const remainderCents = totalCents - sumPreviousCents;
  if (remainderCents > 0) {
    quantities.push(fromCentiUnits(remainderCents));
  }
  return quantities;
}

/**
 * Generates shipment schedule rows using exact 2-decimal precision.
 * Preserves user-entered shipment dates, container counts, rates, and remarks from existing rows.
 */
export function generateAutoShipments({
  totalProductQty,
  qtyPerCount,
  numShipments,
  existingShipments = [],
  currencyCode = "",
  defaultShipmentDate = "",
  allowRemainder = false,
}) {
  const totalQty = fromCentiUnits(toCentiUnits(totalProductQty));
  const perCount = fromCentiUnits(toCentiUnits(qtyPerCount));

  if (totalQty > 0) {
    const fallbackCount = Math.max(
      1,
      parseInt(numShipments, 10) || existingShipments.length || 1,
    );
    const quantities = distributeShipmentQuantities(totalQty, perCount, {
      allowRemainder,
      numShipments: fallbackCount,
    });
    if (quantities.length === 0) {
      return [];
    }

    return quantities.map((rowQty, i) => {
      const prev = existingShipments[i] || {};

      return {
        ...prev,
        ...(prev.id ? { id: prev.id } : {}),
        shipmentNo: i + 1,
        shipmentDate: prev.shipmentDate || defaultShipmentDate || "",
        isDateCustomized:
          prev.isDateCustomized ||
          (prev.shipmentDate && defaultShipmentDate && prev.shipmentDate !== defaultShipmentDate) ||
          false,
        noOfContainers:
          prev.noOfContainers != null &&
          prev.noOfContainers !== "" &&
          parseInt(prev.noOfContainers, 10) >= 1
            ? parseInt(prev.noOfContainers, 10)
            : 1,
        quantity: rowQty,
        ratePerMt: prev.ratePerMt ?? 0,
        purchaseRate: prev.purchaseRate ?? 0,
        forex: prev.forex ?? 0,
        freight: prev.freight ?? 0,
        currencyCode: currencyCode || prev.currencyCode || "",
        remarks: prev.remarks || "",
      };
    });
  }

  if (perCount > 0) {
    return [];
  }

  if (!existingShipments || existingShipments.length === 0) {
    return [];
  }
  const count = Math.max(1, parseInt(numShipments, 10) || existingShipments.length || 1);
  return Array.from({ length: count }, (_, i) => {
    const prev = existingShipments[i] || {};
    return {
      ...prev,
      ...(prev.id ? { id: prev.id } : {}),
      shipmentNo: i + 1,
      shipmentDate: prev.shipmentDate || defaultShipmentDate || "",
      isDateCustomized:
        prev.isDateCustomized ||
        (prev.shipmentDate && defaultShipmentDate && prev.shipmentDate !== defaultShipmentDate) ||
        false,
      noOfContainers:
        prev.noOfContainers != null &&
        prev.noOfContainers !== "" &&
        parseInt(prev.noOfContainers, 10) >= 1
          ? parseInt(prev.noOfContainers, 10)
          : 1,
      quantity: 0,
      ratePerMt: prev.ratePerMt ?? 0,
      purchaseRate: prev.purchaseRate ?? 0,
      forex: prev.forex ?? 0,
      freight: prev.freight ?? 0,
      currencyCode: currencyCode || prev.currencyCode || "",
      remarks: prev.remarks || "",
    };
  });
}

/**
 * Computes normalized 2-decimal totals, active qtyPerCount, divisibility flag, and shipment count.
 */
export function getShipmentScheduleMetrics({
  items = [],
  numShipments = 1,
  shipments = [],
  isRailFreight = false,
  totalProductQtyOverride,
}) {
  const totalProductQty =
    totalProductQtyOverride !== undefined
      ? fromCentiUnits(toCentiUnits(totalProductQtyOverride))
      : fromCentiUnits(
          (items || []).reduce((sum, item) => sum + toCentiUnits(item.quantity), 0),
        );

  const activeItem =
    (items || []).find((i) => toCentiUnits(i.qtyPerCount) > 0) || (items || [])[0];
  const qtyPerCount = fromCentiUnits(toCentiUnits(activeItem?.qtyPerCount));

  const isNotDivisible = false;

  const fallbackCount = Math.max(
    1,
    parseInt(numShipments, 10) || (Array.isArray(shipments) && shipments.length > 0 ? shipments.length : 1),
  );

  const calculatedCount =
    totalProductQty > 0 && qtyPerCount > 0
      ? distributeShipmentQuantities(totalProductQty, qtyPerCount, {
          allowRemainder: isRailFreight,
        }).length
      : fallbackCount;

  return {
    totalProductQty,
    qtyPerCount,
    isNotDivisible,
    calculatedCount,
  };
}

/**
 * Resolves initial shipments and manual-edit state when loading an existing
 * Sales Contract (or pre-filling from an Enquiry).
 * Recalculates only when no manual shipment edits are stored.
 */
export function resolveInitialShipmentSchedule({
  items = [],
  shipments = [],
  numShipments = 1,
  isRailFreight = false,
  currencyCode = "",
  defaultShipmentDate = "",
}) {
  const existing = Array.isArray(shipments) ? shipments : [];
  const { totalProductQty, qtyPerCount, calculatedCount } =
    getShipmentScheduleMetrics({
      items,
      numShipments: existing.length || numShipments,
      shipments: existing,
      isRailFreight,
    });

  const hasStoredQuantities =
    existing.length > 0 && existing.some((s) => toCentiUnits(s.quantity) > 0);

  if (hasStoredQuantities) {
    if (totalProductQty <= 0) {
      return {
        shipments: existing,
        numShipments: existing.length || 1,
        hasManualShipmentEdits: true,
      };
    }

    const expectedQuantities = distributeShipmentQuantities(totalProductQty, qtyPerCount, {
      allowRemainder: isRailFreight,
      numShipments: existing.length,
    });

    if (doShipmentQuantitiesMatch(existing, expectedQuantities)) {
      const normalizedShipments = generateAutoShipments({
        totalProductQty,
        qtyPerCount,
        numShipments: existing.length,
        existingShipments: existing,
        currencyCode,
        defaultShipmentDate,
        allowRemainder: isRailFreight,
      });
      return {
        shipments: normalizedShipments,
        numShipments: normalizedShipments.length || 1,
        hasManualShipmentEdits: false,
      };
    }

    return {
      shipments: existing,
      numShipments: existing.length || 1,
      hasManualShipmentEdits: true,
    };
  }

  if (totalProductQty > 0) {
    const generated = generateAutoShipments({
      totalProductQty,
      qtyPerCount,
      numShipments: calculatedCount,
      existingShipments: existing,
      currencyCode,
      defaultShipmentDate,
      allowRemainder: isRailFreight,
    });
    return {
      shipments: generated,
      numShipments: generated.length || 1,
      hasManualShipmentEdits: false,
    };
  }

  return {
    shipments: existing,
    numShipments: Math.max(1, parseInt(numShipments, 10) || existing.length || 1),
    hasManualShipmentEdits: false,
  };
}

/**
 * Computes valid cumulative Purchase Contract quantities from the Sales Contract's
 * 2-decimal shipment schedule (excluding preceding allocated quantities and capping at
 * maxAllowedForThisPc).
 *
 * Examples (76 MT across 3 shipments -> [25.33, 25.33, 25.34]):
 * - First PC: [25.33, 50.66, 76]
 * - Second PC after PC1 = 25.33: [25.33, 50.67]
 */
export function getAllowedPurchaseQuantities({
  salesContractQty = 0,
  qtyPerCount = 0,
  salesShipments = [],
  precedingAllocated = 0,
  maxAllowedForThisPc,
  allowRemainder = false,
} = {}) {
  const totalCents = toCentiUnits(salesContractQty ?? 0);
  const perCountCents = toCentiUnits(qtyPerCount ?? 0);

  const activeShipmentCents = (salesShipments || [])
    .filter((s) => s && s.status !== "Cancelled")
    .map((s) => toCentiUnits(s.quantity ?? 0))
    .filter((c) => c > 0);

  const shipmentSumCents = activeShipmentCents.reduce((sum, c) => sum + c, 0);
  let shipmentCentsList = [];

  if (
    activeShipmentCents.length > 0 &&
    (totalCents <= 0 || shipmentSumCents === totalCents)
  ) {
    shipmentCentsList = activeShipmentCents;
  } else if (totalCents > 0 && perCountCents > 0) {
    shipmentCentsList = distributeShipmentQuantities(
      fromCentiUnits(totalCents),
      fromCentiUnits(perCountCents),
      {
        allowRemainder: Boolean(allowRemainder),
        numShipments:
          activeShipmentCents.length > 0
            ? activeShipmentCents.length
            : undefined,
      },
    )
      .map((q) => toCentiUnits(q))
      .filter((c) => c > 0);
  } else if (activeShipmentCents.length > 0) {
    shipmentCentsList = activeShipmentCents;
  }

  if (shipmentCentsList.length === 0) {
    return [];
  }

  const hasExplicitMax =
    maxAllowedForThisPc !== undefined && maxAllowedForThisPc !== null;
  const maxCents = hasExplicitMax
    ? Math.max(0, toCentiUnits(maxAllowedForThisPc))
    : null;
  if (maxCents !== null && maxCents === 0) {
    return [];
  }

  let toConsumeCents = Math.max(0, toCentiUnits(precedingAllocated ?? 0));
  const remainingCentsList = [];

  for (const shipCents of shipmentCentsList) {
    if (toConsumeCents >= shipCents) {
      toConsumeCents -= shipCents;
    } else if (toConsumeCents > 0) {
      remainingCentsList.push(shipCents - toConsumeCents);
      toConsumeCents = 0;
    } else {
      remainingCentsList.push(shipCents);
    }
  }

  const allowedCents = [];
  let cumulativeCents = 0;

  for (const shipCents of remainingCentsList) {
    cumulativeCents += shipCents;
    if (maxCents !== null && cumulativeCents > maxCents) {
      break;
    }
    if (!allowedCents.includes(cumulativeCents)) {
      allowedCents.push(cumulativeCents);
    }
  }

  return allowedCents.map((c) => fromCentiUnits(c));
}
