"use client";
import React, { Suspense } from "react";
import ProformaInvoiceListPage from "@/modules/proforma-invoices/pages/ProformaInvoiceListPage";

export default function ProformaInvoicesRoutePage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-gray-400">
          Loading Proforma Invoices...
        </div>
      }
    >
      <ProformaInvoiceListPage />
    </Suspense>
  );
}
