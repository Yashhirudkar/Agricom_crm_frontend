import axiosClient from "@/lib/axios";

export const proformaInvoicesApi = {
  getAll: (params) => axiosClient.get("/proforma-invoices", { params }),

  getOne: (id) => axiosClient.get(`/proforma-invoices/${id}`),

  createFromContract: (salesContractId) =>
    axiosClient.post(`/proforma-invoices/from-contract/${salesContractId}`),

  update: (id, data) => axiosClient.put(`/proforma-invoices/${id}`, data),

  updateStatus: (id, status) =>
    axiosClient.patch(`/proforma-invoices/${id}/status`, { status }),

  cancel: (id) => axiosClient.post(`/proforma-invoices/${id}/cancel`),

  regenerate: (id) => axiosClient.post(`/proforma-invoices/${id}/regenerate`),
};
