import axiosClient from "@/lib/axios";

export const logisticsApi = {
  getAll: (params) => axiosClient.get("/logistics", { params }),
  getFreightConfirmations: (params) =>
    axiosClient.get("/logistics/freight-confirmations", { params }),
  getFreightConfirmationsUnreadStatus: () =>
    axiosClient.get("/logistics/freight-confirmations/unread-status"),
  markFreightConfirmationsViewed: () =>
    axiosClient.patch("/logistics/freight-confirmations/mark-viewed"),
  hideEnquiry: (enquiryId) => axiosClient.post(`/logistics/enquiry/${enquiryId}/hide`),
  unhideEnquiry: (enquiryId) => axiosClient.delete(`/logistics/enquiry/${enquiryId}/hide`),
  getAllFreightQuotes: (params) => axiosClient.get("/logistics/quotes", { params }),
  getDirectQuoteLocationOptions: () => axiosClient.get("/logistics/quotes/location-options"),
  getDetails: (enquiryId, shipmentId, extraParams = {}) =>
    axiosClient.get(`/logistics/enquiry/${enquiryId}`, {
      params: {
        ...(shipmentId ? { shipmentId } : {}),
        ...(extraParams || {}),
      },
    }),
  getShipmentWorkspace: (shipmentId, params) =>
    axiosClient.get(
      `/logistics/shipments/${shipmentId}/workspace`,
      params ? { params } : undefined,
    ),
  addFreightQuote: (id, data) => axiosClient.post(`/logistics/${id}/quotes`, data),
  addDirectFreightQuote: (data) => axiosClient.post(`/logistics/direct-quotes`, data),
  updateDirectFreightQuote: (quoteId, data) => axiosClient.patch(`/logistics/direct-quotes/${quoteId}`, data),
  deleteDirectFreightQuote: (quoteId) => axiosClient.delete(`/logistics/direct-quotes/${quoteId}`),
  updateFreightQuote: (id, quoteId, data) =>
    axiosClient.patch(`/logistics/${id}/quotes/${quoteId}`, data),
  deleteFreightQuote: (id, quoteId, shipmentId, extraParams = {}) =>
    axiosClient.delete(`/logistics/${id}/quotes/${quoteId}`, {
      params: {
        ...(shipmentId ? { shipmentId } : {}),
        ...(extraParams || {}),
      },
    }),
  setPreferredQuote: (id, quoteId, shipmentId) =>
    axiosClient.patch(
      `/logistics/${id}/quotes/${quoteId}/preferred`,
      {},
      { params: shipmentId ? { shipmentId } : {} },
    ),
  updateStatus: (id, data) => axiosClient.patch(`/logistics/${id}/status`, data),
  executeShipment: (shipmentId) => axiosClient.post(`/logistics/shipments/${shipmentId}/execute`),
  generateShipment: (id) => axiosClient.post(`/logistics/${id}/generate-shipment`),

  // Polymorphic Attachments
  getAttachments: (id) => axiosClient.get(`/logistics/${id}/attachments`),
  uploadAttachment: (id, formData, companyId = 1) =>
    axiosClient.post(`/logistics/${id}/attachments`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
        "x-company-id": companyId.toString(),
      },
    }),
  deleteAttachment: (id, attachmentId) =>
    axiosClient.delete(`/logistics/${id}/attachments/${attachmentId}`),

  // Timeline Activities
  getActivities: (id) => axiosClient.get(`/logistics/${id}/activity`),
};
