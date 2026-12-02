"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import {
  formatExchangeRatePreview,
  formatInrPreview,
} from "./dnbImportApi";

function ConfidenceBadge({ confidence, needsReview }) {
  if (!confidence) return null;
  const isLow = Boolean(needsReview || confidence < 80);
  const style = isLow
    ? "bg-amber-100 text-amber-800 border-amber-300"
    : confidence >= 90
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : "bg-blue-100 text-blue-800 border-blue-200";

  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border whitespace-nowrap ${style}`}
      title={
        isLow
          ? "Confidence below 80% — Suggested only (not auto-filled). Review or edit before applying."
          : "High confidence — auto-filled into CRM"
      }
    >
      {confidence}%{isLow ? " Review" : ""}
    </span>
  );
}

const PRIMARY_FIELD_SPECS = [
  { section: "companyInfo", key: "companyName", label: "Company Name", className: "col-span-2 sm:col-span-2" },
  { section: "companyInfo", key: "dunsNumber", label: "D-U-N-S" },
  { section: "address", key: "fullAddress", label: "Address", className: "col-span-2 sm:col-span-3" },
  { section: "address", key: "street", label: "Street" },
  { section: "address", key: "postalCode", label: "Postal Code" },
  { section: "address", key: "city", label: "City" },
  { section: "address", key: "country", label: "Country" },
  { section: "contact", key: "phone", label: "Phone" },
  { section: "contact", key: "email", label: "Email" },
  { section: "contact", key: "website", label: "Website" },
  { section: "employees", key: "employeeCount", label: "Employees", type: "number" },
  { section: "companyAge", key: "yearEstablished", label: "Year Established", type: "number" },
  { section: "financial", key: "latestFinancialDate", label: "Financial Date" },
  { section: "risk", key: "dnbRating", label: "D&B Rating" },
  { section: "risk", key: "creditLimitInr", label: "Credit Limit (INR)", type: "number", fallbackKey: "creditLimitOriginal" },
  { section: "risk", key: "paydex", label: "PAYDEX Score", type: "number" },
  { section: "risk", key: "failureScore", label: "Failure Score", type: "number" },
  { section: "risk", key: "riskClass", label: "Risk Class" },
  { section: "business", key: "industry", label: "Industry", className: "col-span-2 sm:col-span-2" },
  { section: "companyInfo", key: "vatNumber", label: "VAT / Reg No", fallbackKey: "registrationNumber" },
];

const EXTENDED_FIELD_SPECS = [
  { section: "companyInfo", key: "tradeName", label: "Trade Name" },
  { section: "companyInfo", key: "legalForm", label: "Legal Form" },
  { section: "companyInfo", key: "ownership", label: "Ownership" },
  { section: "companyInfo", key: "companyStatus", label: "Company Status" },
  { section: "companyInfo", key: "headquarters", label: "Headquarters" },
  { section: "companyInfo", key: "branchIndicator", label: "Branch Indicator" },
  { section: "address", key: "stateProvince", label: "State / Province" },
  { section: "contact", key: "mobile", label: "Mobile" },
  { section: "contact", key: "fax", label: "Fax" },
  { section: "business", key: "lineOfBusiness", label: "Line of Business" },
  { section: "business", key: "sicCode", label: "SIC Code" },
  { section: "business", key: "naicsCode", label: "NAICS Code" },
  { section: "business", key: "businessDescription", label: "Business Description", className: "col-span-2 sm:col-span-3" },
  { section: "risk", key: "delinquencyScore", label: "Delinquency Score", type: "number" },
  { section: "risk", key: "financialStressScore", label: "Stress Score", type: "number" },
  { section: "risk", key: "riskRecommendation", label: "Risk Recommendation", className: "col-span-2 sm:col-span-2" },
  { section: "parent", key: "parentCompany", label: "Parent Company" },
  { section: "parent", key: "globalParent", label: "Global Parent" },
  { section: "parent", key: "ultimateParent", label: "Ultimate Parent" },
  { section: "additional", key: "importExportStatus", label: "Import / Export" },
  { section: "additional", key: "publicPrivate", label: "Public / Private" },
  { section: "additional", key: "numberOfBranches", label: "Branches", type: "number" },
  { section: "additional", key: "legalEvents", label: "Legal Events" },
  { section: "additional", key: "bankruptcyStatus", label: "Bankruptcy Status" },
  { section: "additional", key: "businessActivity", label: "Business Activity" },
];

const hasFieldValue = (field) =>
  Boolean(field && field.value !== null && field.value !== undefined && String(field.value).trim() !== "");

function FieldTile({
  label,
  field,
  type = "text",
  mode = "view",
  showConfidence = false,
  showEmpty = false,
  displayValue = null,
  onChange,
  onAcceptSuggestion,
  className = "",
}) {
  const populated = hasFieldValue(field);
  if (!populated && !showEmpty) {
    return null;
  }

  const isLowConf =
    showConfidence &&
    populated &&
    Boolean(field?.needsReview || Number(field?.confidence ?? 0) < 80);

  return (
    <div
      className={`rounded-lg p-2.5 border transition-colors ${className} ${
        isLowConf
          ? "bg-amber-50/90 border-amber-300"
          : mode === "view"
            ? "bg-slate-50/70 border-gray-200"
            : "bg-white border-emerald-100"
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
          {label}
        </span>
        {showConfidence && populated && (
          <div className="flex items-center gap-1 shrink-0">
            <ConfidenceBadge
              confidence={field?.confidence}
              needsReview={field?.needsReview}
            />
            {isLowConf && typeof onAcceptSuggestion === "function" && (
              <button
                type="button"
                onClick={onAcceptSuggestion}
                className="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[9px] font-bold transition-colors cursor-pointer"
                title="Accept suggestion and auto-fill into CRM form"
              >
                Apply
              </button>
            )}
          </div>
        )}
      </div>

      {mode === "edit" && typeof onChange === "function" ? (
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={field?.value ?? ""}
          placeholder={showEmpty ? `Enter ${label}...` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className="w-full text-xs font-bold text-gray-800 bg-transparent border-b border-gray-100 hover:border-gray-300 focus:border-[#007aff] focus:outline-none py-0.5 placeholder:font-normal placeholder:text-gray-300"
        />
      ) : (
        <span
          className="text-xs font-extrabold text-gray-800 block break-words"
          title={populated ? String(displayValue ?? field.value) : undefined}
        >
          {populated ? (displayValue ?? field.value) : "—"}
        </span>
      )}

      {isLowConf && (
        <p className="text-[9px] font-semibold text-amber-700 mt-1">
          Suggested only (&lt;80% confidence) — edit or click Apply to fill CRM.
        </p>
      )}
    </div>
  );
}

export default function DnbExtractedFieldsGrid({
  report,
  mode = "view", // 'edit' | 'view'
  showConfidence = false,
  showEmptyInEdit = false,
  defaultExpanded = false,
  onUpdateField,
  onAcceptSuggestion,
}) {
  const [showAllDetails, setShowAllDetails] = useState(defaultExpanded);

  if (!report) return null;

  const isEdit = mode === "edit";
  const fin = report.financial;
  const rateText = formatExchangeRatePreview(
    fin?.exchangeRate,
    fin?.originalCurrency?.value
  );

  const showFinancialSummary =
    (isEdit && showEmptyInEdit) ||
    hasFieldValue(fin?.annualSalesOriginal) ||
    hasFieldValue(fin?.annualSalesInr) ||
    hasFieldValue(fin?.originalCurrency);

  const resolveFieldSpec = (spec) => {
    const primary = report[spec.section]?.[spec.key];
    if (hasFieldValue(primary) || !spec.fallbackKey) {
      return { key: spec.key, field: primary };
    }
    const fallback = report[spec.section]?.[spec.fallbackKey];
    if (hasFieldValue(fallback)) {
      return { key: spec.fallbackKey, field: fallback };
    }
    return { key: spec.key, field: primary };
  };

  const extendedHasAny = EXTENDED_FIELD_SPECS.some((spec) =>
    hasFieldValue(report[spec.section]?.[spec.key])
  );
  const hasDirectors = Array.isArray(report.directors) && report.directors.length > 0;
  const showExtendedToggle = extendedHasAny || hasDirectors || (isEdit && showEmptyInEdit);

  const directors = Array.isArray(report.directors) ? report.directors : [];

  const handleDirectorChange = (idx, key, val) => {
    if (typeof onUpdateField !== "function") return;
    const next = directors.map((d, i) => (i === idx ? { ...d, [key]: val } : d));
    onUpdateField("directors", "directors", next, "array");
  };

  const handleAddDirector = () => {
    if (typeof onUpdateField !== "function") return;
    onUpdateField(
      "directors",
      "directors",
      [...directors, { name: "", role: "", confidence: 100 }],
      "array"
    );
  };

  const handleRemoveDirector = (idx) => {
    if (typeof onUpdateField !== "function") return;
    onUpdateField(
      "directors",
      "directors",
      directors.filter((_, i) => i !== idx),
      "array"
    );
  };

  return (
    <div className="space-y-3">
      {/* Primary Financial Conversion Summary */}
      {showFinancialSummary && (
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg p-2.5 border ${
            isEdit
              ? "bg-white/95 border-emerald-200"
              : "bg-slate-50/70 border-gray-200"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                Original Sales
              </span>
              {showConfidence && (
                <ConfidenceBadge
                  confidence={fin?.annualSalesOriginal?.confidence}
                  needsReview={fin?.annualSalesOriginal?.needsReview}
                />
              )}
            </div>
            {isEdit && typeof onUpdateField === "function" ? (
              <input
                type="number"
                step="any"
                value={fin?.annualSalesOriginal?.value ?? ""}
                placeholder="e.g. 28132730.84"
                onChange={(e) =>
                  onUpdateField("financial", "annualSalesOriginal", e.target.value, "number")
                }
                className="w-full text-xs font-extrabold text-gray-800 bg-transparent border-b border-gray-100 hover:border-gray-300 focus:border-[#007aff] focus:outline-none py-0.5 mt-0.5"
              />
            ) : (
              <span className="text-xs font-extrabold text-gray-800 mt-0.5 block">
                {fin?.detectedValueDisplay || fin?.annualSalesOriginal?.value || "—"}
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                Currency
              </span>
              {showConfidence && (
                <ConfidenceBadge
                  confidence={fin?.originalCurrency?.confidence}
                  needsReview={fin?.originalCurrency?.needsReview}
                />
              )}
            </div>
            {isEdit && typeof onUpdateField === "function" ? (
              <input
                type="text"
                maxLength={10}
                value={fin?.originalCurrency?.value ?? ""}
                placeholder="e.g. EUR"
                onChange={(e) =>
                  onUpdateField("financial", "originalCurrency", e.target.value.toUpperCase(), "text")
                }
                className="w-full text-xs font-extrabold text-gray-800 uppercase bg-transparent border-b border-gray-100 hover:border-gray-300 focus:border-[#007aff] focus:outline-none py-0.5 mt-0.5"
              />
            ) : (
              <span className="text-xs font-extrabold text-gray-800 mt-0.5 block">
                {fin?.originalCurrency?.value || "—"}
              </span>
            )}
          </div>

          <div>
            <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              Exchange Rate
            </span>
            <span className="text-xs font-bold text-gray-700 mt-0.5 block">
              {rateText || (fin?.originalCurrency?.value === "INR" ? "1 INR = ₹1.00" : "—")}
            </span>
            {fin?.exchangeRateDate && (
              <span className="text-[9px] text-gray-400 block">
                {fin.exchangeRateDate}
              </span>
            )}
          </div>

          <div>
            <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              Converted (INR)
            </span>
            {isEdit && typeof onUpdateField === "function" ? (
              <input
                type="number"
                step="any"
                value={fin?.annualSalesInr?.value ?? ""}
                placeholder="Enter INR value"
                onChange={(e) =>
                  onUpdateField("financial", "annualSalesInr", e.target.value, "number")
                }
                className="w-full text-xs font-extrabold text-emerald-700 bg-transparent border-b border-gray-100 hover:border-gray-300 focus:border-[#007aff] focus:outline-none py-0.5 mt-0.5"
              />
            ) : (
              <span className="text-xs font-extrabold text-emerald-700 mt-0.5 block">
                {hasFieldValue(fin?.annualSalesInr)
                  ? `${formatInrPreview(fin.annualSalesInr.value)} INR`
                  : "—"}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Key Extracted CRM & D&B Fields */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {PRIMARY_FIELD_SPECS.map((spec) => {
          const resolved = resolveFieldSpec(spec);
          const displayValue =
            spec.key === "creditLimitInr" && hasFieldValue(resolved.field)
              ? resolved.key === "creditLimitInr"
                ? formatInrPreview(resolved.field.value)
                : `${resolved.field.value} ${report.risk?.creditLimitCurrency?.value || ""}`.trim()
              : null;

          return (
            <FieldTile
              key={`${spec.section}.${spec.key}`}
              label={spec.label}
              field={resolved.field}
              type={spec.type || "text"}
              mode={mode}
              showConfidence={showConfidence}
              showEmpty={isEdit && showEmptyInEdit}
              displayValue={displayValue}
              className={spec.className || ""}
              onChange={(val) =>
                onUpdateField?.(spec.section, resolved.key, val, spec.type || "text")
              }
              onAcceptSuggestion={() =>
                onAcceptSuggestion?.(spec.section, resolved.key)
              }
            />
          );
        })}
      </div>

      {/* Expandable Full Details Section */}
      {showExtendedToggle && (
        <div>
          <button
            type="button"
            onClick={() => setShowAllDetails((s) => !s)}
            className={`text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              isEdit
                ? "text-emerald-800 hover:text-emerald-950"
                : "text-[#007aff] hover:text-blue-700"
            }`}
          >
            {showAllDetails ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Hide Extended D&amp;B Fields (Parent, Directors, Business &amp; Additional Info)
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Show Extended D&amp;B Fields (Parent, Directors, Business &amp; Additional Info)
              </>
            )}
          </button>

          {showAllDetails && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
              {EXTENDED_FIELD_SPECS.map((spec) => (
                <FieldTile
                  key={`${spec.section}.${spec.key}`}
                  label={spec.label}
                  field={report[spec.section]?.[spec.key]}
                  type={spec.type || "text"}
                  mode={mode}
                  showConfidence={false}
                  showEmpty={isEdit && showEmptyInEdit}
                  className={spec.className || ""}
                  onChange={(val) =>
                    onUpdateField?.(spec.section, spec.key, val, spec.type || "text")
                  }
                />
              ))}

              {(hasDirectors || (isEdit && showEmptyInEdit)) && (
                <div className="col-span-2 sm:col-span-3 rounded-lg p-2.5 bg-white border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Directors / Key Principals
                    </span>
                    {isEdit && typeof onUpdateField === "function" && (
                      <button
                        type="button"
                        onClick={handleAddDirector}
                        className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-[#007aff] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Add Director
                      </button>
                    )}
                  </div>

                  {isEdit && typeof onUpdateField === "function" ? (
                    directors.length === 0 ? (
                      <p className="text-[11px] text-gray-400 italic">No directors added.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {directors.map((d, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={d.name || ""}
                              placeholder="Director Name"
                              onChange={(e) => handleDirectorChange(idx, "name", e.target.value)}
                              className="flex-1 text-xs font-semibold text-gray-800 border border-gray-200 rounded-md px-2 py-1 focus:outline-none focus:border-[#007aff]"
                            />
                            <input
                              type="text"
                              value={d.role || ""}
                              placeholder="Role / Title"
                              onChange={(e) => handleDirectorChange(idx, "role", e.target.value)}
                              className="w-40 text-xs text-gray-700 border border-gray-200 rounded-md px-2 py-1 focus:outline-none focus:border-[#007aff]"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveDirector(idx)}
                              className="p-1 text-gray-400 hover:text-red-500 cursor-pointer"
                              title="Remove Director"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {directors.map((d, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-slate-100 text-gray-800 text-[11px] font-semibold"
                        >
                          {d.name}
                          {d.role ? ` (${d.role})` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
