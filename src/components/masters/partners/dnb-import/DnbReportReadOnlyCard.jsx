"use client";

import React from "react";
import { Award, Calendar, CheckCircle2, FileText } from "lucide-react";
import DnbExtractedFieldsGrid from "./DnbExtractedFieldsGrid";
import {
  RISK_FACTOR_STYLES,
  FAILURE_SCORE_MAPPINGS,
  formatInrPreview,
  getFailureScoreMapping,
} from "./dnbImportApi";

export default function DnbReportReadOnlyCard({
  report,
  partnerYearOfEst = "",
  partnerAnnualTurnover = "",
}) {
  if (!report) return null;

  const riskStyle =
    RISK_FACTOR_STYLES[report.riskFactor] || RISK_FACTOR_STYLES.UNKNOWN;

  const formattedDate = report.reportDate
    ? new Date(report.reportDate).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

  const hasFailureScore =
    report.failureScore !== null &&
    report.failureScore !== undefined &&
    report.failureScore !== "";
  const fsMap = hasFailureScore
    ? getFailureScoreMapping(report.failureScore)
    : report.riskFactor
      ? getFailureScoreMapping(report.riskFactor)
      : FAILURE_SCORE_MAPPINGS[6];

  const turnoverVal =
    report.partner?.annualTurnover != null
      ? report.partner.annualTurnover
      : partnerAnnualTurnover !== "" && partnerAnnualTurnover !== null
        ? partnerAnnualTurnover
        : null;

  const estYear =
    report.partner?.yearOfEstablishment || partnerYearOfEst || "—";

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
            <Award className="h-4 w-4 text-[#007aff]" />
            <span>D&amp;B Assessment Report</span>
          </div>
          {report.isLatest && (
            <span className="px-2 py-0.5 bg-emerald-600 text-white text-[9px] font-extrabold uppercase tracking-wider rounded-full inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Latest
            </span>
          )}
          <span
            className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border ${riskStyle.bg} ${riskStyle.text} ${riskStyle.border}`}
          >
            {riskStyle.label}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-gray-600">
          <Calendar className="h-3.5 w-3.5 text-gray-400" />
          <span>{formattedDate}</span>
          {report.source && (
            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#007aff] border border-blue-100 text-[10px] font-bold uppercase">
              {report.source === "IMPORT" ? "AI D&B Import" : report.source}
            </span>
          )}
        </div>
      </div>

      {/* Core Assessment Fields (Read-Only) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            1. Year of Establishment
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {estYear}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            2. Report Date
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {formattedDate}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            3. D&amp;B Rating
          </span>
          <span className="text-xs font-extrabold text-[#007aff] mt-0.5 block uppercase">
            {report.dnbRating || "—"}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Annual Sales (Turnover)
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {turnoverVal !== null && turnoverVal !== ""
              ? formatInrPreview(turnoverVal)
              : "—"}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            4. Credit Limit
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {report.creditLimit !== null && report.creditLimit !== undefined
              ? formatInrPreview(report.creditLimit)
              : "—"}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            5. PAYDEX Score
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {report.paydex !== null && report.paydex !== undefined
              ? `${report.paydex} / 100`
              : "—"}
          </span>
        </div>

        <div className="rounded-lg p-2.5 bg-slate-50/70 border border-gray-200 col-span-2 sm:col-span-3">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            6. Failure Score &amp; Risk Factor (0 - 100)
          </span>
          <span className="text-xs font-extrabold text-gray-900 mt-0.5 block">
            {hasFailureScore ? `${report.failureScore} / 100` : "—"}
          </span>
        </div>
      </div>

      {/* Read-Only Risk Tier Badges */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
          Risk Tier:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {FAILURE_SCORE_MAPPINGS.map((m) => {
            const isSelected = fsMap?.key === m.key;
            return (
              <span
                key={m.key}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border select-none ${
                  isSelected
                    ? `${m.badgeClass} ring-2 ring-blue-500 font-extrabold`
                    : "bg-white text-gray-500 border-gray-200 opacity-75"
                }`}
              >
                {m.label} ({m.rangeStr})
              </span>
            );
          })}
        </div>
      </div>

      <div className={`p-3.5 rounded-xl border text-xs ${fsMap.cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 font-bold border-b border-black/10 pb-2 mb-1.5">
          <span className="flex items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${fsMap.badgeClass}`}
            >
              {fsMap.label} ({hasFailureScore ? report.failureScore : fsMap.rangeStr})
            </span>
            <span className="font-extrabold">
              Risk Level: {fsMap.riskLevel}
            </span>
          </span>
          <span className="font-bold uppercase tracking-wider">
            {fsMap.meaning}
          </span>
        </div>
        <div className="text-[11px] font-medium">
          💡 <span className="font-bold">Recommended Action:</span>{" "}
          {fsMap.action}
        </div>
      </div>

      {/* Full Extracted D&B Details (Read-Only) */}
      {report.extractedData && (
        <div className="space-y-2 pt-1">
          <h5 className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            Extracted D&amp;B Report Details
          </h5>
          <DnbExtractedFieldsGrid
            report={report.extractedData}
            mode="view"
            showConfidence={false}
            defaultExpanded={true}
          />
        </div>
      )}

      {/* Attached File Reference (Metadata Only — No Image Preview) */}
      {report.originalFileName && (
        <div className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
          <FileText className="h-4 w-4 text-[#007aff] shrink-0" />
          <span className="font-semibold text-gray-700 truncate">
            {report.originalFileName}
          </span>
          {report.fileSize && (
            <span className="text-[10px] text-gray-400 font-semibold ml-auto shrink-0">
              ({(report.fileSize / (1024 * 1024)).toFixed(2)} MB)
            </span>
          )}
        </div>
      )}
    </div>
  );
}
