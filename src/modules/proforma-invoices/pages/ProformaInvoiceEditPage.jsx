"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Save, Loader2, Lock } from "lucide-react";
import { proformaInvoicesApi } from "../services/proformaInvoicesApi";
import {
  calculateAdvanceAmounts,
  formatPercentageLabel,
  parseAdvancePaymentTerm,
} from "../utils/advancePaymentUtils";

export default function ProformaInvoiceEditPage({ id }) {
  const router = useRouter();
  const [pi, setPi] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    paymentTerms: "",
    advancePercentage: 0,
    quantity: 0,
    unitPrice: 0,
    currency: "USD",
    destination: "",
    incoterm: "",
    transportMode: "",
    remarks: "",
  });

  const loadPi = useCallback(async () => {
    setLoading(true);
    try {
      const res = await proformaInvoicesApi.getOne(id);
      const data = res.data;
      setPi(data);
      setForm({
        paymentTerms: data.paymentTerms || "",
        advancePercentage: Number(data.advancePercentage || 0),
        quantity: Number(data.quantity || 0),
        unitPrice: Number(data.unitPrice || 0),
        currency: data.currency || "USD",
        destination: data.destination || "",
        incoterm: data.incoterm || "",
        transportMode: data.transportMode || "",
        remarks: data.remarks || "",
      });
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to load Proforma Invoice",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return undefined;
    const timer = setTimeout(() => {
      loadPi();
    }, 0);
    return () => clearTimeout(timer);
  }, [id, loadPi]);

  const totalAmount =
    Math.round(
      (Number(form.quantity || 0) * Number(form.unitPrice || 0)) * 100,
    ) / 100;
  const parsedAdvance = parseAdvancePaymentTerm(form.paymentTerms);
  const advanceBreakdown = calculateAdvanceAmounts(
    totalAmount,
    parsedAdvance.advancePercentage,
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await proformaInvoicesApi.update(id, {
        ...form,
        advancePercentage: advanceBreakdown.advancePercentage,
        totalAmount,
      });
      toast.success("Proforma Invoice updated");
      router.push(`/documents/proforma-invoices/${id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update PI");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center text-gray-500 text-xs">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Loading Proforma Invoice...
      </div>
    );
  }

  if (!pi) return null;

  if (pi.status !== "Draft") {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-3">
        <Lock className="h-8 w-8 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">
          Editing Locked ({pi.status})
        </h2>
        <p className="text-xs text-gray-500">
          Only <strong>Draft</strong> Proforma Invoices can be edited.
        </p>
        <button
          type="button"
          onClick={() => router.push(`/documents/proforma-invoices/${id}`)}
          className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg cursor-pointer"
        >
          View Proforma Invoice
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.push(`/documents/proforma-invoices/${id}`)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 hover:bg-gray-50 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div>
          <h1 className="text-lg font-bold text-gray-900">
            Edit Proforma Invoice — {pi.piNumber}
          </h1>
          <p className="text-xs text-gray-500">
            Contract: {pi.contractNumber} • Draft Mode
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Payment Terms
            </label>
            <input
              type="text"
              value={form.paymentTerms}
              onChange={(e) => {
                const nextTerms = e.target.value;
                const nextPct = parseAdvancePaymentTerm(nextTerms).advancePercentage;
                setForm((f) => ({
                  ...f,
                  paymentTerms: nextTerms,
                  advancePercentage: nextPct,
                }));
              }}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Advance % (Auto-Calculated)
            </label>
            <input
              type="text"
              readOnly
              value={`${formatPercentageLabel(advanceBreakdown.advancePercentage)}%`}
              className="w-full px-3 py-2 border border-gray-200 bg-gray-50 text-gray-700 rounded-lg cursor-default"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Quantity (MT)
            </label>
            <input
              type="number"
              step="0.001"
              min="0"
              value={form.quantity}
              onChange={(e) =>
                setForm((f) => ({ ...f, quantity: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-gray-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Unit Price ({form.currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.unitPrice}
              onChange={(e) =>
                setForm((f) => ({ ...f, unitPrice: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-gray-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Destination
            </label>
            <input
              type="text"
              value={form.destination}
              onChange={(e) =>
                setForm((f) => ({ ...f, destination: e.target.value }))
              }
              className="w-full px-3 py-2 border border-gray-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Transport Mode
            </label>
            <input
              type="text"
              value={form.transportMode}
              onChange={(e) =>
                setForm((f) => ({ ...f, transportMode: e.target.value }))
              }
              className="w-full px-3 py-2 border border-gray-200 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 p-3 bg-indigo-50/60 border border-indigo-200 rounded-lg text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-gray-600">
              Total Amount
            </div>
            <div className="font-bold text-gray-900">
              {form.currency} {totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-indigo-800">
              Advance Amount ({formatPercentageLabel(advanceBreakdown.advancePercentage)}%)
            </div>
            <div className="font-extrabold text-indigo-900">
              {form.currency} {advanceBreakdown.advanceAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-gray-600">
              Balance Amount
            </div>
            <div className="font-bold text-gray-900">
              {form.currency} {advanceBreakdown.balanceAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-semibold text-gray-700 mb-1">
            Remarks
          </label>
          <textarea
            rows={3}
            value={form.remarks}
            onChange={(e) =>
              setForm((f) => ({ ...f, remarks: e.target.value }))
            }
            className="w-full px-3 py-2 border border-gray-200 rounded-lg"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => router.push(`/documents/proforma-invoices/${id}`)}
            className="px-4 py-2 rounded-lg text-xs font-semibold border border-gray-200 hover:bg-gray-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
