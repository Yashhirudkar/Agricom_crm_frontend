"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Lock, AlertCircle } from "lucide-react";
import { proformaInvoicesApi } from "../services/proformaInvoicesApi";
import ProformaInvoiceForm from "../components/ProformaInvoiceForm";
import { useEscapeKey } from "@/hooks/useEscapeKey";

export default function ProformaInvoiceEditPage({ id }) {
  const router = useRouter();
  const [pi, setPi] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const handleBackToView = useCallback(() => {
    if (id) {
      router.push(`/documents/proforma-invoices/${id}`);
    } else {
      router.push("/documents/proforma-invoices");
    }
  }, [router, id]);

  useEscapeKey(handleBackToView);

  const loadPi = useCallback(async () => {
    if (!id) return;
    try {
      const res = await proformaInvoicesApi.getOne(id);
      if (res?.data) {
        setPi(res.data);
        setError(null);
      }
    } catch (err) {
      setError("Failed to load Proforma Invoice");
      toast.error(
        err.response?.data?.message || "Failed to load Proforma Invoice #" + id,
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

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
          setError("Failed to load Proforma Invoice");
          toast.error(
            err.response?.data?.message || "Failed to load Proforma Invoice #" + id,
          );
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        <span className="text-sm font-medium text-gray-600">
          Loading Proforma Invoice details...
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
          onClick={() => router.push("/documents/proforma-invoices")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Proforma Invoices</span>
        </button>
      </div>
    );
  }

  if (pi.status === "Cancelled" || pi.status === "Closed") {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-3">
        <Lock className="h-8 w-8 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">
          Editing Locked ({pi.status})
        </h2>
        <p className="text-xs text-gray-500">
          Proforma Invoices with status <strong>{pi.status}</strong> cannot be edited.
        </p>
        <button
          type="button"
          onClick={handleBackToView}
          className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg cursor-pointer"
        >
          View Proforma Invoice
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 lg:p-6 max-w-[1600px] mx-auto">
      <div className="mb-3">
        <button
          type="button"
          onClick={handleBackToView}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-600 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Proforma Invoice</span>
        </button>
      </div>

      <ProformaInvoiceForm initialData={pi} onReload={loadPi} />
    </div>
  );
}
