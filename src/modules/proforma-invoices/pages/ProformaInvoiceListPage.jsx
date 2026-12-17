"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileSpreadsheet,
  Search,
  RefreshCw,
  Eye,
  Printer,
  Download,
  Edit2,
  XCircle,
  RotateCcw,
  ShieldAlert,
  Loader2,
  X,
  Copy,
} from "lucide-react";
import { copyToClipboard } from "@/utils/clipboard";
import { proformaInvoicesApi } from "../services/proformaInvoicesApi";
import ProformaInvoicePrintDocument from "../components/ProformaInvoicePrintDocument";
import {
  calculateAdvanceAmounts,
  formatMoneyAmount,
  formatPercentageLabel,
  parseAdvancePaymentTerm,
} from "../utils/advancePaymentUtils";
import { printInvoiceElement } from "@/modules/export-invoices/utils/printInvoiceUtil";
import Pagination from "@/components/common/Pagination";
import { usePermissions } from "@/hooks/usePermissions";
import { useEscapeKey } from "@/hooks/useEscapeKey";

const ALL_STATUSES = [
  "ALL",
  "Draft",
  "Issued",
  "Advance Pending",
  "Advance Received",
  "Closed",
  "Cancelled",
];

function resolvePiAmounts(pi) {
  const totalAmount = Number(pi?.totalAmount) || Number(pi?.contractValue) || 0;
  const storedAdvPct = Number(pi?.advancePercentage || 0);
  const contractAdvPct = Number(pi?.salesContract?.advancePercentage || 0);
  const parsedAdvPct = parseAdvancePaymentTerm(
    pi?.paymentTerms,
  ).advancePercentage;
  const effectiveAdvPct =
    storedAdvPct > 0
      ? storedAdvPct
      : contractAdvPct > 0
        ? contractAdvPct
        : parsedAdvPct;

  const breakdown = calculateAdvanceAmounts(totalAmount, effectiveAdvPct);
  const storedAdvAmt = Number(pi?.advanceAmount || 0);
  const advanceAmount =
    storedAdvAmt > 0 && storedAdvPct > 0
      ? storedAdvAmt
      : breakdown.advanceAmount || storedAdvAmt;

  return {
    currency: String(pi?.currency || "USD").trim().toUpperCase() || "USD",
    totalAmount: breakdown.totalAmount,
    advancePercentage: breakdown.advancePercentage,
    advanceAmount,
  };
}

export default function ProformaInvoiceListPage() {
  const router = useRouter();
  const { hasPermission, hasAnyPermission } = usePermissions();

  const canView =
    hasPermission("export_invoice:view") ||
    hasAnyPermission([
      "sales-contract:view",
      "sales-contract:read",
      "sales-contract:create",
      "sales-contract:update",
      "sales-contract:delete",
      "sales_contract:view",
      "sales_contract:read",
      "sales_contract:create",
      "sales_contract:update",
      "sales_contract:delete",
      "sales_contracts:view",
      "sales_contracts:read",
      "sales_contracts:create",
      "sales_contracts:update",
      "sales_contracts:delete",
    ]);
  const canEdit = hasPermission("export_invoice:edit");
  const canCreate = hasPermission("export_invoice:create");
  const canDelete = hasPermission("export_invoice:delete");

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("DESC");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [previewPi, setPreviewPi] = useState(null);
  const [actionBusyId, setActionBusyId] = useState(null);

  const toggleSortBusinessRef = () => {
    setPage(1);
    if (sortBy === "businessReference") {
      setSortOrder((prev) => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy("businessReference");
      setSortOrder("DESC");
    }
  };

  const handleCopyRef = async (e, ref) => {
    e.stopPropagation();
    if (!ref || ref === "—") return;
    try {
      await copyToClipboard(ref);
      toast.success("Business Ref No. copied");
    } catch {
      toast.error("Failed to copy reference number");
    }
  };

  const loadList = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await proformaInvoicesApi.getAll({
        page,
        limit: 20,
        search: search.trim() || undefined,
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        sortBy,
        sortOrder,
      });
      setItems(res.data?.data || []);
      setTotal(res.data?.meta?.total || 0);
      setTotalPages(res.data?.meta?.totalPages || 1);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to load Proforma Invoices",
      );
    } finally {
      setLoading(false);
    }
  }, [canView, page, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadList();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadList]);

  useEscapeKey(() => setPreviewPi(null), Boolean(previewPi));

  useEffect(() => {
    if (!previewPi) return undefined;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [previewPi]);

  const handleOpenPreview = async (pi) => {
    setPreviewPi(pi);
    try {
      const res = await proformaInvoicesApi.getOne(pi.id);
      if (res?.data) {
        setPreviewPi(res.data);
      }
    } catch {
      // Keep list snapshot if detail fetch fails
    }
  };

  const handleCancel = async (pi) => {
    if (!window.confirm(`Cancel Proforma Invoice ${pi.piNumber}?`)) return;
    setActionBusyId(pi.id);
    try {
      await proformaInvoicesApi.cancel(pi.id);
      toast.success(`Proforma Invoice ${pi.piNumber} cancelled`);
      loadList();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to cancel PI");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRegenerate = async (pi) => {
    if (
      !window.confirm(
        `Regenerate Proforma Invoice ${pi.piNumber} from latest Sales Contract data?`,
      )
    )
      return;
    setActionBusyId(pi.id);
    try {
      await proformaInvoicesApi.regenerate(pi.id);
      toast.success("Proforma Invoice regenerated from Sales Contract");
      loadList();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to regenerate PI");
    } finally {
      setActionBusyId(null);
    }
  };

  if (!canView) {
    return (
      <div className="p-8 flex flex-col items-center justify-center text-center">
        <ShieldAlert className="h-10 w-10 text-red-500 mb-3" />
        <h2 className="text-lg font-bold text-gray-900">Access Denied</h2>
        <p className="text-xs text-gray-500 mt-1">
          You do not have permission to view Proforma Invoices.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3.5">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
            <FileSpreadsheet className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">
              Proforma Invoices
            </h1>
            <p className="text-[11px] text-slate-500">
              Advance payment proforma invoices auto-generated from Sales Contracts.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadList}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs cursor-pointer self-start sm:self-auto transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Unified Filter + Compact Table Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
        {/* Attached Filter Toolbar */}
        <div className="px-3 py-2 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative w-full sm:max-w-xs">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search Business Ref No., Buyer, Product..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md bg-white focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all cursor-pointer"
            >
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === "ALL" ? "All Statuses" : st}
                </option>
              ))}
            </select>
          </div>

          {!loading && (
            <span className="text-[11px] font-medium text-slate-500 hidden sm:inline-block tabular-nums">
              {total} {total === 1 ? "record" : "records"}
            </span>
          )}
        </div>

        {/* Compact Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/75 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-2 px-3 border-r border-slate-200/60 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={toggleSortBusinessRef}
                    className="inline-flex items-center gap-1 hover:text-blue-600 uppercase cursor-pointer"
                  >
                    <span>Business Ref No.</span>
                    {sortBy === "businessReference" && (
                      <span className="text-[9px] text-blue-600">
                        {sortOrder === "ASC" ? "▲" : "▼"}
                      </span>
                    )}
                  </button>
                </th>
                <th className="py-2 px-3 border-r border-slate-200/60">
                  Buyer
                </th>
                <th className="py-2 px-3 border-r border-slate-200/60">
                  Product
                </th>
                <th className="py-2 px-3 border-r border-slate-200/60 text-right whitespace-nowrap">
                  Amount
                </th>
                <th className="py-2 px-3 border-r border-slate-200/60 whitespace-nowrap">
                  Created Date
                </th>
                <th className="py-2 px-3 text-center w-[130px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/70 text-xs text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-blue-600" />
                    Loading Proforma Invoices...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                    No Proforma Invoices found. Enable{" "}
                    <strong className="text-slate-700">
                      Generate Proforma Invoice (PI)
                    </strong>{" "}
                    on a Sales Contract with Advance Payment terms to create one.
                  </td>
                </tr>
              ) : (
                items.map((pi, idx) => {
                  const isEditable =
                    pi.status !== "Cancelled" && pi.status !== "Closed";
                  const canRegen =
                    (canCreate || canEdit) &&
                    Boolean(pi.salesContractId) &&
                    pi.status !== "Closed";
                  const canCancel =
                    (canEdit || canDelete) &&
                    pi.status !== "Cancelled" &&
                    pi.status !== "Closed";
                  const amounts = resolvePiAmounts(pi);
                  const primaryAmount =
                    amounts.totalAmount > 0 || amounts.advanceAmount === 0
                      ? amounts.totalAmount
                      : amounts.advanceAmount;

                  const businessRefDisplay =
                    pi.businessReference ||
                    pi.salesContract?.businessTransaction?.businessReference ||
                    pi.businessRef ||
                    "—";

                  return (
                    <tr
                      key={pi.id}
                      onClick={() =>
                        router.push(`/documents/proforma-invoices/${pi.id}`)
                      }
                      className={`${idx % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                        } hover:bg-blue-50/50 transition-colors cursor-pointer group`}
                    >
                      {/* Business Ref No. */}
                      <td className="py-1.5 px-3 border-r border-slate-100 font-mono text-xs font-semibold text-indigo-700 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{businessRefDisplay}</span>
                          {businessRefDisplay && businessRefDisplay !== "—" && (
                            <button
                              type="button"
                              onClick={(e) => handleCopyRef(e, businessRefDisplay)}
                              className="p-0.5 text-gray-400 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                              title="Copy Business Reference"
                              aria-label="Copy Business Reference"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Buyer */}
                      <td
                        className="py-1.5 px-3 border-r border-slate-100 font-medium text-slate-900 max-w-[260px] truncate"
                        title={pi.buyerDetails?.name || ""}
                      >
                        {pi.buyerDetails?.name || "—"}
                      </td>

                      {/* Product */}
                      <td
                        className="py-1.5 px-3 border-r border-slate-100 text-slate-700 max-w-[240px] truncate"
                        title={pi.productName || ""}
                      >
                        {pi.productName || "—"}
                      </td>

                      {/* Amount */}
                      <td className="py-1.5 px-3 border-r border-slate-100 text-right tabular-nums whitespace-nowrap leading-tight">
                        <div className="font-semibold text-slate-900">
                          {amounts.currency} {formatMoneyAmount(primaryAmount)}
                        </div>
                        {amounts.advancePercentage > 0 &&
                          amounts.advancePercentage < 100 &&
                          amounts.advanceAmount > 0 && (
                            <div className="text-[10.5px] font-medium text-indigo-600">
                              Adv ({formatPercentageLabel(amounts.advancePercentage)}%):{" "}
                              {amounts.currency}{" "}
                              {formatMoneyAmount(amounts.advanceAmount)}
                            </div>
                          )}
                      </td>

                      {/* Created Date */}
                      <td className="py-1.5 px-3 border-r border-slate-100 text-[11.5px] text-slate-500 font-medium tabular-nums whitespace-nowrap">
                        {pi.createdAt
                          ? new Date(pi.createdAt).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                          : "—"}
                      </td>

                      {/* Actions */}
                      <td
                        className="py-1 px-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            title="Preview A4 Document"
                            onClick={() => handleOpenPreview(pi)}
                            className="p-1 rounded-md border border-transparent text-slate-500 hover:text-blue-600 hover:bg-blue-50 hover:border-blue-200/70 cursor-pointer transition-all"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {isEditable && canEdit && (
                            <button
                              type="button"
                              title="Edit"
                              onClick={() =>
                                router.push(
                                  `/documents/proforma-invoices/${pi.id}/edit`,
                                )
                              }
                              className="p-1 rounded-md border border-transparent text-blue-600 hover:bg-blue-50 hover:border-blue-200/70 cursor-pointer transition-all"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canRegen && (
                            <button
                              type="button"
                              title="Regenerate from Sales Contract"
                              disabled={actionBusyId === pi.id}
                              onClick={() => handleRegenerate(pi)}
                              className="p-1 rounded-md border border-transparent text-indigo-600 hover:bg-indigo-50 hover:border-indigo-200/70 cursor-pointer disabled:opacity-50 transition-all"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canCancel && (
                            <button
                              type="button"
                              title="Cancel PI"
                              disabled={actionBusyId === pi.id}
                              onClick={() => handleCancel(pi)}
                              className="p-1 rounded-md border border-transparent text-red-600 hover:bg-red-50 hover:border-red-200/70 cursor-pointer disabled:opacity-50 transition-all"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={total}
          onPageChange={setPage}
        />
      )}

      {/* Preview Modal Matching ExportInvoicePreviewModal */}
      {previewPi && (
        <div
          id="invoice-preview-backdrop"
          className="fixed inset-0 z-[120] print:static print:block print:bg-white print:overflow-visible print:border-none"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm print:hidden"
            onClick={() => setPreviewPi(null)}
          />

          <div className="fixed top-4 right-4 sm:right-6 z-[140] flex items-center gap-2 bg-white/95 backdrop-blur-md p-1.5 rounded-xl shadow-xl border border-gray-200 text-gray-800 print:hidden pointer-events-auto">
            <button
              type="button"
              onClick={() =>
                printInvoiceElement(
                  "proforma-invoice-list-print-area",
                  `Proforma_Invoice_${previewPi.piNumber}`,
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-colors"
            >
              <Printer className="h-4 w-4" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={() =>
                printInvoiceElement(
                  "proforma-invoice-list-print-area",
                  `Proforma_Invoice_${previewPi.piNumber}`,
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 shadow-xs cursor-pointer transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewPi(null)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer transition-colors"
              title="Close Preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            className="fixed inset-0 z-[125] overflow-y-auto flex justify-center items-start p-2 sm:p-4 print:p-0 print:m-0 print:static print:block print:overflow-visible"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPreviewPi(null);
              }
            }}
          >
            <div className="my-8 print:my-0 print:p-0 print:w-full shadow-2xl rounded-sm print:shadow-none print:rounded-none bg-white">
              <ProformaInvoicePrintDocument
                pi={previewPi}
                elementId="proforma-invoice-list-print-area"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}