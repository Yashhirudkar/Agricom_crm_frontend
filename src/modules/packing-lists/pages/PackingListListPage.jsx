"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, ClipboardList, Download, ShieldAlert } from "lucide-react";
import { usePackingLists } from "../hooks/usePackingLists";
import PackingListsTable from "../components/PackingListsTable";
import PackingListsFilter from "../components/PackingListsFilter";
import PackingListPreviewModal from "../components/PackingListPreviewModal";
import PackingListPrintDocument from "../components/PackingListPrintDocument";
import Pagination from "@/components/common/Pagination";
import { usePermissions } from "@/hooks/usePermissions";

export default function PackingListListPage() {
  const router = useRouter();
  const { hasPermission, hasAnyPermission, isSuperAdmin } = usePermissions();

  const canView =
    isSuperAdmin ||
    hasAnyPermission([
      "packing_list:view",
      "packing_list:create",
      "packing_list:update",
      "packing_list:print",
      "packing_list:download",
      "packing_list:delete",
      "shipments:view",
    ]);
  const canCreate = isSuperAdmin || hasPermission("packing_list:create");
  const canUpdate = isSuperAdmin || hasPermission("packing_list:update");
  const canDelete = isSuperAdmin || hasPermission("packing_list:delete");
  const canPrint = true;
  const canDownload = true;
  const canEdit = true;

  const {
    packingLists,
    total,
    totalPages,
    loading,
    pagination,
    setPagination,
    filters,
    setFilters,
    previewPackingList,
    setPreviewPackingList,
    previewLoading,
    printDocument,
    regeneratingId,
    handleRefresh,
    handleResetFilters,
    handlePreviewPackingList,
    handlePrintOrDownload,
    handleRegenerate,
    handleDelete,
    handleExportCsv,
  } = usePackingLists({ enabled: canView });

  if (!canView) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] p-6 text-center bg-white rounded-2xl border border-gray-100 m-4 sm:m-6">
        <ShieldAlert className="h-10 w-10 text-amber-500 mb-3" />
        <h2 className="text-base font-bold text-gray-900">Access Restricted</h2>
        <p className="text-xs text-gray-500 mt-1">
          You do not have permission to view Packing Lists.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden p-3 sm:p-4 lg:p-5 xl:p-6 max-w-[1700px] mx-auto space-y-3 print:p-0">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-blue-600" />
            Packing Lists
          </h1>
          <p className="text-xs text-gray-400 font-medium mt-0.5">
            Auto-generated export packing lists from ERP sales contracts, shipments, and stuffing executions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 min-h-[36px] border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            title="Export Packing Lists CSV"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className="px-3 py-1.5 min-h-[36px] border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => router.push("/documents/packing-lists/new")}
              className="px-3.5 py-1.5 min-h-[36px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl flex items-center gap-1.5 text-xs font-semibold shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>New Packing List</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Container Card */}
      <div className="flex min-h-0 flex-1 flex-col bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden print:hidden">
        <PackingListsFilter
          filters={filters}
          setFilters={setFilters}
          onReset={handleResetFilters}
          total={total}
        />

        <div className="flex-1 overflow-auto">
          <PackingListsTable
            packingLists={packingLists}
            loading={loading}
            regeneratingId={regeneratingId}
            isSuperAdmin={isSuperAdmin}
            canView={canView}
            canPrint={canPrint}
            canDownload={canDownload}
            canEdit={canEdit}
            canUpdate={canUpdate}
            canDelete={canDelete}
            onPreview={handlePreviewPackingList}
            onPrint={handlePrintOrDownload}
            onDownload={handlePrintOrDownload}
            onRegenerate={handleRegenerate}
            onDelete={handleDelete}
          />
        </div>

        <div className="border-t border-gray-100 print:hidden">
          <Pagination
            currentPage={pagination.page}
            totalPages={totalPages}
            onPageChange={(p) => setPagination((prev) => ({ ...prev, page: p }))}
            totalItems={total}
            itemsPerPage={pagination.limit}
            onLimitChange={(newLimit) =>
              setPagination((prev) => ({ ...prev, limit: newLimit, page: 1 }))
            }
            itemName="packing lists"
          />
        </div>
      </div>

      {/* Offscreen print renderer for direct table Print / Download actions */}
      {printDocument && (
        <div
          aria-hidden="true"
          className="fixed -left-[99999px] top-0 pointer-events-none opacity-0"
        >
          <PackingListPrintDocument
            packingList={printDocument}
            id="packing-list-hidden-print-area"
          />
        </div>
      )}

      {/* A4 Document Preview Modal */}
      {previewPackingList && (
        <PackingListPreviewModal
          isOpen={!!previewPackingList}
          packingList={previewPackingList}
          loading={previewLoading}
          canPrint={canPrint}
          canDownload={canDownload}
          onClose={() => setPreviewPackingList(null)}
        />
      )}
    </div>
  );
}
