"use client";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { packingListsApi } from "../services/packingListsApi";
import { printPackingListElement } from "../utils/printPackingListUtil";

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  currency: "",
  packingListDateFrom: "",
  packingListDateTo: "",
};

export function usePackingLists({ enabled = true } = {}) {
  const [packingLists, setPackingLists] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(Boolean(enabled));

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "DESC",
  });

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [reloadKey, setReloadKey] = useState(0);

  const [previewPackingList, setPreviewPackingList] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [printDocument, setPrintDocument] = useState(null);
  const [regeneratingId, setRegeneratingId] = useState(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let ignore = false;
    packingListsApi
      .getPackingLists({
        ...filters,
        page: pagination.page,
        limit: pagination.limit,
        sortBy: pagination.sortBy,
        sortOrder: pagination.sortOrder,
      })
      .then((res) => {
        if (!ignore && res?.data) {
          setPackingLists(res.data.data || []);
          setTotal(res.data.total || 0);
          setTotalPages(res.data.totalPages || 0);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error(err);
          toast.error("Failed to load packing lists");
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [enabled, filters, pagination, reloadKey]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setPagination((prev) => ({ ...prev, page: 1 }));
  }, []);

  const handlePreviewPackingList = useCallback(async (pl) => {
    setPreviewPackingList(pl);
    setPreviewLoading(true);
    try {
      const res = await packingListsApi.getPackingList(pl.id);
      if (res?.data) {
        setPreviewPackingList(res.data);
      }
    } catch (err) {
      console.warn("Using list packing list snapshot for preview:", err);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const handlePrintOrDownload = useCallback(async (pl) => {
    if (!pl?.id) return;
    let targetData = pl;
    try {
      const res = await packingListsApi.getPackingList(pl.id);
      if (res?.data) {
        targetData = res.data;
      }
    } catch (err) {
      console.warn("Using list packing list snapshot for print:", err);
    }
    setPrintDocument(targetData);
    setTimeout(() => {
      const title = targetData?.packingListNumber
        ? `Packing_List_${targetData.packingListNumber}`
        : "Packing_List";
      printPackingListElement("packing-list-hidden-print-area", title);
    }, 120);
  }, []);

  const handleRegenerate = useCallback(
    async (pl) => {
      if (!pl?.id) return;
      if (
        !confirm(
          `Regenerate Packing List ${pl.packingListNumber || `#${pl.id}`} from latest Shipment Stuffing Execution data?`
        )
      ) {
        return;
      }
      setRegeneratingId(pl.id);
      try {
        await packingListsApi.regeneratePackingList(pl.id);
        toast.success(
          `Packing List ${pl.packingListNumber || `#${pl.id}`} regenerated successfully`
        );
        handleRefresh();
      } catch (err) {
        console.error(err);
        const msg =
          err.response?.data?.message || "Failed to regenerate packing list";
        toast.error(Array.isArray(msg) ? msg.join(", ") : msg);
      } finally {
        setRegeneratingId(null);
      }
    },
    [handleRefresh]
  );

  const handleDelete = useCallback(
    async (pl) => {
      if (
        !confirm(
          `Are you sure you want to delete packing list ${pl.packingListNumber}?`
        )
      ) {
        return;
      }
      try {
        await packingListsApi.deletePackingList(pl.id);
        toast.success(`Packing List ${pl.packingListNumber} deleted`);
        handleRefresh();
      } catch (err) {
        console.error(err);
        const msg =
          err.response?.data?.message || "Failed to delete packing list";
        toast.error(Array.isArray(msg) ? msg.join(", ") : msg);
      }
    },
    [handleRefresh]
  );

  const handleExportCsv = useCallback(() => {
    if (!packingLists || packingLists.length === 0) {
      toast.error("No packing lists to export");
      return;
    }

    const escapeCsv = (val) => {
      const str = String(val ?? "");
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      "Packing List No.",
      "Business Ref No.",
      "Date",
      "Contract / Order",
      "Buyer (Consignee)",
      "Total Packages",
      "Quantity (MT)",
      "Net Weight (MT)",
      "Gross Weight (MT)",
      "Status",
    ];

    const rows = packingLists.map((pl) => [
      pl.packingListNumber || "",
      pl.businessReference ||
        pl.metadata?.businessReference ||
        pl.shipment?.businessTransaction?.businessReference ||
        pl.salesContract?.businessTransaction?.businessReference ||
        pl.shipment?.shipmentReference ||
        "",
      pl.packingListDate || "",
      pl.sellerOrderNo || "",
      pl.consigneeDetails?.name || "",
      pl.totalPackages || "",
      Number(pl.totalQuantity || 0).toFixed(3),
      Number(pl.totalNetWeight ?? pl.totalQuantity ?? 0).toFixed(3),
      Number(pl.totalGrossWeight ?? pl.totalNetWeight ?? pl.totalQuantity ?? 0).toFixed(3),
      pl.status || "Draft",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `packing-lists-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Packing lists exported");
  }, [packingLists]);

  return {
    packingLists,
    total,
    totalPages,
    loading: enabled ? loading : false,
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
  };
}
