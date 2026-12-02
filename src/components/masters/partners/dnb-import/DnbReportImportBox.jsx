"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  FileText,
  Upload,
  Image as ImageIcon,
  ClipboardPaste,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  Paperclip,
  Building2,
  UserCheck,
  RefreshCw,
} from "lucide-react";
import { extractClipboardImportFile } from "./dnbImportApi";
import DnbExtractedFieldsGrid from "./DnbExtractedFieldsGrid";

export default function DnbReportImportBox({
  importState,
  isProcessing,
  onFileSelected,
  onReset,
  onUpdateField,
  onAcceptSuggestion,
  onAcceptAllSuggestions,
  onDuplicateUpdateExisting,
  onDuplicateCreateNew,
  canAttachAsReportFile = false,
  onAttachAsReportFile,
}) {
  const dropZoneRef = useRef(null);
  const fileInputRef = useRef(null);
  const pdfInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pasteHint, setPasteHint] = useState("");

  const handleFiles = useCallback(
    (fileList) => {
      if (isProcessing) return;
      const file = fileList?.[0];
      if (file) {
        setPasteHint("");
        onFileSelected(file);
      }
    },
    [isProcessing, onFileSelected]
  );

  // Support Ctrl+V anywhere inside the active D&B form when not typing inside another input
  useEffect(() => {
    const handleWindowPaste = (e) => {
      if (isProcessing) return;
      const target = e.target;
      const isTextField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable) &&
        target !== dropZoneRef.current;

      const pastedFile = extractClipboardImportFile(e.clipboardData);
      if (!pastedFile) return;

      if (!isTextField || target.type === "file") {
        e.preventDefault();
        setPasteHint("");
        onFileSelected(pastedFile);
      }
    };

    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [isProcessing, onFileSelected]);

  const handleZonePaste = (e) => {
    if (isProcessing) return;
    const pastedFile = extractClipboardImportFile(e.clipboardData);
    if (pastedFile) {
      e.preventDefault();
      e.stopPropagation();
      setPasteHint("");
      onFileSelected(pastedFile);
    } else {
      setPasteHint("No image or PDF found in clipboard. Copy a screenshot and press Ctrl+V.");
    }
  };

  const handlePasteButtonClick = async () => {
    if (isProcessing) return;
    setPasteHint("");

    if (typeof navigator !== "undefined" && navigator.clipboard?.read) {
      try {
        const clipboardItems = await navigator.clipboard.read();
        for (const item of clipboardItems) {
          const imageType = item.types.find((t) => t.startsWith("image/"));
          if (imageType) {
            const blob = await item.getType(imageType);
            const ext = imageType.split("/")[1]?.replace("jpeg", "jpg") || "png";
            const file = new File(
              [blob],
              `pasted-dnb-screenshot-${Date.now()}.${ext}`,
              { type: imageType, lastModified: Date.now() }
            );
            onFileSelected(file);
            return;
          }
        }
        setPasteHint("Clipboard has no image. Copy a D&B screenshot first, then click or press Ctrl+V.");
      } catch {
        dropZoneRef.current?.focus();
        setPasteHint("Focus set on import box — press Ctrl+V to paste your screenshot.");
      }
    } else {
      dropZoneRef.current?.focus();
      setPasteHint("Focus set on import box — press Ctrl+V to paste your screenshot.");
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;
    handleFiles(e.dataTransfer?.files);
  };

  const report = importState.report;

  const duplicate = importState.duplicateMatch;
  const showDuplicateAlert =
    duplicate?.found && duplicate?.partner && !importState.duplicateDismissed;

  const suggestedFields = importState.suggestedFields || [];
  const lowConfidenceCount = suggestedFields.length;

  return (
    <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-slate-50/80 via-white to-blue-50/40 p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-[#007aff]/10 text-[#007aff] flex items-center justify-center">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
              AI D&amp;B Report Import (Screenshot + PDF + Paste)
            </h4>
            <p className="text-[10px] text-gray-500 font-medium">
              Auto-extracts company details, address, contacts, financials, risk scores &amp; converts to INR (₹)
            </p>
          </div>
        </div>

        {importState.status !== "idle" && !isProcessing && (
          <button
            type="button"
            onClick={() => {
              setPasteHint("");
              onReset();
            }}
            className="text-[10px] font-bold text-gray-400 hover:text-gray-600 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" /> Clear Import
          </button>
        )}
      </div>

      {/* Drop / Paste Zone */}
      <div
        ref={dropZoneRef}
        tabIndex={0}
        onPaste={handleZonePaste}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Import D&B Report drop and paste area"
        className={`relative rounded-xl border-2 border-dashed p-4 transition-all outline-none ${
          isProcessing
            ? "border-blue-300 bg-blue-50/40 cursor-wait opacity-80"
            : isDragging
              ? "border-[#007aff] bg-blue-50/70 ring-2 ring-[#007aff]/20"
              : "border-gray-200 bg-white/80 hover:border-blue-300 focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/15"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
          disabled={isProcessing}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept=".pdf,application/pdf"
          disabled={isProcessing}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />

        {isProcessing ? (
          <div className="flex flex-col items-center justify-center py-3 text-center space-y-2">
            <Loader2 className="h-6 w-6 text-[#007aff] animate-spin" />
            <div>
              <p className="text-xs font-bold text-gray-800">
                Scanning {importState.fileName || "D&B Report"}...
              </p>
              <p className="text-[10px] text-gray-500 mt-0.5">
                Extracting company, financial, contact &amp; risk fields across all pages
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handlePasteButtonClick}
                className="px-3 py-1.5 rounded-lg bg-[#007aff] hover:bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste Screenshot (Ctrl+V)
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#007aff]" />
                Upload Image
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => pdfInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-rose-500" />
                Upload PDF
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium">
              <Upload className="h-3.5 w-3.5 text-gray-400" />
              <span>
                Drag &amp; Drop here or press <kbd className="px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 border border-gray-200 rounded">Ctrl+V</kbd>
              </span>
            </div>

            <p className="text-[10px] font-semibold text-gray-400 tracking-wide">
              PNG &bull; JPG &bull; JPEG &bull; WEBP &bull; PDF (Single &amp; Multi-Page, Max 10MB)
            </p>
          </div>
        )}
      </div>

      {pasteHint && (
        <p className="text-[11px] font-medium text-blue-600 px-1">{pasteHint}</p>
      )}

      {/* Duplicate Detection Banner */}
      {showDuplicateAlert && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 animate-in fade-in duration-200">
          <div className="flex items-start gap-2.5">
            <Building2 className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold text-amber-900">
                Existing Company Found
              </p>
              <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                Matched <span className="font-bold">{duplicate.partner.entityName}</span>
                {duplicate.partner.country ? ` (${duplicate.partner.country})` : ""} via{" "}
                <span className="font-bold">
                  {duplicate.matchType === "DUNS"
                    ? `D-U-N-S ${duplicate.matchedValue}`
                    : duplicate.matchType === "VAT_TAX_ID"
                      ? `VAT / Tax ID ${duplicate.matchedValue}`
                      : `Company Name`}
                </span>
                .
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-6">
            {typeof onDuplicateUpdateExisting === "function" && (
              <button
                type="button"
                onClick={() => onDuplicateUpdateExisting(duplicate.partner.id, report)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> Update Existing
              </button>
            )}
            <button
              type="button"
              onClick={onDuplicateCreateNew}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserCheck className="h-3 w-3" /> Create New
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteHint("");
                onReset();
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-600 border border-gray-200 text-[11px] font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Rich OCR Preview Panel — Success */}
      {importState.status === "success" && report && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-3 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="text-xs font-extrabold">
                ✅ {importState.message || "OCR Completed Successfully"}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-emerald-800 border border-emerald-200">
                {importState.extractedCount} Fields &bull; {importState.pageCount} Page{importState.pageCount > 1 ? "s" : ""}
              </span>
              {lowConfidenceCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  {lowConfidenceCount} Need Review
                </span>
              )}
              {importState.manuallyOverridden && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                  Manual Override Active
                </span>
              )}
            </div>
            {importState.fileName && (
              <span className="text-[10px] font-semibold text-emerald-700 truncate max-w-[200px]" title={importState.fileName}>
                {importState.fileName}
              </span>
            )}
          </div>

          {/* Low-Confidence Suggested Fields (< 80% — Not Auto-Filled Yet) */}
          {suggestedFields.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/90 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold text-amber-900">
                <span className="font-extrabold">
                  {suggestedFields.length} field{suggestedFields.length > 1 ? "s" : ""} below 80% confidence:
                </span>{" "}
                Shown as suggestions only and <span className="underline">not auto-filled</span>. Review, edit, or click Apply.
              </div>
              {typeof onAcceptAllSuggestions === "function" && (
                <button
                  type="button"
                  onClick={onAcceptAllSuggestions}
                  className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition-colors cursor-pointer"
                >
                  Apply All Reviewed
                </button>
              )}
            </div>
          )}

          {/* All Extracted CRM & D&B Fields (Editable Inline) */}
          <DnbExtractedFieldsGrid
            report={report}
            mode="edit"
            showConfidence={true}
            showEmptyInEdit={false}
            onUpdateField={onUpdateField}
            onAcceptSuggestion={onAcceptSuggestion}
          />

          {/* Warnings & Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="space-y-0.5">
              {importState.warnings?.map((w, idx) => (
                <p key={idx} className="text-amber-700 font-semibold">
                  {w}
                </p>
              ))}
              {(!importState.warnings || importState.warnings.length === 0) && (
                <span className="text-emerald-700 font-medium">
                  All detected CRM &amp; D&amp;B fields were auto-mapped. Review or edit any field before saving.
                </span>
              )}
            </div>

            {canAttachAsReportFile && typeof onAttachAsReportFile === "function" && (
              <button
                type="button"
                onClick={() => onAttachAsReportFile(importState.rawFile)}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100/60 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Paperclip className="h-3 w-3" /> Also attach to Report Upload (#7)
              </button>
            )}
          </div>
        </div>
      )}

      {/* OCR Preview Panel — Warning / Extraction Failure */}
      {(importState.status === "warning" || importState.status === "error") && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 space-y-1.5 animate-in fade-in duration-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-amber-900">
                {importState.message || "Unable to detect D&B fields."}
              </p>
              <p className="text-[11px] font-medium text-amber-800">
                {importState.errorMessage ||
                  importState.warnings?.[0] ||
                  "Please enter the values manually."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
