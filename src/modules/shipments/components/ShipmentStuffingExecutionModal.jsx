"use client";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { toast } from "sonner";
import { parseTime } from "@internationalized/date";
import { DateInput, DateSegment, Label, TimeField } from "react-aria-components";
import {
  X,
  Check,
  Rocket,
  Receipt,
  ClipboardList,
  FileText,
  Layers,
  Truck,
  Package,
  Ship,
  Building2,
  User,
  Calendar,
  Clock,
  Scale,
  Upload,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  FileCheck,
  Info,
  MapPin,
  Anchor,
  Globe,
  Tag,
  Loader2,
  FileSpreadsheet,
  Download,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Eye,
  RefreshCw,
  TrainTrack,
  Lock,
} from "lucide-react";
import { shipmentsApi } from "../services/shipmentsApi";
import { usePermissions } from "@/hooks/usePermissions";
import { useCurrencyMaster } from "@/modules/enquiries/hooks/useCurrencyMaster";
import {
  formatMtWeightDigits,
  formatMtWeightInput,
} from "../utils/mtWeight";
import axiosClient from "@/lib/axios";
import useFinalizationLock from "@/hooks/useFinalizationLock";
import CompletedBadge from "@/components/badges/CompletedBadge";
import { getMultiExecutionTransportCategory } from "../utils/multiShipmentExecution";

// Document Lists by Shipment Mode
const TRUCK_DOCUMENTS = [
  "CMR",
  "COO",
  "Phyto Certificate",
  "Invoice",
  "Packing List",
  "Custom Declaration",
  "Loading Photos",
  "Shipper's Contract & PO",
  "Shipper's Invoice",
  "Insurance Certificate",
  "Quality Certificate",
];

const SEA_DOCUMENTS = [
  "Bill of Lading (BL)",
  "Fumigation Certificate",
  "Phyto Certificate",
  "COO",
  "Weight & Quality Certificate",
  "Custom Declaration",
  "Set of Loading Photos",
  "Loading Photos",
  "Invoice & Packing List",
  "Insurance Certificate",
  "COA Certificate",
  "Quarantine Certificate",
  "Import Permit",
  "Test Report",
  "Declaration of Conformity",
  "Origin Letter",
];

const WAGON_DOCUMENTS = [
  "SMGS",
  "Photo Certificate",
  "COO",
  "Custom Declaration",
  "Transporter's Contract & Invoice",
  "Loading Photos & Video",
  "Invoice",
  "Packing List",
  "Approved 4012",
];

const CAD_DOCUMENTS = [
  "Bill of Exchange",
  "Export Covering Schedule",
  "Request Letter",
];

const DOWNTIME_REASONS = [
  "Equipment Breakdown",
  "Weather Conditions",
  "Loading / Unloading Delay",
  "Transport Delay",
  "Labor Shortage",
  "Documentation / Customs Delay",
  "Awaiting Cargo",
];
const CUSTOM_DOWNTIME_REASON = "__CUSTOM_DOWNTIME_REASON__";

// Helper to detect CAD Payment terms from Sales Contract
const isCadPayment = (terms) => {
  if (!terms || typeof terms !== "string") return false;
  const normalized = terms.trim().toUpperCase();
  return (
    normalized === "100% CASH AGAINST DOC (CAD)" ||
    normalized === "100% CASH AGAINST DOCS (CAD)" ||
    normalized === "100% CASH AGAINST DOCUMENTS (CAD)" ||
    normalized.includes("CASH AGAINST DOC") ||
    normalized.includes("CAD")
  );
};

// Helper to detect initial shipment mode from text
const detectMode = (modeStr) => {
  const clean = String(modeStr || "").toUpperCase();
  if (clean.includes("WAGON") || clean.includes("RAIL")) return "Wagon";
  if (clean.includes("TRUCK") || clean.includes("ROAD")) return "Truck";
  if (clean.includes("AIR")) return "Truck";
  return "Sea";
};

const resolvePriorityStuffingMode = (...candidates) => {
  const cleanList = candidates
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  const railMatch = cleanList.find((v) => /rail|wagon/i.test(v));
  if (railMatch) return railMatch;
  const nonSeaMatch = cleanList.find((v) => v.toLowerCase() !== "sea");
  if (nonSeaMatch) return nonSeaMatch;
  return cleanList[0] || "";
};

const hideLeadingZeros = (value) => {
  if (value === null || value === undefined || value === "") return "";
  return String(value).replace(/^0+(?=\d)/, "");
};

const isContainerTransportMode = (mode) =>
  /\bSEA\b|CONTAINER|OCEAN|MARITIME/i.test(String(mode || ""));

const parseDowntimeDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }
  return parsedDate.getTime();
};

const calculateDowntimeDuration = (fromDate, toDate) => {
  const fromTimestamp = parseDowntimeDate(fromDate);
  const toTimestamp = parseDowntimeDate(toDate);
  if (fromTimestamp === null || toTimestamp === null) return "";
  const totalDays = (toTimestamp - fromTimestamp) / 86400000;
  if (!Number.isInteger(totalDays) || totalDays < 0) return "";

  return `${totalDays} ${totalDays === 1 ? "day" : "days"}`;
};

// Helper to get predefined document names for mode & CAD terms
const getPredefinedDocumentNames = (mode, isCadActive) => {
  let list = [];
  if (mode === "Truck") {
    list = [...TRUCK_DOCUMENTS];
  } else if (mode === "Wagon") {
    list = [...WAGON_DOCUMENTS];
  } else {
    list = [...SEA_DOCUMENTS];
  }
  if (isCadActive) {
    list = [...list, ...CAD_DOCUMENTS];
  }
  return list;
};

// Formats file size in readable format
const formatFileSize = (bytes) => {
  if (!bytes || isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Builds attachments checklist syncing with existing uploaded files
const buildAttachmentsForMode = (mode, isCadActive, currentAttachments = []) => {
  const predefinedNames = getPredefinedDocumentNames(mode, isCadActive);
  const existingByName = new Map();
  const manualDocs = [];
  const isAttachmentUploaded = (att) =>
    Boolean(
      (att?.fileName && String(att.fileName).trim() !== "") ||
        att?.attachmentId ||
        att?.downloadUrl ||
        att?.fileUrl
    );

  (currentAttachments || []).forEach((att) => {
    if (att && att.documentName) {
      const existing = existingByName.get(att.documentName);
      const attIsUploaded = isAttachmentUploaded(att);
      const existingIsUploaded = isAttachmentUploaded(existing);

      if (!existing || (attIsUploaded && !existingIsUploaded)) {
        existingByName.set(att.documentName, att);
      }
    }
    // Retain manual documents or previously uploaded documents not in predefined list
    if (
      att &&
      (att.isPredefined === false ||
        (!predefinedNames.includes(att.documentName) && (att.fileName || !att.isPredefined)))
    ) {
      manualDocs.push(att);
    }
  });

  const predefinedList = predefinedNames.map((name) => {
    const existing = existingByName.get(name);
    if (existing) {
      return {
        ...existing,
        id: existing.id || `predef-${name}`,
        documentName: name,
        isPredefined: true,
        isUploading: false,
      };
    }
    return {
      id: `predef-${name}`,
      documentName: name,
      isPredefined: true,
      fileName: "",
      fileUrl: "",
      fileSize: 0,
      remarks: "",
      isUploading: false,
    };
  });

  return [...predefinedList, ...manualDocs];
};

function DocumentCard({
  att,
  index,
  availableDocs,
  onUpload,
  onDelete,
  onView,
  onDownload,
  onChangeField,
  isReadOnly = false,
}) {
  const fileInputRef = React.useRef(null);
  const isUploaded = Boolean(
    (att.fileName && String(att.fileName).trim() !== "") ||
      att.attachmentId ||
      att.downloadUrl ||
      att.fileUrl
  );
  const isUploading = Boolean(att.isUploading);

  const handleCardClick = () => {
    if (!isReadOnly && !isUploaded && !isUploading) {
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = (e) => {
    if (isReadOnly) return;
    const file = e.target.files?.[0];
    if (file) {
      onUpload(index, file);
    }
    e.target.value = "";
  };

  return (
    <div
      onClick={handleCardClick}
      className={`group relative flex flex-col justify-between px-2.5 py-1.5 rounded-lg border transition-all duration-150 select-none ${
        isUploaded
          ? "border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/80 hover:border-emerald-400 cursor-default shadow-2xs"
          : isUploading
          ? "border-slate-300 bg-slate-50 opacity-80 cursor-wait shadow-2xs"
          : "border-red-200 bg-red-50/40 hover:bg-red-50/80 hover:border-red-300 hover:shadow-xs cursor-pointer"
      }`}
      style={{ minHeight: "52px" }}
    >
      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Row 1: Document Name + Status Badge */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {isUploaded ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          ) : (
            <FileText className="h-3.5 w-3.5 text-red-500 shrink-0" />
          )}

          {att.isPredefined ? (
            <span
              className="text-[11.5px] font-bold text-slate-800 truncate"
              title={att.documentName}
            >
              {att.documentName}
            </span>
          ) : (
            <input
              type="text"
              list={`manual-docs-${index}`}
              value={att.documentName || ""}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onChangeField(index, "documentName", e.target.value)}
              placeholder="Document Name"
              className="w-full px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[11px] font-semibold text-slate-900 focus:border-indigo-500 outline-hidden"
            />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isUploaded ? (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 px-1.5 py-0.2 rounded">
              <Check className="h-2.5 w-2.5 text-emerald-700" />
              Uploaded
            </span>
          ) : (
            <span className="text-[9px] font-bold text-red-600 bg-red-100/70 border border-red-200/60 px-1.5 py-0.2 rounded">
              Pending
            </span>
          )}

          {!att.isPredefined && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(index);
              }}
              className="p-0.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
              title="Remove Card"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: File Info / Action Row */}
      {isUploaded ? (
        <div className="flex items-center justify-between mt-1 pt-1 border-t border-emerald-100/80 gap-1 text-[11px]">
          <div
            className="flex items-center gap-1 min-w-0 flex-1 text-slate-700"
            title={att.fileName || att.documentName}
          >
            <FileCheck className="h-3 w-3 text-emerald-600 shrink-0" />
            <span className="truncate text-[10px] font-semibold text-slate-700 max-w-[110px]">
              {att.fileName || "Attached file"}
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onView(att);
              }}
              className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-emerald-100/60 transition-colors cursor-pointer"
              title="View File"
            >
              <Eye className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownload(att);
              }}
              className="p-1 rounded text-slate-500 hover:text-emerald-700 hover:bg-emerald-100/60 transition-colors cursor-pointer"
              title="Download File"
            >
              <Download className="h-3 w-3" />
            </button>
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-emerald-100/60 transition-colors cursor-pointer"
                  title="Replace File"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(index);
                  }}
                  className="p-1 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Delete File"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between mt-1 pt-1 border-t border-red-100/60 text-[10px]">
          {isUploading ? (
            <span className="flex items-center gap-1 text-slate-600 font-medium">
              <Loader2 className="h-3 w-3 animate-spin text-red-500" />
              Uploading...
            </span>
          ) : isReadOnly ? (
            <span className="flex items-center gap-1 text-slate-400 font-medium">
              <span>Not Uploaded</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-red-600 font-semibold group-hover:text-red-700">
              <Upload className="h-3 w-3" />
              <span>Upload Required</span>
            </span>
          )}
          {!isReadOnly && (
            <span className="text-[9.5px] text-slate-400 font-medium group-hover:text-red-500 transition-colors">
              Browse ↗
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const normalizeMobileNumber = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  return digits ? `+${digits}` : "";
};

function SimpleTimePicker({ label, value, onChange, required = false, disabled = false }) {
  const parsedValue = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || "")
    ? parseTime(value)
    : null;

  const setNow = () => {
    if (disabled) return;
    const now = new Date();
    onChange(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
  };

  return (
    <TimeField
      value={parsedValue}
      isDisabled={disabled}
      onChange={(time) =>
        onChange(
          time
            ? `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`
            : ""
        )
      }
      hourCycle={24}
      granularity="minute"
      isRequired={required}
      className="min-w-0"
    >
      <div className="flex items-center justify-between mb-1">
        <Label className="block text-slate-600 font-semibold text-xs">
          {label} {required && <span className="text-red-500">*</span>}
        </Label>
        {!disabled && (
          <button
            type="button"
            onClick={setNow}
            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
          >
            Now
          </button>
        )}
      </div>
      <div className="flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-900 transition-all focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/15">
        <Clock className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
        <DateInput className="flex w-full items-center gap-1 text-xs font-medium">
          {(segment) => (
            <DateSegment
              segment={segment}
              className="rounded px-0.5 outline-none focus:bg-indigo-100 data-[type=literal]:text-slate-400 cursor-pointer"
            />
          )}
        </DateInput>
      </div>
    </TimeField>
  );
}

const EMPTY_SHIPMENTS = [];

export default function ShipmentStuffingExecutionModal({
  isOpen,
  shipment,
  shipments = EMPTY_SHIPMENTS,
  onClose,
  onSaveSuccess,
}) {
  useEscapeKey(onClose, isOpen);

  const targetShipments = useMemo(() => {
    if (Array.isArray(shipments) && shipments.length > 1) return shipments;
    return shipment ? [shipment] : EMPTY_SHIPMENTS;
  }, [shipments, shipment]);

  const primaryShipment = targetShipments[0] || shipment || null;
  const primaryShipmentId = Number(primaryShipment?.id) || 0;
  const targetShipmentIdsKey = useMemo(
    () =>
      targetShipments
        .map((s) => Number(s?.id))
        .filter((id) => Number.isSafeInteger(id) && id > 0)
        .join(","),
    [targetShipments],
  );
  const targetShipmentIds = useMemo(
    () =>
      targetShipmentIdsKey
        ? targetShipmentIdsKey.split(",").map(Number)
        : EMPTY_SHIPMENTS,
    [targetShipmentIdsKey],
  );
  const isMultiShipmentMode = targetShipmentIds.length > 1;
  const multiExecutionCategory = useMemo(
    () => getMultiExecutionTransportCategory(primaryShipment),
    [primaryShipment],
  );

  const router = useRouter();
  const {
    data: currencies = EMPTY_SHIPMENTS,
    isLoading: currenciesLoading,
    isError: currenciesError,
  } = useCurrencyMaster({ enabled: isOpen });
  const [loading, setLoading] = useState(() => Boolean(isOpen && primaryShipmentId));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successToast, setSuccessToast] = useState("");

  // Drawer width toggle (defaults to 90% horizontal width)
  const [isFullWidth, setIsFullWidth] = useState(false);

  // Accordion toggle for Auto-Populated Details (Section 1)
  const [isAutoExpanded, setIsAutoExpanded] = useState(false);

  // Instant fallback auto-population from shipment props
  const fallbackAuto = useMemo(() => {
    if (!primaryShipment) return {};
    const contract = primaryShipment.salesContract || {};
    const item = contract.items?.[0] || {};
    const product = primaryShipment.products?.[0] || item.product || {};
    const resolveBagWeightKg = (contractItem) => {
      const explicitSize = Number(contractItem?.bagSpecification?.size || 0);
      if (Number.isFinite(explicitSize) && explicitSize > 0) return explicitSize;
      const packingText = String(
        contractItem?.packingType?.name ||
          contractItem?.bagSpecification?.packingType?.name ||
          "",
      ).trim();
      const mtMatch = packingText.match(
        /(\d+(?:[.,]\d+)?)\s*(?:MT|MTS|METRIC\s*TONS?|TONNES?|TONS?)\b/i,
      );
      if (mtMatch) {
        const tons = Number(mtMatch[1].replace(",", "."));
        if (Number.isFinite(tons) && tons > 0) return tons * 1000;
      }
      const kgMatch = packingText.match(
        /(\d+(?:[.,]\d+)?)\s*(?:KG|KGS|KILOGRAMS?)\b/i,
      );
      if (kgMatch) {
        const kgs = Number(kgMatch[1].replace(",", "."));
        if (Number.isFinite(kgs) && kgs > 0) return kgs;
      }
      return 0;
    };
    const bagSizeKg = resolveBagWeightKg(item);
    const qtyMt = isMultiShipmentMode
      ? targetShipments.reduce((sum, s) => sum + Number(s.quantity || 0), 0)
      : Number(primaryShipment.quantity || 0);
    const refList = isMultiShipmentMode
      ? targetShipments.map((s) => s.shipmentReference || `SHP-${s.id}`).join(", ")
      : primaryShipment.shipmentReference || `SHP-${primaryShipment.id}`;
    const multiBusinessRefs = isMultiShipmentMode
      ? Array.from(
          new Set(
            targetShipments
              .map(
                (s) =>
                  s.businessReference ||
                  s.businessTransaction?.businessReference,
              )
              .filter(Boolean),
          ),
        ).join(", ")
      : "";
    const multiPcNos = isMultiShipmentMode
      ? Array.from(
          new Set(
            targetShipments
              .flatMap((s) =>
                String(s.purchaseContractNo || "")
                  .split(",")
                  .map((v) => v.trim()),
              )
              .filter((v) => v && v !== "—" && v !== "-"),
          ),
        ).join(", ")
      : "";
    return {
      isMultiShipment: isMultiShipmentMode,
      multiShipmentMode: multiExecutionCategory,
      selectedShipments: targetShipments.map((s) => ({
        id: s.id,
        shipmentNo: s.shipmentNo,
        shipmentReference: s.shipmentReference || `SHP-${s.id}`,
        businessReference:
          s.businessReference || s.businessTransaction?.businessReference || null,
        noOfContainers: Number(s.noOfContainers || 0),
        quantity: Number(s.quantity || 0),
        status: s.status,
      })),
      shipmentRef: refList,
      businessRefNo:
        multiBusinessRefs ||
        primaryShipment.businessReference ||
        primaryShipment.businessTransaction?.businessReference ||
        "—",
      salesContractNo: contract.contractNumber || "—",
      purchaseContractNo: multiPcNos || primaryShipment.purchaseContractNo || "—",
      enquiryRef: contract.enquiry?.enquiryReference || "—",
      buyer: contract.buyer?.entityName || "—",
      seller: contract.seller?.entityName || "—",
      product: product.name || "—",
      commodityGrade: product.grade || item.remarks || "—",
      quantityMt: qtyMt,
      bagType: item.bagType?.name || "—",
      packingType: item.packingType?.name || "—",
      bagSize: bagSizeKg ? `${bagSizeKg} Kg` : "—",
      totalBags: bagSizeKg ? Math.round((qtyMt * 1000) / bagSizeKg) : 0,
      incoterm: contract.paymentTerm?.name || contract.contractType || "—",
      paymentTerms: contract.paymentTerm?.name || "",
      paymentTerm: contract.paymentTerm?.name || "",
      shipmentDate: primaryShipment.shipmentDate || "",
      transportMode: resolvePriorityStuffingMode(
        contract.originTransportMode,
        contract.destinationTransportMode,
        primaryShipment.logistics?.transportMode,
        primaryShipment.transportMode,
        contract.transportMode,
      ),
      freightType: contract.shipmentType?.name || "—",
      shipmentType: contract.contractType || "Export",
      route: `${contract.portOfLoading || "—"} ➔ ${contract.portOfDischarge || "—"}`,
      originPort: contract.portOfLoading || "—",
      destinationPort: contract.portOfDischarge || "—",
      originCountry: contract.originCountry || "—",
      destinationCountry: contract.destinationCountry || "—",
      allocatedWeight: 0,
      availableWeight: 0,
      balanceWeight: 0,
      remainingQuantity: qtyMt,
      warehouse: "—",
      shippingLine: "",
      vessel: "",
      voyage: "",
      containerType: primaryShipment.noOfContainers ? `${primaryShipment.noOfContainers} container(s)` : "—",
      freightForwarder: "",
      etd: primaryShipment.shipmentDate || "",
      eta: "",
      pol: contract.portOfLoading || "—",
      pod: contract.portOfDischarge || "—",
      sellerCompany: contract.seller?.entityName || "—",
      sellerAddress: contract.seller?.address || "—",
      gst: contract.seller?.taxId || "—",
      iec: contract.seller?.registrationNumber || "—",
      contactDetails: contract.seller?.contactEmail || "—",
      buyerName: contract.buyer?.entityName || "—",
      buyerAddress: contract.buyer?.address || "—",
      buyerCountry: contract.buyer?.country || "—",
      buyerContactPerson: contract.buyer?.contactEmail || "—",
    };
  }, [primaryShipment, targetShipments, isMultiShipmentMode, multiExecutionCategory]);

  // Auto-populated data from backend
  const [autoData, setAutoData] = useState(fallbackAuto);
  const [tradeDocsList, setTradeDocsList] = useState([]);
  const activeTransportMode = resolvePriorityStuffingMode(
    autoData?.originTransportMode,
    autoData?.destinationTransportMode,
    primaryShipment?.salesContract?.originTransportMode,
    primaryShipment?.salesContract?.destinationTransportMode,
    autoData?.transportMode,
    primaryShipment?.logistics?.transportMode,
    primaryShipment?.transportMode,
    primaryShipment?.salesContract?.transportMode,
  );
  const showContainerDetails =
    isContainerTransportMode(activeTransportMode);

  // Section 2: Stuffing Information
  const [stuffingInfo, setStuffingInfo] = useState({
    stuffingDate: new Date().toISOString().split("T")[0],
    stuffingStartTime: "10:00",
    stuffingEndTime: "16:00",
    stuffingLocation: "",
    supervisor: "",
    operator: "",
  });

  // Section 3: Loading & Weights
  const [loadingInfo, setLoadingInfo] = useState({
    loadingDate: new Date().toISOString().split("T")[0],
    loadingStartTime: "",
    loadingEndTime: "",
    actualLoadingWeight: "",
    grossWeight: "",
    netWeight: "",
  });

  const handleMtWeightChange = (field, event) => {
    const input = event.currentTarget;
    const value = formatMtWeightDigits(input.value);
    setLoadingInfo((prev) => ({ ...prev, [field]: value }));
    requestAnimationFrame(() => {
      if (document.activeElement === input) {
        input.setSelectionRange(value.length, value.length);
      }
    });
  };

  const moveMtWeightCursorToEnd = (event) => {
    const input = event.currentTarget;
    input.setSelectionRange(input.value.length, input.value.length);
  };

  // Freight Details (Editable if missing)
  const [freightData, setFreightData] = useState({
    shippingLine: "",
    vessel: "",
    voyage: "",
    containerType: "",
    freightForwarder: "",
    etd: "",
    eta: "",
    pol: "",
    pod: "",
  });

  // Section 4: Dynamic Containers
  const [containers, setContainers] = useState([
    {
      containerNo: "",
      containerSize: "",
      sealNo: "",
      remarks: "",
      dispatch: "",
      tareWeight: "",
      grossWeight: "",
      netWeight: "",
    },
  ]);

  // Section 5: Dynamic Trucks
  const [trucks, setTrucks] = useState([
    {
      truckNo: "",
      driver: "",
      mobile: "",
      remark: "",
      dispatch: "",
    },
  ]);

  // Section 5: Dynamic Attachments & Shipment Mode
  const [shipmentMode, setShipmentMode] = useState("Sea");
  const [attachments, setAttachments] = useState([]);

  // CAD Documents (Conditional): Show them ONLY when Sales Contract -> Payment Terms = 100% CASH AGAINST DOC (CAD)
  const isCad = useMemo(() => {
    const rawTerms =
      primaryShipment?.salesContract?.paymentTerm?.name ||
      autoData?.paymentTerms ||
      autoData?.paymentTerm ||
      autoData?.incoterm ||
      "";
    return isCadPayment(rawTerms);
  }, [
    primaryShipment?.salesContract?.paymentTerm?.name,
    autoData?.paymentTerms,
    autoData?.paymentTerm,
    autoData?.incoterm,
  ]);

  const totalCount = attachments.length;
  const uploadedCount = useMemo(() => {
    return attachments.filter((a) => Boolean(a.fileName && String(a.fileName).trim() !== "")).length;
  }, [attachments]);

  // Section 6: Execution Remarks
  const [remarks, setRemarks] = useState("");
  const [downtimes, setDowntimes] = useState([]);
  const [customDowntimeReasons, setCustomDowntimeReasons] = useState([]);

  // Existing stuffing execution status
  const [stuffingStatus, setStuffingStatus] = useState("Draft");
  const [executionStatus, setExecutionStatus] = useState("Draft");
  const [stuffingGroupId, setStuffingGroupId] = useState(null);
  const [existingGroupInvoice, setExistingGroupInvoice] = useState(null);
  const [existingPackingList, setExistingPackingList] = useState(null);
  const { hasAnyPermission } = usePermissions();
  const canGenerateOrViewPackingList = hasAnyPermission([
    "packing_list:create",
    "packing_list:view",
  ]);

  const existingStuffingRecord = autoData?.existingStuffing || primaryShipment?.stuffingExecution || null;
  const isExecutionCompleted = isMultiShipmentMode
    ? stuffingStatus === "Completed" ||
      executionStatus === "Stuffed" ||
      targetShipments.every((s) => ["Executed", "Dispatched", "Completed"].includes(s?.status)) ||
      existingStuffingRecord?.status === "Completed" ||
      existingStuffingRecord?.status === "Stuffed"
    : stuffingStatus === "Completed" ||
      executionStatus === "Stuffed" ||
      primaryShipment?.status === "Executed" ||
      existingStuffingRecord?.status === "Completed" ||
      existingStuffingRecord?.status === "Stuffed";

  const { isReadOnly: lockIsReadOnly, isOneTimeAllowed: rawOneTimeAllowed, canOverride } = useFinalizationLock({
    status: isExecutionCompleted ? "Completed" : "Draft",
    module: "shipment_stuffing_execution",
    oneTimeEditUsed: existingStuffingRecord?.oneTimeCompletedEditUsed,
    allowOneTimeEdit: true,
  });
  const isLockedByInvoice = Boolean(
    autoData?.isLockedByInvoice ||
      existingStuffingRecord?.isLockedByInvoice ||
      existingGroupInvoice?.id ||
      primaryShipment?.isLockedByInvoice,
  );
  const lockedInvoiceNo =
    autoData?.lockedByInvoiceNumber ||
    existingGroupInvoice?.invoiceNumber ||
    primaryShipment?.lockedByInvoiceNumber ||
    "";
  const isReadOnly = lockIsReadOnly || isLockedByInvoice;
  const isOneTimeAllowed = isLockedByInvoice ? false : rawOneTimeAllowed;

  const latestFetchContextRef = useRef({
    primaryShipment,
    fallbackAuto,
    targetShipmentIds,
    isMultiShipmentMode,
  });

  useEffect(() => {
    latestFetchContextRef.current = {
      primaryShipment,
      fallbackAuto,
      targetShipmentIds,
      isMultiShipmentMode,
    };
  });

  // Fetch Auto-Populated Data and Trade Documents Master
  useEffect(() => {
    if (!isOpen || !primaryShipmentId) return;

    let isMounted = true;
    const controller = new AbortController();

    const fetchData = async () => {
      // Defer past StrictMode's immediate mount/cleanup cycle so cancelled mounts never fire duplicate API requests.
      await Promise.resolve();
      if (!isMounted) return;

      const {
        primaryShipment: currentPrimaryShipment,
        fallbackAuto: currentFallbackAuto,
        targetShipmentIds: currentTargetShipmentIds,
        isMultiShipmentMode: currentIsMultiShipmentMode,
      } = latestFetchContextRef.current;

      if (!currentPrimaryShipment?.id) return;

      setAutoData(currentFallbackAuto);
      setStuffingGroupId(currentPrimaryShipment?.stuffingGroupId || null);
      setExistingGroupInvoice(
        currentPrimaryShipment?.stuffingGroupExportInvoiceId
          ? {
              id: currentPrimaryShipment.stuffingGroupExportInvoiceId,
              invoiceNumber: currentPrimaryShipment.stuffingGroupExportInvoiceNumber || null,
            }
          : null,
      );
      setExistingPackingList(
        currentPrimaryShipment?.packingListId ||
          currentPrimaryShipment?.stuffingGroupPackingListId
          ? {
              id:
                currentPrimaryShipment.packingListId ||
                currentPrimaryShipment.stuffingGroupPackingListId,
              packingListNumber:
                currentPrimaryShipment.packingListNumber ||
                currentPrimaryShipment.stuffingGroupPackingListNumber ||
                null,
            }
          : null,
      );
      setDowntimes([]);
      setCustomDowntimeReasons([]);
      setLoading(true);
      setErrorMsg("");

      const initialMode = detectMode(
        resolvePriorityStuffingMode(
          currentFallbackAuto.originTransportMode,
          currentFallbackAuto.destinationTransportMode,
          currentPrimaryShipment?.salesContract?.originTransportMode,
          currentPrimaryShipment?.salesContract?.destinationTransportMode,
          currentFallbackAuto.transportMode,
          currentPrimaryShipment?.logistics?.transportMode,
          currentPrimaryShipment?.transportMode,
          currentPrimaryShipment?.salesContract?.transportMode,
          currentFallbackAuto.freightType,
          currentFallbackAuto.shipmentType,
          "Sea",
        )
      );
      const initialIsCad = isCadPayment(
        currentPrimaryShipment?.salesContract?.paymentTerm?.name ||
        currentFallbackAuto.paymentTerms ||
        currentFallbackAuto.incoterm ||
        ""
      );
      setShipmentMode(initialMode);
      setAttachments(buildAttachmentsForMode(initialMode, initialIsCad, []));

      try {
        const res = await shipmentsApi.getStuffingExecution(
          currentPrimaryShipment.id,
          currentIsMultiShipmentMode ? currentTargetShipmentIds : undefined,
          { signal: controller.signal },
        );

        const data = res?.data || res || {};
        const auto = data.autoPopulated || {};

        if (isMounted) {
          if (data.stuffingGroupId) {
            setStuffingGroupId(data.stuffingGroupId);
          }
          if (data.existingExportInvoiceId) {
            setExistingGroupInvoice({
              id: data.existingExportInvoiceId,
              invoiceNumber: data.existingExportInvoiceNumber || null,
            });
          }
          if (data.existingPackingListId) {
            setExistingPackingList({
              id: data.existingPackingListId,
              packingListNumber: data.existingPackingListNumber || null,
            });
          }
          const mergedAuto = {
            ...currentFallbackAuto,
            ...auto,
            ...(Array.isArray(data.selectedShipments)
              ? { selectedShipments: data.selectedShipments }
              : {}),
            ...(Array.isArray(data.perShipmentFreights)
              ? { perShipmentFreights: data.perShipmentFreights }
              : {}),
            ...(data.multiShipmentMode
              ? { multiShipmentMode: data.multiShipmentMode }
              : {}),
          };
          setAutoData(mergedAuto);

          // Populate initial freight data from auto-populated
          setFreightData({
            shippingLine: mergedAuto.shippingLine || "",
            vessel: mergedAuto.vessel || "",
            voyage: mergedAuto.voyage || "",
            containerType: mergedAuto.containerType || "",
            freightForwarder: mergedAuto.freightForwarder || "",
            etd: mergedAuto.etd || "",
            eta: mergedAuto.eta || "",
            pol: mergedAuto.pol || "",
            pod: mergedAuto.pod || "",
          });

          // If existing stuffing execution exists, load it
          const existing = data.existingStuffing;
          const savedMode = existing?.freightOverrides?.shipmentMode;
          const detectedMode = detectMode(
            resolvePriorityStuffingMode(
              mergedAuto.originTransportMode,
              mergedAuto.destinationTransportMode,
              currentPrimaryShipment?.salesContract?.originTransportMode,
              currentPrimaryShipment?.salesContract?.destinationTransportMode,
              mergedAuto.transportMode,
              currentPrimaryShipment?.logistics?.transportMode,
              currentPrimaryShipment?.transportMode,
              savedMode,
              currentPrimaryShipment?.salesContract?.transportMode,
              mergedAuto.freightType,
              mergedAuto.shipmentType,
              "Sea",
            )
          );
          setShipmentMode(detectedMode);

          const isCadActive = isCadPayment(
            currentPrimaryShipment?.salesContract?.paymentTerm?.name ||
            mergedAuto.paymentTerms ||
            mergedAuto.paymentTerm ||
            mergedAuto.incoterm ||
            ""
          );

          if (existing) {
            setStuffingStatus(existing.stuffingStatus || "Draft");
            setExecutionStatus(existing.executionStatus || "Draft");
            setStuffingInfo({
              stuffingDate: existing.stuffingDate || new Date().toISOString().split("T")[0],
              stuffingStartTime: existing.stuffingStartTime || "10:00",
              stuffingEndTime: existing.stuffingEndTime || "16:00",
              stuffingLocation: existing.stuffingLocation || mergedAuto.warehouse || "",
              supervisor: existing.supervisor || "",
              operator: existing.operator || "",
            });
            setLoadingInfo({
              loadingDate: existing.loadingDate || new Date().toISOString().split("T")[0],
              loadingStartTime: existing.loadingStartTime || "",
              loadingEndTime: existing.loadingEndTime || "",
              actualLoadingWeight: Number(existing.actualLoadingWeight) > 0
                ? formatMtWeightInput(existing.actualLoadingWeight)
                : "",
              grossWeight: formatMtWeightInput(existing.grossWeight),
              netWeight: formatMtWeightInput(existing.netWeight),
            });
            if (existing.freightOverrides) {
              setFreightData((prev) => ({ ...prev, ...existing.freightOverrides }));
            }
            if (Array.isArray(existing.containers) && existing.containers.length > 0) {
              setContainers(
                existing.containers.map((container) => ({
                  ...container,
                  dispatch: container.dispatch || "",
                })),
              );
            }
            if (Array.isArray(existing.trucks) && existing.trucks.length > 0) {
              setTrucks(
                existing.trucks.map((t) => ({
                  truckNo: t.truckNo || "",
                  driver: t.driver || "",
                  mobile:
                    detectedMode === "Wagon"
                      ? String(t.mobile || t.wagonNumber || "").trim()
                      : normalizeMobileNumber(t.mobile || t.driverPhone),
                  remark: t.remark || t.remarks || "",
                  dispatch: t.dispatch || "",
                }))
              );
            }
            const existingDowntimes = Array.isArray(existing.downtimes)
              ? existing.downtimes
              : [];
            const loadedDowntimes = existingDowntimes.map((downtime) => {
              const savedReason = downtime.reason || "";
              if (savedReason === "Other") {
                const legacyCustomReason = String(
                  downtime.customReason || "",
                ).trim();
                return {
                  ...downtime,
                  reason: legacyCustomReason || CUSTOM_DOWNTIME_REASON,
                  customReason: "",
                };
              }
              return { ...downtime, customReason: "" };
            });
            setDowntimes(loadedDowntimes);
            setCustomDowntimeReasons(
              Array.from(
                new Set(
                  loadedDowntimes
                    .map((downtime) => downtime.reason)
                    .filter(
                      (reason) =>
                        reason &&
                        reason !== CUSTOM_DOWNTIME_REASON &&
                        !DOWNTIME_REASONS.includes(reason),
                    ),
                ),
              ),
            );
            const savedAttachments = Array.isArray(existing.attachments) ? existing.attachments : [];
            setAttachments(buildAttachmentsForMode(detectedMode, isCadActive, savedAttachments));
            if (existing.remarks) {
              setRemarks(existing.remarks);
            }
          } else {
            // Defaults initialized with auto-data
            setStuffingInfo((prev) => ({
              ...prev,
              stuffingLocation: mergedAuto.warehouse || "",
            }));
            setAttachments(buildAttachmentsForMode(detectedMode, isCadActive, []));
          }
        }

        // 2. Fetch Document Master
        try {
          const docRes = await axiosClient.get("/masters/trade-documents", {
            params: { limit: 100 },
            signal: controller.signal,
          });
          const docItems = docRes.data?.data || docRes.data || [];
          if (isMounted) {
            setTradeDocsList(docItems);
          }
        } catch (docErr) {
          if (axios.isCancel(docErr) || docErr?.name === "CanceledError" || docErr?.code === "ERR_CANCELED") {
            return;
          }
          console.warn("Could not load Document Master, using presets fallback:", docErr);
        }
      } catch (err) {
        if (axios.isCancel(err) || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return;
        }
        console.error("Failed to fetch stuffing execution data:", err);
        if (isMounted) {
          setErrorMsg(
            err.response?.data?.message ||
              "Could not start the stuffing workflow for this shipment.",
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchData();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [isOpen, primaryShipmentId, targetShipmentIdsKey]);

  // Combined Document Options (Trade Document Master + Presets)
  const availableDocumentNames = useMemo(() => {
    const fromMaster = tradeDocsList.map((d) => d.name).filter(Boolean);
    const combined = Array.from(
      new Set([
        ...TRUCK_DOCUMENTS,
        ...SEA_DOCUMENTS,
        ...WAGON_DOCUMENTS,
        ...CAD_DOCUMENTS,
        ...fromMaster,
      ])
    );
    return combined;
  }, [tradeDocsList]);

  // Container Handlers
  const handleAddContainer = () => {
    if (isReadOnly) return;
    setContainers((prev) => [
      ...prev,
      {
        containerNo: "",
        containerSize: "",
        sealNo: "",
        remarks: "",
        dispatch: "",
        tareWeight: "",
        grossWeight: "",
        netWeight: "",
      },
    ]);
  };

  const handleRemoveContainer = (index) => {
    if (isReadOnly || containers.length <= 1) return;
    setContainers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleContainerChange = (index, field, value) => {
    if (isReadOnly) return;
    setContainers((prev) => {
      const updated = [...prev];
      const row = { ...updated[index], [field]: value };

      // Auto-calculate Net Weight = Gross - Tare
      if (field === "grossWeight" || field === "tareWeight") {
        const gross = parseFloat(field === "grossWeight" ? value : row.grossWeight) || 0;
        const tare = parseFloat(field === "tareWeight" ? value : row.tareWeight) || 0;
        if (gross > 0 && tare > 0) {
          row.netWeight = Math.max(0, parseFloat((gross - tare).toFixed(2)));
        }
      }

      updated[index] = row;
      return updated;
    });
  };

  // Truck Handlers
  const handleAddTruck = () => {
    if (isReadOnly) return;
    setTrucks((prev) => [
      ...prev,
      { truckNo: "", driver: "", mobile: "", remark: "", dispatch: "" },
    ]);
  };

  const handleRemoveTruck = (index) => {
    if (isReadOnly || trucks.length <= 1) return;
    setTrucks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTruckChange = (index, field, value) => {
    if (isReadOnly) return;
    setTrucks((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleAddDowntime = () => {
    if (isReadOnly) return;
    setDowntimes((prev) => [
      ...prev,
      {
        price: "",
        currency: "",
        reason: "",
        customReason: "",
        fromDate: "",
        toDate: "",
        remarks: "",
      },
    ]);
  };

  const handleDowntimeChange = (index, field, value) => {
    setDowntimes((prev) =>
      prev.map((downtime, rowIndex) =>
        rowIndex === index
          ? {
              ...downtime,
              [field]: value,
              ...(field === "reason" && value !== CUSTOM_DOWNTIME_REASON
                ? { customReason: "" }
                : {}),
            }
          : downtime,
      ),
    );
  };

  const handleAddCustomDowntimeReason = (index) => {
    const customReason = String(downtimes[index]?.customReason || "").trim();
    if (!customReason) return;

    const existingReason = [...DOWNTIME_REASONS, ...customDowntimeReasons].find(
      (reason) => reason.toLowerCase() === customReason.toLowerCase(),
    );
    const selectedReason = existingReason || customReason;
    if (!existingReason) {
      setCustomDowntimeReasons((prev) => [...prev, selectedReason]);
    }
    handleDowntimeChange(index, "reason", selectedReason);
    setErrorMsg("");
  };

  const handleRemoveDowntime = (index) => {
    if (isReadOnly) return;
    setDowntimes((prev) => prev.filter((_, rowIndex) => rowIndex !== index));
  };

  // Attachment Handlers
  const handleModeChange = (newMode) => {
    if (isReadOnly || newMode === shipmentMode) return;
    setShipmentMode(newMode);
    setAttachments((prev) => buildAttachmentsForMode(newMode, isCad, prev));
    toast.info(`Switched to ${newMode} document checklist`);
  };

  const handleAddManualAttachment = () => {
    if (isReadOnly) return;
    setAttachments((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        documentName: "",
        isPredefined: false,
        fileName: "",
        fileUrl: "",
        fileSize: 0,
        remarks: "",
        isUploading: false,
      },
    ]);
  };

  const handleDeleteFile = (index) => {
    if (isReadOnly) return;
    setAttachments((prev) => {
      const updated = [...prev];
      const target = updated[index];
      if (!target) return prev;

      if (target.isPredefined) {
        updated[index] = {
          ...target,
          fileName: "",
          fileUrl: "",
          downloadUrl: "",
          attachmentId: null,
          fileSize: 0,
          mimeType: "",
        };
        toast.info(`${target.documentName} file removed. Card reset to Pending.`);
        return updated;
      } else {
        toast.info(`${target.documentName || "Custom attachment"} removed.`);
        return updated.filter((_, i) => i !== index);
      }
    });
  };

  const resolveAttachmentUrl = (att) => {
    if (att?.downloadUrl) return att.downloadUrl;
    if (att?.attachmentId) return `/attachments/${att.attachmentId}/download`;
    if (att?.id && typeof att.id === "number") return `/attachments/${att.id}/download`;
    if (att?.fileUrl) {
      if (att.fileUrl.startsWith("/attachments/")) return att.fileUrl;
      return `/attachments/by-path/download?path=${encodeURIComponent(att.fileUrl)}`;
    }
    return "";
  };

  const handleView = async (att) => {
    const url = resolveAttachmentUrl(att);
    if (!url) {
      toast.error("File URL is not available for preview.");
      return;
    }

    const filename = att.fileName || `${att.documentName || "document"}`;
    const ext = filename.toLowerCase().split(".").pop();
    const isDirectBrowserPreview = ["pdf", "png", "jpg", "jpeg", "webp", "gif"].includes(ext);

    try {
      const response = await axiosClient.get(url, { responseType: "blob" });
      const contentType = response.headers["content-type"] || att.mimeType || (ext === "pdf" ? "application/pdf" : "application/octet-stream");
      const blobUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: contentType })
      );

      if (isDirectBrowserPreview) {
        window.open(blobUrl, "_blank");
      } else {
        const link = document.createElement("a");
        link.href = blobUrl;
        link.setAttribute("download", filename);
        document.body.appendChild(link);
        link.click();
        link.parentNode.removeChild(link);
        toast.info(`Downloaded ${filename} for viewing (${ext.toUpperCase()} format).`);
      }

      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 30000);
    } catch (err) {
      console.error("Failed to view attachment:", err);
      toast.error("Could not retrieve file from server.");
    }
  };

  const handleDownload = async (att) => {
    const url = resolveAttachmentUrl(att);
    if (!url) {
      toast.error("File URL is not available for download.");
      return;
    }

    const filename = att.fileName || `${att.documentName || "document"}.pdf`;

    try {
      const response = await axiosClient.get(url, { responseType: "blob" });
      const contentType = response.headers["content-type"] || att.mimeType || "application/octet-stream";
      const blobUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: contentType })
      );

      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);

      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 30000);
    } catch (err) {
      console.error("Failed to download attachment:", err);
      toast.error("Could not download file from server.");
    }
  };

  const handleAttachmentChange = (index, field, value) => {
    setAttachments((prev) => {
      const updated = [...prev];
      if (updated[index]) {
        updated[index] = { ...updated[index], [field]: value };
      }
      return updated;
    });
  };

  const handleFileUpload = async (index, file) => {
    if (isReadOnly || !file) return;

    setAttachments((prev) => {
      const updated = [...prev];
      if (updated[index]) {
        updated[index] = { ...updated[index], isUploading: true };
      }
      return updated;
    });

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await shipmentsApi.uploadStuffingAttachment(primaryShipment.id, formData);
      const data = res.data || res;

      setAttachments((prev) => {
        const updated = [...prev];
        if (updated[index]) {
          const docName = updated[index].documentName || file.name;
          const attachmentId = data.attachmentId || data.id;
          const downloadUrl = data.downloadUrl || (attachmentId ? `/attachments/${attachmentId}/download` : "");
          updated[index] = {
            ...updated[index],
            attachmentId: attachmentId,
            id: updated[index].id || attachmentId,
            fileName: data.originalName || file.name,
            fileUrl: downloadUrl || data.storagePath || `/api/uploads/${data.fileName}`,
            downloadUrl: downloadUrl,
            fileSize: data.fileSize || file.size,
            mimeType: data.mimeType || file.type,
            isUploading: false,
          };
          toast.success(`${docName} uploaded successfully`);
        }
        return updated;
      });
    } catch (err) {
      console.error("Failed to upload attachment:", err);
      setErrorMsg("Failed to upload file. Please try again.");
      toast.error("Failed to upload file. Please try again.");
      setAttachments((prev) => {
        const updated = [...prev];
        if (updated[index]) {
          updated[index] = { ...updated[index], isUploading: false };
        }
        return updated;
      });
    }
  };

  // Submit Handler
  const handleSave = async (action = "draft") => {
    if (isReadOnly) return;
    setErrorMsg("");
    setSuccessToast("");

    const invalidDowntimeIndex = downtimes.findIndex((downtime) => {
      const price = Number(downtime.price);
      return (
        !Number.isFinite(price) ||
        price <= 0 ||
        !String(downtime.currency || "").trim() ||
        (downtime.reason === CUSTOM_DOWNTIME_REASON &&
          !String(downtime.customReason || "").trim()) ||
        (downtime.fromDate &&
          downtime.toDate &&
          downtime.fromDate > downtime.toDate)
      );
    });
    if (invalidDowntimeIndex >= 0) {
      const downtime = downtimes[invalidDowntimeIndex];
      const price = Number(downtime.price);
      const issue =
        !Number.isFinite(price) || price <= 0
          ? "Price must be greater than 0."
          : !String(downtime.currency || "").trim()
            ? "Currency is required."
            : downtime.reason === CUSTOM_DOWNTIME_REASON &&
                !String(downtime.customReason || "").trim()
              ? "Custom reason is required."
              : "From Date cannot be later than To Date.";
      const msg = `Downtime entry ${invalidDowntimeIndex + 1}: ${issue}`;
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    // Client-side validation when Completing Stuffing
    if (action === "complete") {
      const requiredLoadingFields = [
        ["loadingDate", "Date of Loading"],
        ["actualLoadingWeight", "Actual Loading Weight (MT)"],
        ["grossWeight", "Gross Weight (MT)"],
        ["netWeight", "Net Weight (MT)"],
        ["loadingStartTime", "Loading Start Time"],
        ["loadingEndTime", "Loading End Time"],
      ];
      const missingFields = requiredLoadingFields
        .filter(([field]) => !String(loadingInfo[field] ?? "").trim())
        .map(([, label]) => label);
      if (missingFields.length > 0) {
        const msg = `Complete all required Loading & Weights fields: ${missingFields.join(", ")}.`;
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      const weight = parseFloat(loadingInfo.actualLoadingWeight) || 0;
      if (weight <= 0) {
        const msg = "Actual Loading Weight (MT) is required before completing stuffing. Please enter a valid weight in Section 2.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      const maxShipmentQty = Number(autoData.quantityMt || primaryShipment?.quantity || 0);
      if (maxShipmentQty > 0 && weight > maxShipmentQty) {
        const msg = isMultiShipmentMode
          ? `Actual Loading Weight (${weight} MT) exceeds combined selected shipment quantity (${maxShipmentQty} MT).`
          : `Actual Loading Weight (${weight} MT) exceeds shipment quantity (${maxShipmentQty} MT).`;
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      const allocatedQty = Number(autoData.allocatedWeight || autoData.allocatedQuantity || 0);
      if (allocatedQty > 0 && weight > allocatedQty) {
        const msg = `Actual Loading Weight (${weight} MT) exceeds cargo allocated quantity (${allocatedQty} MT).`;
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      const dispatchRows = showContainerDetails ? containers : trucks;
      if (
        dispatchRows.length === 0 ||
        dispatchRows.some((row) => !["Yes", "No"].includes(row.dispatch))
      ) {
        const msg =
          shipmentMode === "Wagon"
            ? "Select Dispatch (Yes or No) for every wagon before completing stuffing."
            : "Select Dispatch (Yes or No) for every container or truck before completing stuffing.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      if (shipmentMode === "Wagon") {
        const seenWagonNums = new Set();
        for (let i = 0; i < trucks.length; i++) {
          const wNum = String(trucks[i]?.mobile ?? trucks[i]?.wagonNumber ?? "").trim();
          if (!wNum) {
            const msg = `Wagon Number cannot be blank (row ${i + 1}). Enter a Wagon Number for every wagon before completing stuffing.`;
            setErrorMsg(msg);
            toast.error(msg);
            return;
          }
          const upper = wNum.toUpperCase();
          if (seenWagonNums.has(upper)) {
            const msg = `Duplicate Wagon Number "${wNum}" is not allowed within the same stuffing execution.`;
            setErrorMsg(msg);
            toast.error(msg);
            return;
          }
          seenWagonNums.add(upper);
        }
      }
    }

    setSubmitting(true);

    try {
      const payload = {
        action: action, // "draft" | "complete"
        ...(isMultiShipmentMode ? { shipmentIds: targetShipmentIds } : {}),
        stuffingStatus: action === "complete" ? "Completed" : "Draft",
        executionStatus: action === "complete" ? "Loading Completed" : "Pending",
        stuffingDate: stuffingInfo.stuffingDate,
        stuffingStartTime: stuffingInfo.stuffingStartTime,
        stuffingEndTime: stuffingInfo.stuffingEndTime,
        stuffingLocation: stuffingInfo.stuffingLocation,
        supervisor: stuffingInfo.supervisor,
        loadingDate: loadingInfo.loadingDate,
        loadingStartTime: loadingInfo.loadingStartTime,
        loadingEndTime: loadingInfo.loadingEndTime,
        operator: stuffingInfo.operator,
        actualLoadingWeight: parseFloat(loadingInfo.actualLoadingWeight) || 0,
        grossWeight: parseFloat(loadingInfo.grossWeight) || 0,
        netWeight: parseFloat(loadingInfo.netWeight) || 0,
        freightOverrides: { ...freightData, shipmentMode },
        dispatchMode: showContainerDetails ? "container" : "truck",
        containers: containers.filter(
          (c) => c.containerNo?.trim() || c.dispatch,
        ),
        downtimes: downtimes.map((downtime) => ({
          ...downtime,
          reason:
            downtime.reason === CUSTOM_DOWNTIME_REASON
              ? String(downtime.customReason || "").trim()
              : downtime.reason,
          customReason: "",
          duration: calculateDowntimeDuration(
            downtime.fromDate,
            downtime.toDate,
          ),
        })),
        trucks: trucks
          .filter(
            (t) =>
              t.truckNo?.trim() !== "" ||
              t.driver?.trim() !== "" ||
              t.mobile?.trim() !== "" ||
              t.remark?.trim() !== "" ||
              t.dispatch,
          )
          .map((t) => {
            const wagonNo = t.truckNo?.trim() || "";
            const wagonName = t.driver?.trim() || "";
            const wagonNumber = String(t.mobile ?? t.wagonNumber ?? "").trim();
            const remarkText = t.remark?.trim() || "";
            return {
              truckNo: wagonNo,
              driver: wagonName,
              mobile: wagonNumber,
              remark: remarkText,
              remarks: remarkText,
              wagonNo: wagonNo || wagonNumber,
              wagonName,
              wagonNumber,
              wagonType: t.wagonType || autoData?.wagonType || "",
              allocatedWeight: t.allocatedWeight ?? null,
              dispatch: t.dispatch || "",
            };
          }),
        attachments: attachments.filter((a) => a.documentName || a.fileName),
        remarks: remarks,
        autoPopulated: autoData,
      };

      const res = await shipmentsApi.saveStuffingExecution(primaryShipment.id, payload);
      const data = res.data || res;
      if (data?.stuffingGroupId) {
        setStuffingGroupId(data.stuffingGroupId);
      }

      const successMsg = action === "complete"
        ? isMultiShipmentMode
          ? `Stuffing Completed! ${targetShipmentIds.length} selected shipments marked as Executed.`
          : "Stuffing Completed! Shipment status set to Executed."
        : isMultiShipmentMode
          ? `Stuffing Draft saved for ${targetShipmentIds.length} selected shipments.`
          : "Stuffing Draft saved successfully.";
      setSuccessToast(successMsg);
      toast.success(successMsg);

      if (action === "complete") {
        setStuffingStatus("Completed");
        setExecutionStatus("Stuffed");
        if (typeof window !== "undefined") {
          targetShipmentIds.forEach((id) => {
            window.dispatchEvent(
              new CustomEvent("shipment-executed", { detail: { shipmentId: id } }),
            );
          });
        }
      }

      setTimeout(() => {
        if (onSaveSuccess) onSaveSuccess(data);
      }, 700);
    } catch (err) {
      console.error("Failed to save stuffing execution:", err);
      const msg = err.response?.data?.message || "Failed to save stuffing execution form.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[195] bg-slate-900/35 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Slide-over Drawer Panel (90% Horizontal Width) */}
      <div
        className={`fixed right-0 top-0 bottom-0 z-[200] bg-white shadow-2xl flex flex-col font-sans border-l border-slate-200 animate-in slide-in-from-right duration-300 transition-all ${isFullWidth ? "w-full" : "w-full sm:w-[90vw]"
          }`}
        style={{ width: isFullWidth ? "100vw" : "90vw", maxWidth: "100vw" }}
      >
        {/* DRAWER HEADER - PURE WHITE THEME */}
        <div className="px-6 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-2xs">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  {isReadOnly ? "Shipment Stuffing Execution (View Details)" : "Shipment Stuffing Execution Form"}
                </h2>
                {isMultiShipmentMode && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    <Layers className="h-3.5 w-3.5 text-indigo-600" />
                    {targetShipments.length} Shipments Selected
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  85% Auto-Populated
                </span>
                {isLockedByInvoice && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase border bg-rose-50 text-rose-700 border-rose-200">
                    Locked by Invoice {lockedInvoiceNo || ""}
                  </span>
                )}
                {isExecutionCompleted ? (
                  <CompletedBadge
                    isReadOnly={isReadOnly}
                    isOneTimeAllowed={isOneTimeAllowed}
                    canOverride={canOverride}
                  />
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase border bg-amber-50 text-amber-700 border-amber-200">
                    Draft Execution
                  </span>
                )}
              </div>
              {isMultiShipmentMode ? (
                <div className="mt-1.5 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(autoData.selectedShipments || targetShipments).map((sel) => (
                      <span
                        key={sel.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-semibold text-[11px]"
                      >
                        {sel.shipmentReference || `SHP-${sel.id}`}
                        <span className="text-slate-400 font-normal">•</span>
                        <span className="text-indigo-700">{Number(sel.quantity || 0)} MT</span>
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                    <span>Business Ref: <strong className="font-semibold text-slate-800">{autoData.businessRefNo || primaryShipment?.businessReference || "N/A"}</strong></span>
                    <span className="text-slate-300">•</span>
                    <span>Sales Contract: <strong className="font-semibold text-slate-800">{autoData.salesContractNo || "N/A"}</strong></span>
                    {autoData.purchaseContractNo && autoData.purchaseContractNo !== "—" && autoData.purchaseContractNo !== "N/A" && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span>Purchase Contract: <strong className="font-semibold text-slate-800">{autoData.purchaseContractNo}</strong></span>
                      </>
                    )}
                    <span className="text-slate-300">•</span>
                    <span>Total: <strong className="font-semibold text-indigo-700">{autoData.quantityMt || 0} MT across {(autoData.selectedShipments || targetShipments).length} shipments</strong></span>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                  <span>
                    Shipment Ref: <strong className="font-semibold text-slate-800">{autoData.shipmentRef || primaryShipment?.shipmentReference || "N/A"}</strong>
                  </span>
                  <span className="text-slate-300">•</span>
                  <span>
                    Business Ref: <strong className="font-semibold text-slate-800">{autoData.businessRefNo || primaryShipment?.businessReference || "N/A"}</strong>
                  </span>
                  <span className="text-slate-300">•</span>
                  <span>
                    Sales Contract: <strong className="font-semibold text-slate-800">{autoData.salesContractNo || "N/A"}</strong>
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFullWidth(!isFullWidth)}
              className="px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors border border-slate-200 flex items-center gap-1.5 text-xs font-semibold cursor-pointer shadow-2xs"
              title={isFullWidth ? "Switch to 90% Width Drawer" : "Switch to Full Screen (100%)"}
            >
              {isFullWidth ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">90% Width</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Full Screen</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Close Drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* TOP SUMMARY METRIC STRIP */}
        <div className="bg-slate-50/80 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs flex-shrink-0">
          <div className="flex items-center gap-6 flex-wrap">
            <div>
              <span className="text-slate-500 font-medium">Product & Grade:</span>
              <p className="font-bold text-slate-900">{autoData.product || "Soybean"} ({autoData.commodityGrade || "Grade A"})</p>
            </div>
            <div className="h-7 w-px bg-slate-200 hidden sm:block" />
            <div>
              <span className="text-slate-500 font-medium">Quantity (MT):</span>
              <p className="font-bold text-indigo-700 text-sm">{autoData.quantityMt || 0} MT ({autoData.totalBags || 0} Bags)</p>
            </div>
            <div className="h-7 w-px bg-slate-200 hidden sm:block" />
            <div>
              <span className="text-slate-500 font-medium">Allocated Cargo:</span>
              <p className="font-bold text-emerald-700">{autoData.allocatedWeight || 0} MT <span className="text-slate-400 font-normal">(Bal: {autoData.balanceWeight || 0} MT)</span></p>
            </div>
            <div className="h-7 w-px bg-slate-200 hidden sm:block" />
            <div>
              <span className="text-slate-500 font-medium">Incoterm & Route:</span>
              <p className="font-bold text-slate-800">{autoData.incoterm || autoData.shipmentType || "—"} • {autoData.originPort || "POL"} ➔ {autoData.destinationPort || "POD"}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
              Execution Entry Mode
            </span>
          </div>
        </div>

        {isMultiShipmentMode && (
          <div className="bg-indigo-50/60 border-b border-indigo-100 px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-indigo-900">Selected Shipments:</span>
              {(autoData.selectedShipments || targetShipments).map((sel) => (
                <span
                  key={sel.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-800 font-mono font-semibold text-[11px]"
                >
                  <span>{sel.shipmentReference || `SHP-${sel.id}`}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-indigo-700">{Number(sel.quantity || 0)} MT</span>
                </span>
              ))}
            </div>
            <span className="text-[11px] font-semibold text-indigo-700">
              {shipmentMode === "Wagon" || multiExecutionCategory === "rail"
                ? "Rail Freight / Wagon: Shared Rail Freight Allocation across selected shipments"
                : multiExecutionCategory === "truck"
                  ? "Truck: Independent Freight Quote per shipment"
                  : `${activeTransportMode || shipmentMode || "Combined"}: Combined Multi-Shipment Stuffing Execution`}
            </span>
          </div>
        )}

        {/* TOAST / ALERTS */}
        {errorMsg && (
          <div className="mx-6 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successToast && (
          <div className="mx-6 mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successToast}</span>
          </div>
        )}

        {/* DRAWER BODY (SINGLE UNIFIED WORKFLOW) */}
        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-5 space-y-6 bg-slate-50/40">
          {isOneTimeAllowed && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-800 font-semibold flex items-center gap-2.5 shadow-2xs">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                You have 1 correction remaining for this completed stuffing execution. Saving changes will permanently lock this record.
              </span>
            </div>
          )}

          {isReadOnly && (
            <div className="p-3.5 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold flex items-center gap-2.5 shadow-2xs">
              <Lock className="h-4 w-4 text-slate-500 shrink-0" />
              <span>
                This stuffing execution is completed and locked in View Mode. Modifying requires the <code>shipment_stuffing_execution:edit_completed</code> permission.
              </span>
            </div>
          )}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              <p className="text-sm font-medium">Fetching 80–90% pre-filled data across Shipment, Contract, Cargo & Freight...</p>
            </div>
          ) : (
            <div className="space-y-6">

              {/* 1. AUTO-POPULATED DETAILS (READ ONLY) - ACCORDION */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => setIsAutoExpanded(!isAutoExpanded)}
                  className="w-full px-4.5 py-3.5 bg-slate-50 hover:bg-slate-100/80 transition-colors flex items-center justify-between text-left cursor-pointer border-b border-slate-200"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-xs sm:text-sm">
                          1. Auto-Populated Details (Read Only)
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          85% Masters
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Shipment & Contract, Cargo Allocation, Freight & Logistics, Seller & Buyer Details
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-indigo-600 font-semibold hidden sm:inline">
                      {isAutoExpanded ? "Collapse Details" : "Expand to View Details"}
                    </span>
                    {isAutoExpanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    )}
                  </div>
                </button>

                {/* Collapsed Compact Strip */}
                {!isAutoExpanded && (
                  <div className="px-4.5 py-2.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600">
                      <span><strong>Contract:</strong> {autoData.salesContractNo || "N/A"}</span>
                      <span><strong>Buyer:</strong> {autoData.buyer || "N/A"}</span>
                      <span><strong>Product:</strong> {autoData.product || "Soybean"} ({autoData.commodityGrade || "Grade A"})</span>
                      <span><strong>Qty:</strong> {autoData.quantityMt || 0} MT</span>
                      <span><strong>Allocated:</strong> {autoData.allocatedWeight || 0} MT</span>
                      <span><strong>Route:</strong> {autoData.originPort || "POL"} ➔ {autoData.destinationPort || "POD"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAutoExpanded(true)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                    >
                      View All Masters
                    </button>
                  </div>
                )}

                {/* Expanded Full Details */}
                {isAutoExpanded && (
                  <div className="p-4 sm:p-5 space-y-4 bg-slate-50/50">

                    {/* 1.1 Shipment & Sales Contract */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                      <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-slate-100 text-indigo-700 font-bold text-xs">
                        <Package className="h-4 w-4 text-indigo-600" />
                        <span>Shipment & Sales Contract Master</span>
                      </div>
                      {/* Shipment References — multi mode shows mini-table; single mode shows one field */}
                      {isMultiShipmentMode ? (
                        <div className="mb-4">
                          <div className="flex items-center gap-1.5 mb-2">
                            <span className="text-slate-400 font-medium text-xs">Selected Shipments</span>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {(autoData.selectedShipments || targetShipments).length} Shipments
                            </span>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full text-[11px]">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                  <th className="text-left px-2.5 py-1.5 font-bold text-slate-600">Shipment Ref</th>
                                  <th className="text-left px-2.5 py-1.5 font-bold text-slate-600">Business Ref</th>
                                  <th className="text-center px-2.5 py-1.5 font-bold text-slate-600">Containers</th>
                                  <th className="text-right px-2.5 py-1.5 font-bold text-slate-600">Contracted Qty</th>
                                  <th className="text-right px-2.5 py-1.5 font-bold text-slate-600">Allocated</th>
                                  <th className="text-left px-2.5 py-1.5 font-bold text-slate-600">Shipment Date</th>
                                  <th className="text-left px-2.5 py-1.5 font-bold text-slate-600">Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(autoData.selectedShipments || targetShipments).map((sel, idx) => (
                                  <tr
                                    key={sel.id}
                                    className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/60"}
                                  >
                                    <td className="px-2.5 py-1.5 font-mono font-bold text-indigo-800">{sel.shipmentReference || `SHP-${sel.id}`}</td>
                                    <td className="px-2.5 py-1.5 font-mono text-slate-700">{sel.businessReference || "—"}</td>
                                    <td className="px-2.5 py-1.5 text-center font-semibold text-slate-700">{sel.noOfContainers || "—"}</td>
                                    <td className="px-2.5 py-1.5 text-right font-semibold text-slate-900">{Number(sel.quantity || 0)} MT</td>
                                    <td className="px-2.5 py-1.5 text-right font-semibold text-emerald-700">{Number(sel.allocatedWeight || 0)} MT</td>
                                    <td className="px-2.5 py-1.5 text-slate-700">{sel.shipmentDate || "—"}</td>
                                    <td className="px-2.5 py-1.5">
                                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                        sel.status === "Executed" ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : sel.status === "Pending" ? "bg-amber-50 text-amber-700 border-amber-200"
                                        : "bg-slate-50 text-slate-600 border-slate-200"
                                      }`}>
                                        {sel.executionStatus || sel.status || "Pending"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                                <tr className="bg-indigo-50/60 border-t border-indigo-200 font-bold text-[11px]">
                                  <td className="px-2.5 py-1.5 text-indigo-800">Total ({(autoData.selectedShipments || targetShipments).length} Shipments)</td>
                                  <td className="px-2.5 py-1.5" />
                                  <td className="px-2.5 py-1.5 text-center text-indigo-700">
                                    {(autoData.selectedShipments || targetShipments).reduce((sum, sel) => sum + Number(sel.noOfContainers || 0), 0) || "—"}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right text-indigo-700">{autoData.quantityMt || 0} MT</td>
                                  <td className="px-2.5 py-1.5 text-right text-emerald-700">{autoData.allocatedWeight || 0} MT</td>
                                  <td colSpan={2} />
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-y-3 gap-x-4 text-xs">
                        {!isMultiShipmentMode && (
                          <div>
                            <span className="text-slate-400 font-medium">Shipment Ref</span>
                            <p className="font-semibold text-slate-900">{autoData.shipmentRef || "—"}</p>
                          </div>
                        )}
                        <div>
                          <span className="text-slate-400 font-medium">Business Ref No.</span>
                          <p className="font-semibold text-slate-900">{autoData.businessRefNo || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Sales Contract No.</span>
                          <p className="font-semibold text-slate-900">{autoData.salesContractNo || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Purchase Contract No.</span>
                          <p className="font-semibold text-slate-900">{autoData.purchaseContractNo || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Enquiry Ref</span>
                          <p className="font-semibold text-slate-900">{autoData.enquiryRef || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Buyer</span>
                          <p className="font-semibold text-slate-900">{autoData.buyer || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Seller</span>
                          <p className="font-semibold text-slate-900">{autoData.seller || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Product</span>
                          <p className="font-semibold text-slate-900">{autoData.product || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Commodity Grade</span>
                          <p className="font-semibold text-slate-900">{autoData.commodityGrade || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Quantity (MT)</span>
                          <p className="font-bold text-indigo-700">{autoData.quantityMt || 0} MT</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Bag Type</span>
                          <p className="font-semibold text-slate-900">{autoData.bagType || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Packing Type</span>
                          <p className="font-semibold text-slate-900">{autoData.packingType || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Bag Size & Total Bags</span>
                          <p className="font-semibold text-slate-900">{autoData.bagSize || "50 Kg"} • {autoData.totalBags || 0} Bags</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Incoterm</span>
                          <p className="font-semibold text-slate-900">{autoData.incoterm || autoData.shipmentType || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Payment Terms</span>
                          <p className="font-semibold text-slate-900">{autoData.paymentTerms || shipment?.salesContract?.paymentTerm?.name || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Shipment Date</span>
                          <p className="font-semibold text-slate-900">{autoData.shipmentDate || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Freight & Shipment Mode</span>
                          <p className="font-semibold text-slate-900">{activeTransportMode || shipmentMode} • {autoData.shipmentType || "Export"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Route</span>
                          <p className="font-semibold text-slate-900">{autoData.route || "—"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Origin Country & Port</span>
                          <p className="font-semibold text-slate-900">{autoData.originCountry || "—"} ({autoData.originPort || "—"})</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Destination Country & Port</span>
                          <p className="font-semibold text-slate-900">{autoData.destinationCountry || "—"} ({autoData.destinationPort || "—"})</p>
                        </div>
                      </div>
                    </div>

                    {/* 1.2 Cargo Allocation */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                      <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-slate-100 text-emerald-700 font-bold text-xs">
                        <Layers className="h-4 w-4 text-emerald-600" />
                        <span>Cargo Allocation Master</span>
                      </div>

                      {/* Per-shipment allocation breakdown — multi mode only */}
                      {isMultiShipmentMode && (autoData.selectedShipments || targetShipments).length > 0 && (
                        <div className="mb-4">
                          <p className="text-[11px] font-bold text-slate-600 mb-1.5">Per-Shipment Cargo Allocation</p>
                          <div className="space-y-1">
                            {(autoData.selectedShipments || targetShipments).map((sel) => {
                              const contracted = Number(sel.quantity || 0);
                              const allocated = Number(sel.allocatedWeight || 0);
                              const pct = contracted > 0 ? Math.min(100, Math.round((allocated / contracted) * 100)) : 0;
                              return (
                                <div key={sel.id} className="flex items-center gap-2 text-[11px]">
                                  <span className="font-mono font-bold text-indigo-800 w-44 shrink-0 truncate">
                                    {sel.shipmentReference || `SHP-${sel.id}`}
                                  </span>
                                  <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                    <div
                                      className="bg-emerald-500 h-1.5 rounded-full transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="font-semibold text-emerald-700 w-16 text-right shrink-0">{allocated} MT</span>
                                  <span className="text-slate-400 w-20 text-right shrink-0">/ {contracted} MT</span>
                                </div>
                              );
                            })}
                            <div className="flex items-center gap-2 text-[11px] pt-1.5 mt-1 border-t border-slate-200">
                              <span className="font-bold text-indigo-800 w-44 shrink-0">Total</span>
                              <div className="flex-1" />
                              <span className="font-bold text-emerald-700 w-16 text-right shrink-0">{autoData.allocatedWeight || 0} MT</span>
                              <span className="font-bold text-indigo-700 w-20 text-right shrink-0">/ {autoData.quantityMt || 0} MT</span>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 font-medium">Allocated Cargo Lots</span>
                          <p className="font-semibold text-slate-900">
                            {autoData.allocatedCargoLots ||
                              (isMultiShipmentMode
                                ? targetShipmentIds.map((id) => "LOT-" + id).join(", ")
                                : "LOT-" + (primaryShipment?.id || ""))}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Warehouse</span>
                          <p className="font-semibold text-slate-900">{autoData.warehouse || "Main Warehouse"}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Available Weight</span>
                          <p className="font-bold text-slate-900">{autoData.availableWeight || 0} MT</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Allocated Weight</span>
                          <p className="font-bold text-emerald-700">{autoData.allocatedWeight || 0} MT</p>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Balance Weight</span>
                          <p className="font-bold text-slate-700">{autoData.balanceWeight || 0} MT</p>
                        </div>
                      </div>
                    </div>

                    {/* 1.3 Freight & Logistics */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs">
                          <Ship className="h-4 w-4 text-indigo-600" />
                          <span>Freight & Logistics Master (Editable if not available)</span>
                        </div>
                      </div>
                      {isMultiShipmentMode &&
                        Array.isArray(autoData.perShipmentFreights) &&
                        autoData.perShipmentFreights.length > 0 && (
                          <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                            <p className="text-[11px] font-bold text-slate-700 mb-1.5">
                              {multiExecutionCategory === "truck"
                                ? "Independent Freight Quotes per Truck Shipment"
                                : "Freight Quotes & Allocation Across Selected Shipments"}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {autoData.perShipmentFreights.map((pf) => (
                                <div
                                  key={pf.shipmentId}
                                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                                >
                                  <div className="font-mono font-bold text-slate-800">
                                    {pf.shipmentReference}
                                  </div>
                                  <div className="text-slate-500 truncate">
                                    {pf.freightForwarder || "Freight Quote"}{" "}
                                    {pf.quoteNumber ? `(${pf.quoteNumber})` : ""}
                                  </div>
                                  <div className="font-semibold text-emerald-700">
                                    {pf.freightAmount != null
                                      ? `${pf.freightAmount} ${pf.currency || ""}`
                                      : `Status: ${pf.freightAllocationStatus}`}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">Shipping Line</label>
                          <input
                            type="text"
                            placeholder="e.g. Maersk / MSC"
                            value={freightData.shippingLine}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, shippingLine: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">Vessel</label>
                          <input
                            type="text"
                            placeholder="e.g. Ever Given"
                            value={freightData.vessel}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, vessel: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">Voyage</label>
                          <input
                            type="text"
                            placeholder="e.g. 2401E"
                            value={freightData.voyage}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, voyage: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">Container Type</label>
                          <input
                            type="text"
                            placeholder="e.g. 20' Standard Container"
                            value={freightData.containerType}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, containerType: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">Freight Forwarder</label>
                          <input
                            type="text"
                            placeholder="e.g. Ocean Blue Forwarders"
                            value={freightData.freightForwarder}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, freightForwarder: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">ETD</label>
                          <input
                            type="date"
                            value={freightData.etd}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, etd: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">ETA</label>
                          <input
                            type="date"
                            value={freightData.eta}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, eta: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">POL (Port of Loading)</label>
                          <input
                            type="text"
                            placeholder="e.g. Nhava Sheva"
                            value={freightData.pol}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, pol: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 font-semibold mb-1">POD (Port of Discharge)</label>
                          <input
                            type="text"
                            placeholder="e.g. Jebel Ali"
                            value={freightData.pod}
                            onChange={(e) => setFreightData((prev) => ({ ...prev, pod: e.target.value }))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 1.4 & 1.5 Seller & Buyer Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Seller Details */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                        <div className="flex items-center gap-2 pb-2 mb-2.5 border-b border-slate-100 text-indigo-700 font-bold text-xs uppercase tracking-wider">
                          <Building2 className="h-4 w-4 text-indigo-600" />
                          <span>Seller Details</span>
                        </div>
                        <div className="space-y-1.5 text-xs">
                          <div>
                            <span className="text-slate-400 font-medium">Company Name</span>
                            <p className="font-semibold text-slate-900">{autoData.sellerCompany || "—"}</p>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Address</span>
                            <p className="font-medium text-slate-800">{autoData.sellerAddress || "—"}</p>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-slate-400 font-medium">GST / Tax ID</span>
                              <p className="font-semibold text-slate-900">{autoData.gst || "—"}</p>
                            </div>
                            <div>
                              <span className="text-slate-400 font-medium">IEC</span>
                              <p className="font-semibold text-slate-900">{autoData.iec || "—"}</p>
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Contact</span>
                            <p className="font-medium text-slate-800">{autoData.contactDetails || "—"}</p>
                          </div>
                        </div>
                      </div>

                      {/* Buyer Details */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
                        <div className="flex items-center gap-2 pb-2 mb-2.5 border-b border-slate-100 text-indigo-700 font-bold text-xs uppercase tracking-wider">
                          <User className="h-4 w-4 text-indigo-600" />
                          <span>Buyer Details</span>
                        </div>
                        <div className="space-y-1.5 text-xs">
                          <div>
                            <span className="text-slate-400 font-medium">Buyer Name</span>
                            <p className="font-semibold text-slate-900">{autoData.buyerName || "—"}</p>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Address</span>
                            <p className="font-medium text-slate-800">{autoData.buyerAddress || "—"}</p>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Country</span>
                            <p className="font-semibold text-slate-900">{autoData.buyerCountry || "—"}</p>
                          </div>
                          <div>
                            <span className="text-slate-400 font-medium">Contact Person</span>
                            <p className="font-medium text-slate-800">{autoData.buyerContactPerson || "—"}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>
                )}
              </div>

              {/* 2. LOADING & WEIGHTS */}
              <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
                    <Scale className="h-4 w-4 text-indigo-600" />
                    <span>2. Loading & Weights</span>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-semibold">
                    Weighbridge Slip Sync
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Date of Loading <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      disabled={isReadOnly}
                      value={loadingInfo.loadingDate}
                      onChange={(e) => setLoadingInfo((prev) => ({ ...prev, loadingDate: e.target.value }))}
                      aria-required="true"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium hover:cursor-pointer disabled:opacity-75 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Actual Loading Weight (MT) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={isReadOnly}
                      placeholder="000.000"
                      value={hideLeadingZeros(loadingInfo.actualLoadingWeight)}
                      onChange={(e) => handleMtWeightChange("actualLoadingWeight", e)}
                      onFocus={moveMtWeightCursorToEnd}
                      onClick={moveMtWeightCursorToEnd}
                      aria-required="true"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-bold text-indigo-700 disabled:opacity-75 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Gross Weight (MT) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={isReadOnly}
                      placeholder="000.000"
                      value={hideLeadingZeros(loadingInfo.grossWeight)}
                      onChange={(e) => handleMtWeightChange("grossWeight", e)}
                      onFocus={moveMtWeightCursorToEnd}
                      onClick={moveMtWeightCursorToEnd}
                      aria-required="true"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium disabled:opacity-75 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Net Weight (MT) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={isReadOnly}
                      placeholder="000.000"
                      value={hideLeadingZeros(loadingInfo.netWeight)}
                      onChange={(e) => handleMtWeightChange("netWeight", e)}
                      onFocus={moveMtWeightCursorToEnd}
                      onClick={moveMtWeightCursorToEnd}
                      aria-required="true"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-semibold text-emerald-700 disabled:opacity-75 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <SimpleTimePicker
                    label="Loading Start Time"
                    required
                    disabled={isReadOnly}
                    value={loadingInfo.loadingStartTime}
                    onChange={(val) => setLoadingInfo((prev) => ({ ...prev, loadingStartTime: val }))}
                  />
                  <SimpleTimePicker
                    label="Loading End Time"
                    required
                    disabled={isReadOnly}
                    value={loadingInfo.loadingEndTime}
                    onChange={(val) => setLoadingInfo((prev) => ({ ...prev, loadingEndTime: val }))}
                  />
                </div>
              </div>

              {showContainerDetails && (
                <>
                  {/* 3. CONTAINER DETAILS (DYNAMIC) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-slate-100 gap-2">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-indigo-600" />
                    <span className="font-bold text-sm text-indigo-700">3. Container Details (Dynamic)</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {containers.length} {containers.length === 1 ? "Container" : "Containers"}
                    </span>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleAddContainer}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Container</span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Container No.</th>
                        <th className="py-2.5 px-3">Size</th>
                        <th className="py-2.5 px-3">Seal No.</th>
                        <th className="py-2.5 px-3">Remarks</th>
                        <th className="py-2.5 px-3">
                          Dispatch <span className="text-red-500">*</span>
                        </th>
                        <th className="py-2.5 px-3">Tare Wt (MT)</th>
                        <th className="py-2.5 px-3">Gross Wt (MT)</th>
                        <th className="py-2.5 px-3">Net Wt (MT)</th>
                        {!isReadOnly && <th className="py-2.5 px-3 text-center">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {containers.map((c, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              disabled={isReadOnly}
                              placeholder="e.g. MSKU1234567"
                              value={c.containerNo}
                              onChange={(e) => handleContainerChange(idx, "containerNo", e.target.value.toUpperCase())}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-xs focus:border-indigo-500 outline-hidden font-medium disabled:bg-slate-50 disabled:opacity-75"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <select disabled={isReadOnly} value={c.containerSize || ""} onChange={(e) => handleContainerChange(idx, "containerSize", e.target.value)} className="min-w-20 rounded border border-slate-200 px-2 py-1.5 disabled:bg-slate-50 disabled:opacity-75">
                              <option value="">Select</option><option value="20 FT">20 FT</option><option value="40 FT">40 FT</option><option value="40 HC">40 HC</option>
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              disabled={isReadOnly}
                              placeholder="e.g. SL987654"
                              value={c.sealNo}
                              onChange={(e) => handleContainerChange(idx, "sealNo", e.target.value.toUpperCase())}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-xs focus:border-indigo-500 outline-hidden font-medium disabled:bg-slate-50 disabled:opacity-75"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input type="text" disabled={isReadOnly} value={c.remarks || ""} onChange={(e) => handleContainerChange(idx, "remarks", e.target.value)} placeholder="Remarks" className="min-w-28 rounded border border-slate-200 px-2 py-1.5 disabled:bg-slate-50 disabled:opacity-75" />
                          </td>
                          <td className="py-2 px-3">
                            <select
                              disabled={isReadOnly}
                              value={c.dispatch || ""}
                              onChange={(e) =>
                                handleContainerChange(idx, "dispatch", e.target.value)
                              }
                              className="min-w-20 rounded border border-slate-200 px-2 py-1.5 disabled:bg-slate-50 disabled:opacity-75"
                            >
                              <option value="">Select</option>
                              <option value="Yes">Yes</option>
                              <option value="No">No</option>
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.01"
                              disabled={isReadOnly}
                              placeholder="e.g. 2.30"
                              value={c.tareWeight}
                              onChange={(e) => handleContainerChange(idx, "tareWeight", e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.01"
                              disabled={isReadOnly}
                              placeholder="e.g. 28.80"
                              value={c.grossWeight}
                              onChange={(e) => handleContainerChange(idx, "grossWeight", e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:border-indigo-500 outline-hidden font-medium disabled:bg-slate-50 disabled:opacity-75"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.01"
                              disabled={isReadOnly}
                              placeholder="Auto: Gross - Tare"
                              value={c.netWeight}
                              onChange={(e) => handleContainerChange(idx, "netWeight", e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-emerald-50/50 border border-emerald-200 rounded-md text-xs text-emerald-800 font-bold focus:border-indigo-500 outline-hidden disabled:opacity-75"
                            />
                          </td>
                          {!isReadOnly && (
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveContainer(idx)}
                                disabled={containers.length === 1}
                                className={`p-1.5 rounded-md transition-colors ${containers.length === 1
                                  ? "text-slate-300 cursor-not-allowed"
                                  : "text-red-500 hover:bg-red-50 cursor-pointer"
                                  }`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                  </div>
                </>
              )}

              {!showContainerDetails && (
                <>
                  {(() => {
                    const isWagonMode = shipmentMode === "Wagon";
                    return (
                      <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-slate-100 gap-2">
                          <div className="flex items-center gap-2">
                            <Truck className="h-4 w-4 text-indigo-600" />
                            <span className="font-bold text-sm text-indigo-700">
                              4. Truck Details (Dynamic)
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {trucks.length} {trucks.length === 1 ? "Truck" : "Trucks"}
                            </span>
                          </div>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={handleAddTruck}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Truck</span>
                            </button>
                          )}
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead>
                              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <th className="py-2.5 px-3">#</th>
                                <th className="py-2.5 px-3">Truck No.</th>
                                <th className="py-2.5 px-3">{isWagonMode ? "Truck Name" : "Driver Name"}</th>
                                <th className="py-2.5 px-3">
                                  {isWagonMode ? (
                                    <>
                                      Wagon Number <span className="text-red-500">*</span>
                                    </>
                                  ) : (
                                    "Mobile No."
                                  )}
                                </th>
                                <th className="py-2.5 px-3">Remark</th>
                                <th className="py-2.5 px-3">
                                  Dispatch <span className="text-red-500">*</span>
                                </th>
                                {!isReadOnly && <th className="py-2.5 px-3 text-center">Action</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {trucks.map((t, idx) => (
                                <tr key={idx} className="hover:bg-slate-50/50">
                                  <td className="py-2 px-3 text-slate-400 font-bold">{idx + 1}</td>
                                  <td className="py-2 px-3">
                                    <input
                                      type="text"
                                      disabled={isReadOnly}
                                      placeholder={isWagonMode ? "e.g. WGN-01" : "e.g. MH-04-AB-1234"}
                                      value={t.truckNo}
                                      onChange={(e) => handleTruckChange(idx, "truckNo", e.target.value.toUpperCase())}
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-xs focus:border-indigo-500 outline-hidden font-medium disabled:bg-slate-50 disabled:opacity-75"
                                    />
                                  </td>
                                  <td className="py-2 px-3">
                                    <input
                                      type="text"
                                      disabled={isReadOnly}
                                      placeholder={isWagonMode ? "e.g. Covered Wagon" : "e.g. Ramesh Kumar"}
                                      value={t.driver}
                                      onChange={(e) => handleTruckChange(idx, "driver", e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                                    />
                                  </td>
                                  <td className="py-2 px-3">
                                    {isWagonMode ? (
                                      <input
                                        type="text"
                                        disabled={isReadOnly}
                                        placeholder="e.g. BOXN-12345"
                                        value={t.mobile || ""}
                                        onChange={(e) => handleTruckChange(idx, "mobile", e.target.value.toUpperCase())}
                                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                                      />
                                    ) : (
                                      <div className="flex items-center w-full bg-white border border-slate-200 rounded-md focus-within:border-indigo-500">
                                        <span className="pl-2.5 text-xs text-slate-500">+</span>
                                        <input
                                          type="tel"
                                          disabled={isReadOnly}
                                          placeholder="91 9876543210"
                                          value={String(t.mobile || "").replace(/^\+/, "")}
                                          onChange={(e) =>
                                            handleTruckChange(
                                              idx,
                                              "mobile",
                                              normalizeMobileNumber(e.target.value.replace(/^\+/, "")),
                                            )
                                          }
                                          className="w-full min-w-0 px-1.5 py-1.5 bg-transparent text-xs outline-hidden disabled:opacity-75"
                                        />
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3">
                                    <input
                                      type="text"
                                      disabled={isReadOnly}
                                      placeholder="Remark"
                                      value={t.remark || ""}
                                      onChange={(e) => handleTruckChange(idx, "remark", e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                                    />
                                  </td>
                                  <td className="py-2 px-3">
                                    <select
                                      disabled={isReadOnly}
                                      value={t.dispatch || ""}
                                      onChange={(e) =>
                                        handleTruckChange(idx, "dispatch", e.target.value)
                                      }
                                      className="min-w-20 rounded border border-slate-200 px-2 py-1.5 disabled:bg-slate-50 disabled:opacity-75"
                                    >
                                      <option value="">Select</option>
                                      <option value="Yes">Yes</option>
                                      <option value="No">No</option>
                                    </select>
                                  </td>
                                  {!isReadOnly && (
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveTruck(idx)}
                                        disabled={trucks.length === 1}
                                        className={`p-1.5 rounded-md transition-colors ${trucks.length === 1
                                          ? "text-slate-300 cursor-not-allowed"
                                          : "text-red-500 hover:bg-red-50 cursor-pointer"
                                          }`}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}

              {/* 5. SHIPMENT DOWNTIME */}
              <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-slate-100 gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-indigo-600" />
                    <span className="font-bold text-sm text-indigo-700">
                      5. Shipment Downtime
                    </span>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleAddDowntime}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Downtime</span>
                    </button>
                  )}
                </div>

                {downtimes.length === 0 ? (
                  <p className="py-2 text-xs text-slate-400">
                    No downtime entries added.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {currenciesError && (
                      <p className="text-xs text-red-600">
                        Currency master could not be loaded.
                      </p>
                    )}
                    {downtimes.map((downtime, index) => (
                      <div
                        key={index}
                        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-8 gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                      >
                        <div>
                          <label
                            htmlFor={`downtime-price-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Price *
                          </label>
                          <input
                            id={`downtime-price-${index}`}
                            type="number"
                            min="0.01"
                            step="any"
                            required
                            disabled={isReadOnly}
                            value={downtime.price ?? ""}
                            onChange={(event) =>
                              handleDowntimeChange(index, "price", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-currency-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Currency *
                          </label>
                          <select
                            id={`downtime-currency-${index}`}
                            value={downtime.currency || ""}
                            required
                            disabled={isReadOnly || currenciesLoading || currenciesError}
                            onChange={(event) =>
                              handleDowntimeChange(index, "currency", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-75"
                          >
                            <option value="">
                              {currenciesLoading ? "Loading currencies..." : "Select currency"}
                            </option>
                            {currencies.map((currency) => (
                              <option key={currency.code} value={currency.code}>
                                {currency.code} - {currency.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-reason-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Reason
                          </label>
                          <select
                            id={`downtime-reason-${index}`}
                            value={downtime.reason || ""}
                            disabled={isReadOnly}
                            onChange={(event) =>
                              handleDowntimeChange(index, "reason", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                          >
                            <option value="">Select reason</option>
                            {[...DOWNTIME_REASONS, ...customDowntimeReasons].map((reason) => (
                              <option key={reason} value={reason}>
                                {reason}
                              </option>
                            ))}
                            {!isReadOnly && (
                              <option value={CUSTOM_DOWNTIME_REASON}>
                                + Add Custom...
                              </option>
                            )}
                          </select>
                          {!isReadOnly && downtime.reason === CUSTOM_DOWNTIME_REASON && (
                            <div className="mt-2 flex gap-1.5">
                              <input
                                type="text"
                                required
                                value={downtime.customReason || ""}
                                onChange={(event) =>
                                  handleDowntimeChange(
                                    index,
                                    "customReason",
                                    event.target.value,
                                  )
                                }
                                onBlur={() =>
                                  handleAddCustomDowntimeReason(index)
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    handleAddCustomDowntimeReason(index);
                                  }
                                }}
                                placeholder="Enter custom reason"
                                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden"
                              />
                              <button
                                type="button"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() =>
                                  handleAddCustomDowntimeReason(index)
                                }
                                aria-label={`Add custom reason for downtime entry ${index + 1}`}
                                className="rounded-md border border-indigo-200 bg-indigo-50 px-2 text-indigo-700 hover:bg-indigo-100"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-from-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            From Date
                          </label>
                          <input
                            id={`downtime-from-${index}`}
                            type="date"
                            disabled={isReadOnly}
                            max={downtime.toDate || undefined}
                            value={downtime.fromDate || ""}
                            onChange={(event) =>
                              handleDowntimeChange(index, "fromDate", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-to-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            To Date
                          </label>
                          <input
                            id={`downtime-to-${index}`}
                            type="date"
                            disabled={isReadOnly}
                            min={downtime.fromDate || undefined}
                            value={downtime.toDate || ""}
                            onChange={(event) =>
                              handleDowntimeChange(index, "toDate", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-duration-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Duration
                          </label>
                          <input
                            id={`downtime-duration-${index}`}
                            type="text"
                            readOnly
                            value={calculateDowntimeDuration(
                              downtime.fromDate,
                              downtime.toDate,
                            )}
                            className="w-full rounded-md border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs text-slate-600 outline-hidden"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`downtime-remarks-${index}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Remarks (Optional)
                          </label>
                          <input
                            id={`downtime-remarks-${index}`}
                            type="text"
                            disabled={isReadOnly}
                            value={downtime.remarks || ""}
                            onChange={(event) =>
                              handleDowntimeChange(index, "remarks", event.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-indigo-500 outline-hidden disabled:bg-slate-50 disabled:opacity-75"
                          />
                        </div>
                        {!isReadOnly && (
                          <div className="flex flex-col justify-end">
                            <span className="mb-1 text-xs font-medium text-slate-600">
                              Action
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveDowntime(index)}
                              aria-label={`Remove downtime entry ${index + 1}`}
                              className="rounded-md p-2 text-red-500 transition-colors hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. EXECUTION REMARKS */}
              <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                <div className="flex items-center gap-2 pb-2.5 mb-2.5 border-b border-slate-100 text-indigo-700 font-bold text-sm">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  <span>6. Execution Remarks</span>
                </div>
                <textarea
                  rows={4}
                  disabled={isReadOnly}
                  placeholder="Enter overall stuffing / loading remarks, inspection notes, seal verification comments..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-indigo-500 outline-hidden font-medium disabled:opacity-75 disabled:bg-slate-100"
                />
              </div>

              {/* 6. DYNAMIC ATTACHMENTS */}
              <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-xs">
                {/* Section Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between pb-3.5 mb-4 border-b border-slate-100 gap-3">
                  {/* Left: Title & Live Count Badge */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <span className="font-bold text-sm text-indigo-950">Dynamic Attachments</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border transition-colors ${
                        uploadedCount === totalCount && totalCount > 0
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-indigo-50 text-indigo-700 border-indigo-200"
                      }`}
                    >
                      {uploadedCount} / {totalCount} Uploaded
                    </span>
                    {isCad && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                        title="CAD (Cash Against Documents) payment term active from Sales Contract"
                      >
                        CAD Terms Active (+3 Docs)
                      </span>
                    )}
                  </div>

                  {/* Right: Shipment Mode Switcher & Add Attachment button */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Mode Switcher */}
                    <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs shadow-2xs">
                      {[
                        { mode: "Truck", label: "Truck", icon: Truck },
                        { mode: "Sea", label: "Sea", icon: Ship },
                        { mode: "Wagon", label: "Wagon", icon: TrainTrack },
                      ].map(({ mode, label, icon: Icon }) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => handleModeChange(mode)}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-semibold text-xs transition-all cursor-pointer disabled:cursor-not-allowed ${
                            shipmentMode === mode
                              ? "bg-white text-indigo-700 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>

                    {/* Add Attachment Button */}
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={handleAddManualAttachment}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Attachment</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Document Cards Grid (Compact ERP Tiles: 6 per row on wide screens, 5 on desktop, 4 on tablet) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                  {attachments.map((att, idx) => (
                    <DocumentCard
                      key={att.id || idx}
                      att={att}
                      index={idx}
                      availableDocs={availableDocumentNames}
                      onUpload={handleFileUpload}
                      onDelete={handleDeleteFile}
                      onView={handleView}
                      onDownload={handleDownload}
                      onChangeField={handleAttachmentChange}
                      isReadOnly={isReadOnly}
                    />
                  ))}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* DRAWER FOOTER ACTION BAR - PURE WHITE THEME */}
        <div className="px-6 lg:px-8 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>
              Industry Standard Flow: Single tab continuous execution with collapsible auto-populated details.
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {isReadOnly ? "Close" : "Cancel"}
            </button>

            {/* GENERATE / VIEW INVOICE */}
            <button
              type="button"
              onClick={() => {
                onClose();
                if (isMultiShipmentMode) {
                  if (existingGroupInvoice?.id) {
                    router.push(
                      `/documents/export-invoices/${existingGroupInvoice.id}`,
                    );
                  } else if (stuffingGroupId) {
                    router.push(
                      `/documents/export-invoices/new?stuffingGroupId=${stuffingGroupId}`,
                    );
                  } else {
                    router.push(
                      `/documents/export-invoices/new?shipmentIds=${targetShipmentIds.join(",")}`,
                    );
                  }
                } else {
                  router.push(
                    `/documents/export-invoices/new?shipmentId=${shipment.id}`,
                  );
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title={
                isMultiShipmentMode && existingGroupInvoice?.id
                  ? `Open Combined Export Invoice (${existingGroupInvoice.invoiceNumber || "#" + existingGroupInvoice.id})`
                  : "Generate Commercial Export Invoice from this execution"
              }
            >
              <Receipt className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {isMultiShipmentMode && existingGroupInvoice?.id
                  ? "View Combined Invoice"
                  : "Generate Invoice"}
              </span>
            </button>

            {/* GENERATE / VIEW PACKING LIST */}
            {canGenerateOrViewPackingList && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (existingPackingList?.id) {
                    router.push(
                      `/documents/packing-lists/${existingPackingList.id}`,
                    );
                  } else if (isMultiShipmentMode) {
                    if (stuffingGroupId) {
                      router.push(
                        `/documents/packing-lists/new?stuffingGroupId=${stuffingGroupId}`,
                      );
                    } else {
                      router.push(
                        `/documents/packing-lists/new?shipmentIds=${targetShipmentIds.join(",")}`,
                      );
                    }
                  } else {
                    router.push(
                      `/documents/packing-lists/new?shipmentId=${shipment.id}`,
                    );
                  }
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-50 border border-indigo-300 text-indigo-800 hover:bg-indigo-100 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                title={
                  existingPackingList?.id
                    ? `Open Packing List (${existingPackingList.packingListNumber || "#" + existingPackingList.id})`
                    : "Generate Packing List from this execution"
                }
              >
                <ClipboardList className="h-3.5 w-3.5 text-indigo-600" />
                <span>
                  {existingPackingList?.id
                    ? isMultiShipmentMode
                      ? "View Combined Packing List"
                      : "View Packing List"
                    : "Generate Packing List"}
                </span>
              </button>
            )}

            {/* SAVE AS DRAFT */}
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => handleSave("draft")}
                disabled={submitting}
                className="px-4.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>{isOneTimeAllowed ? "Save Correction (Draft)" : "Save Draft"}</span>
              </button>
            )}

            {/* COMPLETE STUFFING */}
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => handleSave("complete")}
                disabled={submitting}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-sm hover:shadow-indigo-500/20 flex items-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Rocket className="h-4 w-4" />
                )}
                <span>{isOneTimeAllowed ? "Save Final Correction" : "Complete Stuffing"}</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </>
  );
}
