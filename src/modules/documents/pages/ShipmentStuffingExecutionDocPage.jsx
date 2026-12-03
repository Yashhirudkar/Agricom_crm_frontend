"use client";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, AlertCircle, RefreshCw, FileSpreadsheet } from "lucide-react";
import { shipmentsApi } from "@/modules/shipments/services/shipmentsApi";
import ShipmentsFilter from "@/modules/shipments/components/ShipmentsFilter";
import DocumentsShipmentsTable from "../components/DocumentsShipmentsTable";
import ShipmentDetailsDrawer from "@/modules/shipments/components/ShipmentDetailsDrawer";
import ShipmentEditModal from "@/modules/shipments/components/ShipmentEditModal";
import ShipmentStuffingExecutionModal from "@/modules/shipments/components/ShipmentStuffingExecutionModal";
import ContractViewModal from "@/modules/sales-contracts/components/ContractViewModal";
import Pagination from "@/components/common/Pagination";
import { usePermissions } from "@/hooks/usePermissions";
import { validateCombinedSelection } from "../utils/stuffingInvoiceSelection";
import {
  isRowEligibleForDocumentSelection,
  validateCombinedPackingListSelection,
} from "../utils/stuffingPackingListSelection";

export default function ShipmentStuffingExecutionDocPage({ contextContractNo }) {
  const router = useRouter();
  const { hasPermission } = usePermissions();

  // Sorting and pagination state
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    sortBy: "shipmentDate",
    sortOrder: "DESC",
  });

  // Filter state
  const [commonFilters, setCommonFilters] = useState({
    search: contextContractNo || "",
  });

  // Combined filters for subcomponents
  const filters = useMemo(() => {
    return {
      ...commonFilters,
      page: pagination.page,
      limit: pagination.limit,
      sortBy: pagination.sortBy,
      sortOrder: pagination.sortOrder,
      tab: "executed",
      status: "executed",
    };
  }, [commonFilters, pagination]);

  // Toast state
  const [toastMsg, setToastMsg] = useState(null);
  const showToast = (msg, type = "success") => {
    setToastMsg({ msg, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Data States
  const [shipments, setShipments] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Modal / Drawer Active States
  const [activeShipment, setActiveShipment] = useState(null); // Detail drawer target
  const [stuffingShipment, setStuffingShipment] = useState(null); // Stuffing execution modal target
  const [editShipment, setEditShipment] = useState(null); // Edit modal target
  const [viewContractId, setViewContractId] = useState(null); // Contract modal target
  const [selectedShipments, setSelectedShipments] = useState([]);
  const [selectedShipmentDetailsById, setSelectedShipmentDetailsById] = useState({});
  const selectedShipmentsRef = useRef([]);

  useEffect(() => {
    selectedShipmentsRef.current = selectedShipments;
  }, [selectedShipments]);

  const updateSelectedShipments = useCallback(
    (updaterOrNextIds) => {
      const prevIds = selectedShipmentsRef.current;
      const resolvedNext =
        typeof updaterOrNextIds === "function"
          ? updaterOrNextIds(prevIds)
          : updaterOrNextIds;
      const normalizedNext = Array.isArray(resolvedNext) ? resolvedNext : [];
      selectedShipmentsRef.current = normalizedNext;
      setSelectedShipments(normalizedNext);
      setSelectedShipmentDetailsById((prevDetails) => {
        const selectedSet = new Set(normalizedNext.map(Number));
        if (selectedSet.size === 0) {
          return Object.keys(prevDetails).length === 0 ? prevDetails : {};
        }
        const nextDetails = {};
        for (const id of selectedSet) {
          const match = shipments.find((s) => Number(s.id) === id);
          if (match) {
            nextDetails[id] = match;
          } else if (prevDetails[id]) {
            nextDetails[id] = prevDetails[id];
          }
        }
        return nextDetails;
      });
    },
    [shipments],
  );

  const selectedShipmentObjects = useMemo(
    () =>
      selectedShipments
        .map(
          (id) =>
            shipments.find((s) => Number(s.id) === Number(id)) ||
            selectedShipmentDetailsById[Number(id)],
        )
        .filter(Boolean),
    [selectedShipments, selectedShipmentDetailsById, shipments],
  );

  const showSelectionValidationError = useCallback((message) => {
    setToastMsg({ msg: message, type: "error" });
    setTimeout(() => setToastMsg(null), 3500);
    toast.error(message);
  }, []);

  const invoiceSelectionValidation = useMemo(
    () => validateCombinedSelection(selectedShipmentObjects),
    [selectedShipmentObjects],
  );

  const packingListSelectionValidation = useMemo(
    () => validateCombinedPackingListSelection(selectedShipmentObjects),
    [selectedShipmentObjects],
  );

  const canCreatePackingList = hasPermission("packing_list:create");

  const handleGenerateCombinedInvoice = () => {
    const selectedObjs =
      selectedShipmentObjects.length === selectedShipments.length
        ? selectedShipmentObjects
        : shipments.filter((s) => selectedShipments.includes(s.id));

    if (selectedObjs.length === 0) return;

    const validation = validateCombinedSelection(selectedObjs);
    if (!validation.valid) {
      if (validation.message) {
        showSelectionValidationError(validation.message);
      }
      return;
    }

    // Existing single stuffing / single shipment flow (unchanged)
    if (selectedObjs.length === 1) {
      const single = selectedObjs[0];
      if (single.stuffingGroupId) {
        router.push(
          `/documents/export-invoices/new?stuffingGroupId=${single.stuffingGroupId}`,
        );
      } else {
        router.push(`/documents/export-invoices/new?shipmentId=${single.id}`);
      }
      return;
    }

    router.push(
      `/documents/export-invoices/new?stuffingIds=${validation.stuffingIds.join(",")}`,
    );
  };

  const handleGenerateCombinedPackingList = () => {
    const selectedObjs =
      selectedShipmentObjects.length === selectedShipments.length
        ? selectedShipmentObjects
        : shipments.filter((s) => selectedShipments.includes(s.id));

    if (selectedObjs.length === 0) return;

    const validation = validateCombinedPackingListSelection(selectedObjs);
    if (!validation.valid) {
      if (validation.message) {
        showSelectionValidationError(validation.message);
      }
      return;
    }

    if (selectedObjs.length === 1) {
      const single = selectedObjs[0];
      if (single.stuffingGroupId) {
        router.push(
          `/documents/packing-lists/new?stuffingGroupId=${single.stuffingGroupId}`,
        );
      } else {
        router.push(`/documents/packing-lists/new?shipmentId=${single.id}`);
      }
      return;
    }

    router.push(
      `/documents/packing-lists/new?stuffingIds=${validation.stuffingIds.join(",")}`,
    );
  };

  // Filter update handler preserving pagination & filters
  const handleSetFilters = useCallback((updater) => {
    const currentCombined = {
      ...commonFilters,
      page: pagination.page,
      limit: pagination.limit,
      sortBy: pagination.sortBy,
      sortOrder: pagination.sortOrder,
      tab: "executed",
    };
    const next = typeof updater === "function" ? updater(currentCombined) : updater;

    const nextCommon = { ...commonFilters };
    const nextPagination = { ...pagination };
    let paginationChanged = false;

    ["page", "limit", "sortBy", "sortOrder"].forEach((field) => {
      if (next[field] !== undefined && next[field] !== pagination[field]) {
        nextPagination[field] = next[field];
        paginationChanged = true;
      }
    });

    let commonChanged = false;
    Object.keys(next).forEach((key) => {
      if (!["page", "limit", "sortBy", "sortOrder", "tab"].includes(key)) {
        if (next[key] !== nextCommon[key]) {
          nextCommon[key] = next[key];
          commonChanged = true;
        }
      }
    });

    if (commonChanged) {
      nextPagination.page = 1;
      setCommonFilters(nextCommon);
      setPagination(nextPagination);
    } else if (paginationChanged) {
      setPagination(nextPagination);
    }
  }, [commonFilters, pagination]);

  const handleResetFilters = () => {
    setCommonFilters({
      search: "",
    });
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // API Fetches
  const fetchShipments = useCallback(async (opts = {}) => {
    if (!opts?.silent) {
      setLoading(true);
    }
    try {
      const queryParams = {
        ...commonFilters,
        page: pagination.page,
        limit: pagination.limit,
        sortBy: pagination.sortBy,
        sortOrder: pagination.sortOrder,
        tab: "executed",
        status: "executed",
      };
      const res = await shipmentsApi.getShipments(queryParams);
      if (res?.data) {
        const freshRows = res.data.data || [];
        setShipments(freshRows);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 0);
        const freshById = new Map(freshRows.map((r) => [Number(r.id), r]));
        setSelectedShipments((prevIds) =>
          prevIds.filter((id) => {
            const fresh = freshById.get(Number(id));
            return fresh ? isRowEligibleForDocumentSelection(fresh) : true;
          }),
        );
        setSelectedShipmentDetailsById((prevDetails) => {
          if (Object.keys(prevDetails).length === 0) return prevDetails;
          let updated = false;
          const nextDetails = { ...prevDetails };
          for (const row of freshRows) {
            const rId = Number(row?.id);
            if (rId && nextDetails[rId]) {
              if (!isRowEligibleForDocumentSelection(row)) {
                delete nextDetails[rId];
              } else {
                nextDetails[rId] = row;
              }
              updated = true;
            }
          }
          return updated ? nextDetails : prevDetails;
        });
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to load completed shipments", "error");
    } finally {
      if (!opts?.silent) {
        setLoading(false);
      }
    }
  }, [pagination, commonFilters]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const response = await shipmentsApi.exportExcel({
        ...commonFilters,
        tab: "executed",
        status: "executed",
        sortBy: pagination.sortBy,
        sortOrder: pagination.sortOrder,
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `shipment-stuffing-execution.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to export shipments", error);
      showToast("Failed to export shipments", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleSortBusinessReference = () => {
    setPagination((prev) => ({
      ...prev,
      sortBy: "businessReference",
      sortOrder: prev.sortBy === "businessReference" && prev.sortOrder === "ASC" ? "DESC" : "ASC",
      page: 1,
    }));
  };

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchShipments();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchShipments]);

  // RBAC Permission Guard
  if (!hasPermission("shipment_stuffing_execution:view")) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900">403 Access Denied</h1>
          <p className="mt-2 text-sm text-slate-500">
            You do not have permission to view Shipment Stuffing Execution Documents.
          </p>
        </div>
      </div>
    );
  }

  const statsConfig = [
    { label: "Completed Executions", value: total, badgeColor: "bg-[#007aff]" },
  ];

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden p-3 sm:p-4 lg:p-5 xl:p-6 max-w-[1700px] mx-auto space-y-2 lg:space-y-3 print:p-0 print:shadow-none">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed top-5 right-5 z-[500] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white transition-all animate-in fade-in slide-in-from-top-4 duration-300 ${
            toastMsg.type === "error" ? "bg-red-500" : "bg-green-500"
          }`}
        >
          {toastMsg.type === "error" ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4 hidden" />
          )}
          {toastMsg.msg}
        </div>
      )}

      {/* Header section */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 print:hidden">
        <div className="min-w-0">
          <h1 className="text-xl max-sm:text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <FileText className="h-5.5 w-5.5 text-[#007aff]" />
            Shipment Stuffing Execution
          </h1>
          <p className="text-xs text-gray-400 font-medium mt-0.5 max-w-3xl">
            View, track, and manage stuffing execution documentation for completed shipments.
          </p>
        </div>
        <div className="flex w-full lg:w-auto items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            className="flex-1 lg:flex-none max-sm:flex-none max-sm:w-8 max-sm:px-0 justify-center px-3 py-1.5 min-h-[32px] sm:min-h-[36px] border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-lg lg:rounded-xl flex items-center gap-1.5 text-[12px] sm:text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {exporting ? "Exporting..." : "Export Excel"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fetchShipments()}
            className="flex-1 lg:flex-none max-sm:flex-none max-sm:w-8 max-sm:px-0 justify-center px-3 py-1.5 min-h-[32px] sm:min-h-[36px] border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-lg lg:rounded-xl flex items-center gap-1.5 text-[12px] sm:text-xs font-semibold cursor-pointer transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Refresh Registry</span>
          </button>
        </div>
      </div>

      {/* Main Container Card: Unified Filter, Table and Pagination */}
      <div className="flex min-h-0 flex-1 flex-col bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden print:border-none">
        <div className="print:hidden">
          <ShipmentsFilter
            filters={filters}
            setFilters={handleSetFilters}
            activeTab="executed"
            statsConfig={statsConfig}
            onReset={handleResetFilters}
            total={total}
            selectedShipments={selectedShipments}
            onGenerateInvoice={handleGenerateCombinedInvoice}
            canGenerateInvoice={invoiceSelectionValidation.valid}
            generateInvoiceDisabledReason={invoiceSelectionValidation.message || ""}
            onGeneratePackingList={
              canCreatePackingList ? handleGenerateCombinedPackingList : undefined
            }
            canGeneratePackingList={packingListSelectionValidation.valid}
            generatePackingListDisabledReason={
              packingListSelectionValidation.message || ""
            }
            onDeselect={() => updateSelectedShipments([])}
          />
        </div>

        <DocumentsShipmentsTable
          shipments={shipments}
          loading={loading}
          selectedShipments={selectedShipments}
          selectedRowObjects={selectedShipmentObjects}
          setSelectedShipments={updateSelectedShipments}
          onValidationError={showSelectionValidationError}
          onRowClick={(s) => setActiveShipment(s)}
          onSortBusinessReference={handleSortBusinessReference}
          onOpenDocument={(s) => setStuffingShipment(s)}
        />

        <div className="print:hidden">
          <Pagination
            currentPage={pagination.page}
            totalPages={totalPages}
            onPageChange={(p) =>
              setPagination((prev) => ({
                ...prev,
                page: p,
              }))
            }
            totalItems={total}
            itemsPerPage={pagination.limit}
            onLimitChange={(newLimit) =>
              setPagination((prev) => ({
                ...prev,
                limit: newLimit,
                page: 1,
              }))
            }
            itemName="shipments"
          />
        </div>
      </div>

      {/* Shipment Details Drawer (Commercial Document) */}
      {activeShipment && (
        <ShipmentDetailsDrawer
          shipment={activeShipment}
          onClose={() => setActiveShipment(null)}
          onViewContract={(id) => setViewContractId(id)}
        />
      )}

      {/* Shipment Stuffing Execution Modal (Reused Component) */}
      {stuffingShipment && (
        <ShipmentStuffingExecutionModal
          isOpen={!!stuffingShipment}
          shipment={stuffingShipment}
          shipments={
            stuffingShipment?.stuffingGroupShipments?.length > 1
              ? stuffingShipment.stuffingGroupShipments
              : undefined
          }
          onClose={() => setStuffingShipment(null)}
          onSaveSuccess={() => {
            setStuffingShipment(null);
            fetchShipments();
            showToast("Stuffing execution document saved successfully", "success");
          }}
        />
      )}

      {/* Shipment Edit Modal */}
      {editShipment && (
        <ShipmentEditModal
          shipment={editShipment}
          isOpen={editShipment !== null}
          onClose={() => setEditShipment(null)}
          onSaveSuccess={() => {
            fetchShipments();
          }}
        />
      )}

      {/* Contract Details Modal */}
      {viewContractId && (
        <ContractViewModal
          contractId={viewContractId}
          onClose={() => setViewContractId(null)}
        />
      )}
    </div>
  );
}

