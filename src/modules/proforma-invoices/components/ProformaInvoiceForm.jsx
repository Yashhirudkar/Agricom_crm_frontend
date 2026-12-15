"use client";
import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  Save,
  Eye,
  Printer,
  RotateCcw,
  X,
  Building2,
  Truck,
  Layers,
  DollarSign,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { proformaInvoicesApi } from "../services/proformaInvoicesApi";
import InternationalBankDetailsSection from "@/components/banks/InternationalBankDetailsSection";
import ProformaInvoicePrintDocument from "./ProformaInvoicePrintDocument";
import { printInvoiceElement } from "@/modules/export-invoices/utils/printInvoiceUtil";
import {
  calculateAdvanceAmounts,
  formatMoneyAmount,
  formatPercentageLabel,
  parseAdvancePaymentTerm,
} from "../utils/advancePaymentUtils";
import {
  sanitizePiDeclaration,
  sanitizePiRemarks,
} from "../utils/proformaTextUtils";
import { resolveSellerExporterRef } from "@/utils/sellerExporterRef";

function buildInitialState(pi) {
  const meta = pi?.metadata && typeof pi.metadata === "object" ? pi.metadata : {};
  const existingOverrides =
    meta.manualOverrides && typeof meta.manualOverrides === "object"
      ? meta.manualOverrides
      : {};
  const seller = pi?.sellerDetails || {};
  const defaultBuyer = pi?.buyerDetails || {};
  const consignee =
    meta.consigneeDetails !== undefined ? meta.consigneeDetails : defaultBuyer;
  const notifyParty =
    meta.notifyPartyDetails !== undefined
      ? meta.notifyPartyDetails
      : defaultBuyer;
  const broker = pi?.brokerDetails || null;
  const buyerOther =
    meta.buyerOtherThanConsignee !== undefined
      ? meta.buyerOtherThanConsignee
      : broker?.name
        ? { name: `BROKER: ${broker.name}`, address: broker.country || "" }
        : { name: "", address: "" };

  const bank = pi?.bankDetails || {};
  const resolvedDomestic = bank.domesticBank || {};

  const rawGoods =
    Array.isArray(pi?.goodsItems) && pi.goodsItems.length > 0
      ? pi.goodsItems
      : [
          {
            id: 1,
            productName: pi?.productName || "",
            hsCode: meta.hsCode || "",
            origin: pi?.origin || pi?.originCountry || "",
            quality: pi?.quality || "",
            marking: pi?.marking || "",
            marksAndNos: pi?.marking || "",
            noAndKindOfPackages: [pi?.bagType, pi?.packingType]
              .filter(Boolean)
              .join("\n"),
            descriptionOfGoods: [
              pi?.productName ? String(pi.productName).toUpperCase() : "",
              pi?.quality || "",
              pi?.origin ? `${String(pi.origin).toUpperCase()} ORIGIN` : "",
            ]
              .filter(Boolean)
              .join("\n"),
            quantity: Number(pi?.quantity || 0),
            rate: Number(pi?.unitPrice || 0),
            amount: Number(pi?.contractValue ?? pi?.totalAmount ?? 0),
          },
        ];

  const initialMappedSellerRef = resolveSellerExporterRef(seller?.name);

  return {
    piNumber: pi?.piNumber || "",
    piDate: pi?.piDate ? String(pi.piDate).split("T")[0] : "",
    status: pi?.status || "Draft",
    exporterRef: initialMappedSellerRef?.exporterRef || pi?.exporterRef || "",
    contractNumber: pi?.contractNumber || "",
    contractDate: pi?.contractDate ? String(pi.contractDate).split("T")[0] : "",
    businessRef: pi?.businessRef || "",
    otherRef: meta.otherRef ?? "",

    sellerDetails: {
      name: seller.name || "",
      address: seller.address || "",
      country: seller.country || "",
    },
    consigneeDetails: {
      name: consignee?.name || "",
      address: consignee?.address || "",
      country: consignee?.country || "",
      taxId: consignee?.taxId || "",
    },
    notifyPartyDetails: {
      name: notifyParty?.name || "",
      address: notifyParty?.address || "",
      country: notifyParty?.country || "",
      taxId: notifyParty?.taxId || "",
    },
    buyerOtherThanConsignee: {
      name: buyerOther?.name || "",
      address: buyerOther?.address || "",
    },

    carriageBy: (meta.carriageBy ?? pi?.transportMode) || "",
    truckNo: meta.truckNo ?? "",
    vesselVoyageName: meta.vesselVoyageName || "",
    placeOfReceiptByPreCarrier:
      (meta.placeOfReceiptByPreCarrier ?? meta.placeOfReceipt) || "",
    placeOfLoading: meta.placeOfLoading ?? "",
    placeOfUnloading: meta.placeOfUnloading ?? "",
    destination: pi?.destination || "",

    originCountry: pi?.originCountry || "",
    countryOfFinalDestination:
      (meta.countryOfFinalDestination ?? pi?.destination) || "",
    deliveryText: (meta.deliveryText ?? pi?.incoterm) || "",
    paymentTerms: pi?.paymentTerms || "",
    termsOfDeliveryPayment:
      meta.termsOfDeliveryPayment ??
      [
        pi?.incoterm ? `DELIVERY: ${pi.incoterm}` : "",
        pi?.paymentTerms ? `PAYMENT: ${pi.paymentTerms}` : "",
      ]
        .filter(Boolean)
        .join("\n"),

    goodsItems: rawGoods.map((it, idx) => ({
      id: it.id || idx + 1,
      productName: it.productName || "",
      marksAndNos: it.marksAndNos ?? it.marking ?? "",
      noAndKindOfPackages:
        it.noAndKindOfPackages ??
        [it.bagType, it.packingType].filter(Boolean).join("\n") ??
        "",
      descriptionOfGoods: it.descriptionOfGoods || "",
      hsCode: it.hsCode ?? meta.hsCode ?? "",
      origin: it.origin ?? "",
      quality: it.quality ?? "",
      quantity: Number(it.quantity || 0),
      rate: Number(it.rate || 0),
      amount: Number(it.amount || 0),
    })),

    bankDetails: pi?.bankDetails || null,
    bankBeneficiary:
      resolvedDomestic.accountName ||
      bank.accountName ||
      bank.beneficiaryName ||
      "",
    bankName: resolvedDomestic.bankName || bank.domesticBankName || bank.bankName || "",
    bankAccountNumber:
      resolvedDomestic.accountNumber ||
      bank.domesticAccountNumber ||
      bank.accountNumber ||
      "",
    bankSwiftCode:
      resolvedDomestic.swiftCode ||
      bank.domesticSwiftCode ||
      bank.swiftCode ||
      "",
    bankAddress:
      resolvedDomestic.bankAddress ||
      bank.domesticBankAddress ||
      bank.branchAddress ||
      bank.branch ||
      bank.address ||
      "",
    bankAdditionalText:
      bank.formattedText || bank.bankDetailsText || bank.additionalDetails || "",

    declaration: sanitizePiDeclaration(pi?.declaration),
    remarks: sanitizePiRemarks(pi?.remarks),
    additionalNotes: meta.additionalNotes || "",
    signatoryName: pi?.signatoryName || "",

    manualOverrides: { ...existingOverrides },
  };
}

function OverrideToggle({ checked, onChange }) {
  return (
    <label
      className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-gray-500 cursor-pointer select-none"
      title="When checked, Regenerate will keep your edited values for this section"
    >
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3 w-3 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
      />
      <span className={checked ? "text-blue-700" : "text-gray-400"}>
        Manual Override
      </span>
    </label>
  );
}

export default function ProformaInvoiceForm({ initialData, onReload }) {
  const router = useRouter();
  const [formData, setFormData] = useState(() => buildInitialState(initialData));
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const currency = initialData?.currency || "USD";
  const contractValue = Number(
    initialData?.contractValue ?? initialData?.totalAmount ?? 0,
  );
  const advancePercentage =
    initialData?.salesContract?.advancePercentage != null
      ? Number(initialData.salesContract.advancePercentage)
      : initialData?.advancePercentage != null
        ? Number(initialData.advancePercentage)
        : parseAdvancePaymentTerm(initialData?.paymentTerms).advancePercentage;
  const breakdown = calculateAdvanceAmounts(contractValue, advancePercentage);

  const setOverride = (keys, val = true) => {
    const arr = Array.isArray(keys) ? keys : [keys];
    setFormData((prev) => {
      const next = { ...prev.manualOverrides };
      arr.forEach((k) => {
        next[k] = val;
      });
      return { ...prev, manualOverrides: next };
    });
  };

  const updateFieldWithOverride = (field, value, overrideKey) => {
    setFormData((prev) => {
      const next = {
        ...prev,
        [field]: value,
        manualOverrides: {
          ...prev.manualOverrides,
          [overrideKey || field]: true,
        },
      };
      if (
        (field === "deliveryText" || field === "paymentTerms") &&
        !prev.manualOverrides.termsOfDeliveryPayment
      ) {
        next.termsOfDeliveryPayment = [
          next.deliveryText ? `DELIVERY: ${next.deliveryText}` : "",
          next.paymentTerms ? `PAYMENT: ${next.paymentTerms}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      }
      return next;
    });
  };

  const updatePartyField = (partyKey, field, value) => {
    const mappedSellerRef =
      partyKey === "sellerDetails" && field === "name"
        ? resolveSellerExporterRef(value)
        : null;
    setFormData((prev) => ({
      ...prev,
      ...(mappedSellerRef ? { exporterRef: mappedSellerRef.exporterRef } : {}),
      [partyKey]: {
        ...prev[partyKey],
        [field]: value,
      },
      manualOverrides: {
        ...prev.manualOverrides,
        [partyKey]: true,
      },
    }));
  };

  const handleGoodsFieldChange = (index, field, value) => {
    setFormData((prev) => {
      const nextItems = [...prev.goodsItems];
      nextItems[index] = {
        ...nextItems[index],
        [field]: value,
      };
      return {
        ...prev,
        goodsItems: nextItems,
        manualOverrides: {
          ...prev.manualOverrides,
          goodsItems: true,
        },
      };
    });
  };

  const mergedBankDetails = useMemo(() => {
    const base =
      formData.bankDetails && typeof formData.bankDetails === "object"
        ? { ...formData.bankDetails }
        : {};
    const hasAnyManual =
      formData.bankBeneficiary ||
      formData.bankName ||
      formData.bankAccountNumber ||
      formData.bankSwiftCode ||
      formData.bankAddress ||
      formData.bankAdditionalText;

    if (!hasAnyManual) {
      return formData.manualOverrides?.bankDetails ? null : formData.bankDetails || null;
    }

    const updatedDomestic =
      base.domesticBank ||
      formData.bankName ||
      formData.bankAccountNumber ||
      formData.bankSwiftCode ||
      formData.bankAddress ||
      formData.bankBeneficiary
        ? {
            ...(base.domesticBank || {}),
            accountName: formData.bankBeneficiary || "",
            bankName: formData.bankName || "",
            accountNumber: formData.bankAccountNumber || "",
            swiftCode: formData.bankSwiftCode || "",
            bankAddress: formData.bankAddress || "",
          }
        : null;

    return {
      ...base,
      accountName: formData.bankBeneficiary || "",
      beneficiaryName: formData.bankBeneficiary || "",
      bankName: formData.bankName || "",
      domesticBankName: formData.bankName || "",
      accountNumber: formData.bankAccountNumber || "",
      domesticAccountNumber: formData.bankAccountNumber || "",
      swiftCode: formData.bankSwiftCode || "",
      domesticSwiftCode: formData.bankSwiftCode || "",
      address: formData.bankAddress || "",
      domesticBankAddress: formData.bankAddress || "",
      branch: formData.bankAddress || "",
      formattedText: formData.bankAdditionalText || "",
      domesticBank: updatedDomestic,
    };
  }, [formData]);

  const livePreviewPi = useMemo(
    () => ({
      ...initialData,
      piDate: formData.piDate,
      exporterRef: formData.exporterRef,
      contractNumber: formData.contractNumber,
      contractDate: formData.contractDate,
      businessRef: formData.businessRef,
      sellerDetails: formData.sellerDetails,
      buyerDetails: formData.consigneeDetails,
      originCountry: formData.originCountry,
      destination: formData.destination,
      incoterm: formData.deliveryText,
      paymentTerms: formData.paymentTerms,
      transportMode: formData.carriageBy,
      goodsItems: formData.goodsItems,
      bankDetails: mergedBankDetails,
      declaration: formData.declaration,
      remarks: formData.remarks,
      signatoryName: formData.signatoryName,
      metadata: {
        ...(initialData?.metadata || {}),
        consigneeDetails: formData.consigneeDetails,
        notifyPartyDetails: formData.notifyPartyDetails,
        buyerOtherThanConsignee: formData.buyerOtherThanConsignee,
        carriageBy: formData.carriageBy,
        truckNo: formData.truckNo,
        vesselVoyageName: formData.vesselVoyageName,
        placeOfReceiptByPreCarrier: formData.placeOfReceiptByPreCarrier,
        placeOfLoading: formData.placeOfLoading,
        placeOfUnloading: formData.placeOfUnloading,
        countryOfFinalDestination: formData.countryOfFinalDestination,
        deliveryText: formData.deliveryText,
        termsOfDeliveryPayment: formData.termsOfDeliveryPayment,
        additionalNotes: formData.additionalNotes,
        otherRef: formData.otherRef,
        manualOverrides: formData.manualOverrides,
      },
    }),
    [initialData, formData, mergedBankDetails],
  );

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!initialData?.id) return;
    setSaving(true);
    try {
      const payload = {
        piDate: formData.piDate || null,
        exporterRef: formData.exporterRef,
        contractNumber: formData.contractNumber,
        contractDate: formData.contractDate || null,
        businessRef: formData.businessRef,
        otherRef: formData.otherRef,
        sellerDetails: formData.sellerDetails,
        buyerDetails: formData.consigneeDetails,
        consigneeDetails: formData.consigneeDetails,
        notifyPartyDetails: formData.notifyPartyDetails,
        buyerOtherThanConsignee: formData.buyerOtherThanConsignee,
        carriageBy: formData.carriageBy,
        transportMode: formData.carriageBy,
        truckNo: formData.truckNo,
        vesselVoyageName: formData.vesselVoyageName,
        placeOfReceiptByPreCarrier: formData.placeOfReceiptByPreCarrier,
        placeOfLoading: formData.placeOfLoading,
        placeOfUnloading: formData.placeOfUnloading,
        destination: formData.destination,
        originCountry: formData.originCountry,
        countryOfFinalDestination: formData.countryOfFinalDestination,
        deliveryText: formData.deliveryText,
        incoterm: formData.deliveryText,
        paymentTerms: formData.paymentTerms,
        termsOfDeliveryPayment: formData.termsOfDeliveryPayment,
        goodsItems: formData.goodsItems,
        bankDetails: mergedBankDetails,
        declaration: formData.declaration,
        remarks: formData.remarks,
        additionalNotes: formData.additionalNotes,
        signatoryName: formData.signatoryName,
        manualOverrides: formData.manualOverrides,
      };
      await proformaInvoicesApi.update(initialData.id, payload);
      toast.success(`Proforma Invoice ${formData.piNumber} updated successfully`);
      router.push(`/documents/proforma-invoices/${initialData.id}`);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to update Proforma Invoice",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!initialData?.id) return;
    if (
      !window.confirm(
        "Regenerate PI from latest Sales Contract? Fields marked 'Manual Override' will be kept; all other fields will refresh from Sales Contract.",
      )
    ) {
      return;
    }
    setRegenerating(true);
    try {
      const res = await proformaInvoicesApi.regenerate(initialData.id);
      if (res?.data) {
        setFormData(buildInitialState(res.data));
      }
      if (onReload) {
        await onReload();
      }
      toast.success("Proforma Invoice regenerated from Sales Contract");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to regenerate PI");
    } finally {
      setRegenerating(false);
    }
  };

  const handlePrint = () => {
    setShowPreview(true);
    setTimeout(() => {
      const title = formData.piNumber
        ? `Proforma_Invoice_${formData.piNumber}`
        : "Proforma_Invoice";
      printInvoiceElement("proforma-invoice-edit-preview-area", title);
    }, 150);
  };

  const inp =
    "w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500";
  const lbl = "block text-[11px] font-semibold text-gray-700 mb-1";

  return (
    <div className="space-y-4 max-w-[1500px] mx-auto pb-16">
      {/* Top Action Bar matching Export Invoice */}
      <div className="sticky top-2 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-gray-100 shadow-xs print:hidden">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <FileText className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-bold text-gray-900">
              Edit Proforma Invoice
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {formData.piNumber}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
              {formData.status}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Edits apply only to this Proforma Invoice and do not alter the Sales Contract.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors"
          >
            <Eye className="h-4 w-4" />
            <span>Preview A4</span>
          </button>

          {initialData?.salesContractId && (
            <button
              type="button"
              disabled={regenerating || saving}
              onClick={handleRegenerate}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer transition-colors disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{regenerating ? "Regenerating..." : "Regenerate"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors"
          >
            <Printer className="h-4 w-4" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(`/documents/proforma-invoices/${initialData.id}`)
            }
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 hover:bg-gray-50 text-gray-700 cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || regenerating}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 print:hidden">
        {/* Section 1: Header Details */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              Proforma Invoice Header &amp; Order References
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className={lbl}>PI Number</label>
              <input
                type="text"
                readOnly
                value={formData.piNumber}
                className={`${inp} bg-gray-100 text-gray-600 cursor-not-allowed`}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">PI Date</span>
                <OverrideToggle
                  checked={formData.manualOverrides.piDate}
                  onChange={(v) => setOverride("piDate", v)}
                />
              </div>
              <input
                type="date"
                value={formData.piDate}
                onChange={(e) => updateFieldWithOverride("piDate", e.target.value)}
                className={inp}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Exporter Ref</span>
                <OverrideToggle
                  checked={formData.manualOverrides.exporterRef}
                  onChange={(v) => setOverride("exporterRef", v)}
                />
              </div>
              <input
                type="text"
                value={formData.exporterRef}
                onChange={(e) =>
                  updateFieldWithOverride("exporterRef", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Order / Contract No.</span>
                <OverrideToggle
                  checked={formData.manualOverrides.contractNumber}
                  onChange={(v) => setOverride("contractNumber", v)}
                />
              </div>
              <input
                type="text"
                value={formData.contractNumber}
                onChange={(e) =>
                  updateFieldWithOverride("contractNumber", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Order Date</span>
                <OverrideToggle
                  checked={formData.manualOverrides.contractDate}
                  onChange={(v) => setOverride("contractDate", v)}
                />
              </div>
              <input
                type="date"
                value={formData.contractDate}
                onChange={(e) =>
                  updateFieldWithOverride("contractDate", e.target.value)
                }
                className={inp}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Other Ref.</span>
                <OverrideToggle
                  checked={formData.manualOverrides.otherRef}
                  onChange={(v) => setOverride("otherRef", v)}
                />
              </div>
              <input
                type="text"
                value={formData.otherRef}
                onChange={(e) =>
                  updateFieldWithOverride("otherRef", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Parties */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              Parties (Optional fields left blank will not show placeholders on PDF)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Seller */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-slate-500">
                  Seller
                </span>
                <OverrideToggle
                  checked={formData.manualOverrides.sellerDetails}
                  onChange={(v) => setOverride("sellerDetails", v)}
                />
              </div>
              <input
                type="text"
                placeholder="Seller Name"
                value={formData.sellerDetails.name || ""}
                onChange={(e) =>
                  updatePartyField("sellerDetails", "name", e.target.value)
                }
                className={`${inp} font-semibold`}
              />
              <textarea
                rows={2}
                placeholder="Seller Address"
                value={formData.sellerDetails.address || ""}
                onChange={(e) =>
                  updatePartyField("sellerDetails", "address", e.target.value)
                }
                className={inp}
              />
              <input
                type="text"
                placeholder="Country"
                value={formData.sellerDetails.country || ""}
                onChange={(e) =>
                  updatePartyField("sellerDetails", "country", e.target.value)
                }
                className={inp}
              />
            </div>

            {/* Consignee */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-slate-500">
                  Consignee
                </span>
                <OverrideToggle
                  checked={formData.manualOverrides.consigneeDetails}
                  onChange={(v) => setOverride("consigneeDetails", v)}
                />
              </div>
              <input
                type="text"
                placeholder="Consignee Name"
                value={formData.consigneeDetails.name || ""}
                onChange={(e) =>
                  updatePartyField("consigneeDetails", "name", e.target.value)
                }
                className={`${inp} font-semibold`}
              />
              <textarea
                rows={2}
                placeholder="Consignee Address"
                value={formData.consigneeDetails.address || ""}
                onChange={(e) =>
                  updatePartyField("consigneeDetails", "address", e.target.value)
                }
                className={inp}
              />
              <input
                type="text"
                placeholder="Tax ID / Registration (Optional)"
                value={formData.consigneeDetails.taxId || ""}
                onChange={(e) =>
                  updatePartyField("consigneeDetails", "taxId", e.target.value)
                }
                className={inp}
              />
            </div>

            {/* Notify Party */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-slate-500">
                  Notify Party
                </span>
                <OverrideToggle
                  checked={formData.manualOverrides.notifyPartyDetails}
                  onChange={(v) => setOverride("notifyPartyDetails", v)}
                />
              </div>
              <input
                type="text"
                placeholder="Notify Party Name (Optional)"
                value={formData.notifyPartyDetails.name || ""}
                onChange={(e) =>
                  updatePartyField("notifyPartyDetails", "name", e.target.value)
                }
                className={`${inp} font-semibold`}
              />
              <textarea
                rows={2}
                placeholder="Notify Party Address (Optional)"
                value={formData.notifyPartyDetails.address || ""}
                onChange={(e) =>
                  updatePartyField("notifyPartyDetails", "address", e.target.value)
                }
                className={inp}
              />
              <input
                type="text"
                placeholder="Tax ID (Optional)"
                value={formData.notifyPartyDetails.taxId || ""}
                onChange={(e) =>
                  updatePartyField("notifyPartyDetails", "taxId", e.target.value)
                }
                className={inp}
              />
            </div>

            {/* Buyer if Other than Consignee */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-slate-500">
                  Buyer (Other than Consignee)
                </span>
                <OverrideToggle
                  checked={formData.manualOverrides.buyerOtherThanConsignee}
                  onChange={(v) => setOverride("buyerOtherThanConsignee", v)}
                />
              </div>
              <input
                type="text"
                placeholder="Buyer / Broker Name (Optional)"
                value={formData.buyerOtherThanConsignee.name || ""}
                onChange={(e) =>
                  updatePartyField(
                    "buyerOtherThanConsignee",
                    "name",
                    e.target.value,
                  )
                }
                className={`${inp} font-semibold`}
              />
              <textarea
                rows={3}
                placeholder="Buyer Address (Optional)"
                value={formData.buyerOtherThanConsignee.address || ""}
                onChange={(e) =>
                  updatePartyField(
                    "buyerOtherThanConsignee",
                    "address",
                    e.target.value,
                  )
                }
                className={inp}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Shipment & Commercial */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Truck className="h-4 w-4 text-blue-600" />
              Shipment &amp; Commercial Terms
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Carriage By</span>
                <OverrideToggle
                  checked={formData.manualOverrides.carriageBy}
                  onChange={(v) => setOverride("carriageBy", v)}
                />
              </div>
              <input
                type="text"
                value={formData.carriageBy}
                onChange={(e) => updateFieldWithOverride("carriageBy", e.target.value)}
                placeholder="e.g. SEA / ROAD (Optional)"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Truck No. / Vessel-Voyage</span>
                <OverrideToggle
                  checked={formData.manualOverrides.truckNo}
                  onChange={(v) => setOverride(["truckNo", "vesselVoyageName"], v)}
                />
              </div>
              <input
                type="text"
                value={formData.truckNo}
                onChange={(e) => updateFieldWithOverride("truckNo", e.target.value)}
                placeholder="Optional (leave blank to omit)"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Place of Receipt by Pre-carrier</span>
                <OverrideToggle
                  checked={formData.manualOverrides.placeOfReceiptByPreCarrier}
                  onChange={(v) => setOverride("placeOfReceiptByPreCarrier", v)}
                />
              </div>
              <input
                type="text"
                value={formData.placeOfReceiptByPreCarrier}
                onChange={(e) =>
                  updateFieldWithOverride(
                    "placeOfReceiptByPreCarrier",
                    e.target.value,
                  )
                }
                placeholder="Optional"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Place of Loading</span>
                <OverrideToggle
                  checked={formData.manualOverrides.placeOfLoading}
                  onChange={(v) => setOverride("placeOfLoading", v)}
                />
              </div>
              <input
                type="text"
                value={formData.placeOfLoading}
                onChange={(e) =>
                  updateFieldWithOverride("placeOfLoading", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Place of Unloading</span>
                <OverrideToggle
                  checked={formData.manualOverrides.placeOfUnloading}
                  onChange={(v) => setOverride("placeOfUnloading", v)}
                />
              </div>
              <input
                type="text"
                value={formData.placeOfUnloading}
                onChange={(e) =>
                  updateFieldWithOverride("placeOfUnloading", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Final Destination</span>
                <OverrideToggle
                  checked={formData.manualOverrides.destination}
                  onChange={(v) => setOverride("destination", v)}
                />
              </div>
              <input
                type="text"
                value={formData.destination}
                onChange={(e) =>
                  updateFieldWithOverride("destination", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-gray-100">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Country of Origin</span>
                <OverrideToggle
                  checked={formData.manualOverrides.originCountry}
                  onChange={(v) => setOverride("originCountry", v)}
                />
              </div>
              <input
                type="text"
                value={formData.originCountry}
                onChange={(e) =>
                  updateFieldWithOverride("originCountry", e.target.value)
                }
                placeholder="Optional"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Country of Final Destination</span>
                <OverrideToggle
                  checked={formData.manualOverrides.countryOfFinalDestination}
                  onChange={(v) => setOverride("countryOfFinalDestination", v)}
                />
              </div>
              <input
                type="text"
                value={formData.countryOfFinalDestination}
                onChange={(e) =>
                  updateFieldWithOverride(
                    "countryOfFinalDestination",
                    e.target.value,
                  )
                }
                placeholder="Optional"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Terms of Delivery</span>
                <OverrideToggle
                  checked={formData.manualOverrides.deliveryText}
                  onChange={(v) => setOverride("deliveryText", v)}
                />
              </div>
              <input
                type="text"
                value={formData.deliveryText}
                onChange={(e) =>
                  updateFieldWithOverride("deliveryText", e.target.value)
                }
                placeholder="e.g. CIF / FOB / DAP (Optional)"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Payment Terms</span>
                <OverrideToggle
                  checked={formData.manualOverrides.paymentTerms}
                  onChange={(v) => setOverride("paymentTerms", v)}
                />
              </div>
              <input
                type="text"
                value={formData.paymentTerms}
                onChange={(e) =>
                  updateFieldWithOverride("paymentTerms", e.target.value)
                }
                placeholder="Payment terms"
                className={inp}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold text-gray-700">
                Delivery &amp; Payment Display Block (Optional custom override)
              </span>
              <OverrideToggle
                checked={formData.manualOverrides.termsOfDeliveryPayment}
                onChange={(v) => setOverride("termsOfDeliveryPayment", v)}
              />
            </div>
            <textarea
              rows={2}
              value={formData.termsOfDeliveryPayment}
              onChange={(e) =>
                updateFieldWithOverride(
                  "termsOfDeliveryPayment",
                  e.target.value,
                )
              }
              placeholder="Combined Delivery & Payment block shown on PDF (leave blank if not applicable)"
              className={inp}
            />
          </div>
        </div>

        {/* Section 4: Goods Table */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" />
                Goods Details (Text Editable; Contract Amounts Read-Only)
              </h2>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Quantity, Rate, Contract Value, and Advance Amount are auto-calculated from Sales Contract and locked here.
              </p>
            </div>
            <OverrideToggle
              checked={formData.manualOverrides.goodsItems}
              onChange={(v) => setOverride("goodsItems", v)}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[960px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                  <th className="p-2 w-[15%]">Mark &amp; Nos.</th>
                  <th className="p-2 w-[15%]">No. &amp; Kind of Pkgs</th>
                  <th className="p-2 w-[25%]">Description of Goods</th>
                  <th className="p-2 w-[11%]">HS Code</th>
                  <th className="p-2 w-[11%]">Origin Text</th>
                  <th className="p-2 w-[11%]">Quality Text</th>
                  <th className="p-2 w-[12%] text-right">Amount ({currency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {formData.goodsItems.map((item, idx) => (
                  <tr key={item.id || idx} className="align-top">
                    <td className="p-2">
                      <textarea
                        rows={3}
                        value={item.marksAndNos || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(idx, "marksAndNos", e.target.value)
                        }
                        placeholder="Optional"
                        className={inp}
                      />
                    </td>
                    <td className="p-2">
                      <textarea
                        rows={3}
                        value={item.noAndKindOfPackages || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(
                            idx,
                            "noAndKindOfPackages",
                            e.target.value,
                          )
                        }
                        placeholder="Optional"
                        className={inp}
                      />
                    </td>
                    <td className="p-2">
                      <textarea
                        rows={3}
                        value={item.descriptionOfGoods || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(
                            idx,
                            "descriptionOfGoods",
                            e.target.value,
                          )
                        }
                        placeholder="Description of Goods"
                        className={inp}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.hsCode || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(idx, "hsCode", e.target.value)
                        }
                        placeholder="Optional"
                        className={inp}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.origin || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(idx, "origin", e.target.value)
                        }
                        placeholder="Optional"
                        className={inp}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.quality || ""}
                        onChange={(e) =>
                          handleGoodsFieldChange(idx, "quality", e.target.value)
                        }
                        placeholder="Optional"
                        className={inp}
                      />
                    </td>
                    <td className="p-2 text-right font-bold text-gray-800 whitespace-nowrap pt-3">
                      <div>{formatMoneyAmount(item.amount)}</div>
                      <div className="text-[10px] font-normal text-gray-400">
                        {item.quantity} MT × {formatMoneyAmount(item.rate)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Read-Only Advance Payment & Contract Value Strip (Req #4) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-gray-200 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-500 block">
                Contract Value (Auto from Sales Contract — Read Only)
              </span>
              <span className="font-bold text-gray-900 text-sm">
                {currency} {formatMoneyAmount(breakdown.contractValue)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-500 block">
                Advance (%) (Auto from Sales Contract — Read Only)
              </span>
              <span className="font-bold text-gray-900 text-sm">
                {formatPercentageLabel(breakdown.advancePercentage)}%
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-blue-700 block">
                Advance Amount (Auto-Calculated — Read Only)
              </span>
              <span className="font-bold text-blue-900 text-sm">
                {currency} {formatMoneyAmount(breakdown.advanceAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Section 5: Banking Details */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-blue-600" />
              Banking Details
            </h2>
            <OverrideToggle
              checked={formData.manualOverrides.bankDetails}
              onChange={(v) => setOverride("bankDetails", v)}
            />
          </div>

          <InternationalBankDetailsSection
            value={formData.bankDetails}
            currencyCode={currency}
            beneficiaryName={formData.sellerDetails?.name}
            onChange={(bankDetails) => {
              const dom = bankDetails?.domesticBank || bankDetails || {};
              setFormData((prev) => ({
                ...prev,
                bankDetails,
                bankBeneficiary:
                  dom.accountName || bankDetails?.beneficiaryName || prev.bankBeneficiary,
                bankName: dom.bankName || prev.bankName,
                bankAccountNumber: dom.accountNumber || prev.bankAccountNumber,
                bankSwiftCode: dom.swiftCode || prev.bankSwiftCode,
                bankAddress: dom.bankAddress || prev.bankAddress,
                manualOverrides: {
                  ...prev.manualOverrides,
                  bankDetails: true,
                },
              }));
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
            <div>
              <label className={lbl}>Beneficiary Name</label>
              <input
                type="text"
                value={formData.bankBeneficiary}
                onChange={(e) =>
                  updateFieldWithOverride(
                    "bankBeneficiary",
                    e.target.value,
                    "bankDetails",
                  )
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
            <div>
              <label className={lbl}>Bank Name</label>
              <input
                type="text"
                value={formData.bankName}
                onChange={(e) =>
                  updateFieldWithOverride("bankName", e.target.value, "bankDetails")
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
            <div>
              <label className={lbl}>Account Number</label>
              <input
                type="text"
                value={formData.bankAccountNumber}
                onChange={(e) =>
                  updateFieldWithOverride(
                    "bankAccountNumber",
                    e.target.value,
                    "bankDetails",
                  )
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
            <div>
              <label className={lbl}>SWIFT Code</label>
              <input
                type="text"
                value={formData.bankSwiftCode}
                onChange={(e) =>
                  updateFieldWithOverride(
                    "bankSwiftCode",
                    e.target.value,
                    "bankDetails",
                  )
                }
                placeholder="Optional"
                className={inp}
              />
            </div>
          </div>

          <div>
            <label className={lbl}>Bank Address</label>
            <input
              type="text"
              value={formData.bankAddress}
              onChange={(e) =>
                updateFieldWithOverride("bankAddress", e.target.value, "bankDetails")
              }
              placeholder="Optional"
              className={inp}
            />
          </div>
        </div>

        {/* Section 6: Footer — Declaration, Remarks, Additional Notes */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-600" />
              Footer, Declaration &amp; Notes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Declaration</span>
                <OverrideToggle
                  checked={formData.manualOverrides.declaration}
                  onChange={(v) => setOverride("declaration", v)}
                />
              </div>
              <textarea
                rows={2}
                value={formData.declaration}
                onChange={(e) =>
                  updateFieldWithOverride("declaration", e.target.value)
                }
                placeholder="Leave blank to omit certification line"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Remarks</span>
                <OverrideToggle
                  checked={formData.manualOverrides.remarks}
                  onChange={(v) => setOverride("remarks", v)}
                />
              </div>
              <textarea
                rows={2}
                value={formData.remarks}
                onChange={(e) =>
                  updateFieldWithOverride("remarks", e.target.value)
                }
                placeholder="Optional remarks"
                className={inp}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Additional Notes</span>
                <OverrideToggle
                  checked={formData.manualOverrides.additionalNotes}
                  onChange={(v) => setOverride("additionalNotes", v)}
                />
              </div>
              <textarea
                rows={2}
                value={formData.additionalNotes}
                onChange={(e) =>
                  updateFieldWithOverride("additionalNotes", e.target.value)
                }
                placeholder="Optional additional notes printed on PI"
                className={inp}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-gray-700">Signatory Name</span>
                <OverrideToggle
                  checked={formData.manualOverrides.signatoryName}
                  onChange={(v) => setOverride("signatoryName", v)}
                />
              </div>
              <input
                type="text"
                value={formData.signatoryName}
                onChange={(e) =>
                  updateFieldWithOverride("signatoryName", e.target.value)
                }
                placeholder="Authorised signatory"
                className={inp}
              />
            </div>
          </div>
        </div>
      </form>

      {/* Live A4 Preview Modal */}
      {showPreview && (
        <div
          id="invoice-preview-backdrop"
          className="fixed inset-0 z-[120] print:static print:block print:bg-white print:overflow-visible print:border-none"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm print:hidden"
            onClick={() => setShowPreview(false)}
          />
          <div className="fixed top-4 right-4 sm:right-6 z-[140] flex items-center gap-2 bg-white/95 backdrop-blur-md p-1.5 rounded-xl shadow-xl border border-gray-200 text-gray-800 print:hidden">
            <button
              type="button"
              onClick={() =>
                printInvoiceElement(
                  "proforma-invoice-edit-preview-area",
                  `Proforma_Invoice_${formData.piNumber}`,
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
          <div className="relative z-[130] w-full h-full overflow-y-auto py-8 px-4 flex justify-center items-start print:p-0 print:block print:overflow-visible">
            <div className="relative bg-white shadow-2xl rounded-sm overflow-hidden border border-gray-200 w-full max-w-[215mm] print:shadow-none print:border-none print:max-w-none print:w-full">
              <ProformaInvoicePrintDocument
                pi={livePreviewPi}
                elementId="proforma-invoice-edit-preview-area"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
