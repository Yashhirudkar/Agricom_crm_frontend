import React from "react";
import { useRouter } from "next/navigation";
import { currencies } from "@/constants/currenciesData";
import { Eye, Pencil, Trash2, Briefcase, FolderOpen, Ship, Copy } from "lucide-react";
import { toast } from "sonner";
import ContractStatusBadge from "./ContractStatusBadge";
import { purchaseContractApi } from "@/modules/purchase-contracts/services/purchaseContractApi";
import { copyToClipboard } from "@/utils/clipboard";

export default function ContractsTable({ contracts, loading, onView, onEdit, onDelete, onDocuments, onExecutePurchase, onSortBusinessReference }) {
  const router = useRouter();

  const handleCopyReference = async (event, reference) => {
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
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <div className="h-8 w-8 rounded-full border-2 border-[#007aff] border-t-transparent animate-spin" />
        <p className="text-xs text-gray-400 font-semibold">Loading contracts...</p>
      </div>
    );
  }

  if (!contracts.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="h-14 w-14 rounded-2xl bg-blue-50 flex items-center justify-center mb-4">
          <svg className="h-7 w-7 text-[#007aff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-sm font-bold text-gray-700">No Contracts Found</p>
        <p className="text-xs text-gray-400 mt-1">Create your first sales contract to get started.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/60">
            {["Business Ref No.", "Contract No.", "Date", "Buyer", "Product", "Total Qty (MT)", "Documents", "Purchase Contract", "Contract Type", "Status", "Actions"].map(h => (
              <th key={h} className="px-4 py-3 text-left font-semibold text-gray-500 tracking-wide whitespace-nowrap">
                {h === "Business Ref No." && onSortBusinessReference ? <button type="button" onClick={onSortBusinessReference}>{h}</button> : h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {contracts.map((c) => {
            const buyerName = c.buyer?.name || c.buyer?.entityName || "—";
            return (
              <tr key={c.id} className="hover:bg-gray-50/70 transition-colors group">
              <td className="px-4 py-3 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <span>{c.businessReference || "—"}</span>
                  {c.businessReference && (
                    <button
                      type="button"
                      onClick={(event) => handleCopyReference(event, c.businessReference)}
                      className="text-gray-400 hover:text-indigo-600 transition-colors cursor-pointer"
                      title="Copy business reference"
                      aria-label="Copy business reference"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 font-mono font-bold text-[#007aff] whitespace-nowrap">
                {c.contractNumber}
              </td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                {c.contractDate ? new Date(c.contractDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
              </td>
              <td className="px-4 py-3 text-gray-800 font-medium">
                <span className="block max-w-[220px] truncate cursor-help" title={buyerName}>
                  {buyerName}
                </span>
              </td>
              <td className="px-4 py-3 text-gray-600 font-medium truncate max-w-[200px]" title={c.items?.map(i => i.product?.name).filter(Boolean).join(", ") || "—"}>
                {c.items?.map(i => i.product?.name).filter(Boolean).join(", ") || "—"}
              </td>
              <td className="px-4 py-3 text-gray-800 font-semibold tabular-nums">
                {Number(c.totalQuantity || 0).toLocaleString("en-IN")}
              </td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                {c.documents?.length > 0 ? (
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${(c.documentFiles?.length || 0) === c.documents?.length
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}>
                    {c.documentFiles?.length || 0} / {c.documents?.length}
                  </span>
                ) : (
                  <span className="text-[10px] text-gray-400 font-normal italic">None</span>
                )}
              </td>
              <td className="px-4 py-3">
                {c.purchaseContractStatus === 'FULL' || (Number(c.allocatedQty || 0) >= Number(c.totalQuantity || 0) && Number(c.allocatedQty || 0) > 0) ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 00-1.414 0L8 12.586 4.707 9.293a1 1 0 00-1.414 1.414l4 4a1 1 0 001.414 0l8-8a1 1 0 000-1.414z" clipRule="evenodd" /></svg>
                    Yes
                  </span>
                ) : c.purchaseContractStatus === 'PARTIAL' || (Number(c.allocatedQty || 0) > 0 && Number(c.allocatedQty || 0) < Number(c.totalQuantity || 0)) ? (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200 cursor-help"
                    title={`Allocated : ${c.allocatedQty} MT\nPending : ${c.remainingQty} MT`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                    {c.allocatedQty} / {c.totalQuantity} MT
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200">
                    <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                    No
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                {c.contractType || "—"}
              </td>
              <td className="px-4 py-3">
                <ContractStatusBadge status={c.status} />
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onView(c)}
                    className="p-1.5 text-gray-400 hover:text-[#007aff] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                    title="View"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onEdit(c)}
                    className="p-1.5 text-gray-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {c.documents?.length > 0 && (
                    <button
                      onClick={() => onDocuments?.(c)}
                      className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                      title="Manage Documents"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/sales/shipments?contractNo=${c.contractNumber}&search=${c.contractNumber}`);
                    }}
                    className="p-1.5 text-gray-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors cursor-pointer"
                    title="View Shipments"
                  >
                    <Ship className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={c.purchaseContractStatus === 'FULL'}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (c.purchaseContractStatus === 'FULL') return;
                      if (onExecutePurchase) {
                        onExecutePurchase(c);
                      } else {
                        try {
                          const res = await purchaseContractApi.create({ salesContractId: c.id });
                          const pcId = res.data?.id;
                          if (pcId) {
                            router.push(`/sales/purchase-contracts/${pcId}`);
                          }
                        } catch (err) {
                          console.error("Failed to open Purchase Contract workspace", err);
                        }
                      }
                    }}
                    className={`p-1.5 rounded-lg transition-colors ${
                      c.purchaseContractStatus === 'FULL'
                        ? 'text-gray-300 cursor-not-allowed opacity-50'
                        : 'text-gray-400 hover:text-purple-600 hover:bg-purple-50 cursor-pointer'
                    }`}
                    title={
                      c.purchaseContractStatus === 'FULL'
                        ? 'Fully allocated (0 MT remaining)'
                        : 'Execute + Workspace'
                    }
                  >
                    <Briefcase className={`h-4 w-4 ${c.purchaseContractStatus === 'FULL' ? 'text-gray-300' : 'text-purple-600'}`} />
                  </button>
                  {(c.status === "Draft" || c.status === "Cancelled") && (
                    <button
                      onClick={() => onDelete(c)}
                      className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Cancel"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
