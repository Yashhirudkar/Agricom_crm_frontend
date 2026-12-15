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

export const MILLI_SCALE = 1000;
export const QUANTITY_PRECISION_DECIMALS = 3;

/**
 * Converts a numeric or string MT quantity into integer thousandths (1 MT = 1000 units / 1 kg)
 * without binary floating-point rounding drift.
 *
 * @param {number|string} value
 * @returns {number} Integer milli-MT (>= 0)
 */
export function toMilliUnits(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return toMilliUnits(value.toFixed(6));
  }

  const raw = String(value).trim();
  if (!raw) return 0;

  const match = raw.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * MILLI_SCALE);
  }
  if (match[1] === "-") return 0;

  const whole = Number(match[2]);
  const frac = (match[3] || "").padEnd(4, "0");
  const millis = whole * MILLI_SCALE + Number(frac.slice(0, 3));
  const roundDigit = Number(frac[3] || "0");
  return roundDigit >= 5 ? millis + 1 : millis;
}

/**
 * Converts integer thousandths back to a numeric MT value (exact to 3 decimals).
 *
 * @param {number} millis
 * @returns {number}
 */
export function fromMilliUnits(millis) {
  return Math.trunc(millis) / MILLI_SCALE;
}

function formatMilliQty(value, trimTrailingThirdZero = false) {
  if (value === null || value === undefined || value === "") return "";
  const raw = typeof value === "string" ? value.trim() : String(value);
  if (!raw) return "";
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  const millis = num < 0 ? -toMilliUnits(Math.abs(num)) : toMilliUnits(num);
  const sign = millis < 0 ? "-" : "";
  const absMillis = Math.abs(millis);
  const whole = Math.floor(absMillis / MILLI_SCALE);
  const frac3 = String(absMillis % MILLI_SCALE).padStart(3, "0");
  const frac =
    trimTrailingThirdZero && frac3.endsWith("0") ? frac3.slice(0, 2) : frac3;
  return `${sign}${whole}.${frac}`;
}

/**
 * Formats a shipment or product MT quantity to 2 decimal places when the 3rd decimal is 0,
 * or 3 decimal places when present, without binary floating-point rounding errors
 * (e.g. 25.333, 25.334, 16.70, 12.50, 76.00).
 *
 * @param {number|string} value
 * @returns {string}
 */
export function formatShipmentQty(value) {
  return formatMilliQty(value, true);
}

/**
 * Formats an MT quantity strictly to 3 decimal places without trimming trailing zeros
 * (e.g. 22.67 -> "22.670", 22.6 -> "22.600", 22 -> "22.000", 22.667 -> "22.667").
 *
 * @param {number|string} value
 * @returns {string}
 */
export function formatQtyThreeDecimals(value) {
  return formatMilliQty(value, false);
}

/**
 * Distributes total product quantity across a fixed number of shipments using
 * exact 3-decimal integer arithmetic matching DECIMAL(12, 3) DB storage.
 *
 * Every shipment except the last receives floor(totalQty / shipmentCount, 3),
 * and the last shipment receives the exact remaining quantity:
 *   lastShipmentQty = totalQty - sum(previous shipment quantities)
 *
 * @param {number|string} totalProductQty
 * @param {number|string} numShipments
 * @returns {number[]}
 */
export function distributeEqualQuantities(totalProductQty, numShipments) {
  const count = Math.max(1, parseInt(numShipments, 10) || 1);
  const totalMillis = toMilliUnits(totalProductQty);

  if (totalMillis <= 0) {
    return Array.from({ length: count }, () => 0);
  }

  const baseMillis = Math.floor(totalMillis / count);
  const quantities = [];
  let sumPreviousMillis = 0;

  for (let i = 0; i < count - 1; i++) {
    quantities.push(fromMilliUnits(baseMillis));
    sumPreviousMillis += baseMillis;
  }

  const lastMillis = Math.max(0, totalMillis - sumPreviousMillis);
  quantities.push(fromMilliUnits(lastMillis));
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
    return toMilliUnits(shipments[idx]?.quantity) === toMilliUnits(expectedQty);
  });
}

/**
 * Distributes total product quantity across shipments at 3-decimal MT precision.
 *
 * - Non-Rail modes: computes shipment count from Qty Per Count (or options.numShipments
 *   when qtyPerCount <= 0) without requiring exact-multiple divisibility, rounds down
 *   shipments 1..N-1 to 3 decimals, and assigns totalQty - sum(previous) to the last row.
 * - Rail Freight / Wagon (allowRemainder: true): full chunks of Qty Per Count followed by
 *   any positive remainder at 3-decimal precision.
 *
 * @param {number|string} totalProductQty
 * @param {number|string} qtyPerCount
 * @param {Object} [options={}]
 * @param {boolean} [options.allowRemainder=false]
 * @param {number|string} [options.numShipments]
 * @returns {number[]}
 */
export function distributeShipmentQuantities(totalProductQty, qtyPerCount, options = {}) {
  const totalMillis = toMilliUnits(totalProductQty);
  const perCountMillis = toMilliUnits(qtyPerCount);

  if (totalMillis === 0) {
    return [];
  }

  if (perCountMillis === 0) {
    if (options.numShipments != null && parseInt(options.numShipments, 10) >= 1) {
      return distributeEqualQuantities(fromMilliUnits(totalMillis), options.numShipments);
    }
    return [];
  }

  if (!options.allowRemainder) {
    const count = Math.max(1, Math.round(totalMillis / perCountMillis));
    return distributeEqualQuantities(fromMilliUnits(totalMillis), count);
  }

  const fullCount = Math.floor(totalMillis / perCountMillis);
  const quantities = Array.from({ length: fullCount }, () => fromMilliUnits(perCountMillis));
  const sumPreviousMillis = fullCount * perCountMillis;
  const remainderMillis = totalMillis - sumPreviousMillis;
  if (remainderMillis > 0) {
    quantities.push(fromMilliUnits(remainderMillis));
  }
  return quantities;
}

/**
 * Generates shipment schedule rows using exact 3-decimal precision.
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
  const totalQty = fromMilliUnits(toMilliUnits(totalProductQty));
  const perCount = fromMilliUnits(toMilliUnits(qtyPerCount));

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
 * Computes normalized 3-decimal totals, active qtyPerCount, divisibility flag, and shipment count.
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
      ? fromMilliUnits(toMilliUnits(totalProductQtyOverride))
      : fromMilliUnits(
          (items || []).reduce((sum, item) => sum + toMilliUnits(item.quantity), 0),
        );

  const activeItem =
    (items || []).find((i) => toMilliUnits(i.qtyPerCount) > 0) || (items || [])[0];
  const qtyPerCount = fromMilliUnits(toMilliUnits(activeItem?.qtyPerCount));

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
    existing.length > 0 && existing.some((s) => toMilliUnits(s.quantity) > 0);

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
 * 3-decimal shipment schedule (excluding preceding allocated quantities and capping at
 * maxAllowedForThisPc).
 *
 * Examples (76 MT across 3 shipments -> [25.333, 25.333, 25.334]):
 * - First PC: [25.333, 50.666, 76]
 * - Second PC after PC1 = 25.333: [25.333, 50.667]
 */
export function getAllowedPurchaseQuantities({
  salesContractQty = 0,
  qtyPerCount = 0,
  salesShipments = [],
  precedingAllocated = 0,
  maxAllowedForThisPc,
  allowRemainder = false,
} = {}) {
  const totalMillis = toMilliUnits(salesContractQty ?? 0);
  const perCountMillis = toMilliUnits(qtyPerCount ?? 0);

  const activeShipmentMillis = (salesShipments || [])
    .filter((s) => s && s.status !== "Cancelled")
    .map((s) => toMilliUnits(s.quantity ?? 0))
    .filter((m) => m > 0);

  const shipmentSumMillis = activeShipmentMillis.reduce((sum, m) => sum + m, 0);
  let shipmentMillisList = [];

  if (
    activeShipmentMillis.length > 0 &&
    (totalMillis <= 0 || shipmentSumMillis === totalMillis)
  ) {
    shipmentMillisList = activeShipmentMillis;
  } else if (totalMillis > 0 && perCountMillis > 0) {
    shipmentMillisList = distributeShipmentQuantities(
      fromMilliUnits(totalMillis),
      fromMilliUnits(perCountMillis),
      {
        allowRemainder: Boolean(allowRemainder),
        numShipments:
          activeShipmentMillis.length > 0
            ? activeShipmentMillis.length
            : undefined,
      },
    )
      .map((q) => toMilliUnits(q))
      .filter((m) => m > 0);
  } else if (activeShipmentMillis.length > 0) {
    shipmentMillisList = activeShipmentMillis;
  }

  if (shipmentMillisList.length === 0) {
    return [];
  }

  const hasExplicitMax =
    maxAllowedForThisPc !== undefined && maxAllowedForThisPc !== null;
  const maxMillis = hasExplicitMax
    ? Math.max(0, toMilliUnits(maxAllowedForThisPc))
    : null;
  if (maxMillis !== null && maxMillis === 0) {
    return [];
  }

  let toConsumeMillis = Math.max(0, toMilliUnits(precedingAllocated ?? 0));
  const remainingMillisList = [];

  for (const shipMillis of shipmentMillisList) {
    if (toConsumeMillis >= shipMillis) {
      toConsumeMillis -= shipMillis;
    } else if (toConsumeMillis > 0) {
      remainingMillisList.push(shipMillis - toConsumeMillis);
      toConsumeMillis = 0;
    } else {
      remainingMillisList.push(shipMillis);
    }
  }

  const allowedMillis = [];
  let cumulativeMillis = 0;

  for (const shipMillis of remainingMillisList) {
    cumulativeMillis += shipMillis;
    if (maxMillis !== null && cumulativeMillis > maxMillis) {
      break;
    }
    if (!allowedMillis.includes(cumulativeMillis)) {
      allowedMillis.push(cumulativeMillis);
    }
  }

  return allowedMillis.map((m) => fromMilliUnits(m));
}
