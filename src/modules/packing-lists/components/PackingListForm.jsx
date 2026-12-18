"use client";
/* eslint-disable @next/next/no-img-element */
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  Save,
  Eye,
  Plus,
  Trash2,
  Upload,
  Building2,
  Truck,
  Scale,
  Calendar,
  Layers,
  CheckCircle2,
} from "lucide-react";
import { packingListsApi } from "../services/packingListsApi";
import PackingListPreviewModal from "./PackingListPreviewModal";
import { resolveSellerExporterRef } from "@/utils/sellerExporterRef";
import { usePermissions } from "@/hooks/usePermissions";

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

const derivePackagesSummary = (items = []) => {
  let totalBags = 0;
  let foundBagCount = false;
  for (const item of items) {
    const match = String(item?.noAndKindOfPackages || "").match(
      /(\d+)\s+BAGS?\b/i
    );
    if (match) {
      totalBags += Number(match[1]);
      foundBagCount = true;
    }
  }
  if (foundBagCount && totalBags > 0) {
    return `${totalBags} BAGS`;
  }
  const firstPkg = String(items?.[0]?.noAndKindOfPackages || "")
    .split("\n")[0]
    .trim();
  return firstPkg || `${items.length} ITEM(S)`;
};

export default function PackingListForm({ initialData = null, isEdit = false }) {
  const router = useRouter();
  const { isSuperAdmin } = usePermissions();
  const groupStuffingIds = Array.isArray(initialData?.stuffingIds)
    ? initialData.stuffingIds
    : Array.isArray(initialData?.metadata?.stuffingIds)
      ? initialData.metadata.stuffingIds
      : [];

  const executionGroupIds = Array.isArray(initialData?.executionGroupIds)
    ? initialData.executionGroupIds
    : Array.isArray(initialData?.metadata?.executionGroupIds)
      ? initialData.metadata.executionGroupIds
      : [];

  const isMultiShipment = Boolean(
    initialData?.isMultiShipment ||
      initialData?.stuffingGroupId ||
      initialData?.metadata?.isMultiShipment ||
      initialData?.metadata?.stuffingGroupId ||
      groupStuffingIds.length > 1 ||
      executionGroupIds.length > 1 ||
      (Array.isArray(initialData?.shipmentIds) &&
        initialData.shipmentIds.length > 1) ||
      (Array.isArray(initialData?.metadata?.shipmentIds) &&
        initialData.metadata.shipmentIds.length > 1)
  );
  const stuffingGroupId =
    initialData?.stuffingGroupId ?? initialData?.metadata?.stuffingGroupId ?? null;
  const groupShipmentIds = Array.isArray(initialData?.shipmentIds)
    ? initialData.shipmentIds
    : Array.isArray(initialData?.metadata?.shipmentIds)
      ? initialData.metadata.shipmentIds
      : [];
  const groupShipmentRefs = Array.isArray(initialData?.shipmentReferences)
    ? initialData.shipmentReferences
    : Array.isArray(initialData?.metadata?.shipmentReferences)
      ? initialData.metadata.shipmentReferences
      : [];

  const initialGoods = initialData?.goodsItems || [
    {
      id: 1,
      marksAndNos: "AS PER CONTRACT",
      containerNo: "",
      noAndKindOfPackages: "IN BULK",
      descriptionOfGoods: "AGRICULTURAL COMMODITY",
      quantity: 0,
      quantityUnit: "MT",
      netWeight: 0,
      grossWeight: 0,
    },
  ];

  const initialMappedSellerRef = resolveSellerExporterRef(
    initialData?.sellerDetails?.name
  );

  // Form State
  const [formData, setFormData] = useState({
    companyId: initialData?.companyId || null,
    salesContractId: initialData?.salesContractId || null,
    shipmentId: initialData?.shipmentId || null,
    purchaseContractId: initialData?.purchaseContractId || null,
    packingListNumber: initialData?.packingListNumber || "",
    sequenceNumber: initialData?.sequenceNumber || 30,
    isManualFirstSequence: initialData?.isManualFirstSequence || false,
    exportCommercialCode:
      initialData?.exportCommercialCode ||
      initialData?.salesContract?.exportCommercialCode ||
      "",
    packingListDate:
      initialData?.packingListDate || new Date().toISOString().split("T")[0],
    status: initialData?.status || "Draft",
    exporterRef:
      initialMappedSellerRef?.exporterRef ||
      initialData?.exporterRef ||
      "I.E.C. NO.0307027422",
    sellerOrderNo: initialData?.sellerOrderNo || "",
    sellerOrderDate: initialData?.sellerOrderDate || "",
    businessReference:
      initialData?.businessReference ||
      initialData?.metadata?.businessReference ||
      "",
    otherRef: initialData?.otherRef || "",
    buyerOrderNo: initialData?.buyerOrderNo || "",
    buyerOrderDate: initialData?.buyerOrderDate || "",
    sellerDetails: initialData?.sellerDetails || {
      name: "AGRICOM IMPEX",
      address:
        "202, 2ND FLOOR,\nAMALTAS APPT, RAJNAGAR,\nNAGPUR, MAHARASHTRA 440013\nMAHARASHTRA , INDIA",
      country: "INDIA",
      taxId: "I.E.C. NO.0307027422",
      phone: "",
      contactEmail: "",
    },
    consigneeDetails: initialData?.consigneeDetails || {
      name: "",
      address: "",
      country: "",
      taxId: "",
      phone: "",
    },
    notifyPartyDetails: initialData?.notifyPartyDetails || {
      name: "",
      address: "",
      country: "",
      taxId: "",
    },
    buyerOtherThanConsignee: initialData?.buyerOtherThanConsignee || {
      name: "",
      address: "",
    },
    countryOfOrigin: initialData?.countryOfOrigin || "",
    countryOfFinalDestination: initialData?.countryOfFinalDestination || "",
    termsOfDeliveryPayment: initialData?.termsOfDeliveryPayment || "",
    carriageBy: initialData?.carriageBy || "ROAD",
    vesselVoyageName:
      initialData?.metadata?.vesselVoyageName ||
      [
        initialData?.vessel || initialData?.metadata?.vessel,
        initialData?.voyage || initialData?.metadata?.voyage,
      ]
        .filter((value) => value && String(value).trim())
        .join(" / "),
    placeOfReceiptByPreCarrier:
      initialData?.placeOfReceiptByPreCarrier ||
      initialData?.metadata?.placeOfReceiptByPreCarrier ||
      initialData?.metadata?.placeOfReceipt ||
      "",
    placeOfLoading: initialData?.placeOfLoading || "",
    placeOfUnloading: initialData?.placeOfUnloading || "",
    finalDestination: initialData?.finalDestination || "",
    truckNumbers: initialData?.truckNumbers || [],
    containerNumbers: initialData?.containerNumbers || [],
    goodsItems: initialGoods,
    currency: initialData?.currency || "USD",
    totalQuantity: initialData?.totalQuantity || 0,
    totalNetWeight: initialData?.totalNetWeight ?? initialData?.totalQuantity ?? 0,
    totalGrossWeight:
      initialData?.totalGrossWeight ??
      initialData?.totalNetWeight ??
      initialData?.totalQuantity ??
      0,
    totalPackages:
      initialData?.totalPackages || derivePackagesSummary(initialGoods),
    declaration: initialData?.declaration || "",
    signatureUrl: initialData?.signatureUrl || null,
    stampUrl: initialData?.stampUrl || null,
    signatoryName: initialData?.signatoryName || "Authorized Signatory",
    signatoryDesignation: initialData?.signatoryDesignation || "Director",
    remarks: initialData?.remarks || "",
  });

  const [showPreview, setShowPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newTruckInput, setNewTruckInput] = useState("");
  const hasInvoiceLock = Boolean(isEdit && initialData?.isLockedByInvoice);
  const isLockedByInvoice = Boolean(hasInvoiceLock && !isSuperAdmin);
  const isGroupedFieldReadOnly = Boolean(isMultiShipment && !isSuperAdmin);
  const lockedInvoiceNo = initialData?.lockedByInvoiceNumber || "";
  const isRailMode = /RAIL|WAGON/i.test(
    `${formData.carriageBy || ""} ${initialData?.metadata?.shipmentMode || ""}`,
  );
  const wagonDetailsList = Array.isArray(initialData?.wagonDetails)
    ? initialData.wagonDetails
    : Array.isArray(initialData?.metadata?.wagonDetails)
      ? initialData.metadata.wagonDetails
      : [];

  const recalculateTotals = (items) => {
    const totalQty = items.reduce(
      (sum, it) => sum + (parseFloat(it.quantity) || 0),
      0
    );
    const totalNet = items.reduce(
      (sum, it) => sum + (parseFloat(it.netWeight ?? it.quantity) || 0),
      0
    );
    const totalGross = items.reduce(
      (sum, it) =>
        sum + (parseFloat(it.grossWeight ?? it.netWeight ?? it.quantity) || 0),
      0
    );
    return {
      totalQuantity: parseFloat(totalQty.toFixed(3)),
      totalNetWeight: parseFloat(totalNet.toFixed(3)),
      totalGrossWeight: parseFloat(totalGross.toFixed(3)),
      totalPackages: derivePackagesSummary(items),
    };
  };

  const handleItemChange = (index, field, value) => {
    setFormData((prev) => {
      const nextItems = [...prev.goodsItems];
      const item = { ...nextItems[index], [field]: value };

      if (field === "quantity") {
        const q = parseFloat(value) || 0;
        if (!item.netWeight || Number(item.netWeight) === Number(prev.goodsItems[index]?.quantity || 0)) {
          item.netWeight = q;
        }
        if (!item.grossWeight || Number(item.grossWeight) === Number(prev.goodsItems[index]?.netWeight || 0)) {
          item.grossWeight = item.netWeight;
        }
      }

      nextItems[index] = item;
      const totals = recalculateTotals(nextItems);

      return {
        ...prev,
        goodsItems: nextItems,
        ...totals,
      };
    });
  };

  const handleAddItem = () => {
    setFormData((prev) => {
      const nextItems = [
        ...prev.goodsItems,
        {
          id: Date.now(),
          marksAndNos: isMultiShipment ? "" : "AS PER CONTRACT",
          containerNo: isMultiShipment
            ? ""
            : prev.containerNumbers?.join(", ") || "",
          noAndKindOfPackages: "IN BULK",
          descriptionOfGoods: "",
          quantity: 0,
          quantityUnit: "MT",
          netWeight: 0,
          grossWeight: 0,
        },
      ];
      return {
        ...prev,
        goodsItems: nextItems,
        totalPackages: derivePackagesSummary(nextItems),
      };
    });
  };

  const handleRemoveItem = (index) => {
    if (formData.goodsItems.length <= 1) {
      toast.error("At least one goods item is required");
      return;
    }
    setFormData((prev) => {
      const nextItems = prev.goodsItems.filter((_, i) => i !== index);
      const totals = recalculateTotals(nextItems);
      return {
        ...prev,
        goodsItems: nextItems,
        ...totals,
      };
    });
  };

  const handleAddTruck = () => {
    const val = newTruckInput.trim();
    if (!val) return;
    if (formData.truckNumbers.includes(val)) {
      toast.error("Truck number already added");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      truckNumbers: [...prev.truckNumbers, val],
    }));
    setNewTruckInput("");
  };

  const handleRemoveTruck = (index) => {
    setFormData((prev) => ({
      ...prev,
      truckNumbers: prev.truckNumbers.filter((_, i) => i !== index),
    }));
  };

  const handleSequenceChange = async (seqVal) => {
    const seq = parseInt(seqVal, 10);
    if (isNaN(seq) || seq <= 0) return;

    const suffixCode = formData.exportCommercialCode || formData.sellerOrderNo;
    try {
      const res = await packingListsApi.getNextNumber(
        formData.sellerOrderNo,
        seq,
        formData.exportCommercialCode
      );
      if (res?.data?.packingListNumber) {
        setFormData((prev) => ({
          ...prev,
          sequenceNumber: seq,
          packingListNumber: res.data.packingListNumber,
        }));
      }
    } catch {
      const pad = String(seq).padStart(3, "0");
      const cleanContract = (suffixCode || "SC000000").replace(/\s+/g, "");
      setFormData((prev) => ({
        ...prev,
        sequenceNumber: seq,
        packingListNumber: `PL-${pad}-${cleanContract}`,
      }));
    }
  };

  const handleUploadSignature = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await packingListsApi.uploadSignature(file);
      if (res?.data?.url) {
        setFormData((prev) => ({ ...prev, signatureUrl: res.data.url }));
        toast.success("Signature uploaded successfully");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to upload signature");
    }
  };

  const handleUploadStamp = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await packingListsApi.uploadStamp(file);
      if (res?.data?.url) {
        setFormData((prev) => ({ ...prev, stampUrl: res.data.url }));
        toast.success("Stamp uploaded successfully");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to upload stamp");
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (isLockedByInvoice) {
      toast.error(
        `Packing List cannot be modified after Invoice generation (${lockedInvoiceNo || "Commercial Invoice"}).`,
      );
      return;
    }

    if (!formData.packingListNumber) {
      toast.error("Packing List number is required");
      return;
    }

    if (formData.goodsItems.length === 0) {
      toast.error("Please add at least one goods item");
      return;
    }

    const toDateOrNull = (v) => {
      if (!v || v === "") return null;
      const d = new Date(v);
      return isNaN(d.getTime()) ? null : v;
    };

    const payload = {
      companyId: formData.companyId || null,
      salesContractId: formData.salesContractId || null,
      shipmentId: formData.shipmentId || null,
      ...(isMultiShipment && stuffingGroupId ? { stuffingGroupId } : {}),
      ...(isMultiShipment && executionGroupIds.length > 0
        ? { executionGroupIds }
        : {}),
      ...(isMultiShipment && groupStuffingIds.length > 1
        ? { stuffingIds: groupStuffingIds }
        : {}),
      ...(isMultiShipment && groupShipmentIds.length > 1
        ? { shipmentIds: groupShipmentIds }
        : {}),
      purchaseContractId: formData.purchaseContractId || null,
      packingListNumber: formData.packingListNumber || null,
      sequenceNumber: Number(formData.sequenceNumber) || 0,
      packingListDate:
        formData.packingListDate || new Date().toISOString().split("T")[0],
      status: formData.status || "Draft",
      exporterRef: formData.exporterRef || "I.E.C. NO.0307027422",
      sellerOrderNo: formData.sellerOrderNo || null,
      sellerOrderDate: toDateOrNull(formData.sellerOrderDate),
      otherRef: formData.otherRef || null,
      buyerOrderNo: formData.buyerOrderNo || null,
      buyerOrderDate: toDateOrNull(formData.buyerOrderDate),
      sellerDetails: formData.sellerDetails || null,
      consigneeDetails: formData.consigneeDetails || null,
      notifyPartyDetails: formData.notifyPartyDetails || null,
      buyerOtherThanConsignee: formData.buyerOtherThanConsignee || null,
      countryOfOrigin: formData.countryOfOrigin || null,
      countryOfFinalDestination: formData.countryOfFinalDestination || null,
      termsOfDeliveryPayment: formData.termsOfDeliveryPayment || null,
      carriageBy: formData.carriageBy || "ROAD",
      placeOfLoading: formData.placeOfLoading || null,
      placeOfUnloading: formData.placeOfUnloading || null,
      finalDestination: formData.finalDestination || null,
      truckNumbers: Array.isArray(formData.truckNumbers)
        ? formData.truckNumbers
        : [],
      containerNumbers: Array.isArray(formData.containerNumbers)
        ? formData.containerNumbers
        : [],
      goodsItems: (formData.goodsItems || []).map((item) => ({
        id: item.id,
        ...(item.shipmentId ? { shipmentId: Number(item.shipmentId) } : {}),
        ...(item.shipmentReference
          ? { shipmentReference: item.shipmentReference }
          : {}),
        ...(Array.isArray(item.shipmentReferences) &&
        item.shipmentReferences.length > 0
          ? { shipmentReferences: item.shipmentReferences }
          : {}),
        marksAndNos: item.marksAndNos || "",
        containerNo: isMultiShipment && !isSuperAdmin ? "" : item.containerNo || "",
        noAndKindOfPackages: item.noAndKindOfPackages || "",
        descriptionOfGoods: item.descriptionOfGoods || "COMMODITY",
        quantity: Number(item.quantity) || 0,
        quantityUnit: item.quantityUnit || "MT",
        netWeight: Number(item.netWeight ?? item.quantity) || 0,
        grossWeight:
          Number(item.grossWeight ?? item.netWeight ?? item.quantity) || 0,
      })),
      currency: formData.currency || "USD",
      totalQuantity: Number(formData.totalQuantity) || 0,
      totalNetWeight: Number(formData.totalNetWeight) || 0,
      totalGrossWeight: Number(formData.totalGrossWeight) || 0,
      totalPackages: formData.totalPackages || "",
      declaration: formData.declaration || null,
      signatureUrl: formData.signatureUrl || null,
      stampUrl: formData.stampUrl || null,
      signatoryName: formData.signatoryName || null,
      signatoryDesignation: formData.signatoryDesignation || null,
      remarks: formData.remarks || null,
      metadata: {
        ...(initialData?.metadata || {}),
        vesselVoyageName: formData.vesselVoyageName || "",
        vessel: formData.vesselVoyageName || "",
        voyage: "",
        placeOfReceiptByPreCarrier: formData.placeOfReceiptByPreCarrier || "",
        ...(formData.businessReference || initialData?.businessReference
          ? {
              businessReference:
                formData.businessReference || initialData?.businessReference,
            }
          : {}),
      },
    };

    setSubmitting(true);
    try {
      if (isEdit && initialData?.id) {
        await packingListsApi.updatePackingList(initialData.id, payload);
        toast.success(
          `Packing List ${formData.packingListNumber} updated successfully`
        );
      } else {
        await packingListsApi.createPackingList(payload);
        toast.success(
          `Packing List ${formData.packingListNumber} created successfully`
        );
      }
      router.push("/documents/packing-lists");
    } catch (error) {
      console.error(error);
      const errData = error.response?.data;
      const msg = Array.isArray(errData?.message)
        ? errData.message.join(", ")
        : errData?.message || "Failed to save packing list";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-[1500px] mx-auto pb-16">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-xs print:hidden">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <FileText className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-bold text-gray-900">
              {isEdit ? "Edit Packing List" : "Generate Packing List"}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {formData.packingListNumber || "PL-..."}
            </span>
            {hasInvoiceLock && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                {isSuperAdmin
                  ? `Invoice ${lockedInvoiceNo || ""} Linked (Super Admin Access)`
                  : `Locked by Invoice ${lockedInvoiceNo || ""}`}
              </span>
            )}
            {isMultiShipment && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Combined (
                {groupShipmentIds.length || formData.goodsItems.length}{" "}
                Shipments)
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {isMultiShipment && groupShipmentRefs.length > 0
              ? `Combined from Stuffing Execution Shipments: ${groupShipmentRefs.join(", ")}`
              : "Auto-mapped from Sales Contract, Purchase Contract & Shipment Stuffing Execution."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors"
          >
            <Eye className="h-4 w-4" />
            <span>Preview A4</span>
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || isLockedByInvoice}
            title={
              isLockedByInvoice
                ? "Packing List cannot be modified after Invoice generation."
                : isEdit
                  ? "Update Packing List"
                  : "Issue Packing List"
            }
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            <span>
              {submitting
                ? "Saving..."
                : isLockedByInvoice
                  ? "Locked by Invoice"
                  : isEdit
                    ? "Update Packing List"
                    : "Issue Packing List"}
            </span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 print:hidden">
        {/* Section 1: Packing List Header & Running Number Sequence */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600" />
              Packing List Header &amp; Sequence Numbering
            </h2>
            <div className="text-[11px] text-gray-400">
              Format:{" "}
              <span className="font-mono font-bold text-gray-700">
                PL-{String(formData.sequenceNumber).padStart(3, "0")}-
                {formData.exportCommercialCode ||
                  formData.sellerOrderNo ||
                  "SC..."}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Running Number Input */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Sequence Running Number *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  value={formData.sequenceNumber}
                  onChange={(e) => handleSequenceChange(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-bold text-blue-900 focus:ring-1 focus:ring-blue-500"
                  placeholder="e.g. 30"
                />
              </div>
              <p className="text-[10px] text-gray-400 mt-1">
                Prefix: PL | Auto-increments automatically
              </p>
            </div>

            {/* Packing List Number */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Generated Packing List Number *
              </label>
              <input
                type="text"
                value={formData.packingListNumber || ""}
                readOnly
                title="System-generated packing list number (auto-derived from running sequence)"
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 bg-gray-100/90 text-xs font-mono font-bold text-gray-700 cursor-not-allowed uppercase select-all"
              />
            </div>

            {/* Packing List Date */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Packing List Date *
              </label>
              <input
                type="date"
                value={formData.packingListDate}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    packingListDate: e.target.value,
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Current system date by default
              </p>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Packing List Status
              </label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, status: e.target.value }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 focus:ring-1 focus:ring-blue-500"
              >
                <option value="Draft">Draft</option>
                <option value="Issued">Issued</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Exporter Ref (Always)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.exporterRef}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    exporterRef: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Seller Order No (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.sellerOrderNo}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerOrderNo: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 font-mono ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Seller Order Date
              </label>
              <input
                type="date"
                readOnly={isGroupedFieldReadOnly}
                value={formData.sellerOrderDate || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerOrderDate: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Other Reference(s) (Editable)
              </label>
              <input
                type="text"
                placeholder="Optional customer reference"
                value={formData.otherRef || ""}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, otherRef: e.target.value }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Parties Information */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              Party Details (Auto Data Mapping)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Seller */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Seller (Sales Contract Seller)
              </span>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Seller Company Name"
                value={formData.sellerDetails?.name || ""}
                onChange={(e) => {
                  const nextName = e.target.value;
                  const mappedRef = resolveSellerExporterRef(nextName);
                  setFormData((prev) => ({
                    ...prev,
                    ...(mappedRef ? { exporterRef: mappedRef.exporterRef } : {}),
                    sellerDetails: {
                      ...prev.sellerDetails,
                      name: nextName,
                      ...(mappedRef ? { taxId: mappedRef.exporterRef } : {}),
                    },
                  }));
                }}
                className={`w-full px-2.5 py-1 text-xs font-semibold rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <textarea
                rows={2}
                readOnly={isGroupedFieldReadOnly}
                placeholder="Seller Address"
                value={formData.sellerDetails?.address || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerDetails: {
                      ...prev.sellerDetails,
                      address: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Country"
                value={formData.sellerDetails?.country || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerDetails: {
                      ...prev.sellerDetails,
                      country: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
            </div>

            {/* Consignee */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Consignee (Sales Contract Buyer)
              </span>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Buyer / Consignee Name"
                value={formData.consigneeDetails?.name || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    consigneeDetails: {
                      ...prev.consigneeDetails,
                      name: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs font-semibold rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <textarea
                rows={2}
                readOnly={isGroupedFieldReadOnly}
                placeholder="Consignee Address"
                value={formData.consigneeDetails?.address || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    consigneeDetails: {
                      ...prev.consigneeDetails,
                      address: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Country"
                value={formData.consigneeDetails?.country || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    consigneeDetails: {
                      ...prev.consigneeDetails,
                      country: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
            </div>

            {/* Notify Party */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Notify Party (Same as Buyer by default)
              </span>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Notify Party Name"
                value={formData.notifyPartyDetails?.name || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    notifyPartyDetails: {
                      ...prev.notifyPartyDetails,
                      name: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs font-semibold rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <textarea
                rows={2}
                readOnly={isGroupedFieldReadOnly}
                placeholder="Notify Party Address"
                value={formData.notifyPartyDetails?.address || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    notifyPartyDetails: {
                      ...prev.notifyPartyDetails,
                      address: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                placeholder="Country"
                value={formData.notifyPartyDetails?.country || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    notifyPartyDetails: {
                      ...prev.notifyPartyDetails,
                      country: e.target.value,
                    },
                  }))
                }
                className={`w-full px-2.5 py-1 text-xs rounded border border-gray-300 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                    : "bg-white"
                }`}
              />
            </div>

            {/* Buyer if other than consignee */}
            <div className="p-3 bg-slate-50/60 rounded-xl border border-gray-200/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Buyer if Other Than Consignee (Editable)
              </span>
              <input
                type="text"
                placeholder="Optional Buyer Name"
                value={formData.buyerOtherThanConsignee?.name || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    buyerOtherThanConsignee: {
                      ...prev.buyerOtherThanConsignee,
                      name: e.target.value,
                    },
                  }))
                }
                className="w-full px-2.5 py-1 text-xs font-semibold rounded border border-gray-300 bg-white"
              />
              <textarea
                rows={2}
                placeholder="Optional Buyer Address"
                value={formData.buyerOtherThanConsignee?.address || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    buyerOtherThanConsignee: {
                      ...prev.buyerOtherThanConsignee,
                      address: e.target.value,
                    },
                  }))
                }
                className="w-full px-2.5 py-1 text-xs rounded border border-gray-300 bg-white"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Origin, Destination & Transport Details */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Truck className="h-4 w-4 text-blue-600" />
              Transport Details &amp; Routing
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Country of Origin (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.countryOfOrigin}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    countryOfOrigin: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Country of Final Destination (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.countryOfFinalDestination}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    countryOfFinalDestination: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Terms of Delivery &amp; Payment (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.termsOfDeliveryPayment}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    termsOfDeliveryPayment: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Carriage By
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.carriageBy}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    carriageBy: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-bold text-gray-800 uppercase ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Place of Rec. by Pre-carrier
              </label>
              <input
                type="text"
                value={formData.placeOfReceiptByPreCarrier}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    placeOfReceiptByPreCarrier: e.target.value,
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800"
                placeholder="Optional"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Place of Loading (Purchase Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.placeOfLoading}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    placeOfLoading: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Place of Unloading (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.placeOfUnloading}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    placeOfUnloading: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Final Destination (Sales Contract)
              </label>
              <input
                type="text"
                readOnly={isGroupedFieldReadOnly}
                value={formData.finalDestination}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    finalDestination: e.target.value,
                  }))
                }
                className={`w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 ${
                  isGroupedFieldReadOnly
                    ? "bg-gray-100/80 text-gray-700 cursor-not-allowed"
                    : ""
                }`}
              />
            </div>
          </div>
        </div>

        {/* Section 4: Goods & Packing Weight Table */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" />
                Packing Goods &amp; Weight Breakdown
              </h2>
              <p className="text-[10px] text-gray-400 mt-0.5">
                {isMultiShipment
                  ? "Aggregated from combined Stuffing Execution shipments. Marks & Nos, Packages, Description, Quantity & Weights remain editable."
                  : "Quantity & Weights auto-map from Sales Contract & Stuffing Execution. Marks & Nos, Container No, Packages & Description remain editable."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                  <th className={isMultiShipment ? "p-2 w-[18%]" : "p-2 w-[14%]"}>
                    Marks &amp; Nos.
                  </th>
                  {!isMultiShipment && (
                    <th className="p-2 w-[14%]">Container No.</th>
                  )}
                  <th className={isMultiShipment ? "p-2 w-[20%]" : "p-2 w-[16%]"}>
                    No. &amp; Kind of Pkgs
                  </th>
                  <th className={isMultiShipment ? "p-2 w-[28%]" : "p-2 w-[22%]"}>
                    Description of Goods
                  </th>
                  <th className="p-2 w-[10%] text-right">Quantity (MT)</th>
                  <th className="p-2 w-[10%] text-right">Net Weight (MT)</th>
                  <th className="p-2 w-[10%] text-right">Gross Weight (MT)</th>
                  <th className="p-2 w-[4%] text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {formData.goodsItems.map((item, index) => (
                  <tr key={item.id || index} className="hover:bg-slate-50/50">
                    <td className="p-2 align-top">
                      {!isMultiShipment && item.shipmentReference && (
                        <div className="mb-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {item.shipmentReference}
                        </div>
                      )}
                      <textarea
                        rows={isMultiShipment ? 3 : 2}
                        value={item.marksAndNos || ""}
                        onChange={(e) =>
                          handleItemChange(index, "marksAndNos", e.target.value)
                        }
                        className="w-full px-2 py-1 text-xs rounded border border-gray-200 focus:border-blue-500 font-mono resize-y"
                        placeholder={
                          isMultiShipment
                            ? "Enter marking (optional)"
                            : "Marks & Nos / Truck No."
                        }
                      />
                    </td>
                    {!isMultiShipment && (
                      <td className="p-2 align-top">
                        <input
                          type="text"
                          value={item.containerNo || ""}
                          onChange={(e) =>
                            handleItemChange(
                              index,
                              "containerNo",
                              e.target.value
                            )
                          }
                          className="w-full px-2 py-1 text-xs rounded border border-gray-200 focus:border-blue-500 font-mono"
                          placeholder="Container No."
                        />
                      </td>
                    )}
                    <td className="p-2 align-top">
                      <textarea
                        rows={isMultiShipment ? 4 : 2}
                        value={item.noAndKindOfPackages || ""}
                        onChange={(e) =>
                          handleItemChange(
                            index,
                            "noAndKindOfPackages",
                            e.target.value
                          )
                        }
                        className="w-full px-2 py-1 text-xs rounded border border-gray-200 focus:border-blue-500 resize-y"
                        placeholder="e.g. 22 BAGS\nPACKING: BIG BAGS"
                      />
                    </td>
                    <td className="p-2 align-top">
                      <textarea
                        rows={isMultiShipment ? 3 : 2}
                        value={item.descriptionOfGoods || ""}
                        onChange={(e) =>
                          handleItemChange(
                            index,
                            "descriptionOfGoods",
                            e.target.value
                          )
                        }
                        className="w-full px-2 py-1 text-xs rounded border border-gray-200 focus:border-blue-500"
                        placeholder="Description of goods"
                      />
                    </td>
                    <td className="p-2 align-top text-right">
                      <input
                        type="number"
                        step="any"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(index, "quantity", e.target.value)
                        }
                        className="w-full px-2 py-1 text-xs font-semibold text-right rounded border border-gray-200 focus:border-blue-500"
                      />
                    </td>
                    <td className="p-2 align-top text-right">
                      <input
                        type="number"
                        step="any"
                        value={item.netWeight ?? 0}
                        onChange={(e) =>
                          handleItemChange(index, "netWeight", e.target.value)
                        }
                        className="w-full px-2 py-1 text-xs font-semibold text-right rounded border border-gray-200 focus:border-blue-500"
                      />
                    </td>
                    <td className="p-2 align-top text-right">
                      <input
                        type="number"
                        step="any"
                        value={item.grossWeight ?? 0}
                        onChange={(e) =>
                          handleItemChange(index, "grossWeight", e.target.value)
                        }
                        className="w-full px-2 py-1 text-xs font-semibold text-right rounded border border-gray-200 focus:border-blue-500"
                      />
                    </td>
                    <td className="p-2 align-top text-center pt-2.5">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        className="text-gray-400 hover:text-red-500 p-1 cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Section 5: Mode-specific carrier details */}
          <div className="p-3 bg-slate-50/70 rounded-xl border border-dashed border-gray-300 space-y-2">
            {/SEA|SHIP|VESSEL|OCEAN|BULK|CONTAINER/i.test(
              formData.carriageBy || ""
            ) ? (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-gray-600 mb-1">
                    Vessel / Voyage Name
                  </label>
                  <input
                    type="text"
                    value={formData.vesselVoyageName || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        vesselVoyageName: e.target.value,
                      }))
                    }
                    placeholder="Enter vessel / voyage name"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 bg-white"
                  />
                </div>
                <div className="sm:col-span-2 border-t border-gray-200 pt-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Container Details (From Stuffing Execution)
                    </span>
                    <span className="text-[10px] text-gray-400">
                      Displays below Goods Table on Packing List
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {formData.containerNumbers
                      ?.filter(Boolean)
                      .map((container, idx) => (
                        <span
                          key={`${container}-${idx}`}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-white border border-gray-300 text-gray-800 shadow-2xs"
                        >
                          {container}
                        </span>
                      ))}
                    {!formData.containerNumbers?.some(Boolean) && (
                      <span className="text-[11px] text-gray-400">
                        No container numbers recorded in Stuffing Execution.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
                    <Truck className="h-3.5 w-3.5 text-blue-600" />
                    Truck Details (From Stuffing Execution)
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Displays below Goods Table on Packing List
                  </span>
                </div>
                {isRailMode && wagonDetailsList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {wagonDetailsList.map((w, wIdx) => (
                      <span
                        key={`${w.wagonNumber || w.wagonNo}-${wIdx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-800 font-medium"
                      >
                        <strong className="font-mono">{w.wagonNo}</strong>
                        {w.wagonNumber && w.wagonNumber !== w.wagonNo ? (
                          <span className="font-mono text-indigo-700">• {w.wagonNumber}</span>
                        ) : null}
                        {w.wagonName ? <span>({w.wagonName})</span> : null}
                        {w.wagonType ? <span className="text-[10px] text-indigo-600">[{w.wagonType}]</span> : null}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {formData.truckNumbers?.map((truck, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-white border border-gray-300 text-gray-800 shadow-2xs"
                    >
                      {truck}
                      {!isLockedByInvoice && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTruck(idx)}
                          className="text-gray-400 hover:text-red-500 ml-1 cursor-pointer"
                        >
                          &times;
                        </button>
                      )}
                    </span>
                  ))}
                  {!isLockedByInvoice && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        placeholder="Add truck number..."
                        value={newTruckInput}
                        onChange={(e) => setNewTruckInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTruck();
                          }
                        }}
                        className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddTruck}
                        className="px-2 py-1 text-xs font-semibold rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Section 6: Total Packages & Weight Summary */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <Scale className="h-4 w-4 text-blue-600" />
              Total Packages &amp; Weight Summary
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3 bg-slate-50 rounded-xl border border-gray-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Total Quantity (MT)
              </span>
              <div className="text-lg font-bold text-gray-900 mt-1">
                {Number(formData.totalQuantity).toLocaleString("en-US", {
                  minimumFractionDigits: 3,
                })}{" "}
                MT
              </div>
            </div>

            <div className="p-3 bg-blue-50/40 rounded-xl border border-blue-200">
              <span className="text-[10px] uppercase font-bold text-blue-700 block">
                Total Net Weight (MT)
              </span>
              <div className="text-lg font-bold text-blue-900 mt-1">
                {Number(formData.totalNetWeight).toLocaleString("en-US", {
                  minimumFractionDigits: 3,
                })}{" "}
                MT
              </div>
            </div>

            <div className="p-3 bg-blue-50/40 rounded-xl border border-blue-200">
              <span className="text-[10px] uppercase font-bold text-blue-700 block">
                Total Gross Weight (MT)
              </span>
              <div className="text-lg font-bold text-blue-900 mt-1">
                {Number(formData.totalGrossWeight).toLocaleString("en-US", {
                  minimumFractionDigits: 3,
                })}{" "}
                MT
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Total Packages Summary
            </label>
            <input
              type="text"
              value={formData.totalPackages || ""}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  totalPackages: e.target.value,
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-bold text-gray-900 uppercase bg-gray-50/40 focus:ring-1 focus:ring-blue-500"
              placeholder="e.g. 440 BAGS"
            />
          </div>
        </div>

        {/* Section 7: Declaration & Temporary Signatures */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="border-b border-gray-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-600" />
              Declaration &amp; Signatures
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Declaration (Editable)
            </label>
            <textarea
              rows={2}
              value={formData.declaration}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  declaration: e.target.value,
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900"
            />
          </div>

          {/* Signature & Stamp Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <div className="p-3 border border-gray-200 rounded-xl space-y-2 bg-gray-50/40">
              <span className="text-xs font-bold text-gray-700 block">
                Upload Signature
              </span>
              <div className="flex items-center gap-3">
                {formData.signatureUrl ? (
                  <div className="relative group">
                    <img
                      src={resolveBackendUrl(formData.signatureUrl)}
                      alt="Signature"
                      className="h-16 w-32 object-contain border border-gray-300 rounded bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, signatureUrl: null }))
                      }
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 text-xs"
                    >
                      &times;
                    </button>
                  </div>
                ) : (
                  <div className="h-16 w-32 border border-dashed border-gray-300 rounded flex items-center justify-center text-[10px] text-gray-400">
                    No Signature
                  </div>
                )}
                <div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 shadow-2xs cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Signature</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadSignature}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[10px] text-gray-400 mt-1">
                    PNG, JPG with transparent bg
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3 border border-gray-200 rounded-xl space-y-2 bg-gray-50/40">
              <span className="text-xs font-bold text-gray-700 block">
                Upload Stamp
              </span>
              <div className="flex items-center gap-3">
                {formData.stampUrl ? (
                  <div className="relative group">
                    <img
                      src={resolveBackendUrl(formData.stampUrl)}
                      alt="Company Stamp"
                      className="h-16 w-32 object-contain border border-gray-300 rounded bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, stampUrl: null }))
                      }
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 text-xs"
                    >
                      &times;
                    </button>
                  </div>
                ) : (
                  <div className="h-16 w-32 border border-dashed border-gray-300 rounded flex items-center justify-center text-[10px] text-gray-400">
                    No Stamp
                  </div>
                )}
                <div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 shadow-2xs cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Stamp</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadStamp}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[10px] text-gray-400 mt-1">
                    PNG, JPG with stamp seal
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Authorized Signatory Name
              </label>
              <input
                type="text"
                value={formData.signatoryName || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    signatoryName: e.target.value,
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Signatory Designation
              </label>
              <input
                type="text"
                value={formData.signatoryDesignation || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    signatoryDesignation: e.target.value,
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800"
              />
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="flex items-center justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={() => router.push("/documents/packing-lists")}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-800 cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            <span>Preview A4 Document</span>
          </button>
          <button
            type="submit"
            disabled={submitting || isLockedByInvoice}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            <span>
              {submitting
                ? "Saving..."
                : isLockedByInvoice
                  ? "Locked by Invoice"
                  : isEdit
                    ? "Update Packing List"
                    : "Issue Packing List"}
            </span>
          </button>
        </div>
      </form>

      {/* A4 Document Preview Modal */}
      {showPreview && (
        <PackingListPreviewModal
          isOpen={showPreview}
          packingList={{
            ...formData,
            ...(isMultiShipment
              ? {
                  isMultiShipment: true,
                  stuffingGroupId,
                  shipmentIds: groupShipmentIds,
                  metadata: {
                    ...(initialData?.metadata || {}),
                    isMultiShipment: true,
                    ...(stuffingGroupId ? { stuffingGroupId } : {}),
                    ...(executionGroupIds.length > 0
                      ? { executionGroupIds }
                      : {}),
                    ...(groupStuffingIds.length > 1
                      ? { stuffingIds: groupStuffingIds }
                      : {}),
                    ...(groupShipmentIds.length > 0
                      ? { shipmentIds: groupShipmentIds }
                      : {}),
                  },
                }
              : {}),
          }}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
}
