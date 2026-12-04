"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Search, X } from "lucide-react";
import { toast } from "sonner";
import { logisticsApi } from "../services/logisticsApi";
import LogisticsQueueTable from "../components/LogisticsQueueTable";
import FreightConfirmationTable from "../components/FreightConfirmationTable";
import TransportDrawer from "../components/TransportDrawer";
import ConfirmModal from "@/components/modals/ConfirmModal";
import { useRouter, useSearchParams } from "next/navigation";
import Pagination from "@/components/common/Pagination";
import {
  selectActiveCompany,
  selectActiveCompanyId,
  selectCompanyContextInitialized,
} from "@/store/slices/companyContextSlice";
import {
  selectIsAuthenticated,
  selectIsInitialized as selectAuthInitialized,
} from "@/store/slices/authSlice";
import {
  selectPendingTransportEnquiryId,
  selectLatestTransportUpdate,
  setPendingTransportEnquiryId,
  setLatestTransportUpdate,
} from "@/store/slices/notificationsSlice";
import { shipmentsApi } from "@/modules/shipments/services/shipmentsApi";
import { isFreightRequiredForShipment } from "@/modules/shipments/utils/freightRuleEngine";
import { getSocketInstance } from "@/lib/socket";

export default function LogisticsQueuePage() {
  const company = useSelector(selectActiveCompany);
  const companyCountry = company?.country;
  const activeCompanyId = useSelector(selectActiveCompanyId);
  const companyContextInitialized = useSelector(selectCompanyContextInitialized);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const authInitialized = useSelector(selectAuthInitialized);

  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useDispatch();

  // Read URL query params for deep linking
  const urlSearch = searchParams?.get("search") || "";
  const urlBusinessRef =
    searchParams?.get("businessRef") ||
    searchParams?.get("businessReference") ||
    "";
  const urlOpenDrawer = searchParams?.get("openDrawer") === "true";
  const urlLogisticsId = searchParams?.get("logisticsId") || "";
  const urlEnquiryId = searchParams?.get("enquiryId") || "";
  const urlShipmentId = searchParams?.get("shipmentId") || "";
  const urlShipmentRef = searchParams?.get("shipmentRef") || "";
  const urlPurchaseContractId = searchParams?.get("purchaseContractId") || "";
  const urlSalesContractId = searchParams?.get("salesContractId") || "";
  const urlFrom = searchParams?.get("from") || "";
  const urlTab = searchParams?.get("tab") || searchParams?.get("type") || "";
  const isDirectShipmentWorkspace =
    urlFrom === "shipments" && Boolean(urlShipmentId);

  // Helper to parse tab name from URL
  const getTabFromUrl = (raw) => {
    const t = (raw || "").toLowerCase().trim();
    if (
      t === "purchase-contracts" ||
      t === "purchase_contracts" ||
      t === "purchase-contract" ||
      t === "purchase contracts"
    ) {
      return "Purchase Contracts";
    }
    if (
      t === "freight-confirmation" ||
      t === "freight_confirmation" ||
      t === "freight confirmation" ||
      t === "confirmed-freight" ||
      t === "confirmed freight"
    ) {
      return "Freight Confirmation";
    }
    if (t === "closed") return "Closed";
    if (t === "hidden") return "Hidden";
    if (
      t === "active" ||
      t === "active-queue" ||
      t === "enquiry-freight" ||
      t === "enquiry_freight" ||
      t === "enquiry freight"
    ) {
      return "Active";
    }
    return null;
  };

  // Initial values based on deep-link query parameters
  const initialSearch = urlSearch || urlBusinessRef || "";
  const initialStatusFilter = getTabFromUrl(urlTab) || "Active";

  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const mode = "All";
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [page, setPage] = useState(1);
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  const [hasNewFreightConfirmation, setHasNewFreightConfirmation] =
    useState(false);

  const pendingTransportEnquiryId = useSelector(
    selectPendingTransportEnquiryId
  );
  const latestTransportUpdate = useSelector(selectLatestTransportUpdate);

  const [highlightedRowId, setHighlightedRowId] = useState(null);

  // Selected Enquiry for Transport Drawer
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hideTargetEnquiry, setHideTargetEnquiry] = useState(null);
  const [hideLoading, setHideLoading] = useState(false);
  const [isFreightAllowedForUrlShipment, setIsFreightAllowedForUrlShipment] =
    useState(urlShipmentId ? null : true);
  const [urlShipmentData, setUrlShipmentData] = useState(null);

  // Ref to prevent multiple auto-open triggers during same session
  const autoOpenHandled = useRef(false);

  // Synchronize state when URL search params change
  useEffect(() => {
    if (!searchParams) return;
    const qSearch = searchParams.get("search") || "";
    const qBRef =
      searchParams.get("businessRef") ||
      searchParams.get("businessReference") ||
      "";
    const qOpen = searchParams.get("openDrawer") === "true";
    const qTab = searchParams.get("tab") || searchParams.get("type") || "";

    if (qSearch || qBRef) {
      const targetQuery = qSearch || qBRef;
      setSearch(targetQuery);
      setDebouncedSearch(targetQuery);
    }
    if (qTab) {
      const parsed = getTabFromUrl(qTab);
      if (parsed) setStatusFilter(parsed);
    }
    if (qOpen) {
      autoOpenHandled.current = false;
    }
  }, [searchParams]);

  // Validate shipment freight requirement if deep-linked via shipmentId
  useEffect(() => {
    if (!isDirectShipmentWorkspace || !urlShipmentId) return;

    let cancelled = false;
    const initializeDirectWorkspace = async () => {
      try {
        const res = await logisticsApi.getShipmentWorkspace(urlShipmentId, {
          from: "shipments",
        });
        if (cancelled) return;
        const data = res?.data;
        if (!data) return;
        setSelectedEnquiry({
          ...(data.enquiry || {}),
          ...(data.purchaseContract
            ? { purchaseContract: data.purchaseContract }
            : {}),
          ...(data.salesContract ? { salesContract: data.salesContract } : {}),
          id: data.enquiry?.id || data.enquiryId,
          enquiryId: data.enquiry?.id || data.enquiryId,
        });
        setDrawerOpen(true);
        autoOpenHandled.current = true;
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err?.response?.data?.message ||
            "Failed to open the Transport Workspace."
          );
        }
      }
    };

    initializeDirectWorkspace();
    return () => {
      cancelled = true;
    };
  }, [isDirectShipmentWorkspace, urlShipmentId]);

  useEffect(() => {
    if (!urlShipmentId) return;

    let cancelled = false;
    const validateShipment = async () => {
      try {
        if (typeof shipmentsApi?.getShipment !== "function") return;
        const res = await shipmentsApi.getShipment(urlShipmentId);
        if (cancelled) return;

        const s = res?.data;
        if (s) {
          setUrlShipmentData(s);
          const isReq = isFreightRequiredForShipment(s);
          setIsFreightAllowedForUrlShipment(isReq);

          if (!isReq) {
            autoOpenHandled.current = true;
            setSelectedEnquiry(null);
            setDrawerOpen(false);
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete("shipmentId");
              url.searchParams.delete("shipmentRef");
              url.searchParams.delete("openDrawer");
              window.history.replaceState(
                {},
                "",
                url.pathname +
                (url.searchParams.toString()
                  ? `?${url.searchParams.toString()}`
                  : "")
              );
            } catch (e) { }
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.warn("Could not check shipment freight requirement:", err);
        }
      }
    };

    validateShipment();
    return () => {
      cancelled = true;
    };
  }, [urlShipmentId]);

  // Debounce search - wait 400ms after user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset page to 1 when statusFilter changes
  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  // Matching helper to identify targeted row for drawer opening
  const findMatchingEnquiry = useCallback(
    (list) => {
      if (!list || list.length === 0) return null;
      if (urlShipmentId) {
        const match = list.find((e) => {
          const directShipmentMatch = e.shipments?.find(
            (s) => String(s.id) === String(urlShipmentId)
          );
          if (directShipmentMatch) {
            return isFreightRequiredForShipment(directShipmentMatch);
          }
          const pcShipmentMatch = e.purchaseContract?.shipments?.find(
            (s) => String(s.id) === String(urlShipmentId)
          );
          if (pcShipmentMatch) {
            return isFreightRequiredForShipment(pcShipmentMatch);
          }
          return false;
        });
        return match || null;
      }
      if (!list || list.length === 0) return null;
      if (urlEnquiryId) {
        const match = list.find((e) => String(e.id) === String(urlEnquiryId));
        if (match) return match;
      }
      if (urlLogisticsId) {
        const match = list.find(
          (e) =>
            String(e.logistics?.id) === String(urlLogisticsId) ||
            String(e.logisticsId) === String(urlLogisticsId)
        );
        if (match) return match;
      }
      if (urlBusinessRef || urlSearch) {
        const q = (urlBusinessRef || urlSearch).toLowerCase().trim();
        const match = list.find((e) => {
          const bRef = String(
            e.businessReference ||
            e.purchaseContract?.businessReference ||
            e.businessTransaction?.businessReference ||
            ""
          ).toLowerCase();
          const eNo = String(e.enquiryNo || "").toLowerCase();
          const cNo = String(
            e.purchaseContract?.contractNumber || ""
          ).toLowerCase();
          return (
            bRef === q ||
            bRef.includes(q) ||
            eNo === q ||
            eNo.includes(q) ||
            cNo === q ||
            cNo.includes(q)
          );
        });
        if (match) return match;
      }
      if (!urlShipmentId) {
        if (list.length === 1) return list[0];
        if ((urlBusinessRef || urlSearch) && list.length > 0) return list[0];
      }
      return null;
    },
    [urlEnquiryId, urlLogisticsId, urlBusinessRef, urlSearch, urlShipmentId]
  );

  // Fetch unread badge state for the Freight Confirmation tab
  const refreshFreightUnreadStatus = useCallback(() => {
    const storedCompanyId =
      typeof window !== "undefined"
        ? localStorage.getItem("activeCompanyId")
        : null;
    const hasReadyCompanyContext =
      companyContextInitialized ||
      Boolean(activeCompanyId) ||
      Boolean(storedCompanyId);

    if (
      !isAuthenticated ||
      !authInitialized ||
      !hasReadyCompanyContext ||
      isDirectShipmentWorkspace
    ) {
      return;
    }

    return logisticsApi
      .getFreightConfirmationsUnreadStatus()
      .then((res) => {
        setHasNewFreightConfirmation(Boolean(res?.data?.hasNew));
      })
      .catch(() => { });
  }, [
    isAuthenticated,
    authInitialized,
    companyContextInitialized,
    activeCompanyId,
    isDirectShipmentWorkspace,
  ]);

  // Main data fetch
  useEffect(() => {
    let cancelled = false;

    const fetchQueue = async () => {
      const storedCompanyId =
        typeof window !== "undefined"
          ? localStorage.getItem("activeCompanyId")
          : null;
      const hasReadyCompanyContext =
        companyContextInitialized ||
        Boolean(activeCompanyId) ||
        Boolean(storedCompanyId);

      if (!isAuthenticated || !authInitialized || !hasReadyCompanyContext) {
        setLoading(false);
        return;
      }

      if (isDirectShipmentWorkspace) {
        setLoading(false);
        setData([]);
        setTotal(0);
        setTotalPages(1);
        return;
      }

      setLoading(true);
      try {
        if (statusFilter === "Freight Confirmation") {
          const [res] = await Promise.all([
            logisticsApi.getFreightConfirmations({
              page,
              limit: 10,
              ...(debouncedSearch && { search: debouncedSearch }),
            }),
            logisticsApi.markFreightConfirmationsViewed().catch(() => null),
          ]);
          if (!cancelled) {
            const list = res.data?.data || [];
            setData(list);
            setTotal(res.data?.total || 0);
            setTotalPages(res.data?.totalPages || 1);
            setHasNewFreightConfirmation(false);
          }
          return;
        }

        const tabParam =
          statusFilter === "Purchase Contracts"
            ? "purchase-contracts"
            : statusFilter === "Hidden"
              ? "hidden"
              : statusFilter === "Closed"
                ? "closed"
                : "active";

        const params = {
          page,
          limit: 10,
          tab: tabParam,
          ...(debouncedSearch && { search: debouncedSearch }),
          ...(mode !== "All" && { mode }),
          ...(statusFilter !== "Purchase Contracts" &&
            statusFilter !== "Hidden" && { status: statusFilter }),
          ...(statusFilter === "Hidden" && { hiddenOnly: true }),
        };
        const res = await logisticsApi.getAll(params);
        if (!cancelled) {
          const list = res.data?.data || [];
          setData(list);
          setTotal(res.data?.total || 0);
          setTotalPages(res.data?.totalPages || 1);

          // Deep-link auto-open handling
          if ((urlOpenDrawer || urlShipmentId) && !autoOpenHandled.current) {
            if (urlShipmentId && isFreightAllowedForUrlShipment !== true) {
              return;
            }

            const matched = findMatchingEnquiry(list);
            if (matched) {
              autoOpenHandled.current = true;
              setSelectedEnquiry(matched);
              setDrawerOpen(true);
              setHighlightedRowId(matched.id);

              try {
                const url = new URL(window.location.href);
                url.searchParams.delete("openDrawer");
                window.history.replaceState(
                  {},
                  "",
                  url.pathname +
                  (url.searchParams.toString()
                    ? `?${url.searchParams.toString()}`
                    : "")
                );
              } catch (e) {
                console.warn("Could not clean openDrawer query param:", e);
              }
            } else if (
              !urlShipmentId &&
              (urlEnquiryId || urlPurchaseContractId)
            ) {
              const targetLookupId =
                urlEnquiryId ||
                (urlPurchaseContractId ? `pc_${urlPurchaseContractId}` : "");
              try {
                const directRes = await logisticsApi.getDetails(targetLookupId);
                if (
                  directRes?.data &&
                  !directRes?.data?.isBusinessRule &&
                  !cancelled
                ) {
                  autoOpenHandled.current = true;
                  setSelectedEnquiry(directRes.data);
                  setDrawerOpen(true);
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.delete("openDrawer");
                    window.history.replaceState(
                      {},
                      "",
                      url.pathname +
                      (url.searchParams.toString()
                        ? `?${url.searchParams.toString()}`
                        : "")
                    );
                  } catch (e) { }
                }
              } catch (err) {
                console.warn("Direct enquiry lookup failed:", err);
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to fetch logistics queue", err);
          toast.error("Failed to load logistics queue.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchQueue();

    return () => {
      cancelled = true;
    };
  }, [
    page,
    debouncedSearch,
    mode,
    statusFilter,
    refreshKey,
    urlOpenDrawer,
    urlEnquiryId,
    urlPurchaseContractId,
    urlShipmentId,
    isFreightAllowedForUrlShipment,
    isDirectShipmentWorkspace,
    findMatchingEnquiry,
    activeCompanyId,
    companyContextInitialized,
    isAuthenticated,
    authInitialized,
  ]);

  // Handle Redux pending navigation state
  useEffect(() => {
    if (
      pendingTransportEnquiryId &&
      data.length > 0 &&
      !drawerOpen &&
      (!urlShipmentId || isFreightAllowedForUrlShipment === true)
    ) {
      const target = data.find(
        (item) =>
          item.id === pendingTransportEnquiryId ||
          item.id === Number(pendingTransportEnquiryId)
      );
      if (target) {
        setSelectedEnquiry(target);
        setDrawerOpen(true);
        dispatch(setPendingTransportEnquiryId(null));
      }
    }
  }, [
    pendingTransportEnquiryId,
    data,
    drawerOpen,
    dispatch,
    urlShipmentId,
    isFreightAllowedForUrlShipment,
  ]);

  // Fallback deep-link check when data changes
  useEffect(() => {
    if (
      urlOpenDrawer &&
      !autoOpenHandled.current &&
      data.length > 0 &&
      !drawerOpen
    ) {
      if (urlShipmentId && isFreightAllowedForUrlShipment !== true) {
        return;
      }
      const matched = findMatchingEnquiry(data);
      if (matched) {
        autoOpenHandled.current = true;
        setSelectedEnquiry(matched);
        setDrawerOpen(true);
        setHighlightedRowId(matched.id);

        try {
          const url = new URL(window.location.href);
          url.searchParams.delete("openDrawer");
          window.history.replaceState(
            {},
            "",
            url.pathname +
            (url.searchParams.toString()
              ? `?${url.searchParams.toString()}`
              : "")
          );
        } catch (e) { }
      }
    }
  }, [
    data,
    urlOpenDrawer,
    drawerOpen,
    findMatchingEnquiry,
    urlShipmentId,
    isFreightAllowedForUrlShipment,
  ]);

  // Handle real-time transport updates from Redux
  useEffect(() => {
    if (latestTransportUpdate) {
      const payload = latestTransportUpdate;
      setRefreshKey((k) => k + 1);

      if (payload.enquiryId) {
        setHighlightedRowId(payload.enquiryId);
        setTimeout(() => {
          setHighlightedRowId(null);
        }, 5000);
      }

      dispatch(setLatestTransportUpdate(null));
    }
  }, [latestTransportUpdate, dispatch]);

  // Sync Freight Confirmation unread indicator
  useEffect(() => {
    if (statusFilter !== "Freight Confirmation") {
      refreshFreightUnreadStatus();
    }
  }, [statusFilter, refreshKey, refreshFreightUnreadStatus]);

  useEffect(() => {
    const handleWindowFocus = () => {
      if (statusFilter !== "Freight Confirmation") {
        refreshFreightUnreadStatus();
      }
    };
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        statusFilter !== "Freight Confirmation"
      ) {
        refreshFreightUnreadStatus();
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [statusFilter, refreshFreightUnreadStatus]);

  useEffect(() => {
    const socket = getSocketInstance();
    if (!socket) return;

    const handleFreightConfirmationUpdated = (payload) => {
      if (
        payload?.companyId &&
        activeCompanyId &&
        Number(payload.companyId) !== Number(activeCompanyId)
      ) {
        return;
      }
      if (statusFilter === "Freight Confirmation") {
        setRefreshKey((k) => k + 1);
      } else {
        setHasNewFreightConfirmation(true);
      }
    };

    socket.on("freight-confirmation:updated", handleFreightConfirmationUpdated);
    return () => {
      socket.off("freight-confirmation:updated", handleFreightConfirmationUpdated);
    };
  }, [statusFilter, activeCompanyId]);

  const handleOpenDrawer = (enquiry) => {
    setSelectedEnquiry(enquiry);
    setDrawerOpen(true);
    toast.dismiss("new-transport-toast");
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSelectedEnquiry(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("openDrawer")) {
        url.searchParams.delete("openDrawer");
        window.history.replaceState(
          {},
          "",
          url.pathname +
          (url.searchParams.toString()
            ? `?${url.searchParams.toString()}`
            : "")
        );
      }
    } catch (e) { }
    setRefreshKey((k) => k + 1);
  };

  const handleToggleHidden = async (enquiry) => {
    if (statusFilter !== "Hidden") {
      setHideTargetEnquiry(enquiry);
      return;
    }

    try {
      await logisticsApi.unhideEnquiry(enquiry.id);
      const targetLabel =
        enquiry.purchaseContract?.contractNumber ||
        enquiry.enquiryNo ||
        "Record";
      toast.success(`${targetLabel} restored to your Transport queue.`);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Failed to restore record."
      );
      console.error("Failed to update personal Transport visibility", error);
    }
  };

  const confirmHideEnquiry = async () => {
    if (!hideTargetEnquiry) return;
    setHideLoading(true);
    try {
      await logisticsApi.hideEnquiry(hideTargetEnquiry.id);
      const targetLabel =
        hideTargetEnquiry.purchaseContract?.contractNumber ||
        hideTargetEnquiry.enquiryNo ||
        "Record";
      toast.success(`${targetLabel} hidden from your Transport queue.`);
      setHideTargetEnquiry(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to hide record.");
      console.error(
        "Failed to hide record from personal Transport queue",
        error
      );
    } finally {
      setHideLoading(false);
    }
  };

  if (isDirectShipmentWorkspace) {
    return (
      <TransportDrawer
        isOpen={drawerOpen}
        onClose={handleCloseDrawer}
        enquiry={selectedEnquiry}
        targetShipmentId={urlShipmentId}
        targetShipmentRef={urlShipmentRef}
        fromSource="shipments"
        shipment={urlShipmentData}
      />
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-[1700px] mx-auto space-y-4">
      {/* Page Header */}
      <div>
        <h1 className="text-lg font-semibold text-gray-900">
          Transport Management
        </h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Evaluate freight quotes, assign logistics, and generate execution
          shipments.
        </p>
      </div>

      {/* Unified Traditional Container (Tabs + Search + Table + Pagination) */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        {/* Toolbar */}
        <div className="bg-gray-50/80 border-b border-gray-200 px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto -mb-px">
            {[
              { id: "Active", label: "Enquiry Freight" },
              { id: "Freight Confirmation", label: "Freight Confirmation" },
              { id: "Closed", label: "Closed" },
              { id: "Hidden", label: "Hidden" },
              { id: "Purchase Contracts", label: "Purchase Contracts" },
            ].map((st) => {
              const isSelected = statusFilter === st.id;
              const showFreightBadgeDot =
                st.id === "Freight Confirmation" && hasNewFreightConfirmation;

              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (st.id === "Freight Confirmation") {
                      setHasNewFreightConfirmation(false);
                    }
                    setStatusFilter(st.id);
                  }}
                  className={`relative px-3 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${isSelected
                      ? "border-blue-600 text-blue-600 font-semibold"
                      : "border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300"
                    }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {st.label}
                    {showFreightBadgeDot && (
                      <span
                        aria-label="New freight confirmations available"
                        className="h-2 w-2 rounded-full bg-emerald-500"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="py-2 lg:py-0 w-full lg:w-[340px] shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Enquiry, PC, Business Ref, Product, Buyer..."
                className="w-full h-8 pl-8 pr-7 bg-white border border-gray-300 rounded-md text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="w-full overflow-x-auto">
          {statusFilter === "Freight Confirmation" ? (
            <FreightConfirmationTable
              data={data}
              loading={loading}
              highlightedRowId={highlightedRowId}
            />
          ) : (
            <LogisticsQueueTable
              data={data}
              mode={mode}
              loading={loading}
              onManage={handleOpenDrawer}
              onToggleHidden={handleToggleHidden}
              hiddenOnly={statusFilter === "Hidden"}
              isPurchaseContractsTab={statusFilter === "Purchase Contracts"}
              highlightedRowId={highlightedRowId}
            />
          )}
        </div>

        {/* Footer Pagination */}
        <div className="border-t border-gray-200 bg-gray-50/50 px-4 py-2.5">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={total}
            itemsPerPage={10}
            itemName="records"
            centered
          />
        </div>
      </div>

      {/* Detail Transport Drawer Workspace */}
      <TransportDrawer
        isOpen={drawerOpen}
        onClose={handleCloseDrawer}
        enquiry={selectedEnquiry}
        targetShipmentId={urlShipmentId}
        targetShipmentRef={urlShipmentRef}
        fromSource={urlFrom}
        shipment={urlShipmentData}
      />

      <ConfirmModal
        isOpen={hideTargetEnquiry !== null}
        onClose={() => setHideTargetEnquiry(null)}
        onConfirm={confirmHideEnquiry}
        isLoading={hideLoading}
        title="Hide from Transport?"
        message={`Hide ${hideTargetEnquiry?.purchaseContract?.contractNumber
            ? `contract "${hideTargetEnquiry.purchaseContract.contractNumber}"`
            : `enquiry "${hideTargetEnquiry?.enquiryNo}"`
          } from your Transport queue? It will remain available and can be restored from the Hidden tab.`}
        confirmLabel="Hide from Transport"
        confirmVariant="primary"
      />
    </div>
  );
}