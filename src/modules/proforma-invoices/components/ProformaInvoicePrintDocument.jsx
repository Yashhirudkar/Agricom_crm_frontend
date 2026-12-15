"use client";
/* eslint-disable @next/next/no-img-element */
import React from "react";
import { formatAmountInWords } from "@/modules/export-invoices/utils/amountInWords";
import {
  calculateAdvanceAmounts,
  parseAdvancePaymentTerm,
} from "../utils/advancePaymentUtils";
import {
  sanitizePiDeclaration,
  sanitizePiRemarks,
} from "../utils/proformaTextUtils";
import { resolveSellerExporterRef } from "@/utils/sellerExporterRef";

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
    iec: "0307027422",
    exporterRef: "I.E.C. NO.0307027422",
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
    iec: "ABBCA7540G",
    exporterRef: "I.E.C. NO.ABBCA7540G",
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

const cleanText = (val) =>
  val !== null && val !== undefined && String(val).trim() !== ""
    ? String(val).trim()
    : "";

export default function ProformaInvoicePrintDocument({
  pi,
  elementId = "proforma-invoice-print-area",
}) {
  const [stampFailed, setStampFailed] = React.useState(false);
  const [signatureFailed, setSignatureFailed] = React.useState(false);

  if (!pi) return null;

  const meta = pi.metadata && typeof pi.metadata === "object" ? pi.metadata : {};
  const currency = pi.currency || "USD";
  const seller = pi.sellerDetails || {};
  const defaultBuyer = pi.buyerDetails || {};
  const consignee =
    meta.consigneeDetails !== undefined ? meta.consigneeDetails || {} : defaultBuyer;
  const notifyParty =
    meta.notifyPartyDetails !== undefined
      ? meta.notifyPartyDetails || {}
      : defaultBuyer;
  const broker = pi.brokerDetails || null;
  const buyerOther =
    meta.buyerOtherThanConsignee !== undefined
      ? meta.buyerOtherThanConsignee || {}
      : broker?.name
        ? { name: `BROKER: ${broker.name}`, address: broker.country || "" }
        : {};
  const bank = pi.bankDetails || {};

  const rawGoods =
    Array.isArray(pi.goodsItems) && pi.goodsItems.length > 0
      ? pi.goodsItems
      : [
        {
          id: 1,
          productName: pi.productName || "",
          hsCode: meta.hsCode || "",
          origin: pi.origin || pi.originCountry || "",
          quality: pi.quality || "",
          marking: pi.marking || "",
          descriptionOfGoods: [
            pi.productName ? String(pi.productName).toUpperCase() : "",
            pi.quality,
            pi.origin ? `${String(pi.origin).toUpperCase()} ORIGIN` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          noAndKindOfPackages: [pi.bagType, pi.packingType]
            .filter(Boolean)
            .join("\n"),
          quantity: Number(pi.quantity || 0),
          rate: Number(pi.unitPrice || 0),
          amount: Number(pi.contractValue ?? pi.totalAmount ?? 0),
        },
      ];

  const goods = rawGoods.map((item, idx) => {
    const baseDesc = cleanText(item.descriptionOfGoods);
    const fallbackDesc = [
      item.productName ? String(item.productName).toUpperCase() : "",
      cleanText(item.hsCode)
        ? `HS CODE : ${cleanText(item.hsCode).toUpperCase()}`
        : "",
      cleanText(item.quality),
      cleanText(item.origin)
        ? `${cleanText(item.origin).toUpperCase()} ORIGIN`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const descParts = [baseDesc || fallbackDesc].filter(Boolean);
    const upperDesc = descParts.join("\n").toUpperCase();
    const itemHsCode = cleanText(item.hsCode);
    const itemQuality = cleanText(item.quality);
    const itemOrigin = cleanText(item.origin);

    if (baseDesc) {
      if (itemHsCode && !upperDesc.includes(itemHsCode.toUpperCase())) {
        descParts.push(`HS CODE : ${itemHsCode.toUpperCase()}`);
      }
      if (itemQuality && !upperDesc.includes(itemQuality.toUpperCase())) {
        descParts.push(itemQuality.toUpperCase());
      }
      if (itemOrigin && !upperDesc.includes(itemOrigin.toUpperCase())) {
        descParts.push(`${itemOrigin.toUpperCase()} ORIGIN`);
      }
    }

    const pkgText =
      item.noAndKindOfPackages !== undefined
        ? cleanText(item.noAndKindOfPackages)
        : [item.bagType, item.packingType].filter(Boolean).join("\n");

    const marksText =
      item.marksAndNos !== undefined
        ? cleanText(item.marksAndNos)
        : cleanText(item.marking ?? pi.marking);

    return {
      id: item.id || idx + 1,
      marksAndNos: marksText,
      noAndKindOfPackages: pkgText,
      descriptionOfGoods: descParts.join("\n"),
      quantity: Number(item.quantity || 0),
      rate: Number(item.rate || 0),
      amount: Number(item.amount || 0),
    };
  });

  const resolvedContractValue = Number(
    pi.contractValue ?? pi.totalAmount ?? 0,
  );
  const resolvedAdvPct =
    pi.salesContract?.advancePercentage != null
      ? Number(pi.salesContract.advancePercentage)
      : pi.advancePercentage != null
        ? Number(pi.advancePercentage)
        : parseAdvancePaymentTerm(pi.paymentTerms).advancePercentage;
  const computedBreakdown = calculateAdvanceAmounts(
    resolvedContractValue,
    resolvedAdvPct,
  );
  const advancePercentage = computedBreakdown.advancePercentage;
  const advanceAmount = computedBreakdown.advanceAmount;
  const hasAdvancePayment = advancePercentage > 0 && advanceAmount > 0;

  const sellerNameForHeader = (
    seller.name ||
    pi.sellerName ||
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

  const resolvedStampUrl = resolveBackendUrl(pi.stampUrl);
  const resolvedSignatureUrl = resolveBackendUrl(pi.signatureUrl);

  const rawCurrency = (currency || "USD").toUpperCase().trim();
  const currencyLabel =
    rawCurrency === "EUR" || rawCurrency === "EURO" ? "EURO" : rawCurrency;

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

  const formatNumber = (val, decimals = 2, useCommas = false) => {
    const num = Number(val || 0);
    if (!useCommas) {
      return num.toFixed(decimals);
    }
    return num.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };

  const renderBankDetails = () => {
    const domestic =
      bank.domesticBank ||
      (bank.domesticBankName ||
        bank.bankName ||
        bank.accountNumber ||
        bank.swiftCode ||
        bank.accountName ||
        bank.beneficiaryName
        ? {
          bankName: bank.domesticBankName || bank.bankName || "",
          accountNumber: bank.domesticAccountNumber || bank.accountNumber || "",
          swiftCode: bank.domesticSwiftCode || bank.swiftCode || "",
          bankAddress:
            bank.domesticBankAddress ||
            bank.branchAddress ||
            bank.branch ||
            bank.address ||
            "",
          accountName: bank.accountName || bank.beneficiaryName || "",
        }
        : null);

    const nostro =
      bank.nostroBank ||
      (bank.nostroBankName
        ? {
          bankName: bank.nostroBankName,
          accountName: bank.nostroAccountName,
          accountNumber: bank.nostroAccountNumber || bank.nostroAccountNo,
          swiftCode: bank.nostroSwiftCode,
          bankAddress: bank.nostroBankAddress || bank.nostroAddress,
        }
        : null);

    const benef =
      domestic?.accountName || bank.accountName || bank.beneficiaryName || "";

    const formatAddressInlineTwoLines = (addr) => {
      if (!addr || !String(addr).trim()) return "";
      const parts = String(addr)
        .split(/\r?\n/)
        .map((l) => l.trim().replace(/,+$/, ""))
        .filter(Boolean);

      if (parts.length <= 2) {
        return `ADDRESS : ${parts.join(", ")}`;
      }

      const mid = Math.ceil(parts.length / 2);
      const line1 = parts.slice(0, mid).join(", ") + ",";
      const line2 = parts.slice(mid).join(", ");
      return `ADDRESS : ${line1}\n          ${line2}`;
    };

    const domesticAddrBlock = formatAddressInlineTwoLines(
      domestic?.bankAddress,
    );

    if (nostro && (cleanText(nostro.bankName) || cleanText(nostro.accountNumber))) {
      const lines = [
        "NOSTRO BANK DETAILS ",
        nostro.bankName || "",
        `ACCOUNT NO. : ${nostro.accountNumber || ""}`,
        `SWIFT CODE  : ${nostro.swiftCode || ""}`,
        "BENEFICIARY FOR FURTHER CREDIT TO :",
        benef,
        `BANK NAME        : ${domestic?.bankName || ""}`,
        `ACCOUNT NO.      : ${domestic?.accountNumber || ""}`,
        `SWIFT CODE       : ${domestic?.swiftCode || ""}`,
      ];
      if (domesticAddrBlock) lines.push(domesticAddrBlock);
      return lines.join("\n");
    }

    if (
      domestic &&
      (cleanText(domestic.bankName) ||
        cleanText(domestic.accountNumber) ||
        cleanText(domestic.swiftCode) ||
        cleanText(benef) ||
        cleanText(domesticAddrBlock))
    ) {
      const lines = [
        "BANK DETAILS :",
        `BENEFICIARY NAME : ${benef}`,
        `BANK NAME        : ${domestic.bankName || ""}`,
        `ACCOUNT NO.      : ${domestic.accountNumber || ""}`,
        `SWIFT CODE       : ${domestic.swiftCode || ""}`,
      ];
      if (domesticAddrBlock) lines.push(domesticAddrBlock);
      return lines.join("\n");
    }

    if (
      cleanText(bank.formattedText) ||
      cleanText(bank.bankDetailsText) ||
      cleanText(bank.additionalDetails)
    ) {
      return (
        bank.formattedText || bank.bankDetailsText || bank.additionalDetails
      );
    }

    return "";
  };

  const chargeableAmount = resolvedContractValue;
  const isWholeChargeable = Number(chargeableAmount) % 1 === 0;
  const chargeableDisplay = isWholeChargeable
    ? String(Number(chargeableAmount))
    : formatNumber(chargeableAmount, 2);

  const amountInWordsRaw =
    chargeableAmount > 0 ? formatAmountInWords(chargeableAmount, currency) : "";
  const formatWordsDisplay = () => {
    if (!amountInWordsRaw) return "";
    let w = amountInWordsRaw.trim().toUpperCase();
    if (!w.startsWith(currencyLabel) && !w.startsWith(rawCurrency)) {
      w = `${currencyLabel} ${w}`;
    }
    if (!w.endsWith(".")) {
      w = `${w}.`;
    }
    return w;
  };
  const wordsDisplay = formatWordsDisplay();

  const certificationText = sanitizePiDeclaration(pi.declaration);

  const formatSellerAddress = (rawAddress) => {
    if (!cleanText(rawAddress)) {
      return "";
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

  const bankDetailsText = renderBankDetails();
  const bankDetailsLines = bankDetailsText ? bankDetailsText.split("\n") : [];
  const beneficiaryBlockIndex = bankDetailsLines.findIndex((line) =>
    line.trim().startsWith("BENEFICIARY FOR FURTHER CREDIT TO"),
  );

  const mappedSellerRef = resolveSellerExporterRef(seller.name);
  const exporterRef = mappedSellerRef?.exporterRef || cleanText(pi.exporterRef);
  const carriageBy = cleanText(
    meta.carriageBy !== undefined ? meta.carriageBy : pi.transportMode,
  );
  const preCarrier = cleanText(
    meta.placeOfReceiptByPreCarrier !== undefined
      ? meta.placeOfReceiptByPreCarrier
      : meta.placeOfReceipt,
  );
  const carrierNumber = cleanText(meta.truckNo || meta.vesselVoyageName);
  const isShipMovement = /SEA|SHIP|VESSEL|OCEAN|BULK|CONTAINER/i.test(
    carriageBy,
  );
  const placeOfLoading = cleanText(meta.placeOfLoading);
  const placeOfUnloading = cleanText(meta.placeOfUnloading);
  const finalDestination = cleanText(pi.destination);
  const countryOfFinalDestination = cleanText(
    meta.countryOfFinalDestination !== undefined
      ? meta.countryOfFinalDestination
      : pi.destination,
  );
  const deliveryText = cleanText(
    meta.deliveryText !== undefined ? meta.deliveryText : pi.incoterm,
  );
  const paymentTermsText = cleanText(pi.paymentTerms);
  const termsOfDeliveryPayment =
    meta.termsOfDeliveryPayment !== undefined
      ? cleanText(meta.termsOfDeliveryPayment)
      : [
        deliveryText ? `DELIVERY: ${deliveryText}` : "",
        paymentTermsText ? `PAYMENT: ${paymentTermsText}` : "",
      ]
        .filter(Boolean)
        .join("\n");

  const remarksText = sanitizePiRemarks(pi.remarks);
  const additionalNotesText = cleanText(meta.additionalNotes);
  const buyerOtherText = [
    cleanText(buyerOther.name),
    cleanText(buyerOther.address),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div
      id={elementId}
      className="export-invoice-a4 bg-white text-black mx-auto w-full max-w-[210mm] min-h-[297mm] px-[10mm] py-[6mm] box-border text-[11px] leading-[1.22] font-sans flex flex-col justify-between print:p-0 print:m-0 print:max-w-none print:w-full print:min-h-[278mm]"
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
            margin: 0 10mm 5mm 10mm;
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

          #invoice-preview-backdrop {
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

          #__next,
          main,
          div[class*="flex-1"]:not(.pi-flex-keep) {
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            display: block !important;
          }

          #${elementId},
          .export-invoice-a4 {
            width: 100% !important;
            max-width: 210mm !important;
            margin: 0 auto !important;
            padding: 3mm 0 0 0 !important;
            box-shadow: none !important;
            border: none !important;
            visibility: visible !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            min-height: 278mm !important;
          }

          #${elementId} .pi-flex-keep {
            display: flex !important;
            flex-direction: column !important;
            flex: 1 1 0% !important;
            height: auto !important;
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
        className="mb-1.5 text-slate-900 page-break-avoid"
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
          <div className="text-right text-[11.5px] text-gray-900 leading-tight">
            <h1 className="text-base font-bold text-gray-900 uppercase mb-0.5">
              {selectedCompany.name}
            </h1>
            <p>{selectedCompany.address}</p>
            <p>{selectedCompany.city}</p>
            <p>{selectedCompany.phone}</p>
            <p>{selectedCompany.email}</p>
          </div>
        </div>
        <div className="flex items-center mt-1 mb-1.5">
          <span className="text-[10px] text-gray-600 uppercase whitespace-nowrap leading-none font-medium">
            EXPORT &amp; IMPORT OF AGRICULTURAL COMMODITIES
          </span>
          <div className="flex-1 border-b border-gray-300 ml-3" />
        </div>
      </div>

      {/* ========================================================= */}
      {/* TOP TITLE                                                 */}
      {/* ========================================================= */}
      <div className="text-center font-bold text-[14px] tracking-wide uppercase text-black mt-2 mb-1.5">
        PROFORMA INVOICE
      </div>

      {/* Main Outer Box (Fixed Commercial Document Layout) */}
      <div
        className="pi-flex-keep border border-black w-full flex-1 flex flex-col mb-1 bg-white"
        style={{ textTransform: "uppercase" }}
      >
        {/* ========================================================= */}
        {/* SECTION 1: SELLER (LEFT) & PI NO / EXPORTER / ORDER       */}
        {/* ========================================================= */}
        <div className="grid grid-cols-12 border-b border-black">
          <div className="col-span-6 border-r border-black px-1.5 py-1 flex flex-col justify-start">
            <div className="font-normal text-[10.5px] uppercase text-black">
              SELLER:
            </div>
            <div className="font-bold text-[11.5px] uppercase text-black">
              {seller.name || "AGRICOM IMPEX"}
            </div>
            <div className="whitespace-pre-line text-[11px] uppercase text-black leading-[1.25]">
              {formatSellerAddress(seller.address) || "\u00A0"}
            </div>
          </div>

          <div className="col-span-6 flex flex-col justify-between">
            {/* Row 1: PI No. & Date (Left) | EXPORTER REF (Right) */}
            <div className="grid grid-cols-12 border-b border-black min-h-[34px]">
              <div className="col-span-7 px-1.5 py-0.5 flex flex-col justify-between">
                <div className="flex justify-between text-[10px] text-black">
                  <span>PI No.</span>
                  <span className="pr-2">PI Date</span>
                </div>
                <div className="flex justify-between text-[11px] text-black font-normal">
                  <span>{cleanText(pi.piNumber) || "\u00A0"}</span>
                  <span className="pr-1">
                    {formatDateWithDots(pi.piDate) || "\u00A0"}
                  </span>
                </div>
              </div>
              <div className="col-span-5 px-1.5 py-0.5 flex flex-col justify-between">
                <div className="text-[10px] uppercase text-black">
                  EXPORTER REF:
                </div>
                <div className="text-[11px] uppercase text-black font-normal">
                  {exporterRef || "\u00A0"}
                </div>
              </div>
            </div>

            {/* Row 2: Seller's Order No. & Date */}
            <div className="px-1.5 py-1 flex-1 flex flex-col justify-start">
              <div className="text-[11px] text-black">
                Seller&apos;s Order No.&amp; Date
              </div>
              <div className="flex justify-between text-[11px] text-black mt-0.5 font-normal">
                <span>{cleanText(pi.contractNumber) || "\u00A0"}</span>
                <span className="pr-6">
                  {pi.contractDate
                    ? `DATE : ${formatDateWithDots(pi.contractDate)}`
                    : "\u00A0"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SECTION 2: CONSIGNEE/TRANSPORT & OTHER/BUYER/TERMS        */}
        {/* ========================================================= */}
        <div className="grid grid-cols-12 border-b border-black">
          {/* ---------------- LEFT HALF (6 COLS) ---------------- */}
          <div className="col-span-6 border-r border-black flex flex-col justify-between">
            {/* Consignee & Notify Party */}
            <div className="px-1.5 py-1 border-b border-black flex-1 flex flex-col justify-start min-h-[100px] space-y-1.5">
              {/* Consignee Row */}
              <div className="grid grid-cols-12 gap-1">
                <div className="col-span-4 font-normal text-[11px] text-black">
                  Consignee:
                </div>
                <div className="col-span-8 text-[11px] text-black leading-[1.25]">
                  <div className="font-normal uppercase">
                    {cleanText(consignee.name) || "\u00A0"}
                  </div>
                  <div className="whitespace-pre-line uppercase">
                    {cleanText(consignee.address) || "\u00A0"}
                  </div>
                  {cleanText(consignee.taxId) ? (
                    <div className="uppercase">{consignee.taxId}</div>
                  ) : null}
                </div>
              </div>

              {/* Notify Party Row */}
              <div className="grid grid-cols-12 gap-1 pb-1">
                <div className="col-span-4 font-normal text-[11px] text-black">
                  Notify Party:
                </div>
                <div className="col-span-8 text-[11px] text-black leading-[1.25]">
                  <div className="font-normal uppercase">
                    {cleanText(notifyParty.name) || "\u00A0"}
                  </div>
                  <div className="whitespace-pre-line uppercase">
                    {cleanText(notifyParty.address) || "\u00A0"}
                  </div>
                  {cleanText(notifyParty.taxId) ? (
                    <div className="uppercase">{notifyParty.taxId}</div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Transport Sub-Grid (Always Fixed 3 Rows x 2 Columns) */}
            <div className="grid grid-cols-12 text-[11px]">
              {/* Row A: Carriage By | Place of Rec. by Pre-carrier */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-b border-black min-h-[24px]">
                <div className="text-[10px] text-black">Carriage By:</div>
                <div className="uppercase text-black">
                  {carriageBy || "\u00A0"}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 border-b border-black min-h-[24px]">
                <div className="text-[10px] text-black">
                  Place of Rec.by Pre-carrier:
                </div>
                <div className="uppercase text-black">
                  {preCarrier || "\u00A0"}
                </div>
              </div>

              {/* Row B: TRUCK NO / VESSEL VOYAGE | Place of Loading */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-b border-black min-h-[24px]">
                <div className="text-[10px] uppercase text-black">
                  {isShipMovement ? "VESSEL / VOYAGE NO:" : "TRUCK NO:"}
                </div>
                <div className="uppercase text-black">
                  {carrierNumber || "\u00A0"}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 border-b border-black min-h-[24px]">
                <div className="text-[10px] text-black">Place of Loading:</div>
                <div className="uppercase text-black">
                  {placeOfLoading || "\u00A0"}
                </div>
              </div>

              {/* Row C: Place of Unloading | Final Destination */}
              <div className="col-span-5 px-1.5 py-0.5 border-r border-black min-h-[24px]">
                <div className="text-[10px] text-black">Place of Unloading</div>
                <div className="uppercase text-black">
                  {placeOfUnloading || "\u00A0"}
                </div>
              </div>
              <div className="col-span-7 px-1.5 py-0.5 min-h-[24px]">
                <div className="text-[10px] text-black">Final Destination</div>
                <div className="uppercase text-black">
                  {finalDestination || "\u00A0"}
                </div>
              </div>
            </div>
          </div>

          {/* ---------------- RIGHT HALF (6 COLS - Fixed 5 Rows) ---------------- */}
          <div className="col-span-6 flex flex-col justify-between">
            {/* Row 1: Other Ref. */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[22px]">
              <div className="text-[10px] text-black">Other Ref.</div>
              <div className="text-[11px] text-black">
                {cleanText(meta.otherRef) || "\u00A0"}
              </div>
            </div>

            {/* Row 2: Buyer if other than consignee */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[40px]">
              <div className="text-[10px] text-black">
                Buyer if other than consignee:
              </div>
              <div className="text-[11px] text-black mt-0.5 whitespace-pre-line">
                {buyerOtherText || "\u00A0"}
              </div>
            </div>

            {/* Row 3: Country of Origin of Goods */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[24px]">
              <div className="text-[10px] text-black">
                Country of Origin of Goods
              </div>
              <div className="text-[11px] uppercase text-black">
                {cleanText(pi.originCountry) || "\u00A0"}
              </div>
            </div>

            {/* Row 4: Country of Final Destination */}
            <div className="px-1.5 py-0.5 border-b border-black min-h-[24px]">
              <div className="text-[10px] text-black">
                Country of Final Destination
              </div>
              <div className="text-[11px] uppercase text-black">
                {countryOfFinalDestination || "\u00A0"}
              </div>
            </div>

            {/* Row 5: Terms of Delivery & Payments */}
            <div className="px-1.5 py-0.5 flex-1 flex flex-col justify-between min-h-[68px]">
              <div className="text-[10px] text-black">
                Terms of Delivery &amp; Payments
              </div>
              <div className="text-[11px] uppercase text-black whitespace-pre-line leading-[1.35] my-auto py-1">
                {termsOfDeliveryPayment || "\u00A0"}
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SECTION 3: GOODS, BANK & TOTAL TABLE                      */}
        {/* ========================================================= */}
        <div className="pi-flex-keep flex-1 flex flex-col">
          <table
            className="w-full flex-1 text-left border-collapse table-fixed"
            style={{ height: "100%" }}
          >
            <colgroup>
              <col className="w-[20.833%]" />
              <col className="w-[15.167%]" />
              <col className="w-[32%]" />
              <col className="w-[10%]" />
              <col className="w-[11%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              <tr className="h-[6px]">
                <th
                  colSpan={1}
                  className="p-0 border-b border-r border-black h-[6px]"
                  style={{
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                ></th>
                <th
                  colSpan={5}
                  className="p-0 border-b border-black h-[6px]"
                  style={{ borderBottom: "1px solid #000" }}
                ></th>
              </tr>

              <tr className="text-[10.5px] font-normal text-black h-[1px]">
                <th
                  className="px-1.5 py-1 align-top font-normal border-b border-black"
                  style={{ borderBottom: "1px solid #000" }}
                >
                  Mark &amp; Nos./
                  <br />
                  Container No.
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
                  Quantity
                  <br />
                  in MT
                </th>
                <th
                  className="px-1 py-1 text-center align-top font-normal border-r border-b border-black"
                  style={{
                    borderRight: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  Rate in
                  <br />
                  {currencyLabel} per MT
                </th>
                <th
                  className="px-1.5 py-1 text-center align-top font-normal border-b border-black"
                  style={{ borderBottom: "1px solid #000" }}
                >
                  Amount
                  <br />
                  in {currencyLabel}
                </th>
              </tr>
            </thead>

            <tbody>
              {/* Goods Item Rows (First Amount = Contract Value) */}
              {goods.map((item, idx) => (
                <tr key={item.id || idx} className="text-[11px] h-[1px]">
                  <td className="px-1.5 pt-2 pb-1 align-top whitespace-pre-line leading-[1.25]">
                    {item.marksAndNos || "\u00A0"}
                  </td>

                  <td className="px-1.5 pt-2 pb-1 align-top whitespace-pre-line leading-[1.25] uppercase">
                    {item.noAndKindOfPackages || "\u00A0"}
                  </td>

                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top whitespace-pre-line leading-[1.25] uppercase"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {item.descriptionOfGoods || "\u00A0"}
                  </td>

                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top text-center whitespace-nowrap"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {formatNumber(item.quantity, 0)}
                  </td>

                  <td
                    className="px-1.5 pt-2 pb-1 border-r border-black align-top text-center whitespace-nowrap"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    {formatNumber(item.rate, 2)}
                  </td>

                  <td className="px-1.5 pt-2 pb-1 align-top text-right whitespace-nowrap">
                    {formatNumber(item.amount, 2)}
                  </td>
                </tr>
              ))}

              {/* Advance Payment Line & Second Amount = Advance Amount */}
              {hasAdvancePayment && (
                <tr className="text-[11px] font-bold h-[1px]">
                  <td className="px-1.5 pt-1 pb-1 align-top">{"\u00A0"}</td>
                  <td className="px-1.5 pt-1 pb-1 align-top">{"\u00A0"}</td>
                  <td
                    className="px-1.5 pt-1 pb-1 border-r border-black align-top uppercase leading-[1.25] font-bold"
                    style={{ borderRight: "1px solid #000" }}
                  >
                    ADVANCE PAYMENT
                  </td>
                  <td
                    className="px-1.5 pt-1 pb-1 border-r border-black align-top"
                    style={{ borderRight: "1px solid #000" }}
                  ></td>
                  <td
                    className="px-1.5 pt-1 pb-1 border-r border-black align-top"
                    style={{ borderRight: "1px solid #000" }}
                  ></td>
                  <td className="px-1.5 pt-1 pb-1 align-top text-right whitespace-nowrap font-bold">
                    {formatNumber(advanceAmount, 2)}
                  </td>
                </tr>
              )}

              {/* Bank Details Row inside the Goods table */}
              <tr className="text-[10px] h-full">
                <td
                  colSpan={3}
                  className="px-1.5 pt-3 pb-2 border-r border-black align-bottom"
                  style={{
                    minHeight: "140px",
                    borderRight: "1px solid #000",
                  }}
                >
                  <div
                    className="whitespace-pre-line text-black leading-[1.28]"
                    style={{ textTransform: "uppercase" }}
                  >
                    {bankDetailsLines.length > 0
                      ? bankDetailsLines.map((line, index) => {
                        const isNostroHeading =
                          line.trim() === "NOSTRO BANK DETAILS";
                        const isBeneficiaryBlock =
                          beneficiaryBlockIndex >= 0 &&
                          index >= beneficiaryBlockIndex &&
                          index <= beneficiaryBlockIndex + 1;
                        const accountOrSwiftMatch = line.match(
                          /^(\s*(?:ACCOUNT NO\.?|SWIFT CODE)\s*:\s*)(\s*)(.*)$/i,
                        );

                        return (
                          <span
                            key={`${line}-${index}`}
                            className={
                              isNostroHeading || isBeneficiaryBlock
                                ? "font-bold"
                                : ""
                            }
                          >
                            {accountOrSwiftMatch ? (
                              <>
                                {accountOrSwiftMatch[1]}
                                {accountOrSwiftMatch[2]}
                                <strong>{accountOrSwiftMatch[3]}</strong>
                              </>
                            ) : (
                              line
                            )}
                            {index < bankDetailsLines.length - 1 ? "\n" : ""}
                          </span>
                        );
                      })
                      : "\u00A0"}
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

              {/* Bottom Total Row: Keeps Complete Contract Value */}
              <tr className="font-bold text-[11px] leading-tight h-[1px]">
                <td
                  colSpan={3}
                  className="px-1.5 py-0.5 border-t border-b border-r border-black uppercase text-black"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                >
                  TOTAL INVOICE AMOUNT
                </td>
                <td
                  className="px-1 py-0.5 border-t border-b border-r border-black"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                ></td>
                <td
                  className="px-1 py-0.5 border-t border-b border-r border-black text-center text-black whitespace-nowrap"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                    borderRight: "1px solid #000",
                  }}
                >
                  TOTAL {currencyLabel.toUpperCase()}
                </td>
                <td
                  className="px-1.5 py-0.5 border-t border-b border-black text-right text-black whitespace-nowrap"
                  style={{
                    borderTop: "1px solid #000",
                    borderBottom: "1px solid #000",
                  }}
                >
                  {formatNumber(resolvedContractValue, 2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ========================================================= */}
        {/* SECTION 4: OPEN BOTTOM BOX (WORDS, CERT, STAMP, FOOTER)   */}
        {/* ========================================================= */}
        <div className="px-1.5 pt-1 pb-1 flex flex-col justify-between min-h-[88px] page-break-avoid">
          <div className="grid grid-cols-12 items-start">
            <div className="col-span-8 space-y-0.5 pr-2">
              <div className="text-[11px] uppercase text-black">
                AMOUNT CHARGEABLE: {currencyLabel} {chargeableDisplay}
              </div>

              <div className="text-[11px] uppercase text-black">
                IN WORDS: {wordsDisplay || "\u00A0"}
              </div>

              {certificationText ? (
                <div className="text-[11px] uppercase text-black">
                  {certificationText}
                </div>
              ) : null}

              {remarksText ? (
                <div className="text-[10.5px] uppercase text-black pt-1 whitespace-pre-line">
                  {`REMARKS: ${remarksText}`}
                </div>
              ) : null}

              {additionalNotesText ? (
                <div className="text-[10.5px] uppercase text-black pt-0.5 whitespace-pre-line">
                  {`NOTES: ${additionalNotesText}`}
                </div>
              ) : null}
            </div>

            <div className="col-span-4 relative h-[78px] w-full flex items-center justify-center select-none">
              {resolvedStampUrl && !stampFailed ? (
                <img
                  src={resolvedStampUrl}
                  alt="Company Stamp"
                  className="absolute inset-0 m-auto max-h-[82px] max-w-[120px] object-contain pointer-events-none"
                  style={{ mixBlendMode: "multiply" }}
                  onError={() => setStampFailed(true)}
                />
              ) : (
                <div
                  className="absolute inset-0 m-auto flex items-center justify-center pointer-events-none"
                  style={{ mixBlendMode: "multiply" }}
                >
                  <svg
                    width="78"
                    height="78"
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
                        id="piStampTopArc"
                        d="M 21,60 A 39,39 0 1,1 99,60"
                        fill="none"
                      />
                      <path
                        id="piStampBottomArc"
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
                        href="#piStampTopArc"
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
                        href="#piStampBottomArc"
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
                  className="absolute inset-0 m-auto max-h-[104px] max-w-[180px] object-contain z-10 pointer-events-none"
                  style={{ mixBlendMode: "multiply" }}
                  onError={() => setSignatureFailed(true)}
                />
              )}
            </div>
          </div>

          <div className="relative -top-[5px] grid grid-cols-12 items-end pt-1">
            <div className="col-span-8 text-[11px] text-black leading-[1.25]">
              DECLARATION: We declare that this Invoice shows the actual price
              <br />
              of the goods described and that all particulars are true and
              correct.
            </div>
            <div className="col-span-4 text-center font-bold text-[11px] uppercase text-black">
              (AUTHORISED SIGNATORY)
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* LETTERHEAD FOOTER                                         */}
      {/* ========================================================= */}
      <div
        className="mt-auto pt-1.5 border-t-2 border-[#8dc63f] text-center print:mx-0 print:mb-0.5 page-break-avoid"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
      >
        <p className="text-[11px] text-gray-500 font-medium">
          {selectedCompany.website || "www.agricomimpex.com"}
        </p>
      </div>
    </div>
  );
}
