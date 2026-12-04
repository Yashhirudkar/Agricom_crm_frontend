"use client";
import React, { useState } from "react";
import {
  Search,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Copy,
  FileText,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { copyToClipboard } from "@/utils/clipboard";
import {
  usePurchaseContractsList,
  usePurchaseContractDashboard,
  useClearPurchaseContractDrafts,
} from "../hooks/usePurchaseContracts";
import ConfirmModal from "@/components/modals/ConfirmModal";

const STATUS_BADGE_CLASSES = {
  Draft: "bg-gray-100 text-gray-700 border-gray-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  "Awaiting Documents": "bg-amber-50 text-amber-800 border-amber-200",
  "Ready for Dispatch": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-gray-100 text-gray-700 border-gray-200",
  Cancelled: "bg-red-50 text-red-700 border-red-200",
};

export default function PurchaseContractListPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [businessReferenceSortOrder, setBusinessReferenceSortOrder] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const params = {
    page,
    limit: 10,
    ...(search && { search }),
    ...(businessReferenceSortOrder && {
      sortBy: "businessReference",
      sortOrder: businessReferenceSortOrder,
    }),
    ...(statusFilter && { status: statusFilter }),
  };

  const [showClearDraftsModal, setShowClearDraftsModal] = useState(false);

  const {
    data: listData,
    isLoading: loadingList,
    refetch: refetchList,
  } = usePurchaseContractsList(params);
  const { data: dashboard } = usePurchaseContractDashboard();
  const { mutate: clearDrafts, isPending: clearingDrafts } =
    useClearPurchaseContractDrafts();

  const allContracts = listData?.data || [];
  const normalizedSearch = search.trim().toLowerCase();

  const filteredContracts = normalizedSearch
    ? allContracts.filter((contract) => {
      const buyerName =
        contract.salesContract?.buyer?.entityName ||
        contract.buyer?.entityName ||
        contract.buyer?.name ||
        "";
      const sellerName =
        contract.seller?.entityName || contract.seller?.name || "";
      const productNames = contract.productNames?.length
        ? contract.productNames
        : contract.salesContract?.items
          ?.map((item) => item.product?.name)
          .filter(Boolean) || [];
      const searchableValues = [
        contract.businessReference,
        contract.businessTransaction?.businessReference,
        contract.contractNumber,
        buyerName,
        sellerName,
        ...productNames,
      ];
      return searchableValues.some((value) =>
        String(value || "").toLowerCase().includes(normalizedSearch),
      );
    })
    : allContracts;

  const contracts = normalizedSearch
    ? filteredContracts.slice((page - 1) * 10, page * 10)
    : allContracts;

  const total = normalizedSearch
    ? filteredContracts.length
    : listData?.total || 0;

  const totalPages = normalizedSearch
    ? Math.max(1, Math.ceil(total / 10))
    : listData?.totalPages || 1;

  const handleCopyBusinessReference = async (event, reference) => {
    event.stopPropagation();
    if (!reference || reference === "—") return;

    try {
      await copyToClipboard(reference);
      toast.success("Business reference copied");
    } catch (error) {
      console.error("Failed to copy business reference", error);
      toast.error("Unable to copy business reference");
    }
  };

  const stats = dashboard?.contracts || {};
  const shipments = dashboard?.shipments || {};
  const financials = dashboard?.financials || {};

  return (
    <div className="p-4 md:p-6 max-w-[1700px] mx-auto space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            Purchase Contract Workspaces
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Aggregated trade execution layer from Sales Contracts &amp; Shipments.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowClearDraftsModal(true)}
            disabled={clearingDrafts}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-red-700 bg-white hover:bg-red-50 rounded-md border border-gray-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5 text-red-600" />
            <span>Clear Drafts</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/sales/purchase-contracts/new")}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Purchase Contract</span>
          </button>
          <button
            type="button"
            onClick={() => refetchList()}
            className="inline-flex items-center justify-center h-8 w-8 text-gray-600 hover:text-gray-900 hover:bg-gray-50 bg-white border border-gray-300 rounded-md transition-colors cursor-pointer"
            title="Refresh List"
            aria-label="Refresh List"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Unified Traditional Container (Summary Strip + Filters + Table + Pagination) */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-gray-200 border-b border-gray-200 bg-white">
          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">Total Contracts</span>
            <span className="text-sm font-semibold text-gray-900 tabular-nums">
              {stats.total || 0}
            </span>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">Active</span>
            <span className="text-sm font-semibold text-blue-700 tabular-nums">
              {stats.active || 0}
            </span>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">Awaiting Docs</span>
            <span className="text-sm font-semibold text-amber-700 tabular-nums">
              {stats.awaitingDocuments || 0}
            </span>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">Overdue</span>
            <span className="text-sm font-semibold text-red-700 tabular-nums">
              {shipments.overdue || 0}
            </span>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2 col-span-2 sm:col-span-1">
            <span className="text-xs text-gray-500">Active Value</span>
            <span className="text-sm font-semibold text-emerald-700 tabular-nums">
              $
              {Number(financials.totalValue || 0).toLocaleString("en-US", {
                minimumFractionDigits: 0,
              })}
            </span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="bg-gray-50/80 border-b border-gray-200 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search contract, reference (e.g. REF-000001), buyer, product..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full h-8 text-xs pl-8 pr-3 bg-white border border-gray-300 rounded-md text-gray-900 placeholder-gray-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="pc-status-filter"
              className="text-xs text-gray-500 whitespace-nowrap"
            >
              Status:
            </label>
            <select
              id="pc-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 text-xs bg-white border border-gray-300 rounded-md px-2.5 font-medium text-gray-700 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="In Progress">In Progress</option>
              <option value="Awaiting Documents">Awaiting Documents</option>
              <option value="Ready for Dispatch">Ready for Dispatch</option>
              <option value="Completed">Completed</option>
              <option value="Closed">Closed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {/* Contracts Table */}
        {loadingList ? (
          <div className="py-14 text-center text-gray-500">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-600" />
            <span className="text-xs">Loading workspaces...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wide text-[11px]">
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setBusinessReferenceSortOrder((order) =>
                          order === "ASC" ? "DESC" : "ASC",
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-gray-900 font-semibold uppercase tracking-wide text-[11px] cursor-pointer"
                    >
                      <span>Reference</span>
                      {businessReferenceSortOrder && (
                        <span className="text-[10px] text-blue-600">
                          {businessReferenceSortOrder === "ASC" ? "▲" : "▼"}
                        </span>
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Buyer</th>
                  <th className="px-4 py-2.5">Seller / Supplier</th>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Packing</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Containers</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {contracts.map((pc) => {
                  const refNo =
                    pc.businessReference ||
                    pc.businessTransaction?.businessReference ||
                    "—";
                  const buyerName =
                    pc.salesContract?.buyer?.entityName ||
                    pc.buyer?.entityName ||
                    "—";
                  const sellerName =
                    pc.seller?.entityName || pc.seller?.name || "—";
                  const productNames =
                    pc.productNames && pc.productNames.length > 0
                      ? pc.productNames.join(", ")
                      : pc.salesContract?.items
                        ?.map((i) => i.product?.name)
                        .filter(Boolean)
                        .join(", ") || "—";
                  const packings =
                    pc.packings && pc.packings.length > 0
                      ? pc.packings.join(", ")
                      : pc.packing || "—";
                  const totalContainers = pc.totalContainers ?? 0;

                  return (
                    <tr
                      key={pc.id}
                      onClick={() =>
                        router.push(`/sales/purchase-contracts/${pc.id}`)
                      }
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/sales/purchase-contracts/${pc.id}`);
                            }}
                          >
                            {refNo}
                          </span>
                          {refNo !== "—" && (
                            <button
                              type="button"
                              onClick={(e) =>
                                handleCopyBusinessReference(e, refNo)
                              }
                              className="text-gray-400 hover:text-blue-600 transition-colors cursor-pointer"
                              title="Copy Business Reference"
                              aria-label="Copy Business Reference"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${STATUS_BADGE_CLASSES[pc.status] ||
                            "bg-gray-100 text-gray-700 border-gray-200"
                            }`}
                        >
                          {pc.status}
                        </span>
                      </td>

                      <td className="px-4 py-2.5 font-medium text-gray-900 max-w-[160px] truncate">
                        {buyerName}
                      </td>

                      <td className="px-4 py-2.5 font-medium text-gray-800 max-w-[160px] truncate">
                        {sellerName}
                      </td>

                      <td
                        className="px-4 py-2.5 text-gray-700 max-w-[140px] truncate"
                        title={productNames}
                      >
                        {productNames}
                      </td>

                      <td
                        className="px-4 py-2.5 text-gray-600 max-w-[120px] truncate"
                        title={packings}
                      >
                        {packings}
                      </td>

                      <td className="px-4 py-2.5 text-right font-mono text-gray-800 tabular-nums whitespace-nowrap">
                        {pc.quantity ? (
                          pc.quantity
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-right font-mono font-medium text-gray-900 tabular-nums">
                        {totalContainers > 0 ? (
                          totalContainers
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>

                      <td
                        className="px-4 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/sales/purchase-contracts/${pc.id}?mode=view`,
                              )
                            }
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                            title="View"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/sales/purchase-contracts/${pc.id}`)
                            }
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {contracts.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-10 text-gray-400">
                      <FileText className="h-6 w-6 mx-auto mb-1 text-gray-300" />
                      <p className="text-xs font-medium text-gray-600">
                        No purchase contracts found
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-gray-200 bg-gray-50/50 text-xs">
            <span className="text-gray-500 text-[11px] tabular-nums">
              Page <span className="font-semibold text-gray-800">{page}</span>{" "}
              of{" "}
              <span className="font-semibold text-gray-800">
                {totalPages}
              </span>{" "}
              ({total} total)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1 border border-gray-300 bg-white rounded hover:bg-gray-50 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1 border border-gray-300 bg-white rounded hover:bg-gray-50 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={showClearDraftsModal}
        onClose={() => setShowClearDraftsModal(false)}
        onConfirm={() => {
          setShowClearDraftsModal(false);
          clearDrafts();
        }}
        title="Clear Drafts"
        message="Are you sure you want to clear all draft purchase contracts?"
        confirmText="Clear Drafts"
        confirmButtonClass="bg-red-600 hover:bg-red-700"
        iconBgClass="bg-red-50"
        iconColorClass="text-red-600"
      />
    </div>
  );
}