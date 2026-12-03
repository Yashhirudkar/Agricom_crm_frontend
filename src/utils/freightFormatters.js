export function toAllCaps(value) {
  return value === null || value === undefined ? "" : String(value).toUpperCase();
}

export function normalizeEnquiryShipmentType(shipmentType) {
  if (typeof shipmentType !== "string") return "";
  return shipmentType
    .trim()
    .toUpperCase()
    .replace(/\s*\+\s*/g, "_");
}

export function formatShipmentTypeDisplay(shipmentType) {
  const normalized = normalizeEnquiryShipmentType(shipmentType);
  if (!normalized) return "";
  if (normalized === "TRUCK_WAGON") return "TRUCK + WAGON";
  return normalized;
}

export function getShipmentUnitFieldsConfig(shipmentType) {
  const normalized = normalizeEnquiryShipmentType(shipmentType);

  switch (normalized) {
    case "FCL":
      return [
        {
          name: "containerCount",
          label: "Total Containers",
          placeholder: "e.g. 18",
        },
      ];
    case "TRUCK":
      return [
        {
          name: "truckCount",
          label: "Total Trucks",
          placeholder: "e.g. 8",
        },
      ];
    case "WAGON":
      return [
        {
          name: "wagonCount",
          label: "Total Wagons",
          placeholder: "e.g. 22",
        },
      ];
    case "TRUCK_WAGON":
      return [
        {
          name: "truckCount",
          label: "Total Trucks",
          placeholder: "e.g. 5",
        },
        {
          name: "wagonCount",
          label: "Total Wagons",
          placeholder: "e.g. 12",
        },
      ];
    case "VESSEL":
      return [
        {
          name: "vesselCount",
          label: "Total Vessel Count",
          placeholder: "e.g. 1",
        },
      ];
    default:
      return [];
  }
}

export function formatEnquiryFreight(
  freightAmount,
  freightCurrency,
  fallbackCurrency = "USD",
) {
  if (freightAmount === null || freightAmount === undefined || freightAmount === "") {
    return "—";
  }
  const num = Number(freightAmount);
  if (!Number.isFinite(num)) return "—";
  const currency = String(freightCurrency || fallbackCurrency || "USD")
    .trim()
    .toUpperCase();
  const formattedAmount = num.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  return `${currency} ${formattedAmount}`;
}

function formatUnitCount(value, singular, plural) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return `${num.toLocaleString("en-US")} ${num === 1 ? singular : plural}`;
}

export function formatShipmentUnits(record) {
  if (!record) return "—";
  const normalized = normalizeEnquiryShipmentType(record.shipmentType);

  if (normalized === "FCL") {
    return formatUnitCount(record.containerCount, "Container", "Containers") || "—";
  }
  if (normalized === "TRUCK") {
    return formatUnitCount(record.truckCount, "Truck", "Trucks") || "—";
  }
  if (normalized === "WAGON") {
    return formatUnitCount(record.wagonCount, "Wagon", "Wagons") || "—";
  }
  if (normalized === "TRUCK_WAGON") {
    const parts = [
      formatUnitCount(record.truckCount, "Truck", "Trucks"),
      formatUnitCount(record.wagonCount, "Wagon", "Wagons"),
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" + ") : "—";
  }
  if (normalized === "VESSEL") {
    return formatUnitCount(record.vesselCount, "Vessel", "Vessels") || "—";
  }

  const fallbackParts = [
    formatUnitCount(record.containerCount, "Container", "Containers"),
    formatUnitCount(record.truckCount, "Truck", "Trucks"),
    formatUnitCount(record.wagonCount, "Wagon", "Wagons"),
    formatUnitCount(record.vesselCount, "Vessel", "Vessels"),
  ].filter(Boolean);
  return fallbackParts.length > 0 ? fallbackParts.join(" + ") : "—";
}
