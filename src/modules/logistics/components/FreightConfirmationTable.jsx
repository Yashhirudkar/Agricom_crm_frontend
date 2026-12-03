import React from "react";
import { Truck } from "lucide-react";
import {
  formatEnquiryFreight,
  formatShipmentTypeDisplay,
  formatShipmentUnits,
  toAllCaps,
} from "@/utils/freightFormatters";

export default function FreightConfirmationTable({
  data,
  loading,
  highlightedRowId,
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 uppercase">
        <div className="h-8 w-8 rounded-full border-2 border-[#007aff] border-t-transparent animate-spin" />
        <p className="text-xs text-gray-400 font-semibold">
          LOADING FREIGHT CONFIRMATIONS...
        </p>
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center uppercase">
        <div className="h-14 w-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-4">
          <Truck className="h-7 w-7 text-gray-400" />
        </div>
        <p className="text-sm font-bold text-gray-700">
          NO CONFIRMED FREIGHT RECORDS
        </p>
        <p className="text-xs text-gray-400 mt-1">
          CONFIRMED ENQUIRIES WITH SAVED FREIGHT AMOUNT AND SHIPMENT UNITS WILL APPEAR HERE.
        </p>
      </div>
    );
  }

  const getOriginText = (e) => {
    if (e.shipmentMode === "SHIP") {
      return e.originPort
        ? `🚢 ${e.originPort}`
        : e.originCountryId
          ? `🌍 ${e.originCountryId}`
          : "—";
    }
    if (e.shipmentMode === "ROAD" || e.shipmentMode === "RAIL") {
      const parts = [e.originCity, e.originState, e.originCountryId].filter(Boolean);
      return parts.length > 0 ? parts.join(", ") : "—";
    }
    return e.originPort || e.originCity || e.originState || e.originCountryId || "—";
  };

  const getDestinationText = (e) => {
    if (e.shipmentMode === "SHIP") {
      return e.destinationPort || e.podPort || "—";
    }
    if (e.shipmentMode === "ROAD" || e.shipmentMode === "RAIL") {
      const parts = [e.destinationCity, e.destinationState, e.destinationCountry].filter(Boolean);
      return parts.length > 0 ? parts.join(", ") : "—";
    }
    return e.destinationPort || e.podPort || e.destinationCity || e.destinationState || e.destinationCountry || "—";
  };

  const getOrigins = (e) => {
    if (e.transportDetails?.length) {
      const routeOrigins = e.transportDetails.map((p) => p.origin).filter(Boolean);
      if (routeOrigins.length > 0) return routeOrigins;
    }
    if (e.origin && e.origin !== "—") return [e.origin];
    if (e.transportRoute?.origin) return [e.transportRoute.origin];
    const defaultOrigin = getOriginText(e);
    return defaultOrigin && defaultOrigin !== "—" ? [defaultOrigin] : ["—"];
  };

  const getDestinations = (e) => {
    if (e.transportDetails?.length) {
      const routeDests = e.transportDetails.map((d) => d.destination).filter(Boolean);
      if (routeDests.length > 0) return routeDests;
    }
    if (e.destination && e.destination !== "—") return [e.destination];
    if (e.transportRoute?.destination) return [e.transportRoute.destination];
    const destinations = e.destinations?.length
      ? e.destinations.map((d) => d.destination).filter(Boolean)
      : [getDestinationText(e)].filter((x) => x && x !== "—");
    return destinations.length ? destinations : ["—"];
  };

  const formatShortCreatorName = (fullName) => {
    if (!fullName) return "";
    const parts = String(fullName).trim().split(/\s+/);
    return parts[0].length > 10 ? parts[0].slice(0, 10) : parts[0];
  };

  return (
    <div className="w-full overflow-hidden">
      <table
        className="w-full table-fixed text-xs uppercase"
        style={{ tableLayout: "fixed", width: "100%" }}
      >
        <colgroup>
          <col style={{ width: "12%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "11%" }} />
          <col style={{ width: "13%" }} />
        </colgroup>
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/60">
            {[
              "ENQUIRY / PC NO.",
              "DATE",
              "PRODUCT",
              "QTY (MT)",
              "FROM",
              "TO",
              "SHIPMENT TYPE",
              "FREIGHT",
              "SHIPMENT UNITS",
            ].map((h) => (
              <th
                key={h}
                className={`h-11 ${
                  h === "QTY (MT)" ? "pl-2 pr-4" : "px-2"
                } py-2 font-semibold text-gray-500 tracking-wide whitespace-nowrap ${
                  h === "DATE" || h === "QTY (MT)" ? "text-center" : "text-left"
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {data.map((e, idx) => {
            const isHighlighted = highlightedRowId === e.id;
            const contractNumber = toAllCaps(e.purchaseContract?.contractNumber);
            const businessReference = toAllCaps(
              e.purchaseContract?.businessReference ||
                e.businessReference ||
                e.businessTransaction?.businessReference ||
                ""
            );
            const enquiryNoText = toAllCaps(e.enquiryNo);
            const fullCreatorName = toAllCaps(
              e.createdByName || e.creator?.name || ""
            );
            const shortCreatorName = toAllCaps(
              formatShortCreatorName(e.createdByName || e.creator?.name || "")
            );
            const dateDisplay = e.enquiryDate
              ? toAllCaps(
                  new Date(e.enquiryDate).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                )
              : "—";
            const productName = toAllCaps(e.product?.name);
            const origins = getOrigins(e);
            const originDisplay = toAllCaps(origins[0] || "—");
            const dests = getDestinations(e);
            const destDisplay = toAllCaps(dests[0] || "—");
            const shipmentTypeText = toAllCaps(
              formatShipmentTypeDisplay(e.shipmentType)
            );
            const incotermText = toAllCaps(
              e.incoterm || e.transportRoute?.incoterm || ""
            );
            const freightDisplay = toAllCaps(
              formatEnquiryFreight(
                e.freightAmount,
                e.freightCurrency,
                e.bidCurrency || "USD"
              )
            );
            const unitsDisplay = toAllCaps(formatShipmentUnits(e));

            return (
              <tr
                key={e.queueRowId || `fc_${e.id}_${idx}`}
                className={`transition-all duration-500 group hover:bg-gray-50/70 ${
                  isHighlighted ? "bg-blue-50/50 shadow-inner" : ""
                }`}
              >
                <td className="h-[44px] px-3 py-1 font-mono font-bold text-[#007aff]">
                  <div className="flex min-w-0 flex-col items-start leading-tight">
                    {contractNumber ? (
                      <>
                        <span
                          className="max-w-full truncate text-gray-900 font-bold"
                          title={contractNumber}
                        >
                          {contractNumber}
                        </span>
                        {businessReference ? (
                          <span
                            className="truncate text-[10px] text-indigo-600 font-normal"
                            title={businessReference}
                          >
                            {businessReference}
                          </span>
                        ) : enquiryNoText ? (
                          <span
                            className="truncate text-[10px] text-gray-400 font-normal"
                            title={`ENQ: ${enquiryNoText}`}
                          >
                            ENQ: {enquiryNoText}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span
                        className="max-w-full truncate"
                        title={enquiryNoText}
                      >
                        {enquiryNoText || "—"}
                      </span>
                    )}
                    {shortCreatorName && (
                      <span
                        className="max-w-full truncate font-sans text-[10px] font-medium text-gray-500"
                        title={`CREATED BY: ${fullCreatorName}`}
                      >
                        BY: {shortCreatorName}
                      </span>
                    )}
                  </div>
                </td>
                <td className="h-[44px] px-3 py-2 text-center text-gray-600 whitespace-nowrap">
                  {dateDisplay}
                </td>
                <td
                  className="h-[44px] px-2 py-2 text-gray-600 truncate"
                  title={productName}
                >
                  {productName || "—"}
                </td>
                <td className="h-[44px] pl-2 pr-4 py-2 text-center text-gray-800 font-bold tabular-nums">
                  {Number(e.quantity || 0).toLocaleString("en-IN")}
                </td>
                <td className="h-[44px] px-2 py-2 text-gray-600 truncate">
                  <div className="flex flex-col items-start">
                    <span
                      className="block max-w-full truncate rounded-sm bg-amber-100 px-1 font-semibold text-amber-900"
                      title={originDisplay}
                    >
                      {originDisplay}
                    </span>
                    {origins.length > 1 && (
                      <span className="text-[10px] text-blue-600 font-semibold">
                        +{origins.length - 1} MORE
                      </span>
                    )}
                  </div>
                </td>
                <td className="h-[44px] px-2 py-2 text-gray-600 truncate">
                  <div className="flex flex-col items-start">
                    <span
                      className="block max-w-full truncate rounded-sm bg-amber-100 px-1 font-semibold text-amber-900"
                      title={destDisplay}
                    >
                      {destDisplay}
                    </span>
                    {dests.length > 1 && (
                      <span className="text-[10px] text-blue-600 font-semibold">
                        +{dests.length - 1} MORE
                      </span>
                    )}
                  </div>
                </td>
                <td className="h-[44px] px-3 py-1 text-gray-600 whitespace-nowrap">
                  <div className="flex flex-col items-start gap-0.5">
                    {shipmentTypeText ? (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px]">
                        {shipmentTypeText}
                      </span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                    {incotermText && (
                      <span className="text-[10px] font-medium text-gray-500">
                        {incotermText}
                      </span>
                    )}
                  </div>
                </td>
                <td
                  className="h-[44px] px-2 py-2 whitespace-nowrap tabular-nums"
                  title={freightDisplay !== "—" ? freightDisplay : ""}
                >
                  {freightDisplay !== "—" ? (
                    <span className="font-bold text-gray-800">
                      {freightDisplay}
                    </span>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
                <td
                  className="h-[44px] px-2 py-2 whitespace-nowrap truncate"
                  title={unitsDisplay !== "—" ? unitsDisplay : ""}
                >
                  {unitsDisplay !== "—" ? (
                    <span className="font-semibold text-gray-700">
                      {unitsDisplay}
                    </span>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
