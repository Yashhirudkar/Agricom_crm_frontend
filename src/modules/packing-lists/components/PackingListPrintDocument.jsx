"use client";
/* eslint-disable @next/next/no-img-element */
import React from "react";

const COMPANY_CONFIG = {
  "AGRICOM IMPEX": {
    name: "AGRICOM IMPEX",
    logo: "/agricom impex.png",
    logoClass: "h-16 md:h-18 object-contain",
    address: "202, Amaltas Apartment, Rajnagar",
    city: "Nagpur (MH), India 440013",
    phone: "+91 712 2591130 / 34",
    email: "info@agricomimpex.com",
    website: "www.agricomimpex.com",
  },
  "AGRICOM IMPEX PRIVATE LIMITED": {
    name: "AGRICOM IMPEX PVT LTD",
    logo: "/agri_logo.png",
    logoClass: "h-16 md:h-18 object-contain scale-[1.5] origin-left",
    address: "202, Amaltas Apartment, Rajnagar",
    city: "Nagpur (MH), India 440013",
    phone: "+91 712 2591130 / 34",
    email: "info@agricomimpex.com",
    website: "www.agricomimpex.com",
  },
};

const resolveBackendUrl = (url) => {
  if (!url) return null;
  const str = String(url).trim();
  if (!str) return null;
  if (
    str.startsWith("http://") ||
    str.startsWith("https://") ||
    str.startsWith("data:") ||
    str.startsWith("blob:")
  ) {
    return str;
  }
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
  const backendBase = apiUrl.replace(/\/api\/?$/, "");
  const cleanPath = str.startsWith("/") ? str : `/${str}`;
  return `${backendBase}${cleanPath}`;
};

export default function PackingListPrintDocument({
  packingList,
  id = "packing-list-print-area",
}) {
  const [stampFailed, setStampFailed] = React.useState(false);
  const [signatureFailed, setSignatureFailed] = React.useState(false);

  if (!packingList) return null;

  const seller = packingList.sellerDetails || {};
  const consignee = packingList.consigneeDetails || {};
  const notifyParty = packingList.notifyPartyDetails || consignee;
  const buyerOther = packingList.buyerOtherThanConsignee || {};
  const goods = Array.isArray(packingList.goodsItems)
    ? packingList.goodsItems
    : [];
  const trucks = Array.isArray(packingList.truckNumbers)
    ? packingList.truckNumbers
    : [];
  const containers = Array.isArray(packingList.containerNumbers)
    ? packingList.containerNumbers.filter(Boolean)
    : [];
  const containerDetails = Array.isArray(
    packingList.metadata?.containerDetails
  )
    ? packingList.metadata.containerDetails
    : [];

  const isShipMovement = /SEA|SHIP|VESSEL|OCEAN|BULK|CONTAINER/i.test(
    `${packingList.carriageBy || ""} ${packingList.metadata?.shipmentMode || ""}`
  );
  const combinedVesselVoyage =
    packingList.metadata?.vesselVoyageName ||
    packingList.vesselVoyageName ||
    "";
  const vesselName =
    packingList.metadata?.vessel || packingList.vessel || "";
  const voyageNumber =
    packingList.metadata?.voyage || packingList.voyage || "";
  const vesselVoyageText =
    combinedVesselVoyage ||
    [vesselName, voyageNumber].filter(Boolean).join(" / ");
  const carriageByDisplay =
    packingList.carriageBy || (isShipMovement ? "SHIP" : "ROAD");

  const isCombinedGroupPackingList = Boolean(
    packingList.isMultiShipment ||
      packingList.stuffingGroupId ||
      packingList.stuffingGroupLink?.stuffingGroupId ||
      packingList.metadata?.isMultiShipment ||
      packingList.metadata?.stuffingGroupId ||
      (Array.isArray(packingList.stuffingIds) &&
        packingList.stuffingIds.length > 1) ||
      (Array.isArray(packingList.metadata?.stuffingIds) &&
        packingList.metadata.stuffingIds.length > 1) ||
      (Array.isArray(packingList.stuffingGroupLink?.shipmentIds) &&
        packingList.stuffingGroupLink.shipmentIds.length > 1) ||
      (Array.isArray(packingList.shipmentIds) &&
        packingList.shipmentIds.length > 1) ||
      (Array.isArray(packingList.metadata?.shipmentIds) &&
        packingList.metadata.shipmentIds.length > 1)
  );

  // Match company config from seller
  const sellerNameForHeader = (
    seller.name ||
    packingList.sellerName ||
    "AGRICOM IMPEX"
  ).toUpperCase();

  let selectedCompanyKey = "AGRICOM IMPEX";
  if (
    sellerNameForHeader.includes("PVT") ||
    sellerNameForHeader.includes("PRIVATE")
  ) {
    selectedCompanyKey = "AGRICOM IMPEX PRIVATE LIMITED";
  } else if (sellerNameForHeader.includes("AGRICOM IMPEX")) {
    selectedCompanyKey = "AGRICOM IMPEX";
  }

  const selectedCompany =
    COMPANY_CONFIG[selectedCompanyKey] ?? COMPANY_CONFIG["AGRICOM IMPEX"];

  const resolvedStampUrl = resolveBackendUrl(packingList.stampUrl);
  const resolvedSignatureUrl = resolveBackendUrl(packingList.signatureUrl);

  // Format date as DD.MM.YYYY matching the Export Invoice layout
  const formatDateWithDots = (dateStr) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${day}.${month}.${year}`;
    } catch {
      return dateStr;
    }
  };

  const formatWeight = (val, decimals = 3) => {
    const num = Number(val || 0);
    return num.toFixed(decimals);
  };

  const extractBagsCount = (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") {
      return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
    }
    const str = String(value).trim();
    if (!str) return null;
    const bagMatch = str.match(/(\d[\d,]*)\s+BAGS?\b/i);
    if (bagMatch) {
      return Number(bagMatch[1].replace(/,/g, ""));
    }
    const leadingMatch = str.match(/^\s*(\d[\d,]*)\b/);
    if (leadingMatch) {
      return Number(leadingMatch[1].replace(/,/g, ""));
    }
    return null;
  };

  const getItemBags = (item) => {
    const direct = item?.noOfBags ?? item?.totalBags ?? item?.bags ?? null;
    if (direct !== null && direct !== undefined && direct !== "") {
      const parsed = Number(direct);
      if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
    }
    const fromPackages = extractBagsCount(item?.noAndKindOfPackages);
    if (fromPackages !== null) return fromPackages;
    if (goods.length === 1) {
      const fromTotalPackages = extractBagsCount(packingList.totalPackages);
      if (fromTotalPackages !== null) return fromTotalPackages;
    }
    return null;
  };

  const trucksStr =
    trucks.length > 0
      ? trucks.join(" / ")
      : packingList.truckNo || packingList.truckNumber || "";

  const computedTotalQty = goods.reduce(
    (sum, it) => sum + Number(it.quantity || 0),
    0
  );
  const computedTotalNet = goods.reduce(
    (sum, it) => sum + Number(it.netWeight ?? it.quantity ?? 0),
    0
  );
  const computedTotalGross = goods.reduce(
    (sum, it) => sum + Number(it.grossWeight ?? it.netWeight ?? it.quantity ?? 0),
    0
  );

  const totalQty = Number(packingList.totalQuantity ?? computedTotalQty ?? 0);
  const totalNetWeight = Number(
    packingList.totalNetWeight ?? computedTotalNet ?? totalQty
  );
  const totalGrossWeight = Number(
    packingList.totalGrossWeight ?? computedTotalGross ?? totalNetWeight
  );

  const itemBagCounts = goods.map(getItemBags);
  const hasAnyItemBags = itemBagCounts.some((count) => count !== null);
  const computedTotalBags = itemBagCounts.reduce(
    (sum, count) => sum + (count || 0),
    0
  );
  const totalBagsDisplay = (() => {
    const directTotal = packingList.totalBags ?? packingList.noOfBags ?? null;
    if (directTotal !== null && directTotal !== undefined && directTotal !== "") {
      const parsed = Number(directTotal);
      if (Number.isFinite(parsed) && parsed > 0) {
        return String(Math.round(parsed));
      }
    }
    if (hasAnyItemBags && computedTotalBags > 0) {
      return String(Math.round(computedTotalBags));
    }
    const fromSummary = extractBagsCount(packingList.totalPackages);
    if (fromSummary !== null && fromSummary > 0) {
      return String(fromSummary);
    }
    return "—";
  })();

  const renderContainerSummary = () => {
    const validDetails = containerDetails.filter(
      (c) =>
        c?.containerNo ||
        c?.sealNo ||
        Number(c?.netWeight || 0) > 0 ||
        Number(c?.grossWeight || 0) > 0
    );
    if (validDetails.length === 0) return "";
    const lines = ["CONTAINER & WEIGHT SUMMARY :"];
    validDetails.forEach((c, idx) => {
      const parts = [
        `${idx + 1}. ${c.containerNo || "CONTAINER"}${c.containerSize ? ` (${c.containerSize})` : ""}`,
        c.sealNo ? `SEAL: ${c.sealNo}` : null,
        Number(c.netWeight || 0) > 0 ? `NET: ${Number(c.netWeight).toFixed(3)} MT` : null,
        Number(c.grossWeight || 0) > 0 ? `GROSS: ${Number(c.grossWeight).toFixed(3)} MT` : null,
      ].filter(Boolean);
      lines.push(parts.join(" | "));
    });
    return lines.join("\n");
  };

  // Format Seller Address matching Export Invoice layout
  const formatSellerAddress = (rawAddress) => {
    if (!rawAddress) {
      return "202, 2ND FLOOR,\nAMALTAS APPT, RAJNAGAR,\nNAGPUR, MAHARASHTRA 440013\nMAHARASHTRA , INDIA";
    }
    const str = String(rawAddress).trim();
    if (
      str.toUpperCase().includes("AMALTAS") ||
      str.toUpperCase().includes("RAJNAGAR")
    ) {
      return "202, 2ND FLOOR,\nAMALTAS APPT, RAJNAGAR,\nNAGPUR, MAHARASHTRA 440013\nMAHARASHTRA , INDIA";
    }
    return str.toUpperCase();
  };

  const stampTopArcId = `${id}-stampTopArc`;
  const stampBottomArcId = `${id}-stampBottomArc`;

  return (
    <div
      id={id}
      className="packing-list-a4 bg-white text-black mx-auto w-full max-w-[210mm] min-h-[297mm] px-[10mm] py-[8mm] box-border text-[11px] leading-[1.25] font-sans flex flex-col justify-between print:p-0 print:m-0 print:max-w-none print:w-full print:min-h-[280mm]"
      style={{
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
        fontFamily: "Tahoma, Calibri, Arial, Helvetica, sans-serif",
      }}
    >
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm 10mm 8mm 10mm;
          }
          html,
          body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            background-color: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-family: Tahoma, Calibri, Arial, Helvetica, sans-serif;
          }

          /* Hide CRM navigation, header, sidebar, toolbars, buttons, toaster */
          header,
          aside,
          nav,
          .no-print,
          .print-hidden,
          button,
          [role="navigation"],
          .sonner-toaster,
          [data-sonner-toaster] {
            display: none !important;
          }

          /* Neutralize modal backdrop if printing directly from modal */
          #packing-list-preview-backdrop {
            position: static !important;
            inset: auto !important;
            background: transparent !important;
            background-color: transparent !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
          }

          /* Reset all Next.js layout wrappers to allow normal print flow */
          #__next,
          main,
          div[class*="flex-1"] {
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            display: block !important;
          }

          /* Ensure the A4 packing list is visible and neatly formatted */
          #${id},
          .packing-list-a4 {
            width: 100% !important;
            max-width: 210mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            visibility: visible !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            min-height: 280mm !important;
          }

          .page-break-avoid {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* ========================================================= */}
      {/* LETTERHEAD HEADER                                         */}
      {/* ========================================================= */}
      <div
        className="mb-2.5 text-slate-900 page-break-avoid"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
      >
        <div className="flex justify-between items-center">
          <div>
            <img
              src={selectedCompany.logo}
              alt={selectedCompany.name}
              className={selectedCompany.logoClass}
            />
          </div>
          <div className="text-right text-[12px] text-gray-900 leading-tight">
            <h1 className="text-base font-bold text-gray-900 uppercase mb-0.5">
              {selectedCompany.name}
            </h1>
            <p>{selectedCompany.address}</p>
            <p>{selectedCompany.city}</p>
            <p>{selectedCompany.phone}</p>
            <p>{selectedCompany.email}</p>
          </div>
        </div>
        <div className="flex items-center mt-1 mb-3">
          <span className="text-[10px] text-gray-600 uppercase whitespace-nowrap leading-none font-medium">
            EXPORT &amp; IMPORT OF AGRICULTURAL COMMODITIES
          </span>
          <div className="flex-1 border-b border-gray-300 ml-3" />
        </div>
      </div>

      {/* ========================================================= */}
      {/* TOP TITLE OUTSIDE THE BORDER BOX                          */}
      {/* ========================================================= */}
      <div className="text-center font-bold text-[14px] tracking-wide uppercase text-black mt-7 mb-3">
        PACKING LIST
      </div>

      {/* Main Outer Box */}
      <div className="border border-black w-full flex flex-col bg-white">
        {/* ========================================================= */}
        {/* SECTION 1: SELLER (LEFT) & PACKING LIST / EXPORTER (RIGHT) */}
        {/* ========================================================= */}
        <div className="grid grid-cols-12 border-b border-black">
          {/* ---------------- LEFT HALF: SELLER (6 COLS) ---------------- */}
          <div className="col-span-6 border-r border-black px-1.5 py-1 flex flex-col justify-start">
            <div className="font-normal text-[10.5px] uppercase text-black">
              SELLER:
            </div>
            <div className="font-bold text-[11.5px] uppercase text-black">
              {seller.name || "AGRICOM IMPEX"}
            </div>
            <div className="whitespace-pre-line text-[11px] uppercase text-black leading-[1.25]">
              {formatSellerAddress(seller.address)}
            </div>
          </div>

          {/* ---------------- RIGHT HALF: 2 ROWS (6 COLS) ---------------- */}
          <div className="col-span-6 flex flex-col justify-between">
            {/* Row 1: Packing List No. & Date (Left) | EXPORTER REF (Right) */}
            <div className="grid grid-cols-12 border-b border-black min-h-[34px]">
              <div className="col-span-7 px-1.5 py-0.5 flex flex-col justify-between">
                <div className="flex justify-between text-[10px] text-black">
                  <span>Packing List No.</span>
                  <span className="pr-2">Packing List Date</span>
                </div>
                <div className="flex justify-between text-[11px] text-black font-normal">
                  <span>{packingList.packingListNumber || "—"}</span>
                  <span className="pr-1">
                    {formatDateWithDots(packingList.packingListDate)}
                  </span>
                </div>
              </div>
              <div className="col-span-5 px-1.5 py-0.5 flex flex-col justify-between">
                <div className="text-[10px] uppercase text-black">
                  EXPORTER REF:
                </div>
                <div className="text-[11px] uppercase text-black font-normal">
                  {packingList.exporterRef || "I.E.C. NO.0307027422"}
                </div>
              </div>
            </div>

            {/* Row 2: Seller's Order No. & Date */}
            <div className="px-1.5 py-1 flex-1 flex flex-col justify-start">
              <div className="text-[11px] text-black">
                Seller&apos;s Order No.&amp; Date
              </div>
              <div className="flex justify-between text-[11px] text-black mt-0.5 font-normal">
                <span>{packingList.sellerOrderNo || "—"}</span>
                <span className="pr-6">
                  {packingList.sellerOrderDate
                    ? `DATE : ${formatDateWithDots(packingList.sellerOrderDate)}`
                    : ""}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SECTION 2: CONSIGNEE/TRANSPORT (LEFT) & OTHER/BUYER/TERMS (RIGHT) */}
        {/* ========================================================= */}
        <div className="grid grid-cols-12 border-b border-black">
          {/* ---------------- LEFT HALF (6 COLS) ---------------- */}
          <div className="col-span-6 border-r border-black flex flex-col justify-between">
            {/* 2. CONSIGNEE & NOTIFY PARTY */}
            <div className="px-1.5 py-1.5 border-b border-black flex-1 flex flex-col justify-start min-h-[140px] space-y-2.5">
              {/* Consignee Row */}
              <div className="grid grid-cols-12 gap-1">
                <div className="col-span-4 font-normal text-[11px] text-black">
                  Consignee:
                </div>
                <div className="col-span-8 text-[11px] text-black leading-[1.25]">
                  <div className="font-normal uppercase">
                    {consignee.name || "—"}
                  </div>
                  {consignee.address && (
                    <div className="whitespace-pre-line uppercase">
                      {consignee.address}
                    </div>
                  )}
                  {consignee.taxId && (
                    <div className="uppercase">{consignee.taxId}</div>
                  )}
                </div>
              </div>

              {/* Notify Party Row */}
              <div className="grid grid-cols-12 gap-1 pb-1">
                <div className="col-span-4 font-normal text-[11px] text-black">
                  Notify Party:
                </div>
                <div className="col-span-8 text-[11px] text-black leading-[1.25]">
                  <div className="font-normal uppercase">
                    {notifyParty.name || consignee.name || "—"}
                  </div>
                  {(notifyParty.address || consignee.address) && (
                    <div className="whitespace-pre-line uppercase">
                      {notifyParty.address || consignee.address}
                    </div>
                  )}
                  {(notifyParty.taxId || consignee.taxId) && (
                    <div className="uppercase">
                      {notifyParty.taxId || consignee.taxId}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. TRANSPORT SUB-GRID (Inside Left Half, 2 columns) */}
            <div className="grid grid-cols-12 text-[11px]">
              {/* Row A: Carriage By | Place of Rec.by Pre-carrier */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-b border-black min-h-[28px]">
                <div className="text-[10px] text-black">Carriage By:</div>
                <div className="uppercase text-black">
                  {carriageByDisplay}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 border-b border-black min-h-[28px]">
                <div className="text-[10px] text-black">
                  Place of Rec.by Pre-carrier:
                </div>
                <div className="uppercase text-black">
                  {packingList.placeOfReceiptByPreCarrier ||
                    packingList.metadata?.placeOfReceiptByPreCarrier ||
                    packingList.metadata?.placeOfReceipt ||
                    ""}
                </div>
              </div>

              {/* Row B: TRUCK NO | Place of Loading */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-b border-black min-h-[28px]">
                <div className="text-[10px] uppercase text-black">
                  {isShipMovement ? "VESSEL / VOYAGE NO:" : "TRUCK NO:"}
                </div>
                <div className="uppercase text-black">
                  {isShipMovement
                    ? vesselVoyageText
                    : packingList.headerTruckNo || trucks.join(" / ") || ""}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 border-b border-black min-h-[28px]">
                <div className="text-[10px] text-black">Place of Loading:</div>
                <div className="uppercase text-black">
                  {packingList.placeOfLoading || "—"}
                </div>
              </div>

              {/* Row C: Place of Unloading | Final Destination */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-black min-h-[28px]">
                <div className="text-[10px] text-black">Place of Unloading</div>
                <div className="uppercase text-black">
                  {packingList.placeOfUnloading || "—"}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 min-h-[28px]">
                <div className="text-[10px] text-black">Final Destination</div>
                <div className="uppercase text-black">
                  {packingList.finalDestination || "—"}
                </div>
              </div>
            </div>
          </div>

          {/* ---------------- RIGHT HALF (6 COLS) ---------------- */}
          <div className="col-span-6 flex flex-col justify-between">
            {/* Other Ref. */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[26px]">
              <div className="text-[10px] text-black">Other Ref.</div>
              <div className="text-[11px] text-black">
                {packingList.otherRef || ""}
              </div>
            </div>

            {/* Row 4: Buyer if other than consignee: */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[55px]">
              <div className="text-[10px] text-black">
                Buyer if other than consignee:
              </div>
              <div className="text-[11px] text-black mt-0.5 whitespace-pre-line">
                {buyerOther.name
                  ? `${buyerOther.name}${
                      buyerOther.address ? `\n${buyerOther.address}` : ""
                    }`
                  : ""}
              </div>
            </div>

            {/* Row 5: Country of Origin of Goods */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[28px]">
              <div className="text-[10px] text-black">
                Country of Origin of Goods
              </div>
              <div className="text-[11px] uppercase text-black">
                {packingList.countryOfOrigin || ""}
              </div>
            </div>

            {/* Row 6: Country of Final Destination */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[28px]">
              <div className="text-[10px] text-black">
                Country of Final Destination
              </div>
              <div className="text-[11px] uppercase text-black">
                {packingList.countryOfFinalDestination || "—"}
              </div>
            </div>

            {/* Row 7: Terms of Delivery & Payments */}
            <div className="px-1.5 py-1 flex-1 flex flex-col justify-between min-h-[84px]">
              <div className="text-[10px] text-black">
                Terms of Delivery &amp; Payments
              </div>
              <div className="text-[11px] uppercase text-black whitespace-pre-line leading-[1.35] my-auto py-1">
                {packingList.termsOfDeliveryPayment || "—"}
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SECTION 3: GOODS, SPACER STRIP & WEIGHT TOTALS TABLE       */}
        {/* ========================================================= */}
        <div>
          <table className="w-full text-left border-collapse table-fixed">
            <colgroup>
              <col className="w-[20.833%]" />
              <col className="w-[15.167%]" />
              <col className="w-[32%]" />
              <col className="w-[10%]" />
              <col className="w-[11%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              {/* 1. EXACT DOUBLE-LINE SPACER STRIP */}
              <tr className="h-[10px]">
                <th
                  colSpan={1}
                  className="p-0 border-b border-r border-black h-[10px]"
                  style={{
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                ></th>
                <th
                  colSpan={5}
                  className="p-0 border-b border-black h-[10px]"
                  style={{
                    borderBottom: "1px solid #000",
                  }}
                ></th>
              </tr>

              {/* 2. GOODS TABLE HEADER ROW */}
              <tr className="text-[10.5px] font-normal text-black">
                <th
                  className="px-1.5 py-1 align-top font-normal border-b border-black"
                  style={{ borderBottom: "1px solid #000" }}
                >
                  {isCombinedGroupPackingList ? (
                    "Marks & Nos."
                  ) : (
                    <>
                      Mark &amp; Nos./
                      <br />
                      Container No.
                    </>
                  )}
                </th>
                <th
                  className="px-1.5 py-1 align-top font-normal border-b border-black"
                  style={{ borderBottom: "1px solid #000" }}
                >
                  No.&amp; kind of Pkgs.
                </th>
                <th
                  className="px-1.5 py-1 align-top font-normal border-r border-b border-black"
                  style={{
                    borderRight: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  Description of Goods
                </th>
                <th
                  className="px-1 py-1 text-center align-top font-normal border-r border-b border-black"
                  style={{
                    borderRight: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  Number of
                  <br />
                  Bags
                </th>
                <th
                  className="px-1 py-1 text-center align-top font-normal border-r border-b border-black"
                  style={{
                    borderRight: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  Gross Weight
                  <br />
                  (in MT)
                </th>
                <th
                  className="px-1.5 py-1 text-center align-top font-normal border-b border-black"
                  style={{ borderBottom: "1px solid #000" }}
                >
                  Net Weight
                  <br />
                  (in MT)
                </th>
              </tr>
            </thead>

            <tbody>
              {/* Goods Item Rows */}
              {goods.map((item, idx) => (
                <tr key={item.id || idx} className="text-[11px]">
                  {/* Col 1: Marks & Nos and transport identifiers */}
                  <td className="px-1.5 pt-2 pb-1 align-top whitespace-pre-line leading-[1.25]">
                    <div>
                      {item.marksAndNos ||
                        (isCombinedGroupPackingList ? "" : "BIG BAGS")}
                    </div>
                    {idx === 0 && (
                      <div className="mt-4 space-y-3">
                        {(isShipMovement ? vesselVoyageText : trucksStr) && (
                          <div>
                            <div className="font-bold uppercase">
                              {isShipMovement
                                ? "VESSEL / VOYAGE NO:"
                                : "TRUCK NO:"}
                            </div>
                            <div className="uppercase">
                              {isShipMovement ? vesselVoyageText : trucksStr}
                            </div>
                          </div>
                        )}
                        {containers.length > 0 && (
                          <div>
                            <div className="font-bold uppercase">
                              CONTAINER NO:
                            </div>
                            <div className="uppercase">
                              {containers.join("\n")}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Col 2: No. & kind of Pkgs */}
                  <td className="px-1.5 pt-2 pb-1 align-top whitespace-pre-line leading-[1.25] uppercase">
                    {item.noAndKindOfPackages ||
                      "22 BAGS\nPACKING:\nBIG BAGS"}
                  </td>

                  {/* Col 3: Description of Goods */}
                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top whitespace-pre-line leading-[1.25] uppercase"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {item.descriptionOfGoods || "COMMODITY"}
                  </td>

                  {/* Col 4: No. of Bags */}
                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top text-center whitespace-nowrap"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {itemBagCounts[idx] !== null ? itemBagCounts[idx] : "—"}
                  </td>

                  {/* Col 5: Gross Weight */}
                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top text-center whitespace-nowrap"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {formatWeight(
                      item.grossWeight ?? item.netWeight ?? item.quantity,
                      3
                    )}
                  </td>

                  {/* Col 6: Net Weight */}
                  <td className="px-1.5 pt-2 pb-1 align-top text-right whitespace-nowrap">
                    {formatWeight(item.netWeight ?? item.quantity, 3)}
                  </td>
                </tr>
              ))}

              {/* Container / Seal Details Box inside the Goods table (preserving spacing of Invoice layout) */}
              <tr className="text-[10px]">
                <td
                  colSpan={3}
                  className="px-1.5 pt-3 pb-2 border-r border-black align-bottom"
                  style={{
                    minHeight: "135px",
                    height: "135px",
                    borderRight: "1px solid #000",
                  }}
                >
                  <div className="whitespace-pre-line text-black leading-[1.28]">
                    {renderContainerSummary()}
                  </div>
                </td>
                <td
                  className="border-r border-black"
                  style={{ borderRight: "1px solid #000" }}
                ></td>
                <td
                  className="border-r border-black"
                  style={{ borderRight: "1px solid #000" }}
                ></td>
                <td></td>
              </tr>

              {/* ========================================================= */}
              {/* TOTAL ROW (QTY, NET WEIGHT, GROSS WEIGHT)                 */}
              {/* ========================================================= */}
              <tr className="font-bold text-[11px] leading-tight">
                <td
                  colSpan={3}
                  className="px-1.5 py-0.5 border-t border-b border-r border-black uppercase text-black"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                >
                  TOTAL
                </td>
                <td
                  className="px-1 py-0.5 border-t border-b border-r border-black text-center text-black whitespace-nowrap"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                >
                  {totalBagsDisplay}
                </td>
                <td
                  className="px-1 py-0.5 border-t border-b border-r border-black text-center text-black whitespace-nowrap"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                >
                  {formatWeight(totalGrossWeight, 3)}
                </td>
                <td
                  className="px-1.5 py-0.5 border-t border-b border-black text-right text-black whitespace-nowrap"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  {formatWeight(totalNetWeight, 3)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ========================================================= */}
        {/* SECTION 4: OPEN BOTTOM BOX (DECLARATION & STAMP/SIGN)     */}
        {/* ========================================================= */}
        <div className="px-1.5 pt-2 pb-2 page-break-avoid">
          <div className="grid grid-cols-12 items-end gap-2">
            {/* Declaration on Bottom Left */}
            <div className="col-span-8 text-[11px] text-black leading-[1.25] pb-1">
              DECLARATION: We declare that this Packing List shows the actual
              <br />
              packing details and weights of the goods described and that all
              particulars are true and correct.
            </div>

            {/* Stamp, Signature & Authorised Signatory on Right */}
            <div className="col-span-4 flex flex-col items-center">
              <div className="relative h-28 w-full flex items-center justify-center select-none">
                {resolvedStampUrl && !stampFailed ? (
                  <img
                    src={resolvedStampUrl}
                    alt="Company Stamp"
                    className="absolute inset-0 m-auto max-h-36 max-w-[155px] object-contain pointer-events-none"
                    style={{ mixBlendMode: "multiply" }}
                    onError={() => setStampFailed(true)}
                  />
                ) : (
                  <div
                    className="absolute inset-0 m-auto flex items-center justify-center pointer-events-none"
                    style={{ mixBlendMode: "multiply" }}
                  >
                    <svg
                      width="115"
                      height="115"
                      viewBox="0 0 120 120"
                      className="mx-auto select-none"
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r="55"
                        fill="none"
                        stroke="#1e293b"
                        strokeWidth="2.2"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="43"
                        fill="none"
                        stroke="#1e293b"
                        strokeWidth="1.2"
                      />
                      <defs>
                        <path
                          id={stampTopArcId}
                          d="M 21,60 A 39,39 0 1,1 99,60"
                          fill="none"
                        />
                        <path
                          id={stampBottomArcId}
                          d="M 99,60 A 39,39 0 0,1 21,60"
                          fill="none"
                        />
                      </defs>
                      <text
                        fill="#1e293b"
                        fontSize="9.5"
                        fontWeight="800"
                        letterSpacing="2.2"
                      >
                        <textPath
                          href={`#${stampTopArcId}`}
                          startOffset="50%"
                          textAnchor="middle"
                        >
                          AGRICOM IMPEX
                        </textPath>
                      </text>
                      <text
                        fill="#1e293b"
                        fontSize="9"
                        fontWeight="800"
                        letterSpacing="3"
                      >
                        <textPath
                          href={`#${stampBottomArcId}`}
                          startOffset="50%"
                          textAnchor="middle"
                        >
                          * NAGPUR *
                        </textPath>
                      </text>
                      <g transform="rotate(-8 60 60)">
                        <text
                          x="60"
                          y="63"
                          fill="#1e293b"
                          fontSize="19"
                          fontFamily="'Brush Script MT', 'Dancing Script', cursive, serif"
                          fontStyle="italic"
                          fontWeight="bold"
                          textAnchor="middle"
                        >
                          Spadia
                        </text>
                        <path
                          d="M 35,68 Q 60,72 85,65"
                          fill="none"
                          stroke="#1e293b"
                          strokeWidth="1.1"
                        />
                      </g>
                    </svg>
                  </div>
                )}

                {resolvedSignatureUrl && !signatureFailed && (
                  <img
                    src={resolvedSignatureUrl}
                    alt="Signature"
                    className="absolute inset-0 m-auto max-h-28 max-w-[195px] object-contain z-10 pointer-events-none"
                    style={{ mixBlendMode: "multiply" }}
                    onError={() => setSignatureFailed(true)}
                  />
                )}
              </div>

              <div className="text-center font-bold text-[11px] uppercase text-black pt-1">
                (AUTHORISED SIGNATORY)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* LETTERHEAD FOOTER (GREEN LINE)                            */}
      {/* ========================================================= */}
      <div
        className="mt-auto pt-2 border-t-2 border-[#8dc63f] text-center print:mx-0 print:mb-1 page-break-avoid"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
      >
        <p className="text-[11px] text-gray-500 font-medium">
          {selectedCompany.website || "www.agricomimpex.com"}
        </p>
      </div>
    </div>
  );
}
