import { normalizeTruckCapacity } from "./truckCapacity";

export function normalizeTransportMode(value) {
  const token = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!token) return "";
  if (token === "rail" || token.includes("rail") || token.includes("wagon")) {
    return "Rail";
  }
  if (
    token === "sea" ||
    token === "ship" ||
    token === "bulk" ||
    token.includes("sea") ||
    token.includes("vessel")
  ) {
    return "Sea";
  }
  if (token === "air" || token.includes("air")) {
    return "Air";
  }
  if (token === "road" || token.includes("road") || token.includes("truck")) {
    return "Road";
  }
  return "";
}

export function resolveLogisticsTransportMode({
  logisticsTransportMode,
  salesContract,
  shipment,
  enquiry,
  quote,
} = {}) {
  if (quote?.wagonType || quote?.wagonCapacity) {
    return "Rail";
  }
  if (quote?.truckType || quote?.truckCapacity) {
    return "Road";
  }
  if (
    (Array.isArray(quote?.containerRates) && quote.containerRates.length > 0) ||
    quote?.containerType ||
    quote?.containerSize
  ) {
    return "Sea";
  }

  const sc =
    salesContract ||
    shipment?.salesContract ||
    enquiry?.salesContract ||
    null;

  const contractOriginMode = normalizeTransportMode(sc?.originTransportMode);
  const shipmentMode = normalizeTransportMode(
    shipment?.originTransportMode || shipment?.transportMode,
  );
  const enquiryMode = normalizeTransportMode(enquiry?.shipmentMode);
  const enquiryType = String(
    enquiry?.shipmentType ?? shipment?.shipmentType ?? "",
  )
    .trim()
    .toUpperCase();
  const isEnquiryWagon =
    enquiryType === "WAGON" ||
    enquiryType === "TRUCK_WAGON" ||
    enquiryType === "TRUCK + WAGON";

  if (
    contractOriginMode === "Rail" ||
    shipmentMode === "Rail" ||
    enquiryMode === "Rail" ||
    isEnquiryWagon
  ) {
    return "Rail";
  }

  const normalizedLogistics = normalizeTransportMode(logisticsTransportMode);
  if (normalizedLogistics) {
    return normalizedLogistics;
  }

  if (contractOriginMode) return contractOriginMode;
  if (shipmentMode) return shipmentMode;
  if (enquiryMode) return enquiryMode;
  const contractFallbackMode = normalizeTransportMode(sc?.transportMode);
  if (contractFallbackMode) return contractFallbackMode;

  return "Road";
}

export function getTransportModeDisplayLabel(transportMode) {
  const mode = normalizeTransportMode(transportMode) || "Road";
  if (mode === "Rail") return "Rail Logistics (Wagon)";
  return `${mode} Logistics`;
}

export function getTransportUnitLabel(transportMode, count = 0) {
  const mode = normalizeTransportMode(transportMode);
  const singular = Number(count) === 1;
  if (mode === "Rail") return singular ? "Wagon" : "Wagons";
  if (mode === "Road") return singular ? "Truck" : "Trucks";
  if (mode === "Air") return singular ? "Flight" : "Flights";
  return singular ? "Container" : "Containers";
}

export function formatQuoteEquipment(quote, transportModeHint = "") {
  if (!quote) return "";
  if (quote.wagonType || quote.wagonCapacity) {
    return [quote.wagonType, quote.wagonCapacity].filter(Boolean).join(" · ");
  }
  if (quote.truckType || quote.truckCapacity) {
    const cap = quote.truckCapacity ? normalizeTruckCapacity(quote.truckCapacity) : "";
    return [quote.truckType, cap].filter(Boolean).join(" · ");
  }
  if (quote.containerType || quote.containerSize) {
    return [quote.containerType, quote.containerSize].filter(Boolean).join(" · ");
  }
  const mode = normalizeTransportMode(transportModeHint || quote?.logistics?.transportMode);
  if (mode === "Rail") {
    return [quote.wagonType, quote.wagonCapacity].filter(Boolean).join(" · ") || quote.vehicleType || "";
  }
  return quote.vehicleType || "";
}

export function normalizeRoutePathList(value) {
  if (!value) return [];
  let items = [];
  if (Array.isArray(value)) {
    items = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      items = Array.isArray(parsed) ? parsed : trimmed.split(/[→,]+/);
    } catch {
      items = trimmed.split(/[→,]+/);
    }
  }
  return items
    .map((item) => String(item ?? "").replace(/→/g, "").trim().toUpperCase())
    .filter(Boolean);
}

export function formatRoutePath(value) {
  const stops = normalizeRoutePathList(value);
  return stops.length > 0 ? stops.join(" → ") : "";
}
