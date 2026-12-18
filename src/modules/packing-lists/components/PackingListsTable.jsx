"use client";
import React from "react";
import {
  Eye,
  Edit2,
  Trash2,
  FileText,
  Copy,
  Printer,
  Download,
  RefreshCw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { copyToClipboard } from "@/utils/clipboard";

export default function PackingListsTable({
  packingLists = [],
  loading = false,
  regeneratingId = null,
  isSuperAdmin = false,
  canView = true,
  canPrint = true,
  canDownload = true,
  canEdit = true,
  canUpdate = true,
  canDelete = true,
  onPreview,
  onPrint,
  onDownload,
  onRegenerate,
  onDelete,
}) {
  const router = useRouter();

  const handleCopyRef = async (e, ref) => {
    e.stopPropagation();
    if (!ref || ref === "—") return;
    try {
      await copyToClipboard(ref);
      toast.success("Business Ref No. copied");
    } catch (err) {
      console.error("Failed to copy business reference", err);
      toast.error("Failed to copy reference number");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-gray-500 gap-3 bg-white">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <span className="text-sm font-medium">Loading packing lists...</span>
      </div>
    );
  }

  if (packingLists.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-500 gap-3 bg-white">
        <FileText className="h-12 w-12 text-gray-300 stroke-[1.5]" />
        <span className="text-sm font-medium text-gray-700">No packing lists found</span>
        <span className="text-xs text-gray-400 max-w-sm text-center">
          Packing lists are generated automatically from completed shipments and stuffing executions.
        </span>
      </div>
    );
  }

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case "issued":
        return "bg-green-50 text-green-700 border-green-200";
      case "cancelled":
        return "bg-red-50 text-red-700 border-red-200";
      default:
        return "bg-amber-50 text-amber-700 border-amber-200";
    }
  };

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50/80 text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            <th className="p-3">Packing List No.</th>
            <th className="p-3">Business Ref No.</th>
            <th className="p-3">Date</th>
            <th className="p-3">Contract / Order</th>
            <th className="p-3">Buyer (Consignee)</th>
            <th className="p-3 text-right">Quantity (MT)</th>
            <th className="p-3 text-right">Net / Gross Wt (MT)</th>
            <th className="p-3 text-center">Status</th>
            <th className="p-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {packingLists.map((pl) => {
            const buyer = pl.consigneeDetails || {};
            const businessRef =
              pl.businessReference ||
              pl.metadata?.businessReference ||
              pl.shipment?.businessTransaction?.businessReference ||
              pl.salesContract?.businessTransaction?.businessReference ||
              pl.shipment?.shipmentReference ||
              "—";
            const isLinkedToStuffing = Boolean(
              pl.shipmentId ||
                pl.stuffingGroupId ||
                pl.stuffingGroupLink?.stuffingGroupId ||
                pl.metadata?.stuffingGroupId ||
                (Array.isArray(pl.shipmentIds) && pl.shipmentIds.length > 0) ||
                (Array.isArray(pl.stuffingIds) && pl.stuffingIds.length > 0) ||
                (Array.isArray(pl.executionGroupIds) && pl.executionGroupIds.length > 0)
            );
            const netWt = Number(pl.totalNetWeight ?? pl.totalQuantity ?? 0);
            const grossWt = Number(pl.totalGrossWeight ?? netWt);
            const isRegenerating = regeneratingId === pl.id;
            const isLocked = Boolean(pl.isLockedByInvoice) && !isSuperAdmin;
            const showView = (isSuperAdmin || canView) && Boolean(onPreview);
            const showPrint = (isSuperAdmin || canPrint) && Boolean(onPrint);
            const showDownload = (isSuperAdmin || canDownload) && Boolean(onDownload);
            const showEdit = isSuperAdmin || canEdit;
            const showUpdate = isSuperAdmin || canUpdate;
            const showDelete = (isSuperAdmin || canDelete) && Boolean(onDelete);

            return (
              <tr
                key={pl.id}
                onClick={() => router.push(`/documents/packing-lists/${pl.id}`)}
                className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
              >
                {/* Packing List No */}
                <td className="p-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span>{pl.packingListNumber}</span>
                    {(pl.isMultiShipment ||
                      pl.stuffingGroupId ||
                      pl.stuffingGroupLink?.stuffingGroupId ||
                      (Array.isArray(pl.stuffingIds) && pl.stuffingIds.length > 1) ||
                      (Array.isArray(pl.stuffingGroupLink?.shipmentIds) &&
                        pl.stuffingGroupLink.shipmentIds.length > 1) ||
                      (Array.isArray(pl.shipmentIds) && pl.shipmentIds.length > 1)) && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-sans font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Grouped (
                        {pl.shipmentIds?.length ||
                          pl.stuffingGroupLink?.shipmentIds?.length ||
                          pl.stuffingIds?.length ||
                          pl.goodsItems?.length ||
                          2}
                        )
                      </span>
                    )}
                  </div>
                </td>

                {/* Business Ref No */}
                <td className="p-3 font-mono font-medium text-blue-600 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span className="hover:underline cursor-pointer">{businessRef}</span>
                    {businessRef && businessRef !== "—" && (
                      <button
                        type="button"
                        onClick={(e) => handleCopyRef(e, businessRef)}
                        className="p-1 text-gray-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                        title="Copy Business Reference"
                        aria-label="Copy Business Reference"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>

                {/* Date */}
                <td className="p-3 text-gray-600 whitespace-nowrap">
                  {pl.packingListDate
                    ? new Date(pl.packingListDate).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </td>

                {/* Contract No */}
                <td className="p-3 font-mono text-gray-800 whitespace-nowrap">
                  {pl.sellerOrderNo || "—"}
                </td>

                {/* Buyer */}
                <td className="p-3 text-gray-900 font-medium max-w-[200px] truncate">
                  {buyer.name || "—"}
                </td>

                {/* Quantity */}
                <td className="p-3 text-right font-medium text-gray-900 whitespace-nowrap">
                  {Number(pl.totalQuantity || 0).toLocaleString("en-US", {
                    minimumFractionDigits: 3,
                  })}
                </td>

                {/* Net / Gross Wt */}
                <td className="p-3 text-right font-bold text-gray-900 whitespace-nowrap">
                  <span>
                    {netWt.toLocaleString("en-US", { minimumFractionDigits: 3 })}
                  </span>
                  <span className="text-gray-400 font-normal mx-1">/</span>
                  <span>
                    {grossWt.toLocaleString("en-US", { minimumFractionDigits: 3 })}
                  </span>
                </td>

                {/* Status */}
                <td className="p-3 text-center whitespace-nowrap">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(
                      pl.status
                    )}`}
                  >
                    {pl.status || "Draft"}
                  </span>
                </td>

                {/* Actions */}
                <td
                  className="p-3 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-end gap-1">
                    {showView && (
                      <button
                        type="button"
                        title="Preview A4 Document"
                        onClick={() => onPreview(pl)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    )}

                    {showPrint && (
                      <button
                        type="button"
                        title="Print Packing List"
                        onClick={() => onPrint(pl)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                    )}

                    {showDownload && (
                      <button
                        type="button"
                        title="Download PDF"
                        onClick={() => onDownload(pl)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    )}

                    {showEdit && (
                      <button
                        type="button"
                        disabled={isLocked}
                        title={
                          isLocked
                            ? `Locked: Commercial Invoice ${pl.lockedByInvoiceNumber || ""} has already been generated`
                            : pl.isLockedByInvoice
                              ? `Edit Packing List (Invoice ${pl.lockedByInvoiceNumber || ""} generated — Super Admin Access)`
                              : "Edit Packing List"
                        }
                        onClick={() => !isLocked && router.push(`/documents/packing-lists/${pl.id}/edit`)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    )}

                    {showUpdate && isLinkedToStuffing && onRegenerate && (
                      <button
                        type="button"
                        title={
                          isLocked
                            ? `Locked: Commercial Invoice ${pl.lockedByInvoiceNumber || ""} has already been generated`
                            : pl.isLockedByInvoice
                              ? `Regenerate from Stuffing Execution (Invoice ${pl.lockedByInvoiceNumber || ""} generated — Super Admin Access)`
                              : "Regenerate from Stuffing Execution"
                        }
                        disabled={isRegenerating || isLocked}
                        onClick={() => !isLocked && onRegenerate(pl)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${isRegenerating ? "animate-spin text-emerald-600" : ""}`}
                        />
                      </button>
                    )}

                    {showDelete && (
                      <button
                        type="button"
                        disabled={isLocked}
                        title={
                          isLocked
                            ? `Locked: Commercial Invoice ${pl.lockedByInvoiceNumber || ""} has already been generated`
                            : pl.isLockedByInvoice
                              ? `Delete Packing List (Invoice ${pl.lockedByInvoiceNumber || ""} generated — Super Admin Access)`
                              : "Delete Packing List"
                        }
                        onClick={() => !isLocked && onDelete(pl)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
