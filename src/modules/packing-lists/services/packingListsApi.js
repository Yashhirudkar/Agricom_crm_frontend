import axiosClient from "@/lib/axios";

export const packingListsApi = {
  // Pre-populate ERP data from single shipment
  getInitData: (shipmentId) =>
    axiosClient.get(`/packing-lists/init/${shipmentId}`),

  // Pre-populate combined ERP data from StuffingExecutionGroup
  getInitDataFromGroup: (stuffingGroupId) =>
    axiosClient.get(`/packing-lists/init-group/${stuffingGroupId}`),

  // Pre-populate combined ERP data from multiple selected shipmentIds
  getInitDataFromShipments: (shipmentIds) =>
    axiosClient.get(`/packing-lists/init-multi`, {
      params: {
        shipmentIds: Array.isArray(shipmentIds)
          ? shipmentIds.join(",")
          : shipmentIds,
      },
    }),

  // Pre-populate combined ERP data from multiple selected stuffingIds
  getInitDataFromStuffings: (stuffingIds) =>
    axiosClient.get(`/packing-lists/init-stuffings`, {
      params: {
        stuffingIds: Array.isArray(stuffingIds)
          ? stuffingIds.join(",")
          : stuffingIds,
      },
    }),

  // Pre-populate combined ERP data from one or more StuffingExecutionGroup IDs
  getInitDataFromExecutionGroups: (executionGroupIds) =>
    axiosClient.get(`/packing-lists/init-groups`, {
      params: {
        executionGroupIds: Array.isArray(executionGroupIds)
          ? executionGroupIds.join(",")
          : executionGroupIds,
      },
    }),

  // Preview next number based on independent commercial code (with contractNumber fallback) and manual sequence
  getNextNumber: (contractNumber, manualSequence, exportCommercialCode) =>
    axiosClient.get(`/packing-lists/next-number`, {
      params: {
        contractNumber,
        manualSequence,
        ...(exportCommercialCode ? { exportCommercialCode } : {}),
      },
    }),

  // Set initial sequence manually
  setInitialSequence: (sequence) =>
    axiosClient.post(`/packing-lists/sequence/initial`, { sequence }),

  // Upload temporary signature image
  uploadSignature: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return axiosClient.post(`/packing-lists/upload-signature`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  // Upload temporary stamp image
  uploadStamp: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return axiosClient.post(`/packing-lists/upload-stamp`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  // Direct auto-generate packing list from ERP/stuffing targets (supports overwrite)
  generatePackingList: (data) =>
    axiosClient.post(`/packing-lists/generate`, data),

  // Regenerate existing packing list by ID or target payload
  regeneratePackingList: (idOrPayload) => {
    if (
      typeof idOrPayload === "number" ||
      typeof idOrPayload === "string"
    ) {
      return axiosClient.post(`/packing-lists/${idOrPayload}/regenerate`);
    }
    return axiosClient.post(`/packing-lists/regenerate`, idOrPayload);
  },

  // Create packing list
  createPackingList: (data) =>
    axiosClient.post(`/packing-lists`, data),

  // List packing lists with filters and pagination
  getPackingLists: (params) =>
    axiosClient.get(`/packing-lists`, { params }),

  // Get single packing list
  getPackingList: (id) =>
    axiosClient.get(`/packing-lists/${id}`),

  // Update packing list
  updatePackingList: (id, data) =>
    axiosClient.put(`/packing-lists/${id}`, data),

  // Delete packing list
  deletePackingList: (id) =>
    axiosClient.delete(`/packing-lists/${id}`),
};
