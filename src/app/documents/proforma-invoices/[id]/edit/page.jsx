"use client";
import React from "react";
import { useParams } from "next/navigation";
import ProformaInvoiceEditPage from "@/modules/proforma-invoices/pages/ProformaInvoiceEditPage";

export default function ProformaInvoiceEditRoutePage() {
  const params = useParams();
  return <ProformaInvoiceEditPage id={params?.id} />;
}
