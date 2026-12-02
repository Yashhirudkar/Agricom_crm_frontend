"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import {
  Plus,
  Upload,
  FileText,
  Download,
  ShieldCheck,
  Award,
  CheckCircle2,
  Calendar,
  Layers,
  Eye,
  Edit2,
  X,
} from "lucide-react";
import axiosClient from "@/lib/axios";
import { toast } from "@/lib/toast";
import DnbReportImportBox from "./dnb-import/DnbReportImportBox";
import DnbExtractedFieldsGrid from "./dnb-import/DnbExtractedFieldsGrid";
import DnbReportReadOnlyCard from "./dnb-import/DnbReportReadOnlyCard";
import {
  RISK_FACTOR_STYLES,
  FAILURE_SCORE_MAPPINGS,
  getFailureScoreMapping,
  buildDnbReportFormData,
  createEmptyExtractedReport,
  updateExtractedReportField,
} from "./dnb-import/dnbImportApi";
import { useDnbAnnualSalesAutoFill } from "./dnb-import/useDnbAnnualSalesAutoFill";

export { FAILURE_SCORE_MAPPINGS, getFailureScoreMapping };

function syncFormValuesIntoExtractedReport(baseReport, formValues) {
  let next = baseReport ? JSON.parse(JSON.stringify(baseReport)) : createEmptyExtractedReport();
  const pairs = [
    ["financial", "latestFinancialDate", formValues.reportDate, "text"],
    ["financial", "annualSalesInr", formValues.annualTurnover, "number"],
    ["companyAge", "yearEstablished", formValues.yearOfEstablishment, "number"],
    ["risk", "dnbRating", formValues.dnbRating ? String(formValues.dnbRating).toUpperCase().trim() : "", "text"],
    ["risk", "creditLimitInr", formValues.creditLimit, "number"],
    ["risk", "paydex", formValues.paydex, "number"],
    ["risk", "failureScore", formValues.failureScore, "number"],
  ];
  for (const [section, key, val, type] of pairs) {
    next = updateExtractedReportField(next, section, key, val ?? "", type);
  }
  return next;
}

export default function PartnerDnbTab({
  partnerId,
  isEditMode,
  dnbDraft,
  onDnbDraftChange,
  onApplyPartnerImport,
  onSwitchToExistingPartner,
  onDnbSaved,
}) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState(dnbDraft?.selectedFile || null);
  const [isFileFromImport, setIsFileFromImport] = useState(false);
  const [fileError, setFileError] = useState("");
  const [isCreatingNew, setIsCreatingNew] = useState(true);
  const [editingReport, setEditingReport] = useState(null);
  const [editingExtractedData, setEditingExtractedData] = useState(null);
  const [editingExtractedDirty, setEditingExtractedDirty] = useState(false);
  const [viewingReport, setViewingReport] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    clearErrors,
    formState: { errors },
  } = useForm({
    defaultValues: {
      yearOfEstablishment: dnbDraft?.yearOfEstablishment || "",
      reportDate: dnbDraft?.reportDate || new Date().toISOString().split("T")[0],
      riskFactor: dnbDraft?.riskFactor || "",
      creditLimit: dnbDraft?.creditLimit ?? "",
      annualTurnover: dnbDraft?.annualTurnover ?? "",
      failureScore: dnbDraft?.failureScore ?? "",
      paydex: dnbDraft?.paydex ?? "",
      dnbRating: dnbDraft?.dnbRating || "",
    },
  });

  const watchAllFields = watch();
  const watchFailureScore = watch("failureScore");
  const hasFailureScoreValue =
    watchFailureScore !== "" &&
    watchFailureScore !== null &&
    watchFailureScore !== undefined;
  const mappedScore = getFailureScoreMapping(watchFailureScore);

  const handleAutoFillDnbFields = useCallback(
    (dnbFields) => {
      if (!dnbFields) return;
      const apply = (name, val) => {
        if (val !== null && val !== undefined && String(val).trim() !== "") {
          setValue(name, String(val), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }
      };

      apply("yearOfEstablishment", dnbFields.yearOfEstablishment);
      apply("establishmentDate", dnbFields.establishmentDate);
      apply("reportDate", dnbFields.reportDate);
      apply("dnbRating", dnbFields.dnbRating);
      apply("annualTurnover", dnbFields.annualTurnover);
      apply("creditLimit", dnbFields.creditLimit);
      apply("paydex", dnbFields.paydex);
      apply("failureScore", dnbFields.failureScore);
    },
    [setValue]
  );

  const {
    importState,
    isProcessing: isOcrProcessing,
    processFile: processDnbImportFile,
    resetImport: resetDnbImport,
    syncManualEditCheck,
    updateExtractedField,
    acceptSuggestedField,
    acceptAllSuggestions,
    dismissDuplicateAsCreateNew,
    getMappedFieldsForReport,
  } = useDnbAnnualSalesAutoFill({
    partnerId,
    onAutoFillDnbFields: handleAutoFillDnbFields,
    onAutoFillPartnerFields: onApplyPartnerImport,
  });

  const hasDnbFile = Boolean(selectedFile || importState.rawFile || editingReport);
  const hasDnbFileRef = React.useRef(hasDnbFile);

  const hasActiveImportRef = React.useRef(false);
  useEffect(() => {
    hasActiveImportRef.current = Boolean(
      importState.rawFile || (importState.status === "success" && importState.report)
    );
  }, [importState.rawFile, importState.status, importState.report]);

  useEffect(() => {
    hasDnbFileRef.current = hasDnbFile;
    if (hasDnbFile) {
      clearErrors([
        "reportDate",
        "dnbRating",
        "annualTurnover",
        "creditLimit",
        "paydex",
        "failureScore",
      ]);
      setFileError("");
    }
  }, [hasDnbFile, clearErrors]);

  useEffect(() => {
    syncManualEditCheck(watchAllFields.annualTurnover);
  }, [watchAllFields.annualTurnover, syncManualEditCheck]);

  // Auto-sync derived overall riskFactor (LOW / MODERATE / HIGH) only when Failure Score is provided
  useEffect(() => {
    if (hasFailureScoreValue && mappedScore?.riskFactor) {
      setValue("riskFactor", mappedScore.riskFactor, { shouldValidate: true });
    } else if (!hasFailureScoreValue) {
      setValue("riskFactor", "");
    }
  }, [hasFailureScoreValue, mappedScore?.riskFactor, setValue]);

  // Sync draft up to parent (Create Mode always; Edit Mode when a new D&B file is staged)
  useEffect(() => {
    if (!onDnbDraftChange) return;
    if (!isEditMode || editingReport) {
      onDnbDraftChange(null);
      return;
    }
    const effectiveFile = selectedFile || importState.rawFile || null;
    if (!partnerId) {
      onDnbDraftChange({
        ...watchAllFields,
        selectedFile: effectiveFile,
        extractedData: importState.report || null,
        source: importState.rawFile ? "IMPORT" : "MANUAL",
      });
    } else if (isCreatingNew && effectiveFile) {
      onDnbDraftChange({
        ...watchAllFields,
        selectedFile: effectiveFile,
        extractedData: importState.report || null,
        source: importState.rawFile ? "IMPORT" : "MANUAL",
      });
    } else {
      onDnbDraftChange(null);
    }
  }, [
    partnerId,
    isEditMode,
    isCreatingNew,
    editingReport,
    onDnbDraftChange,
    watchAllFields.yearOfEstablishment,
    watchAllFields.reportDate,
    watchAllFields.riskFactor,
    watchAllFields.creditLimit,
    watchAllFields.annualTurnover,
    watchAllFields.failureScore,
    watchAllFields.paydex,
    watchAllFields.dnbRating,
    selectedFile,
    importState.rawFile,
    importState.report,
  ]);

  const [partnerYearOfEst, setPartnerYearOfEst] = useState("");
  const [partnerAnnualTurnover, setPartnerAnnualTurnover] = useState("");

  const loadReports = useCallback(async () => {
    if (!partnerId) return;
    setLoading(true);
    try {
      const [res, partnerRes] = await Promise.all([
        axiosClient.get(`/masters/partners/${partnerId}/dnb-reports`),
        axiosClient.get(`/masters/partners/${partnerId}`).catch(() => null),
      ]);
      const fetchedReports = res.data || [];
      setReports(fetchedReports);

      const estYear =
        partnerRes?.data?.yearOfEstablishment ||
        fetchedReports[0]?.partner?.yearOfEstablishment ||
        "";
      if (estYear) {
        setPartnerYearOfEst(String(estYear));
        if (!hasActiveImportRef.current) {
          setValue("yearOfEstablishment", String(estYear));
        }
      }

      const turnover =
        partnerRes?.data?.annualTurnover ??
        fetchedReports[0]?.partner?.annualTurnover ??
        "";
      if (turnover !== "" && turnover !== null && turnover !== undefined) {
        setPartnerAnnualTurnover(String(turnover));
        if (!hasActiveImportRef.current) {
          setValue("annualTurnover", String(turnover));
        }
      }

      if (hasActiveImportRef.current) {
        setIsCreatingNew(true);
      } else if (fetchedReports.length === 0) {
        setIsCreatingNew(true);
      } else {
        setIsCreatingNew(false);
      }
    } catch (err) {
      console.error("Failed to fetch D&B reports", err);
      toast.error("Failed to load D&B assessment history.");
    } finally {
      setLoading(false);
    }
  }, [partnerId, setValue]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const validateReportFile = useCallback((file) => {
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ];
    const ext = (file.name || "").split(".").pop().toLowerCase();
    const allowedExts = ["pdf", "jpg", "jpeg", "png", "webp"];

    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      return "Invalid file type. Only PDF, JPG, JPEG, PNG, and WEBP files are allowed.";
    }
    if (file.size > 10 * 1024 * 1024) {
      return "File size exceeds maximum allowed limit of 10MB.";
    }
    return "";
  }, []);

  // Handle File Selection (manual upload in #7)
  const handleFileChange = useCallback(
    (e, fromImport = false) => {
      const file = e.target.files?.[0];
      setFileError("");
      if (!file) {
        setSelectedFile(null);
        setIsFileFromImport(false);
        return;
      }

      const err = validateReportFile(file);
      if (err) {
        setFileError(err);
        setSelectedFile(null);
        setIsFileFromImport(false);
        return;
      }

      hasDnbFileRef.current = true;
      setSelectedFile(file);
      setIsFileFromImport(fromImport);
    },
    [validateReportFile]
  );

  // Auto-attach D&B screenshot/PDF pasted or uploaded in AI Import box
  const handleImportFileSelected = useCallback(
    (file) => {
      if (file && (!selectedFile || isFileFromImport) && !validateReportFile(file)) {
        hasDnbFileRef.current = true;
        setSelectedFile(file);
        setIsFileFromImport(true);
        setFileError("");
        clearErrors([
          "reportDate",
          "dnbRating",
          "annualTurnover",
          "creditLimit",
          "paydex",
          "failureScore",
        ]);
      }
      return processDnbImportFile(file);
    },
    [selectedFile, isFileFromImport, validateReportFile, clearErrors, processDnbImportFile]
  );

  const handleResetImport = useCallback(() => {
    if (isFileFromImport) {
      setSelectedFile(null);
      setIsFileFromImport(false);
      hasDnbFileRef.current = false;
    }
    resetDnbImport();
  }, [isFileFromImport, resetDnbImport]);

  const handleCreateNewClick = () => {
    setEditingReport(null);
    setEditingExtractedData(null);
    setEditingExtractedDirty(false);
    reset({
      yearOfEstablishment: partnerYearOfEst || "",
      reportDate: new Date().toISOString().split("T")[0],
      riskFactor: "",
      creditLimit: "",
      annualTurnover: partnerAnnualTurnover || "",
      failureScore: "",
      paydex: "",
      dnbRating: "",
    });
    setSelectedFile(null);
    setIsFileFromImport(false);
    setFileError("");
    resetDnbImport();
    setIsCreatingNew(true);
  };

  const handleEditReportClick = (report) => {
    const estYear =
      report.partner?.yearOfEstablishment || partnerYearOfEst || "";
    const turnoverVal =
      report.partner?.annualTurnover != null
        ? String(report.partner.annualTurnover)
        : partnerAnnualTurnover || "";

    setEditingReport(report);
    setEditingExtractedData(
      report.extractedData
        ? JSON.parse(JSON.stringify(report.extractedData))
        : createEmptyExtractedReport()
    );
    setEditingExtractedDirty(false);
    reset({
      yearOfEstablishment: estYear ? String(estYear) : "",
      establishmentDate: estYear ? `${estYear}-01-01` : "",
      reportDate: report.reportDate || new Date().toISOString().split("T")[0],
      riskFactor: report.riskFactor || "",
      creditLimit: report.creditLimit !== null && report.creditLimit !== undefined ? String(report.creditLimit) : "",
      annualTurnover: turnoverVal,
      failureScore: report.failureScore !== null && report.failureScore !== undefined ? String(report.failureScore) : "",
      paydex: report.paydex !== null && report.paydex !== undefined ? String(report.paydex) : "",
      dnbRating: report.dnbRating || "",
    });
    setSelectedFile(null);
    setIsFileFromImport(false);
    setFileError("");
    resetDnbImport();
    setIsCreatingNew(true);
  };

  const handleCancelForm = () => {
    setEditingReport(null);
    setEditingExtractedData(null);
    setEditingExtractedDirty(false);
    setSelectedFile(null);
    setIsFileFromImport(false);
    setFileError("");
    resetDnbImport();
    setIsCreatingNew(false);
  };

  const handleUpdateEditingExtractedField = useCallback(
    (section, key, nextValue, fieldType = "text") => {
      setEditingExtractedDirty(true);
      setEditingExtractedData((prev) =>
        updateExtractedReportField(prev, section, key, nextValue, fieldType)
      );

      const syncOpts = { shouldValidate: true, shouldDirty: true };
      if (section === "risk" && key === "dnbRating") {
        setValue("dnbRating", String(nextValue || "").toUpperCase(), syncOpts);
      } else if (section === "risk" && (key === "creditLimitInr" || key === "creditLimitOriginal")) {
        setValue("creditLimit", nextValue ?? "", syncOpts);
      } else if (section === "risk" && key === "paydex") {
        setValue("paydex", nextValue ?? "", syncOpts);
      } else if (section === "risk" && key === "failureScore") {
        setValue("failureScore", nextValue ?? "", syncOpts);
      } else if (section === "financial" && key === "annualSalesInr") {
        setValue("annualTurnover", nextValue ?? "", syncOpts);
      } else if (section === "financial" && key === "latestFinancialDate") {
        setValue("reportDate", nextValue ?? "", syncOpts);
      } else if (section === "companyAge" && key === "yearEstablished") {
        setValue("yearOfEstablishment", nextValue ?? "", syncOpts);
        setValue("establishmentDate", nextValue ? `${nextValue}-01-01` : "", syncOpts);
      }
    },
    [setValue]
  );

  const handleDownloadReport = async (report) => {
    try {
      const response = await axiosClient.get(
        `/masters/partners/dnb-reports/${report.id}/download`,
        { responseType: "blob" }
      );
      const blobUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: response.headers["content-type"] })
      );
      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute(
        "download",
        report.originalFileName || `dnb_report_${report.id}`
      );
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      console.error(err);
      toast.error("Failed to download report file.");
    }
  };

  const handleViewReport = (report) => {
    setViewingReport(report);
  };

  const onFormSubmit = async (data) => {
    const isEditingExisting = Boolean(editingReport?.id);
    const fileToUse = selectedFile || importState.rawFile || null;

    if (!isEditingExisting && !fileToUse) {
      setFileError("Please upload a D&B Report file.");
      return;
    }

    // Validate Report Date <= Today (fallback to today when saving a D&B SS without a date)
    const effectiveReportDate =
      data.reportDate && String(data.reportDate).trim()
        ? String(data.reportDate).trim()
        : new Date().toISOString().split("T")[0];
    const selectedDate = new Date(effectiveReportDate);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (Number.isNaN(selectedDate.getTime()) || selectedDate > today) {
      toast.error("Report Date cannot be a future date.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditingExisting) {
        const shouldPersistExtracted = Boolean(
          editingReport.extractedData || editingExtractedDirty
        );
        const nextExtractedData = shouldPersistExtracted
          ? syncFormValuesIntoExtractedReport(editingExtractedData, {
              ...data,
              reportDate: effectiveReportDate,
            })
          : undefined;

        const formData = await buildDnbReportFormData(
          { ...data, reportDate: effectiveReportDate },
          fileToUse,
          {
            isUpdate: true,
            source: editingReport.source || "MANUAL",
            extractedData: nextExtractedData,
          }
        );

        await axiosClient.patch(
          `/masters/partners/dnb-reports/${editingReport.id}`,
          formData,
          { headers: { "Content-Type": "multipart/form-data" } }
        );
      } else {
        const formData = await buildDnbReportFormData(
          { ...data, reportDate: effectiveReportDate },
          fileToUse,
          {
            source: importState.rawFile ? "IMPORT" : "MANUAL",
            extractedData: importState.report || null,
          }
        );

        await axiosClient.post(`/masters/partners/${partnerId}/dnb-reports`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }

      const partnerPatchPayload = {};
      if (data.yearOfEstablishment) {
        partnerPatchPayload.yearOfEstablishment = parseInt(data.yearOfEstablishment, 10);
      }
      if (data.annualTurnover !== undefined && data.annualTurnover !== "") {
        partnerPatchPayload.annualTurnover = parseFloat(data.annualTurnover);
      }
      if (Object.keys(partnerPatchPayload).length > 0) {
        try {
          await axiosClient.patch(`/masters/partners/${partnerId}`, partnerPatchPayload);
        } catch (e) {
          // ignore minor sync error
        }
      }

      toast.success(
        isEditingExisting
          ? "✔ D&B Report Updated Successfully"
          : "✔ D&B Report Saved Successfully"
      );
      setIsCreatingNew(false);
      setEditingReport(null);
      setEditingExtractedData(null);
      setEditingExtractedDirty(false);
      setSelectedFile(null);
      setIsFileFromImport(false);
      resetDnbImport();
      onDnbDraftChange?.(null);
      await loadReports();
      onDnbSaved?.();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to save D&B report.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Format INR Currency
  const formatCurrency = (val) => {
    if (val === null || val === undefined || isNaN(val)) return "₹0";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(val);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header bar when reports exist */}
      {reports.length > 0 && (!isEditMode || !isCreatingNew) && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                Recorded Assessments ({reports.length})
              </span>
            </div>
            {partnerAnnualTurnover && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                  Annual Turnover:
                </span>
                <span className="text-xs font-extrabold text-emerald-700">
                  {formatCurrency(partnerAnnualTurnover)}
                </span>
              </div>
            )}
          </div>
          {isEditMode && (
            <button
              type="button"
              onClick={handleCreateNewClick}
              className="px-4 py-2 bg-[#007aff] hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm shadow-blue-500/20"
            >
              <Plus className="h-4 w-4" /> Add New D&B Report
            </button>
          )}
        </div>
      )}

      {/* Partner View Mode: Inline Read-Only Latest Report Details (No image, non-editable) */}
      {!isEditMode && reports.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
          <DnbReportReadOnlyCard
            report={reports[0]}
            partnerYearOfEst={partnerYearOfEst}
            partnerAnnualTurnover={partnerAnnualTurnover}
          />
        </div>
      )}

      {/* D&B Assessment Form (Edit Mode only — creating new or editing existing report) */}
      {isEditMode && isCreatingNew && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-xs relative">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2">
              <Award className="h-4 w-4 text-[#007aff]" />{" "}
              {editingReport ? "Edit D&B Assessment" : "Section: D&B Information"}
            </h3>
            {(reports.length > 0 || editingReport) && (
              <button
                type="button"
                onClick={handleCancelForm}
                className="text-xs text-gray-400 hover:text-gray-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="space-y-6">
            {/* Isolated AI/OCR D&B Report Import Enhancement (when adding new report) */}
            {!editingReport && (
              <DnbReportImportBox
                importState={importState}
                isProcessing={isOcrProcessing}
                onFileSelected={handleImportFileSelected}
                onReset={handleResetImport}
                onUpdateField={updateExtractedField}
                onAcceptSuggestion={acceptSuggestedField}
                onAcceptAllSuggestions={acceptAllSuggestions}
                onDuplicateUpdateExisting={(existingPartnerId, extractedReport) => {
                  if (typeof onSwitchToExistingPartner === "function" && extractedReport) {
                    const mapped = getMappedFieldsForReport(extractedReport);
                    onSwitchToExistingPartner(existingPartnerId, mapped.partnerFields);
                  }
                }}
                onDuplicateCreateNew={dismissDuplicateAsCreateNew}
                canAttachAsReportFile={Boolean(
                  !selectedFile &&
                    importState.rawFile &&
                    ["pdf", "jpg", "jpeg", "png", "webp"].includes(
                      (importState.rawFile.name || "").split(".").pop()?.toLowerCase() || ""
                    )
                )}
                onAttachAsReportFile={(file) => {
                  if (file) {
                    handleFileChange({ target: { files: [file] } }, true);
                    toast.success("Attached imported document to D&B Report Upload.");
                  }
                }}
              />
            )}

            {/* Editable Extracted D&B Details when editing a saved report */}
            {editingReport && editingExtractedData && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                      Extracted D&amp;B Details (Editable)
                    </h4>
                    <p className="text-[10px] text-emerald-700 font-medium">
                      Edit any imported company, financial, address, or extended D&amp;B fields below.
                    </p>
                  </div>
                </div>
                <DnbExtractedFieldsGrid
                  report={editingExtractedData}
                  mode="edit"
                  showConfidence={false}
                  showEmptyInEdit={true}
                  defaultExpanded={Boolean(editingReport.extractedData)}
                  onUpdateField={handleUpdateEditingExtractedField}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Year of Establishment */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  1. Year of Establishment
                </label>
                <input
                  type="date"
                  max={new Date().toISOString().split("T")[0]}
                  value={
                    watchAllFields.establishmentDate ||
                    (watchAllFields.yearOfEstablishment ? `${watchAllFields.yearOfEstablishment}-01-01` : "")
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setValue("establishmentDate", val);
                    if (val) {
                      const year = new Date(val).getFullYear();
                      if (!isNaN(year)) setValue("yearOfEstablishment", year);
                    } else {
                      setValue("yearOfEstablishment", "");
                    }
                  }}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30 font-semibold"
                />
                {watchAllFields.yearOfEstablishment ? (
                  <p className="text-[10px] text-gray-500 mt-1 font-semibold flex items-center gap-1">
                    Selected Year: <span className="text-[#007aff] font-extrabold">{watchAllFields.yearOfEstablishment}</span>
                  </p>
                ) : errors.yearOfEstablishment ? (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.yearOfEstablishment.message}
                  </p>
                ) : null}
              </div>
              {/* 2. Report Date */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  2. Report Date {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="date"
                  max={new Date().toISOString().split("T")[0]}
                  {...register("reportDate", {
                    validate: (val) =>
                      hasDnbFileRef.current || (val !== undefined && val !== null && String(val).trim() !== "")
                        ? true
                        : "Report Date is required",
                  })}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                />
                {errors.reportDate && (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.reportDate.message}
                  </p>
                )}
              </div>

              {/* 3. D&B Rating */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  3. D&B Rating {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <input
                  {...register("dnbRating", {
                    maxLength: { value: 50, message: "Max 50 characters" },
                    validate: (val) =>
                      hasDnbFileRef.current || (val !== undefined && val !== null && String(val).trim() !== "")
                        ? true
                        : "D&B Rating is required",
                  })}
                  placeholder="e.g. EE1"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 uppercase bg-gray-50/30 font-semibold"
                />
                {errors.dnbRating && (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.dnbRating.message}
                  </p>
                )}
              </div>

              {/* Annual Sales (Turnover) */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  Annual Sales (Turnover) (₹ INR) {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-gray-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="9999999999999999.99"
                    {...register("annualTurnover", {
                      validate: (val) => {
                        if (val === "" || val === null || val === undefined) {
                          return hasDnbFileRef.current ? true : "Annual Sales (Turnover) is required";
                        }
                        const num = Number(val);
                        if (Number.isNaN(num) || num < 0) return "Turnover cannot be negative";
                        if (num > 9999999999999999.99) return "Turnover exceeds maximum limit";
                        return true;
                      },
                    })}
                    placeholder="5303520"
                    className="w-full border border-gray-200 rounded-lg pl-7 pr-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 font-semibold bg-gray-50/30"
                  />
                </div>
                {watchAllFields.annualTurnover && !isNaN(Number(watchAllFields.annualTurnover)) && Number(watchAllFields.annualTurnover) >= 0 ? (
                  <p className="text-[10px] text-gray-500 mt-1 font-semibold flex items-center gap-1">
                    Preview: <span className="text-[#007aff] font-extrabold">{formatCurrency(watchAllFields.annualTurnover)}</span>
                  </p>
                ) : errors.annualTurnover ? (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.annualTurnover.message}
                  </p>
                ) : null}
              </div>

              {/* 4. Credit Limit */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  4. Credit Limit {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-gray-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    {...register("creditLimit", {
                      validate: (val) => {
                        if (val === "" || val === null || val === undefined) {
                          return hasDnbFileRef.current ? true : "Credit Limit is required";
                        }
                        const num = Number(val);
                        if (Number.isNaN(num) || num < 0) return "Credit limit must be positive";
                        return true;
                      },
                    })}
                    placeholder="5303520"
                    className="w-full border border-gray-200 rounded-lg pl-7 pr-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 font-semibold bg-gray-50/30"
                  />
                </div>
                {errors.creditLimit && (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.creditLimit.message}
                  </p>
                )}
              </div>

              {/* 5. PAYDEX Score */}
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  5. PAYDEX Score (0 - 100) {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  {...register("paydex", {
                    validate: (val) => {
                      if (val === "" || val === null || val === undefined) {
                        return hasDnbFileRef.current ? true : "PAYDEX is required";
                      }
                      const num = Number(val);
                      if (Number.isNaN(num) || !Number.isInteger(num)) {
                        return "PAYDEX must be a whole number";
                      }
                      if (num < 0) return "PAYDEX must be >= 0";
                      if (num > 100) return "PAYDEX must be <= 100";
                      return true;
                    },
                  })}
                  placeholder="e.g. 80"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 font-semibold bg-gray-50/30"
                />
                {errors.paydex && (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.paydex.message}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  6. Failure Score & Risk Factor (0 - 100)
                  {!hasDnbFile && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  {...register("failureScore", {
                    validate: (val) => {
                      if (val === "" || val === null || val === undefined) {
                        return hasDnbFileRef.current ? true : "Failure Score is required";
                      }
                      const num = Number(val);
                      if (Number.isNaN(num)) return "Invalid Failure Score";
                      if (num < 0) return "Score must be >= 0";
                      if (num > 100) return "Score must be <= 100";
                      return true;
                    },
                  })}
                  placeholder="e.g. 82"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-800 font-extrabold bg-white"
                />
                {errors.failureScore && (
                  <p className="text-red-500 text-[10px] mt-1 font-semibold">
                    {errors.failureScore.message}
                  </p>
                )}
              </div>
            </div>
            {/* Quick Select Preset Buttons (Outside Card Box) */}
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                Quick Select Risk Tier:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FAILURE_SCORE_MAPPINGS.map((m) => {
                  const isSelected = hasFailureScoreValue && mappedScore.key === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        setValue(
                          "failureScore",
                          m.min > 0 ? Math.round((m.min + m.max) / 2) : 0,
                          { shouldValidate: true, shouldDirty: true }
                        )
                      }
                      className={`px-2.5 py-2 gap-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${isSelected ? m.badgeClass + " ring-2 ring-blue-500 font-extrabold" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                        }`}
                    >
                      {m.label} ({m.rangeStr})
                    </button>
                  );
                })}
              </div>
            </div>
            {hasFailureScoreValue && (
              <div className="space-y-4">
                {/* Real-Time Auto-Mapped Business Meaning Card */}
                <div className={`p-4 rounded-2xl border text-xs shadow-xs transition-all ${mappedScore.cardClass}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold border-b border-black/10 pb-2 mb-2">
                    <span className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${mappedScore.badgeClass}`}>
                        {mappedScore.label} ({mappedScore.rangeStr})
                      </span>
                      <span className="font-extrabold">Risk Level: {mappedScore.riskLevel}</span>
                    </span>
                    <span className="font-bold uppercase tracking-wider">{mappedScore.meaning}</span>
                  </div>
                  <div className="text-xs font-medium">
                    💡 <span className="font-bold">Recommended Action:</span> {mappedScore.action}
                  </div>
                </div>
              </div>
            )}

            {/* 7. Upload D&B Report File */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                  7. {editingReport ? "Replace D&B Report File (Optional)" : "Upload D&B Report"}{" "}
                  {!editingReport && <span className="text-red-500">*</span>} (PDF, JPG, JPEG, PNG, WEBP - Max 10MB)
                </label>
                {selectedFile && isFileFromImport && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ✓ Auto-attached from D&amp;B Import
                  </span>
                )}
              </div>

              {editingReport && !selectedFile && editingReport.originalFileName && (
                <div className="flex items-center gap-2 text-xs font-medium text-gray-600 bg-blue-50/50 px-3 py-2 rounded-xl border border-blue-100">
                  <FileText className="h-4 w-4 text-[#007aff] shrink-0" />
                  <span className="truncate">
                    Current file: <strong className="text-gray-800">{editingReport.originalFileName}</strong> (leave empty to keep existing)
                  </span>
                </div>
              )}

              <div className="border-2 border-dashed border-gray-200 rounded-2xl p-5 text-center bg-gray-50/50 hover:border-blue-400 transition-colors relative">
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => handleFileChange(e, false)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-2">
                  <div className="h-10 w-10 rounded-full bg-blue-50 text-[#007aff] flex items-center justify-center">
                    <Upload className="h-5 w-5" />
                  </div>
                  {selectedFile ? (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-800">{selectedFile.name}</p>
                      <p className="text-[10px] text-gray-400">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedFile(null);
                          setIsFileFromImport(false);
                          setFileError("");
                        }}
                        className="relative z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-red-50 text-gray-500 hover:text-red-600 border border-gray-200 text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        <X className="h-3 w-3" /> Remove File
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-bold text-gray-700">
                        {editingReport
                          ? "Click or drag a new file to replace (optional)"
                          : "Click or drag report file to upload"}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5">Single file only</p>
                    </div>
                  )}
                </div>
              </div>
              {fileError && <p className="text-red-500 text-[10px] font-semibold">{fileError}</p>}
            </div>

            {/* Submit Button / Create Mode Note */}
            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              {!partnerId ? (
                <div className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-3.5 py-2 rounded-xl border border-blue-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#007aff]" />
                  This D&B report will be automatically saved when you click &quot;Create Partner&quot;.
                </div>
              ) : (
                <>
                  {editingReport && (
                    <button
                      type="button"
                      onClick={handleCancelForm}
                      disabled={isSubmitting}
                      className="px-4 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSubmit(onFormSubmit)}
                    disabled={isSubmitting || isOcrProcessing}
                    className="px-6 py-2.5 bg-[#007aff] hover:bg-blue-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer shadow-md shadow-blue-500/20"
                  >
                    {(isSubmitting || isOcrProcessing) && (
                      <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    )}
                    {isOcrProcessing
                      ? "Scanning Screenshot..."
                      : editingReport
                        ? "Update D&B Report"
                        : "Save D&B Report"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* D&B Assessment History Section */}
      <div className="space-y-4">
        <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider border-b border-gray-100 pb-2 flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#007aff]" /> Assessment History
        </h4>

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 rounded-full border-2 border-[#007aff] border-t-transparent animate-spin" />
          </div>
        ) : reports.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-gray-200">
            <p className="text-xs font-semibold text-gray-400">
              No D&B report assessments created yet.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {reports.map((report) => {
              const riskStyle = RISK_FACTOR_STYLES[report.riskFactor] || RISK_FACTOR_STYLES.UNKNOWN;
              const formattedDate = new Date(report.reportDate).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              });

              return (
                <div
                  key={report.id}
                  className={`bg-white rounded-2xl p-5 border transition-all shadow-xs relative ${report.isLatest
                    ? "border-emerald-300 ring-2 ring-emerald-500/20 bg-emerald-50/10"
                    : "border-gray-200"
                    }`}
                >
                  {/* LATEST Badge */}
                  {report.isLatest && (
                    <div className="absolute -top-3 left-5 px-2.5 py-0.5 bg-emerald-600 text-white text-[9px] font-extrabold uppercase tracking-widest rounded-full shadow-xs flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> LATEST ASSESSMENT
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-3 mb-4 mt-1">
                    <div className="flex items-center gap-3">
                      <div className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-gray-400" /> {formattedDate}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${riskStyle.bg} ${riskStyle.text} ${riskStyle.border}`}
                      >
                        {riskStyle.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleViewReport(report)}
                        className="px-3 py-1.5 bg-[#007aff]/10 hover:bg-[#007aff]/20 text-[#007aff] rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" /> View Report
                      </button>
                      {isEditMode && (
                        <button
                          type="button"
                          onClick={() => handleEditReportClick(report)}
                          className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" /> Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(report)}
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" /> Download Report
                      </button>
                    </div>
                  </div>

                  {/* Uploaded Report Document Banner */}
                  {report.originalFileName && (
                    <div className="flex items-center gap-2 text-xs font-medium text-gray-600 mb-4 bg-gray-50/80 p-2.5 rounded-xl border border-gray-150">
                      <FileText className="h-4 w-4 text-[#007aff] shrink-0" />
                      <span className="font-bold text-gray-800 truncate" title={report.originalFileName}>
                        {report.originalFileName}
                      </span>
                      {report.fileSize && (
                        <span className="text-[10px] text-gray-400 font-semibold ml-auto shrink-0">
                          ({(report.fileSize / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      )}
                    </div>
                  )}

                  {/* Grid details (6 Columns) */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Annual Turnover
                      </span>
                      <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
                        {report.partner?.annualTurnover != null
                          ? formatCurrency(report.partner.annualTurnover)
                          : partnerAnnualTurnover
                          ? formatCurrency(partnerAnnualTurnover)
                          : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Establishment Year
                      </span>
                      <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
                        {report.partner?.yearOfEstablishment || partnerYearOfEst || watchAllFields.yearOfEstablishment || "-"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Credit Limit
                      </span>
                      <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
                        {report.creditLimit !== null && report.creditLimit !== undefined
                          ? formatCurrency(report.creditLimit)
                          : "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Failure Score
                      </span>
                      {report.failureScore !== null &&
                      report.failureScore !== undefined &&
                      report.failureScore !== "" ? (
                        (() => {
                          const fsMap = getFailureScoreMapping(report.failureScore);
                          return (
                            <div className="mt-0.5 space-y-0.5">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-extrabold border ${fsMap.badgeClass}`}>
                                {fsMap.label} ({report.failureScore})
                              </span>
                              <span className="text-[10px] text-gray-500 block truncate" title={`${fsMap.meaning} — Action: ${fsMap.action}`}>
                                {fsMap.meaning}
                              </span>
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-xs font-semibold text-gray-400 mt-0.5 block">
                          —
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        PAYDEX Score
                      </span>
                      <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
                        {report.paydex !== null && report.paydex !== undefined
                          ? `${report.paydex} / 100`
                          : "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        D&B Rating
                      </span>
                      <span className="text-xs font-extrabold text-[#007aff] mt-0.5 block uppercase">
                        {report.dnbRating || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Read-Only D&B Report Details Modal (No image preview, non-editable) */}
      {viewingReport && (
        <div
          className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setViewingReport(null)}
        >
          <div
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#007aff]" />
                <h4 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider">
                  D&amp;B Report Details (Read-Only)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setViewingReport(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                aria-label="Close report view"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <DnbReportReadOnlyCard
                report={viewingReport}
                partnerYearOfEst={partnerYearOfEst}
                partnerAnnualTurnover={partnerAnnualTurnover}
              />
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-slate-50/50">
              <button
                type="button"
                onClick={() => handleDownloadReport(viewingReport)}
                className="px-3.5 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download Original File
              </button>
              <button
                type="button"
                onClick={() => setViewingReport(null)}
                className="px-4 py-2 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
