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
  RotateCcw,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { proformaInvoicesApi } from "../services/proformaInvoicesApi";
import ProformaInvoicePrintDocument from "../components/ProformaInvoicePrintDocument";
import { printInvoiceElement } from "@/modules/export-invoices/utils/printInvoiceUtil";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { usePermissions } from "@/hooks/usePermissions";

const PI_STATUSES = [
  "Draft",
  "Issued",
  "Advance Pending",
  "Advance Received",
  "Closed",
  "Cancelled",
];

export default function ProformaInvoiceViewPage({ id }) {
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("export_invoice:edit");
  const canCreate = hasPermission("export_invoice:create");
  const canDelete = hasPermission("export_invoice:delete");

  const handleBackToList = useCallback(() => {
    router.push("/documents/proforma-invoices");
  }, [router]);

  useEscapeKey(handleBackToList);

  const [loading, setLoading] = useState(true);
  const [pi, setPi] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (id) {
      proformaInvoicesApi
        .getOne(id)
        .then((res) => {
          if (!isMounted) return;
          if (res?.data) {
            setPi(res.data);
          }
        })
        .catch((err) => {
          if (!isMounted) return;
          console.error(err);
          setError("Failed to load proforma invoice");
          toast.error("Failed to load Proforma Invoice #" + id);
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
    const title = pi?.piNumber
      ? `Proforma_Invoice_${pi.piNumber}`
      : "Proforma_Invoice";
    printInvoiceElement("proforma-invoice-print-area", title);
  };

  const handleStatusChange = async (newStatus) => {
    setBusy(true);
    try {
      const res = await proformaInvoicesApi.updateStatus(id, newStatus);
      setPi(res.data);
      toast.success(`Status updated to ${newStatus}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update status");
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    if (!window.confirm("Regenerate PI from latest Sales Contract data?")) return;
    setBusy(true);
    try {
      const res = await proformaInvoicesApi.regenerate(id);
      setPi(res.data);
      toast.success("Proforma Invoice regenerated");
      if (res.data?.id && String(res.data.id) !== String(id)) {
        router.replace(`/documents/proforma-invoices/${res.data.id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to regenerate PI");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!window.confirm(`Cancel Proforma Invoice ${pi?.piNumber}?`)) return;
    setBusy(true);
    try {
      const res = await proformaInvoicesApi.cancel(id);
      setPi(res.data);
      toast.success("Proforma Invoice cancelled");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to cancel PI");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        <span className="text-sm font-medium text-gray-600">
          Loading proforma invoice document...
        </span>
      </div>
    );
  }

  if (error || !pi) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-12 bg-white rounded-2xl border border-red-200 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">
          Proforma Invoice Not Found
        </h2>
        <p className="text-xs text-gray-600">
          Could not find Proforma Invoice #{id}.
        </p>
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Proforma Invoices</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 lg:p-6 max-w-[1200px] mx-auto print:p-0 print:m-0">
      {/* Action Header (Exact Export Invoice View Shell, Hidden when printing) */}
      <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 p-2.5 mb-4 bg-white/90 backdrop-blur-md rounded-xl border border-gray-100 shadow-xs print:hidden">
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-600 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Proforma Invoices List</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <select
              value={pi.status}
              disabled={busy}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-gray-200 bg-white text-gray-700"
            >
              {PI_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}

          {pi.status !== "Cancelled" && pi.status !== "Closed" && canEdit && (
            <button
              type="button"
              onClick={() =>
                router.push(`/documents/proforma-invoices/${id}/edit`)
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}

          {pi.salesContractId &&
            pi.status !== "Closed" &&
            (canCreate || canEdit) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRegenerate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer transition-colors disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            )}

          {pi.status !== "Cancelled" &&
            pi.status !== "Closed" &&
            (canEdit || canDelete) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 cursor-pointer transition-colors disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            )}

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* A4 Printed Sheet (Identical Wrapper to ExportInvoiceViewPage) */}
      <div className="bg-white shadow-lg rounded-sm border border-gray-200 overflow-hidden print:shadow-none print:border-none">
        <ProformaInvoicePrintDocument
          pi={pi}
          elementId="proforma-invoice-print-area"
        />
      </div>
    </div>
  );
}
