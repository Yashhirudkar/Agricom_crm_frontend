"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Truck, Search } from "lucide-react";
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
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter); // Active, Closed, Hidden, Purchase Contracts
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
        const res = await logisticsApi.getShipmentWorkspace(urlShipmentId);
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
      setPage(1); // reset to page 1 on new search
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
        // When targeted for a specific shipment, never fall back to an arbitrary queue row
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
      // If only 1 result returned or user specifically searched for this record, pick it (only when not targeting a specific shipment)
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
      .catch(() => {
        // Keep existing badge state on transient network failure
      });
  }, [
    isAuthenticated,
    authInitialized,
    companyContextInitialized,
    activeCompanyId,
    isDirectShipmentWorkspace,
  ]);

  // Main data fetch - runs whenever any filter, page, or refreshKey changes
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
            // If targeting a shipment, ensure freight requirement is verified and allowed
            if (urlShipmentId && isFreightAllowedForUrlShipment !== true) {
              return;
            }

            const matched = findMatchingEnquiry(list);
            if (matched) {
              autoOpenHandled.current = true;
              setSelectedEnquiry(matched);
              setDrawerOpen(true);
              setHighlightedRowId(matched.id);

              // Clear openDrawer parameter from URL silently without reloading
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
              // Direct fallback if not on current page or filtered (only when not targeting a specific shipment)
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

    // Cleanup: if filters change before fetch completes, ignore stale response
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
        // Clear it so it doesn't reopen unexpectedly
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

      // Clear the update so it doesn't re-trigger continuously
      dispatch(setLatestTransportUpdate(null));
    }
  }, [latestTransportUpdate, dispatch]);

  // Sync Freight Confirmation unread indicator on load, tab switch, window focus, and real-time socket events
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
    setRefreshKey((k) => k + 1); // Trigger refetch on current page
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
    <div className="px-4 sm:px-6 md:px-6 py-3 max-w-[1600px] mx-auto space-y-3">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2.5">
            <Truck className="h-6 w-6 text-[#007aff] shrink-0" />
            Transport Management
          </h1>
          <p className="text-xs text-gray-500 font-medium mt-0.5">
            Evaluate freight quotes, assign logistics, and generate execution
            shipments.
          </p>
        </div>
      </div>

      {/* Unified Traditional Table Card (Header Bar + Table + Pagination) */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {/* Top Filter & Search Toolbar */}
        <div className="px-4 sm:px-4 py-2.5 bg-gray-50/60 border-b border-gray-200 flex flex-col xl:flex-row xl:items-center justify-between gap-2">
          {/* Left Side: Mode + Status Tabs */}
          <div className="order-2 flex items-center gap-2.5 overflow-x-auto py-1.5 -my-1.5">
            {/* Mode Badge */}
            <div className="flex items-center bg-gray-100/90 p-1 rounded-xl border border-gray-200/60 shrink-0">
              <span className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-white text-gray-900 shadow-2xs">
                All
              </span>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center bg-gray-100/90 p-1 rounded-xl border border-gray-200/60 shrink-0 gap-1">
              {[
                { id: "Freight Confirmation", label: "Freight Confirmation" },
                { id: "Active", label: "Enquiry Freight" },
                { id: "Closed", label: "Closed" },
                { id: "Hidden", label: "Hidden" },
                { id: "Purchase Contracts", label: "Purchase Contracts" },
              ].map((st) => {
                const isSelected = statusFilter === st.id;
                let activeClass = "bg-slate-800 text-white shadow-xs";
                if (st.id === "Freight Confirmation") {
                  activeClass = "bg-emerald-600 text-white shadow-xs";
                } else if (st.id === "Purchase Contracts") {
                  activeClass = "bg-blue-600 text-white shadow-xs";
                } else if (st.id === "Hidden") {
                  activeClass = "bg-amber-600 text-white shadow-xs";
                }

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
                    className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all cursor-pointer ${isSelected
                      ? activeClass
                      : "text-gray-600 hover:text-gray-900 hover:bg-white/70"
                      }`}
                  >
                    {st.label}
                    {showFreightBadgeDot && (
                      <span
                        aria-label="New freight confirmations available"
                        className="pointer-events-none absolute -top-1 -right-1 z-10 h-[9px] w-[9px] rounded-full bg-green-500 ring-[1.5px] ring-white animate-freight-dot-glow"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Side: Combined Search Inputs grouped together */}
          <div className="order-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full xl:w-auto shrink-0">
            {/* Main Search Input */}
            <div className="relative flex-1 sm:w-[360px] lg:w-[400px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Enquiry, PC, Business Ref, Product, Buyer..."
                className="w-full h-9 pl-8.5 pr-7 bg-white border border-gray-200 rounded-lg text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/15 transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Responsive Table Wrapper */}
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
        <div className="border-t border-gray-100 bg-gray-50/40 px-4 py-2.5">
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