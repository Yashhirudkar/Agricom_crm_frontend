"use client";
import React from "react";
import { useParams } from "next/navigation";
import ProformaInvoiceViewPage from "@/modules/proforma-invoices/pages/ProformaInvoiceViewPage";

export default function ProformaInvoiceDetailRoutePage() {
  const params = useParams();
  return <ProformaInvoiceViewPage id={params?.id} />;
}
