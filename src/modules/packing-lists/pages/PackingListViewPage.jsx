"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Loader2,
  ArrowLeft,
  Printer,
  Download,
  Edit2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { packingListsApi } from "../services/packingListsApi";
import PackingListPrintDocument from "../components/PackingListPrintDocument";
import { printPackingListElement } from "../utils/printPackingListUtil";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { usePermissions } from "@/hooks/usePermissions";

export default function PackingListViewPage({ id }) {
  const router = useRouter();
  const { hasPermission, isSuperAdmin } = usePermissions();

  const canUpdate = isSuperAdmin || hasPermission("packing_list:update");
  const canEdit = true;
  const canPrint = true;
  const canDownload = true;

  const handleBackToList = useCallback(() => {
    router.push("/documents/packing-lists");
  }, [router]);

  useEscapeKey(handleBackToList);

  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [packingList, setPackingList] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    if (id) {
      packingListsApi
        .getPackingList(id)
        .then((res) => {
          if (!isMounted) return;
          if (res?.data) {
            setPackingList(res.data);
          }
        })
        .catch((err) => {
          if (!isMounted) return;
          console.error(err);
          setError("Failed to load packing list");
          toast.error("Failed to load packing list #" + id);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handlePrint = () => {
    const title = packingList?.packingListNumber
      ? `Packing_List_${packingList.packingListNumber}`
      : "Packing_List";
    printPackingListElement("packing-list-print-area", title);
  };

  const handleRegenerate = async () => {
    if (!packingList?.id) return;
    if (
      !confirm(
        `Regenerate Packing List ${
          packingList.packingListNumber || `#${packingList.id}`
        } from latest Shipment Stuffing Execution data?`
      )
    ) {
      return;
    }
    setRegenerating(true);
    try {
      const res = await packingListsApi.regeneratePackingList(packingList.id);
      if (res?.data) {
        setPackingList(res.data);
      }
      toast.success("Packing List regenerated from latest stuffing data");
    } catch (err) {
      console.error(err);
      const msg =
        err.response?.data?.message || "Failed to regenerate packing list";
      toast.error(Array.isArray(msg) ? msg.join(", ") : msg);
    } finally {
      setRegenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        <span className="text-sm font-medium text-gray-600">
          Loading packing list document...
        </span>
      </div>
    );
  }

  if (error || !packingList) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-12 bg-white rounded-2xl border border-red-200 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">
          Packing List Not Found
        </h2>
        <p className="text-xs text-gray-600">
          Could not find packing list #{id}.
        </p>
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Packing Lists</span>
        </button>
      </div>
    );
  }

  const isLinkedToStuffing = Boolean(
    packingList.shipmentId ||
      packingList.stuffingGroupId ||
      packingList.stuffingGroupLink?.stuffingGroupId ||
      packingList.metadata?.stuffingGroupId ||
      (Array.isArray(packingList.shipmentIds) &&
        packingList.shipmentIds.length > 0) ||
      (Array.isArray(packingList.stuffingIds) &&
        packingList.stuffingIds.length > 0) ||
      (Array.isArray(packingList.executionGroupIds) &&
        packingList.executionGroupIds.length > 0)
  );

  const isLocked = Boolean(packingList.isLockedByInvoice) && !isSuperAdmin;

  return (
    <div className="p-3 sm:p-4 lg:p-6 max-w-[1200px] mx-auto print:p-0 print:m-0">
      {/* Action Header (Hidden when printing) */}
      <div className="sticky top-2 z-20 flex items-center justify-between p-2.5 mb-4 bg-white/90 backdrop-blur-md rounded-xl border border-gray-100 shadow-xs print:hidden">
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-600 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Packing Lists</span>
        </button>

        <div className="flex items-center gap-2">
          {Boolean(packingList.isLockedByInvoice) && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              {isSuperAdmin
                ? `Invoice ${packingList.lockedByInvoiceNumber || ""} Linked (Super Admin Access)`
                : `Locked by Invoice ${packingList.lockedByInvoiceNumber || ""}`}
            </span>
          )}
          {canUpdate && isLinkedToStuffing && (
            <button
              type="button"
              disabled={regenerating || isLocked}
              title={
                isLocked
                  ? "Packing List cannot be modified after Invoice generation."
                  : packingList.isLockedByInvoice
                    ? "Regenerate from Stuffing Execution (Super Admin Access)"
                    : "Regenerate from Stuffing Execution"
              }
              onClick={handleRegenerate}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`}
              />
              <span>{regenerating ? "Regenerating..." : "Regenerate"}</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              disabled={isLocked}
              title={
                isLocked
                  ? "Packing List cannot be modified after Invoice generation."
                  : packingList.isLockedByInvoice
                    ? "Edit Packing List (Super Admin Access)"
                    : "Edit Packing List"
              }
              onClick={() => !isLocked && router.push(`/documents/packing-lists/${id}/edit`)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}

          {canPrint && (
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
          )}

          {canDownload && (
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 cursor-pointer transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
        </div>
      </div>

      {/* A4 Printed Sheet */}
      <div className="bg-white shadow-lg rounded-sm border border-gray-200 overflow-hidden print:shadow-none print:border-none">
        <PackingListPrintDocument
          packingList={packingList}
          id="packing-list-print-area"
        />
      </div>
    </div>
  );
}
