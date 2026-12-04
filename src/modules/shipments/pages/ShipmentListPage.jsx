"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  RefreshCw,
  ChevronRight,
  Boxes,
  FileSpreadsheet,
} from "lucide-react";
import { shipmentsApi } from "../services/shipmentsApi";
import { purchaseContractApi } from "@/modules/purchase-contracts/services/purchaseContractApi";
import ShipmentsFilter from "../components/ShipmentsFilter";
import ShipmentsTable from "../components/ShipmentsTable";
import ShipmentDetailsDrawer from "../components/ShipmentDetailsDrawer";
import ShipmentEditModal from "../components/ShipmentEditModal";
import ContractViewModal from "@/modules/sales-contracts/components/ContractViewModal";
import DocumentUploadDrawer from "@/modules/sales-contracts/components/DocumentUploadDrawer";
import Pagination from "@/components/common/Pagination";
import ShipmentCargoReadinessModal from "../components/ShipmentCargoReadinessModal";
import FreightAllocationDrawer from "../components/FreightAllocationDrawer";
import ShipmentStuffingExecutionModal from "../components/ShipmentStuffingExecutionModal";
import {
  getSelectedRailSiblingIdsForShipment,
  isFreightAllocatedForShipment,
  isFreightRequiredForShipment,
  isRailOriginTransportShipment,
  openShipmentFreightWorkflow,
} from "../utils/freightRuleEngine";
import {
  hasLinkedPurchaseContract,
  isEligibleForMultiShipmentExecution,
  resolveSelectedShipmentsForExecution,
} from "../utils/multiShipmentExecution";

function logMultiShipmentContractValidationError(
  contextLabel,
  shipmentList = [],
  comparedContractIds = new Set(),
  extra = {},
) {
  console.warn(
    `[${contextLabel}] Multi-shipment Sales Contract validation failed:`,
    {
      comparedContractIds: Array.from(comparedContractIds || []),
      ...extra,
      shipments: (Array.isArray(shipmentList) ? shipmentList : []).map(
        (shipment) => ({
          shipmentId: shipment?.id ?? null,
          shipmentReference: shipment?.shipmentReference ?? null,
          salesContractId: shipment?.salesContractId ?? null,
          salesContractObjId: shipment?.salesContract?.id ?? null,
          comparedSalesContractId: Number(
            shipment?.salesContractId || shipment?.salesContract?.id || 0,
          ),
          salesContractNo:
            shipment?.salesContractNo ||
            shipment?.salesContract?.contractNumber ||
            null,
          businessReference:
            shipment?.businessReference ||
            shipment?.businessTransaction?.businessReference ||
            null,
          purchaseContractNo: shipment?.purchaseContractNo ?? null,
        }),
      ),
    },
  );
}

export default function ShipmentListPage({
  preSelectedShipmentId,
  preOpenCargo,
  preOpenFreight,
  contextContractNo,
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("pending");

  const [tabParams, setTabParams] = useState({
    pending: {
      page: 1,
      limit: 10,
      sortBy: "shipmentDate",
      sortOrder: "ASC",
    },
    executed: {
      page: 1,
      limit: 10,
      sortBy: "shipmentDate",
      sortOrder: "DESC",
    },
  });

  const [commonFilters, setCommonFilters] = useState({
    search: contextContractNo || "",
  });

  const [tabCounts, setTabCounts] = useState({
    pending: 0,
    executed: 0,
  });

  const filters = useMemo(() => {
    const currentTabParams = tabParams[activeTab] || {
      page: 1,
      limit: 10,
      sortBy: "shipmentDate",
      sortOrder: "ASC",
    };
    return {
      ...commonFilters,
      page: currentTabParams.page,
      limit: currentTabParams.limit,
      sortBy: currentTabParams.sortBy,
      sortOrder: currentTabParams.sortOrder,
      tab: activeTab,
      status: activeTab,
    };
  }, [commonFilters, tabParams, activeTab]);

  const [toastMsg, setToastMsg] = useState(null);
  const showToast = (msg, type = "success") => {
    setToastMsg({ msg, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleOpenCargoAllocation = (shipment) => {
    setCargoShipment(shipment);
  };

  const handleReadinessSuccess = () => {
    setCargoShipment(null);
    fetchShipments();
    fetchStats();
    showToast("Cargo Allocation updated successfully.", "success");
  };

  // Data States
  const [shipments, setShipments] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Stats State
  const [stats, setStats] = useState({
    total: 0,
    today: 0,
    upcoming: 0,
    delayed: 0,
    inTransit: 0,
    pendingDocuments: 0,
    totalContainers: 0,
    totalQuantity: 0,
  });

  // Modal / Drawer Active States
  const [activeShipment, setActiveShipment] = useState(null);
  const [cargoShipment, setCargoShipment] = useState(null);
  const [freightShipment, setFreightShipment] = useState(null);
  const [stuffingShipments, setStuffingShipments] = useState([]);
  const [queuedStuffingShipments, setQueuedStuffingShipments] = useState([]);
  const [editShipment, setEditShipment] = useState(null);
  const [viewContractId, setViewContractId] = useState(null);
  const [docContract, setDocContract] = useState(null);
  const [selectedShipments, setSelectedShipments] = useState([]);
  const [selectedShipmentDetailsById, setSelectedShipmentDetailsById] =
    useState({});
  const [executingBulk, setExecutingBulk] = useState(false);

  const updateSelectedShipments = (updaterOrNextIds) => {
    const nextIds =
      typeof updaterOrNextIds === "function"
        ? updaterOrNextIds(selectedShipments)
        : updaterOrNextIds;
    const normalizedNext = Array.isArray(nextIds) ? nextIds : [];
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
  };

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

  const handleOpenShipmentFreightWorkflow = useCallback(
    (targetShipment) => {
      const selectedRailSiblingIds = getSelectedRailSiblingIdsForShipment(
        targetShipment,
        selectedShipmentObjects,
      );
      openShipmentFreightWorkflow(targetShipment, router, {
        selectedShipmentIds: selectedRailSiblingIds,
      });
    },
    [selectedShipmentObjects, router],
  );

  const handleExecuteStuffingFromRowOrDrawer = (clickedShipment) => {
    const resolved = resolveSelectedShipmentsForExecution(
      clickedShipment,
      selectedShipmentObjects,
    );
    if (resolved.length > 0) {
      setQueuedStuffingShipments([]);
      setStuffingShipments(resolved);
    }
  };

  const handleExecuteWorkspace = async () => {
    if (executingBulk) return;

    const selectedObjs = shipments.filter((s) =>
      selectedShipments.includes(s.id),
    );
    const selectedForBulk =
      selectedShipmentObjects.length === selectedShipments.length
        ? selectedShipmentObjects
        : selectedObjs;

    if (selectedForBulk.length === 0) return;

    setExecutingBulk(true);
    try {
      const salesContractId =
        selectedForBulk[0]?.salesContractId ||
        selectedForBulk[0]?.salesContract?.id;
      if (!salesContractId) {
        logMultiShipmentContractValidationError(
          "ExecuteWorkspace",
          selectedForBulk,
          new Set(),
          {
            selectedShipmentIds: selectedShipments,
            reason: "Missing salesContractId on first selected shipment",
          },
        );
        showToast(
          "Could not determine Sales Contract for selected shipments",
          "error",
        );
        return;
      }

      const selectedContractIds = new Set(
        selectedForBulk.map((shipment) =>
          Number(shipment.salesContractId || shipment.salesContract?.id || 0),
        ),
      );
      if (selectedContractIds.has(0) || selectedContractIds.size !== 1) {
        logMultiShipmentContractValidationError(
          "ExecuteWorkspace",
          selectedForBulk,
          selectedContractIds,
          {
            selectedShipmentIds: selectedShipments,
            reason: "Multiple or mismatched Sales Contracts selected",
          },
        );
        showToast(
          "Execute Workspace can only include shipments from one Sales Contract.",
          "error",
        );
        return;
      }

      const targetIds = Array.from(
        new Set(
          selectedForBulk
            .map((s) => Number(s.id))
            .filter((id) => Number.isSafeInteger(id) && id > 0),
        ),
      );
      const shipmentQuery =
        targetIds.length > 1
          ? `?shipmentIds=${targetIds.join(",")}`
          : `?shipmentId=${targetIds[0]}`;

      // 1. Purchase Contract available?
      const allHaveLinkedPc = selectedForBulk.every(hasLinkedPurchaseContract);
      if (!allHaveLinkedPc) {
        const existingPurchaseContractsResponse =
          await purchaseContractApi.getAll({
            salesContractId: Number(salesContractId),
            page: 1,
            limit: 100,
          });
        const purchaseContractResponseData =
          existingPurchaseContractsResponse?.data;
        const existingPurchaseContracts = Array.isArray(
          purchaseContractResponseData?.data,
        )
          ? purchaseContractResponseData.data
          : Array.isArray(purchaseContractResponseData)
            ? purchaseContractResponseData
            : [];

        if (existingPurchaseContracts.length === 0) {
          const createRes = await purchaseContractApi.create({
            salesContractId: Number(salesContractId),
            shipmentIds: targetIds,
          });
          const createdPc = createRes?.data?.data || createRes?.data;
          if (createdPc?.id) {
            router.push(
              `/sales/purchase-contracts/${createdPc.id}${shipmentQuery}`,
            );
            return;
          }
          showToast(
            "Purchase Contract created, opening Purchase Contracts list.",
            "success",
          );
          router.push("/sales/purchase-contracts");
          return;
        }

        const targetPc =
          existingPurchaseContracts.find((pc) => pc?.status === "Draft") ||
          existingPurchaseContracts[0];
        const hasMissingShipmentPcLink = selectedForBulk.some(
          (s) =>
            !hasLinkedPurchaseContract(s) &&
            !s.cargoReady &&
            !s.freightReady &&
            !s.readyForShipment,
        );
        if (
          targetPc?.id &&
          (targetPc.status === "Draft" || hasMissingShipmentPcLink)
        ) {
          router.push(
            `/sales/purchase-contracts/${targetPc.id}${shipmentQuery}`,
          );
          return;
        }
      }

      // 2. Cargo Allocation complete?
      const pendingCargoShipments = selectedForBulk.filter(
        (shipment) => !shipment?.cargoReady,
      );
      if (pendingCargoShipments.length > 0) {
        const targetCargoShipment = pendingCargoShipments[0];
        handleOpenCargoAllocation(targetCargoShipment);
        if (pendingCargoShipments.length > 1) {
          showToast(
            `Cargo Allocation is pending for ${pendingCargoShipments.length} shipments. Opening Cargo Allocation for ${targetCargoShipment.shipmentReference || `SHP-${targetCargoShipment.id}`}.`,
            "success",
          );
        }
        return;
      }

      // 3. Freight Allocation complete?
      const pendingFreightShipments = selectedForBulk.filter(
        (shipment) =>
          isFreightRequiredForShipment(shipment) &&
          !isFreightAllocatedForShipment(shipment),
      );
      if (pendingFreightShipments.length > 0) {
        const targetFreightShipment = pendingFreightShipments[0];
        const isSharedRailFreight =
          selectedForBulk.length > 1 &&
          selectedForBulk.every(
            (s) =>
              isRailOriginTransportShipment(s) &&
              isFreightRequiredForShipment(s),
          );
        openShipmentFreightWorkflow(
          targetFreightShipment,
          router,
          isSharedRailFreight
            ? { selectedShipmentIds: targetIds }
            : undefined,
        );
        if (pendingFreightShipments.length > 1 && !isSharedRailFreight) {
          showToast(
            `Freight Allocation is pending for ${pendingFreightShipments.length} shipments. Opening Transport Workspace for ${targetFreightShipment.shipmentReference || `SHP-${targetFreightShipment.id}`}.`,
            "success",
          );
        }
        return;
      }

      // 4. Shipment Ready?
      const unreadyShipments = selectedForBulk.filter(
        (shipment) =>
          !(shipment.canExecute === true || shipment.readyForShipment === true),
      );
      if (unreadyShipments.length > 0) {
        const blockedByManualOverride = unreadyShipments.find(
          (shipment) =>
            shipment?.isManualOverride &&
            shipment?.manualReadyOverride === false,
        );
        showToast(
          blockedByManualOverride?.manualReadyReason
            ? `Blocked by manual override: ${blockedByManualOverride.manualReadyReason}`
            : "Cannot execute: Selected shipment(s) are not ready for execution.",
          "error",
        );
        return;
      }

      if (
        selectedForBulk.length === 1 ||
        isEligibleForMultiShipmentExecution(selectedForBulk)
      ) {
        setQueuedStuffingShipments([]);
        setStuffingShipments(selectedForBulk);
        return;
      }

      setQueuedStuffingShipments(selectedForBulk.slice(1));
      setStuffingShipments([selectedForBulk[0]]);
    } catch (err) {
      console.error("Failed to execute workspace", err);
      showToast(
        err?.response?.data?.message || "Failed to execute workspace",
        "error",
      );
    } finally {
      setExecutingBulk(false);
    }
  };

  // Tab change handler
  const handleTabChange = (newTab) => {
    if (newTab === activeTab) return;
    setActiveTab(newTab);
    setSelectedShipments([]);
  };

  // Filter update handler preserving tab pagination & shared filters
  const handleSetFilters = useCallback(
    (updater) => {
      const currentTabParams = tabParams[activeTab] || {
        page: 1,
        limit: 10,
        sortBy: "shipmentDate",
        sortOrder: "ASC",
      };
      const currentCombined = {
        ...commonFilters,
        page: currentTabParams.page,
        limit: currentTabParams.limit,
        sortBy: currentTabParams.sortBy,
        sortOrder: currentTabParams.sortOrder,
        tab: activeTab,
      };
      const next =
        typeof updater === "function" ? updater(currentCombined) : updater;

      const nextCommon = { ...commonFilters };
      const nextTabParams = { ...tabParams };
      let tabParamChanged = false;

      ["page", "limit", "sortBy", "sortOrder"].forEach((field) => {
        if (
          next[field] !== undefined &&
          next[field] !== currentTabParams[field]
        ) {
          nextTabParams[activeTab] = {
            ...nextTabParams[activeTab],
            [field]: next[field],
          };
          tabParamChanged = true;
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
        nextTabParams[activeTab] = {
          ...nextTabParams[activeTab],
          page: 1,
        };
        setCommonFilters(nextCommon);
        setTabParams(nextTabParams);
      } else if (tabParamChanged) {
        setTabParams(nextTabParams);
      }
    },
    [activeTab, commonFilters, tabParams],
  );

  // API Fetches
  const fetchShipments = useCallback(
    async (opts = {}) => {
      if (!opts?.silent) {
        setLoading(true);
      }
      try {
        const currentTabParams = tabParams[activeTab] || {
          page: 1,
          limit: 10,
          sortBy: "shipmentDate",
          sortOrder: "ASC",
        };
        const queryParams = {
          ...commonFilters,
          page: currentTabParams.page,
          limit: currentTabParams.limit,
          sortBy: currentTabParams.sortBy,
          sortOrder: currentTabParams.sortOrder,
          tab: activeTab,
          status: activeTab,
        };
        const res = await shipmentsApi.getShipments(queryParams);
        if (res?.data) {
          const freshRows = res.data.data || [];
          setShipments(freshRows);
          setSelectedShipmentDetailsById((prevDetails) => {
            if (Object.keys(prevDetails).length === 0) return prevDetails;
            let updated = false;
            const nextDetails = { ...prevDetails };
            for (const row of freshRows) {
              const rowId = Number(row?.id);
              if (rowId && nextDetails[rowId]) {
                nextDetails[rowId] = row;
                updated = true;
              }
            }
            return updated ? nextDetails : prevDetails;
          });
          setTotal(res.data.total || 0);
          setTotalPages(res.data.totalPages || 0);
          if (
            res.data.pendingCount !== undefined &&
            res.data.executedCount !== undefined
          ) {
            setTabCounts({
              pending: res.data.pendingCount,
              executed: res.data.executedCount,
            });
          }
        }
      } catch (err) {
        console.error(err);
        showToast("Failed to load shipments registry", "error");
      } finally {
        if (!opts?.silent) {
          setLoading(false);
        }
      }
    },
    [activeTab, tabParams, commonFilters],
  );

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const currentTabConfig = tabParams[activeTab] || {
        sortBy: "shipmentDate",
        sortOrder: "ASC",
      };
      const response = await shipmentsApi.exportExcel({
        ...commonFilters,
        tab: activeTab,
        status: activeTab,
        sortBy: currentTabConfig.sortBy,
        sortOrder: currentTabConfig.sortOrder,
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${activeTab}-shipments.xlsx`;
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

  const fetchStats = async () => {
    try {
      const res = await shipmentsApi.getStats(commonFilters);
      if (res?.data) {
        setStats(res.data);
        if (
          res.data.pendingCount !== undefined &&
          res.data.executedCount !== undefined
        ) {
          setTabCounts((prev) => ({
            pending: res.data.pendingCount ?? prev.pending,
            executed: res.data.executedCount ?? prev.executed,
          }));
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleShipmentExecuted = (executedShipment) => {
    if (activeTab === "pending") {
      setShipments((prev) => prev.filter((s) => s.id !== executedShipment.id));
      setTotal((prev) => Math.max(0, prev - 1));
    }
    setTabCounts((prev) => ({
      pending: Math.max(0, prev.pending - 1),
      executed: prev.executed + 1,
    }));
    setStats((prev) => ({
      ...prev,
      pendingCount: Math.max(0, (prev.pendingCount || 1) - 1),
      executedCount: (prev.executedCount || 0) + 1,
    }));
    fetchShipments({ silent: true });
    fetchStats();
  };

  // Listen for custom shipment-executed event
  useEffect(() => {
    const handleCustomExecuted = (e) => {
      const executedId = e.detail?.shipmentId;
      if (executedId) {
        if (activeTab === "pending") {
          setShipments((prev) => prev.filter((s) => s.id !== executedId));
          setTotal((prev) => Math.max(0, prev - 1));
        }
        setTabCounts((prev) => ({
          pending: Math.max(0, prev.pending - 1),
          executed: prev.executed + 1,
        }));
        fetchShipments({ silent: true });
        fetchStats();
      }
    };

    window.addEventListener("shipment-executed", handleCustomExecuted);
    return () => {
      window.removeEventListener("shipment-executed", handleCustomExecuted);
    };
  }, [activeTab, fetchShipments]);

  // Trigger loading list and stats
  useEffect(() => {
    fetchShipments();
    fetchStats();
  }, [fetchShipments]);

  // Deep Link Selection Handler
  useEffect(() => {
    if (preSelectedShipmentId) {
      const loadPreselected = async () => {
        try {
          const res = await shipmentsApi.getShipments({
            limit: 100,
            page: 1,
            tab: "all",
          });
          if (res?.data?.data) {
            const match = res.data.data.find(
              (s) => String(s.id) === String(preSelectedShipmentId),
            );
            if (match) {
              const timelineRes = await shipmentsApi.getShipments({
                search: match.shipmentReference,
                tab: "all",
              });
              const resolved = timelineRes?.data?.data?.[0] || match;
              if (preOpenCargo) {
                handleOpenCargoAllocation(resolved);
              } else if (preOpenFreight) {
                openShipmentFreightWorkflow(resolved, router);
              } else {
                setActiveShipment(resolved);
              }
            }
          }
        } catch (e) {
          console.error("Failed to auto-open deep linked shipment", e);
        }
      };
      loadPreselected();
    }
  }, [preSelectedShipmentId, preOpenCargo, preOpenFreight, router]);

  // Reset Filters Handler
  const handleResetFilters = () => {
    setCommonFilters({
      search: "",
    });
    setTabParams({
      pending: { page: 1, limit: 10, sortBy: "shipmentDate", sortOrder: "ASC" },
      executed: {
        page: 1,
        limit: 10,
        sortBy: "shipmentDate",
        sortOrder: "DESC",
      },
    });
    setSelectedShipments([]);
    showToast("Filters cleared successfully");
  };

  const handlePrintSingleShipment = (shipment) => {
    showToast(`Preparing print layout for ${shipment.shipmentReference}...`);
    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
      <html>
        <head>
          <title>Shipment Print - ${shipment.shipmentReference}</title>
          <style>
            body { font-family: monospace; padding: 20px; line-height: 1.6; }
            h2 { border-bottom: 2px solid #000; padding-bottom: 10px; }
            .grid { display: grid; grid-template-cols: 1fr 1fr; gap: 20px; margin-top: 20px; }
            .item { font-size: 14px; margin-bottom: 8px; }
            .bold { font-weight: bold; }
          </style>
        </head>
        <body onload="window.print();window.close();">
          <h2>SHIPMENT DETAILED VOUCHER</h2>
          <div class="item"><span class="bold">Reference:</span> ${shipment.shipmentReference}</div>
          <div class="item"><span class="bold">Business Ref No.:</span> ${shipment.businessReference || shipment.businessTransaction?.businessReference || "—"}</div>
          <div class="item"><span class="bold">Shipment Date:</span> ${new Date(shipment.shipmentDate).toLocaleDateString()}</div>
          <div class="item"><span class="bold">Workflow Status:</span> ${shipment.status}</div>
          
          <div class="grid">
            <div>
              <h3>Commercial Info</h3>
              <div class="item"><span class="bold">Contract:</span> ${shipment.salesContract?.contractNumber}</div>
              <div class="item"><span class="bold">Buyer:</span> ${shipment.salesContract?.buyer?.entityName}</div>
              <div class="item"><span class="bold">Selling Rate:</span> ${shipment.ratePerMt} ${shipment.salesContract?.currencyCode}</div>
              <div class="item"><span class="bold">Purchase Rate:</span> ${shipment.purchaseRate} ${shipment.salesContract?.currencyCode}</div>
            </div>
            <div>
              <h3>Cargo Load</h3>
              <div class="item"><span class="bold">Quantity (MT):</span> ${shipment.quantity}</div>
              <div class="item"><span class="bold">Containers count:</span> ${shipment.noOfContainers}</div>
              <div class="item"><span class="bold">Port of Loading:</span> ${shipment.salesContract?.portOfLoading || "—"}</div>
              <div class="item"><span class="bold">Port of Discharge:</span> ${shipment.salesContract?.portOfDischarge || "—"}</div>
            </div>
          </div>
          <div class="item" style="margin-top: 40px;"><span class="bold">Remarks:</span> ${shipment.remarks || "—"}</div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Stat Card Display Setup
  const statsConfig = [
    {
      label: "Total Shipments",
      value: stats.total,
      badgeColor: "bg-blue-600",
    },
    { label: "Delayed", value: stats.delayed, badgeColor: "bg-red-600" },
  ];

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden p-4 md:p-6 max-w-[1700px] mx-auto space-y-4 print:p-0 print:shadow-none">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed top-5 right-5 z-[500] flex items-center gap-2 px-4 py-2.5 rounded-md shadow-md text-xs font-medium text-white ${toastMsg.type === "error" ? "bg-red-600" : "bg-emerald-600"
            }`}
        >
          {toastMsg.type === "error" && (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {toastMsg.msg}
        </div>
      )}

      {/* Smart Context Breadcrumb Banner */}
      {(preSelectedShipmentId || contextContractNo) && (
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 bg-blue-50 border border-blue-200 rounded-md text-xs font-medium text-blue-800 print:hidden">
          <Boxes className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          <span>Shipments Registry</span>
          {contextContractNo && (
            <>
              <ChevronRight className="h-3 w-3 text-blue-400" />
              <span className="font-semibold text-blue-900">
                {contextContractNo}
              </span>
            </>
          )}
          {preOpenCargo && (
            <span className="ml-auto px-2 py-0.5 rounded text-[11px] font-medium bg-white text-blue-700 border border-blue-200">
              Auto-Opening Cargo Allocation
            </span>
          )}
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-gray-900">
            Shipments Management
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Track and monitor shipment timeline states, documentation
            completeness, and operational workflow statuses.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-md text-xs font-medium cursor-pointer transition-colors disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-gray-500" />
            <span className="hidden sm:inline">
              {exporting ? "Exporting..." : "Export Excel"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fetchShipments()}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-md text-xs font-medium cursor-pointer transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5 text-gray-500" />
            <span className="hidden sm:inline">Refresh Registry</span>
          </button>
        </div>
      </div>

      {/* Unified Traditional Container: Tabs + Filter + Table + Pagination */}
      <div className="flex min-h-0 flex-1 flex-col bg-white rounded-lg border border-gray-200 overflow-hidden print:border-none">
        {/* Navigation Tabs */}
        <div className="bg-gray-50/80 border-b border-gray-200 px-4 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-1 -mb-px">
            <button
              type="button"
              onClick={() => handleTabChange("pending")}
              className={`px-3 py-3 text-xs font-medium whitespace-nowrap border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${activeTab === "pending"
                  ? "border-blue-600 text-blue-600 font-semibold"
                  : "border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300"
                }`}
            >
              <span>Pending</span>
              <span
                className={`px-1.5 py-0.5 text-[11px] rounded font-medium tabular-nums ${activeTab === "pending"
                    ? "bg-blue-50 text-blue-700"
                    : "bg-gray-200/70 text-gray-600"
                  }`}
              >
                {tabCounts.pending}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("executed")}
              className={`px-3 py-3 text-xs font-medium whitespace-nowrap border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${activeTab === "executed"
                  ? "border-blue-600 text-blue-600 font-semibold"
                  : "border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300"
                }`}
            >
              <span>Stuffed / Executed</span>
              <span
                className={`px-1.5 py-0.5 text-[11px] rounded font-medium tabular-nums ${activeTab === "executed"
                    ? "bg-blue-50 text-blue-700"
                    : "bg-gray-200/70 text-gray-600"
                  }`}
              >
                {tabCounts.executed}
              </span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="border-b border-gray-200 print:hidden">
          <ShipmentsFilter
            filters={filters}
            setFilters={handleSetFilters}
            activeTab={activeTab}
            statsConfig={statsConfig}
            onReset={handleResetFilters}
            total={total}
            selectedShipments={selectedShipments}
            onDeselect={() => setSelectedShipments([])}
            isExecutingBulk={executingBulk}
            onExecuteBulk={handleExecuteWorkspace}
          />
        </div>

        {/* Table */}
        <ShipmentsTable
          onRefresh={fetchShipments}
          onShipmentExecuted={handleShipmentExecuted}
          activeTab={activeTab}
          shipments={shipments}
          onSortBusinessReference={() =>
            setTabParams((current) => ({
              ...current,
              [activeTab]: {
                ...current[activeTab],
                sortBy: "businessReference",
                sortOrder:
                  current[activeTab]?.sortOrder === "ASC" ? "DESC" : "ASC",
                page: 1,
              },
            }))
          }
          loading={loading}
          selectedShipments={selectedShipments}
          setSelectedShipments={updateSelectedShipments}
          onRowClick={(s) => setActiveShipment(s)}
          onViewContract={(id) => setViewContractId(id)}
          onEditShipment={(s) => setEditShipment(s)}
          onManageDocuments={(contractObj) => setDocContract(contractObj)}
          onPrintShipment={handlePrintSingleShipment}
          onOpenCargoDrawer={handleOpenCargoAllocation}
          onOpenFreightWorkflow={handleOpenShipmentFreightWorkflow}
          onExecuteStuffing={handleExecuteStuffingFromRowOrDrawer}
          onOpenFreightDrawer={(s) => {
            if (
              isFreightRequiredForShipment(s) &&
              isFreightAllocatedForShipment(s)
            ) {
              setFreightShipment(s);
            }
          }}
        />

        {/* Footer Pagination */}
        <div className="print:hidden">
          <Pagination
            currentPage={tabParams[activeTab]?.page || 1}
            totalPages={totalPages}
            onPageChange={(p) =>
              setTabParams((prev) => ({
                ...prev,
                [activeTab]: { ...prev[activeTab], page: p },
              }))
            }
            totalItems={total}
            itemsPerPage={tabParams[activeTab]?.limit || 10}
            onLimitChange={(newLimit) =>
              setTabParams((prev) => ({
                ...prev,
                [activeTab]: { ...prev[activeTab], limit: newLimit, page: 1 },
              }))
            }
            itemName="shipments"
          />
        </div>
      </div>

      {/* Shipment Details Drawer */}
      {activeShipment && (
        <ShipmentDetailsDrawer
          shipment={activeShipment}
          onClose={() => setActiveShipment(null)}
          onViewContract={(id) => setViewContractId(id)}
          onOpenCargoDrawer={handleOpenCargoAllocation}
          onOpenFreightWorkflow={handleOpenShipmentFreightWorkflow}
          onExecuteStuffing={handleExecuteStuffingFromRowOrDrawer}
          onOpenFreightDrawer={(s) => {
            if (
              !isFreightRequiredForShipment(s) ||
              !isFreightAllocatedForShipment(s)
            )
              return;
            setFreightShipment(s);
          }}
        />
      )}

      {/* Cargo Allocation Modal */}
      {cargoShipment && (
        <ShipmentCargoReadinessModal
          key={cargoShipment.id}
          shipment={cargoShipment}
          onClose={() => setCargoShipment(null)}
          onSuccess={handleReadinessSuccess}
        />
      )}

      {/* Freight Allocation Drawer */}
      {freightShipment &&
        isFreightRequiredForShipment(freightShipment) &&
        isFreightAllocatedForShipment(freightShipment) && (
          <FreightAllocationDrawer
            shipment={freightShipment}
            onClose={() => setFreightShipment(null)}
            onEditShipment={(s) => setEditShipment(s)}
          />
        )}

      {/* Shipment Independent Edit Modal */}
      {editShipment && (
        <ShipmentEditModal
          shipment={editShipment}
          isOpen={editShipment !== null}
          onClose={() => setEditShipment(null)}
          onSaveSuccess={() => {
            fetchShipments();
            fetchStats();
          }}
        />
      )}

      {/* Contract Details Popup */}
      {viewContractId && (
        <ContractViewModal
          contractId={viewContractId}
          onClose={() => setViewContractId(null)}
        />
      )}

      {/* Shared / Multi-Shipment Stuffing Execution Modal */}
      {stuffingShipments.length > 0 && (
        <ShipmentStuffingExecutionModal
          key={stuffingShipments.map((s) => s.id).join("-")}
          isOpen={stuffingShipments.length > 0}
          shipment={stuffingShipments[0]}
          shipments={stuffingShipments}
          onClose={() => {
            setStuffingShipments([]);
            setQueuedStuffingShipments([]);
          }}
          onSaveSuccess={(data) => {
            const savedIds =
              Array.isArray(data?.shipmentIds) && data.shipmentIds.length > 0
                ? data.shipmentIds.map(Number)
                : stuffingShipments.map((s) => Number(s.id));
            const isCompleted = Boolean(
              data?.record?.stuffingStatus === "Completed" ||
              ["Executed", "Dispatched", "Completed"].includes(
                data?.shipmentStatus,
              ),
            );
            const [nextQueuedShipment, ...remainingQueuedShipments] =
              queuedStuffingShipments;
            setQueuedStuffingShipments(remainingQueuedShipments);
            setStuffingShipments(
              nextQueuedShipment ? [nextQueuedShipment] : [],
            );
            if (isCompleted && savedIds.length > 0) {
              const savedIdSet = new Set(savedIds);
              if (activeTab === "pending") {
                setShipments((prev) =>
                  prev.filter((s) => !savedIdSet.has(Number(s.id))),
                );
                setTotal((prev) => Math.max(0, prev - savedIds.length));
              }
              setTabCounts((prev) => ({
                pending: Math.max(0, prev.pending - savedIds.length),
                executed: prev.executed + savedIds.length,
              }));
              setStats((prev) => ({
                ...prev,
                pendingCount: Math.max(
                  0,
                  (prev.pendingCount || savedIds.length) - savedIds.length,
                ),
                executedCount: (prev.executedCount || 0) + savedIds.length,
              }));
              setSelectedShipments((prev) =>
                prev.filter((id) => !savedIdSet.has(Number(id))),
              );
              setActiveShipment(null);
            }
            fetchShipments({ silent: true });
            fetchStats();
          }}
        />
      )}

      {/* Document Upload Drawer */}
      {docContract && (
        <DocumentUploadDrawer
          contract={docContract}
          onClose={() => setDocContract(null)}
          onRefreshList={() => {
            fetchShipments();
            fetchStats();
          }}
        />
      )}
    </div>
  );
}