"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector } from "react-redux";
import { selectActiveCompanyId } from "@/store/slices/companyContextSlice";
import { logisticsApi } from "../services/logisticsApi";
import { portsApi } from "@/api/ports.api";
import {
  getPortCountryOptions,
  getPortCityOptions,
  getPortOptions,
} from "../utils/portMasterLocations";
import {
  Package,
  X,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ArrowUpDown,
  Eye,
  Pencil,
  Trash2,
  Star,
  RotateCcw,
  Truck,
  Ship,
  Train,
  Plane,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Plus,
  ClipboardList,
  FileText,
  MapPin,
} from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { toast } from "sonner";
import Select from "react-select";
import AddFreightQuoteModal from "../components/AddFreightQuoteModal";
import DirectFreightQuoteDrawer from "../components/DirectFreightQuoteDrawer";
import Pagination from "@/components/common/Pagination";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { normalizeTruckCapacity } from "../utils/truckCapacity";
import {
  formatQuoteEquipment,
  formatRoutePath,
  normalizeTransportMode,
  resolveLogisticsTransportMode,
} from "../utils/transportMode";

// ─── Constants ───────────────────────────────────────────────────────────────

const SORT_OPTIONS = [
  { key: "createdAt", label: "Created Date" },
  { key: "freightAmount", label: "Freight Amount" },
  { key: "transitDays", label: "Transit Days" },
  { key: "validityDate", label: "Valid Till" },
];

const filterSelectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: "32px",
    height: "32px",
    borderRadius: "6px",
    borderColor: state.isFocused ? "#2563eb" : "#d1d5db",
    boxShadow: state.isFocused ? "0 0 0 1px #2563eb" : "none",
    backgroundColor: "#ffffff",
    cursor: "pointer",
    "&:hover": { borderColor: state.isFocused ? "#2563eb" : "#9ca3af" },
  }),
  valueContainer: (base) => ({ ...base, padding: "0 8px" }),
  singleValue: (base) => ({
    ...base,
    color: "#111827",
    fontSize: "0.75rem",
    fontWeight: 500,
  }),
  input: (base) => ({ ...base, margin: 0, padding: 0, fontSize: "0.75rem" }),
  placeholder: (base) => ({
    ...base,
    color: "#6b7280",
    fontSize: "0.75rem",
    fontWeight: 400,
  }),
  dropdownIndicator: (base) => ({
    ...base,
    padding: "4px 6px",
    color: "#6b7280",
    "& svg": { width: "14px", height: "14px" },
  }),
  clearIndicator: (base) => ({ ...base, padding: "4px", color: "#9ca3af" }),
  indicatorSeparator: () => ({ display: "none" }),
  menu: (base) => ({ ...base, zIndex: 50, borderRadius: "6px" }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
  option: (base, state) => ({
    ...base,
    fontSize: "0.75rem",
    backgroundColor: state.isSelected
      ? "#2563eb"
      : state.isFocused
        ? "#f3f4f6"
        : "#ffffff",
    color: state.isSelected ? "#ffffff" : "#1f2937",
    cursor: "pointer",
  }),
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getOriginDisplay(enquiry) {
  if (!enquiry) return "N/A";
  if (enquiry.origin && enquiry.origin !== "—") return enquiry.origin;
  if (enquiry.transportRoute?.origin) return enquiry.transportRoute.origin;
  if (enquiry.transportDetails?.[0]?.origin) return enquiry.transportDetails[0].origin;
  const mode = (enquiry.logistics?.transportMode || "").toLowerCase();
  if (mode === "sea") return enquiry.originPort || enquiry.originCity || enquiry.originCountryId || "N/A";
  if (mode === "rail") return enquiry.originCity || enquiry.originState || "N/A";
  return enquiry.originCity || enquiry.originPort || enquiry.originState || "N/A";
}

function getDestinationDisplay(enquiry) {
  if (!enquiry) return "N/A";
  if (enquiry.destination && enquiry.destination !== "—") return enquiry.destination;
  if (enquiry.transportRoute?.destination) return enquiry.transportRoute.destination;
  if (enquiry.transportDetails?.[0]?.destination) return enquiry.transportDetails[0].destination;
  const mode = (enquiry.logistics?.transportMode || "").toLowerCase();
  if (mode === "sea") return enquiry.destinationPort || enquiry.destinationCity || enquiry.destinationCountry || "N/A";
  if (mode === "rail") return enquiry.destinationCity || enquiry.destinationState || "N/A";
  return enquiry.destinationCity || enquiry.destinationPort || enquiry.destinationState || "N/A";
}

function getEquipmentDisplay(quote) {
  const mode = normalizeTransportMode(quote?.logistics?.transportMode).toLowerCase();
  if (mode === "sea") {
    const parts = [quote.containerType, quote.containerSize].filter(Boolean);
    return parts.join(" · ") || quote.vehicleType || "N/A";
  }
  if (mode === "rail" || quote?.wagonType || quote?.wagonCapacity) {
    const parts = [quote.wagonType, quote.wagonCapacity].filter(Boolean);
    return parts.join(" · ") || quote.vehicleType || "N/A";
  }
  const formatted = formatQuoteEquipment(quote, mode);
  if (formatted) return formatted;
  const truckCap = quote.truckCapacity ? normalizeTruckCapacity(quote.truckCapacity) : "";
  const parts = [quote.truckType, truckCap].filter(Boolean);
  return parts.join(" · ") || quote.vehicleType || "N/A";
}

function TransportModeIcon({ mode, className = "h-3.5 w-3.5" }) {
  const m = (mode || "").toLowerCase();
  if (m === "sea") return <Ship className={className} />;
  if (m === "rail") return <Train className={className} />;
  if (m === "air") return <Plane className={className} />;
  return <Truck className={className} />;
}

function getQuoteStatus(quote) {
  if (quote.isPreferred) return "preferred";
  if (quote.isRejected) return "rejected";
  if (quote.validityDate && new Date(quote.validityDate) < new Date()) return "expired";
  const st = (quote.status || "").toLowerCase();
  if (st === "draft") return "draft";
  if (st === "submitted") return "submitted";
  return "active";
}

function StatusBadge({ quote }) {
  const status = getQuoteStatus(quote);

  if (status === "preferred")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
        <Star className="h-3 w-3 fill-amber-400 stroke-amber-500" /> Preferred
      </span>
    );
  if (status === "rejected")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
        <X className="h-3 w-3" /> Rejected
      </span>
    );
  if (status === "expired")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle className="h-3 w-3" /> Expired
      </span>
    );
  if (status === "draft")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
        <Pencil className="h-3 w-3" /> Draft
      </span>
    );
  if (status === "submitted")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
        <Clock className="h-3 w-3" /> Submitted
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
      <CheckCircle2 className="h-3 w-3" /> Active
    </span>
  );
}

function formatMoney(amount, currency = "INR") {
  if (!amount && amount !== 0) return "—";
  const num = Number(amount);
  if (isNaN(num)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);
}

function safeFormatDate(dateStr, fmt = "dd MMM yyyy") {
  if (!dateStr) return "—";
  try {
    const parsed = typeof dateStr === "string" ? parseISO(dateStr) : new Date(dateStr);
    return isValid(parsed) ? format(parsed, fmt) : "—";
  } catch {
    return "—";
  }
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function FreightManagementPage() {
  const activeCompanyId = useSelector(selectActiveCompanyId);

  // Data state
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Filter & pagination state
  const [debouncedZipCodeFilter, setDebouncedZipCodeFilter] = useState("");
  const [productFilter, setProductFilter] = useState("all");
  const [originCountryFilter, setOriginCountryFilter] = useState("all");
  const [originCityFilter, setOriginCityFilter] = useState("all");
  const [originPlaceFilter, setOriginPlaceFilter] = useState("all");
  const [destinationCountryFilter, setDestinationCountryFilter] = useState("all");
  const [destinationCityFilter, setDestinationCityFilter] = useState("all");
  const [destinationPlaceFilter, setDestinationPlaceFilter] = useState("all");
  const [zipCodeFilter, setZipCodeFilter] = useState("");
  const [transportMode, setTransportMode] = useState("All");
  const [statusFilter, setStatusFilter] = useState("all");

  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortDir, setSortDir] = useState("DESC");
  const [refreshKey, setRefreshKey] = useState(0);
  const [locationRecords, setLocationRecords] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [quoteLocationRecords, setQuoteLocationRecords] = useState({
    origin: [],
    destination: [],
    zipCodes: [],
  });

  useEffect(() => {
    let active = true;
    portsApi
      .getLocationOptions()
      .then((response) => {
        if (active) setLocationRecords(response?.data || []);
      })
      .catch((err) => {
        console.error("Failed to load Port Master locations", err);
        if (active) toast.error("Failed to load Port Master location filters.");
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    logisticsApi
      .getDirectQuoteLocationOptions()
      .then((response) => {
        const options = response.data?.data;
        if (
          !Array.isArray(options?.origin) ||
          !Array.isArray(options?.destination) ||
          !Array.isArray(options?.zipCodes)
        ) {
          throw new Error("Saved Direct Quote location response is invalid");
        }
        if (active) setQuoteLocationRecords(options);
      })
      .catch((err) => {
        console.error("Failed to load saved Direct Quote location filters", err);
        if (active) toast.error("Failed to load saved Direct Quote location filters.");
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  // Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState(null);
  useEscapeKey(() => setDeleteTarget(null), Boolean(deleteTarget));
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedZipCodeFilter(zipCodeFilter.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [zipCodeFilter]);

  // Reset page on filter change
  useEffect(() => {
    setPage(1);
  }, [
    transportMode,
    statusFilter,
    productFilter,
    originCountryFilter,
    originCityFilter,
    originPlaceFilter,
    destinationCountryFilter,
    destinationCityFilter,
    destinationPlaceFilter,
    debouncedZipCodeFilter,
  ]);

  const [expandedQuotes, setExpandedQuotes] = useState(new Set());

  const toggleQuote = (quoteId) => {
    setExpandedQuotes((prev) => {
      const next = new Set(prev);
      if (next.has(quoteId)) next.delete(quoteId);
      else next.add(quoteId);
      return next;
    });
  };

  const normalizedData = useMemo(() => {
    return data.map((quote) => {
      const enquiry = quote.logistics?.enquiry;
      const pc = quote.purchaseContract || enquiry?.purchaseContract;
      const sc = quote.salesContract || enquiry?.salesContract;
      const hasPurchaseContract = Boolean(pc);
      const pcOrigin = pc?.placeOfLoading || null;
      const pcDestination =
        pc?.salesContractDestination ||
        sc?.destinationLocationName ||
        sc?.deliveryPlace ||
        pc?.deliveryPlace ||
        null;

      const productName = quote.isDirect
        ? quote.product?.name || "N/A"
        : enquiry?.product?.name || "N/A";

      let routes = quote.freightRoutes || [];

      if (!routes || routes.length === 0) {
        routes = [
          {
            id: `legacy_route_${quote.id}`,
            origin:
              hasPurchaseContract && pcOrigin
                ? pcOrigin
                : quote.isDirect
                  ? quote.origin || quote.loadingPoint
                  : enquiry?.transportDetails?.[0]?.origin || getOriginDisplay(enquiry),
            destination:
              hasPurchaseContract && pcDestination
                ? pcDestination
                : quote.isDirect
                  ? quote.destination
                  : enquiry?.transportDetails?.[0]?.destination || getDestinationDisplay(enquiry),
            hasPurchaseContract,
            rates: [
              {
                id: `legacy_rate_${quote.id}`,
                partner: quote.seller,
                partnerId: quote.sellerId,
                equipment: getEquipmentDisplay(quote),
                transitDays: quote.transitDays,
                currency: quote.currency,
                amount: quote.freightAmount,
                validTill: quote.validityDate,
                status: quote.status || "Active",
                _legacyQuote: quote,
              },
            ],
          },
        ];
      } else {
        routes = routes.map((r) => ({
          ...r,
          origin: hasPurchaseContract && pcOrigin ? pcOrigin : r.origin,
          destination: hasPurchaseContract && pcDestination ? pcDestination : r.destination,
          hasPurchaseContract,
        }));
      }

      let totalQuotes = 0;
      let minRate = Infinity;
      let maxRate = -Infinity;
      let currencyStr = "INR";

      const normalizedRoutes = routes.map((route, routeIdx) => {
        let rMin = Infinity;
        let rMax = -Infinity;
        let rActive = 0;
        let rExpired = 0;
        let rTotalTrans = 0;
        let rTransCount = 0;

        const rates = route.rates || [];
        rates.forEach((rate) => {
          totalQuotes++;
          const amt = Number(rate.amount);
          if (!isNaN(amt) && amt > 0) {
            if (amt < minRate) minRate = amt;
            if (amt > maxRate) maxRate = amt;
            if (amt < rMin) rMin = amt;
            if (amt > rMax) rMax = amt;
            if (rate.currency && rate.currency !== "INR") currencyStr = rate.currency;
          }

          const isExpired = rate.validTill && new Date(rate.validTill) < new Date();
          if (isExpired) rExpired++;
          else rActive++;

          const tDays = Number(rate.transitDays);
          if (tDays > 0) {
            rTotalTrans += tDays;
            rTransCount++;
          }
        });

        return {
          ...route,
          routeKey: route.id || `route_${quote.id}_${routeIdx}`,
          stats: {
            quotesCount: rates.length,
            minRate: rMin === Infinity ? null : rMin,
            maxRate: rMax === -Infinity ? null : rMax,
            avgTransit: rTransCount > 0 ? Math.round(rTotalTrans / rTransCount) : null,
            activeQuotes: rActive,
            expiredQuotes: rExpired,
          },
        };
      });

      return {
        ...quote,
        hasPurchaseContract,
        purchaseContract: pc,
        productName,
        normalizedRoutes,
        stats: {
          totalRoutes: normalizedRoutes.length,
          totalQuotes,
          minRate: minRate === Infinity ? null : minRate,
          maxRate: maxRate === -Infinity ? null : maxRate,
          currencyStr,
        },
      };
    });
  }, [data]);

  const productOptions = useMemo(() => {
    const set = new Set();
    normalizedData.forEach((q) => {
      if (q.productName && q.productName !== "N/A" && q.productName !== "—") set.add(q.productName);
    });
    return Array.from(set).sort();
  }, [normalizedData]);

  const originFilterRecords = quoteLocationRecords.origin;
  const destinationFilterRecords = quoteLocationRecords.destination;
  const originCountryOptions = useMemo(
    () => getPortCountryOptions(originFilterRecords),
    [originFilterRecords]
  );
  const destinationCountryOptions = useMemo(
    () => getPortCountryOptions(destinationFilterRecords),
    [destinationFilterRecords]
  );
  const originCityOptions = useMemo(
    () => getPortCityOptions(originFilterRecords),
    [originFilterRecords]
  );
  const originPlaceOptions = useMemo(
    () => getPortOptions(originFilterRecords),
    [originFilterRecords]
  );
  const destinationCityOptions = useMemo(
    () => getPortCityOptions(destinationFilterRecords),
    [destinationFilterRecords]
  );
  const destinationPlaceOptions = useMemo(
    () => getPortOptions(destinationFilterRecords),
    [destinationFilterRecords]
  );
  const zipCodeOptions = useMemo(
    () => quoteLocationRecords.zipCodes.map((zipCode) => ({ value: zipCode, label: zipCode })),
    [quoteLocationRecords.zipCodes]
  );

  // Fetch data
  const fetchData = useCallback(async () => {
    if (!activeCompanyId) return;
    setIsLoading(true);
    try {
      const params = {
        page,
        limit: 15,
        sortBy,
        sortDir,
        ...(productFilter !== "all" && { product: productFilter }),
        ...(originCountryFilter !== "all" && { originCountry: originCountryFilter }),
        ...(originCityFilter !== "all" && { originCity: originCityFilter }),
        ...(originPlaceFilter !== "all" && { originPlace: originPlaceFilter }),
        ...(destinationCountryFilter !== "all" && { destinationCountry: destinationCountryFilter }),
        ...(destinationCityFilter !== "all" && { destinationCity: destinationCityFilter }),
        ...(destinationPlaceFilter !== "all" && { destinationPlace: destinationPlaceFilter }),
        ...(debouncedZipCodeFilter && { zipCode: debouncedZipCodeFilter }),
        ...(transportMode !== "All" && { transportMode }),
        ...(statusFilter !== "all" && { status: statusFilter }),
      };
      const res = await logisticsApi.getAllFreightQuotes(params);
      setData(res.data?.data || []);
      setTotal(res.data?.total || 0);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      console.error("Failed to fetch freight quotes", err);
      toast.error("Failed to load freight quotes.");
    } finally {
      setIsLoading(false);
    }
  }, [
    activeCompanyId,
    page,
    productFilter,
    originCountryFilter,
    originCityFilter,
    originPlaceFilter,
    destinationCountryFilter,
    destinationCityFilter,
    destinationPlaceFilter,
    debouncedZipCodeFilter,
    transportMode,
    statusFilter,
    sortBy,
    sortDir,
    refreshKey,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Sorting toggle
  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "DESC" ? "ASC" : "DESC"));
    } else {
      setSortBy(col);
      setSortDir("DESC");
    }
    setPage(1);
  };

  // Reset all filters
  const resetFilters = () => {
    setProductFilter("all");
    setOriginCountryFilter("all");
    setOriginCityFilter("all");
    setOriginPlaceFilter("all");
    setDestinationCountryFilter("all");
    setDestinationCityFilter("all");
    setDestinationPlaceFilter("all");
    setZipCodeFilter("");
    setDebouncedZipCodeFilter("");
    setTransportMode("All");
    setStatusFilter("all");
    setSortBy("createdAt");
    setSortDir("DESC");
    setPage(1);
    setRefreshKey((k) => k + 1);
  };

  const hasActiveFilters =
    productFilter !== "all" ||
    originCountryFilter !== "all" ||
    originCityFilter !== "all" ||
    originPlaceFilter !== "all" ||
    destinationCountryFilter !== "all" ||
    destinationCityFilter !== "all" ||
    destinationPlaceFilter !== "all" ||
    Boolean(zipCodeFilter.trim()) ||
    transportMode !== "All" ||
    statusFilter !== "all";

  // Delete handler
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      if (deleteTarget.isDirect || !deleteTarget.logisticsId) {
        await logisticsApi.deleteDirectFreightQuote(deleteTarget.id);
      } else {
        await logisticsApi.deleteFreightQuote(deleteTarget.logisticsId, deleteTarget.id);
      }
      toast.success(`Quote ${deleteTarget.quoteNumber} deleted.`);
      setDeleteTarget(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete quote.");
    } finally {
      setDeleteLoading(false);
    }
  };

  // View handler
  const handleView = (quote) => {
    setEditTarget({ ...quote, isViewOnly: true });
    setAddModalOpen(true);
  };

  const SortIcon = ({ col }) => {
    if (sortBy !== col) return <ArrowUpDown className="h-3 w-3 text-gray-400 ml-1 inline" />;
    return sortDir === "DESC" ? (
      <ChevronDown className="h-3 w-3 text-blue-600 ml-1 inline" />
    ) : (
      <ChevronUp className="h-3 w-3 text-blue-600 ml-1 inline" />
    );
  };

  return (
    <div className="p-4 md:p-6 max-w-[1700px] mx-auto space-y-4">
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Freight Management</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            View, filter and manage all freight quotations across every shipment.
          </p>
        </div>
        <button
          onClick={() => {
            setEditTarget({ isDirect: true });
            setAddModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Add Freight Quote
        </button>
      </div>

      {/* ── Unified Filter + Table Container ────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        {/* Filter Bar */}
        <div className="bg-gray-50/80 border-b border-gray-200 px-4 py-3">
          <div className="overflow-x-auto">
            <div className="flex w-max min-w-full flex-nowrap items-end gap-4">
              {/* Origin Group */}
              <div className="shrink-0 pr-4 border-r border-gray-200">
                <span className="block text-[11px] font-semibold text-gray-600 mb-1.5">
                  Origin
                </span>
                <div className="flex items-center gap-2">
                  <div className="w-[140px]">
                    <Select
                      aria-label="From Country"
                      isSearchable
                      isClearable
                      options={originCountryOptions}
                      value={
                        originCountryOptions.find((o) => o.value === originCountryFilter) || null
                      }
                      onChange={(o) => setOriginCountryFilter(o?.value || "all")}
                      placeholder="From Country"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                  <div className="w-[140px]">
                    <Select
                      aria-label="From City"
                      isSearchable
                      isClearable
                      options={originCityOptions}
                      value={
                        originCityOptions.find((o) => o.value === originCityFilter) ||
                        (originCityFilter !== "all"
                          ? { value: originCityFilter, label: originCityFilter }
                          : null)
                      }
                      onChange={(o) => setOriginCityFilter(o?.value || "all")}
                      placeholder="From City"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                  <div className="w-[155px]">
                    <Select
                      aria-label="From Place / Port"
                      isSearchable
                      isClearable
                      options={originPlaceOptions}
                      value={
                        originPlaceOptions.find((o) => o.value === originPlaceFilter) ||
                        (originPlaceFilter !== "all"
                          ? { value: originPlaceFilter, label: originPlaceFilter }
                          : null)
                      }
                      onChange={(o) => setOriginPlaceFilter(o?.value || "all")}
                      placeholder="From Place / Port"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                </div>
              </div>

              {/* Destination Group */}
              <div className="shrink-0">
                <span className="block text-[11px] font-semibold text-gray-600 mb-1.5">
                  Destination
                </span>
                <div className="flex items-center gap-2">
                  <div className="w-[140px]">
                    <Select
                      aria-label="To Country"
                      isSearchable
                      isClearable
                      options={destinationCountryOptions}
                      value={
                        destinationCountryOptions.find(
                          (o) => o.value === destinationCountryFilter
                        ) || null
                      }
                      onChange={(o) => setDestinationCountryFilter(o?.value || "all")}
                      placeholder="To Country"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                  <div className="w-[140px]">
                    <Select
                      aria-label="To City"
                      isSearchable
                      isClearable
                      options={destinationCityOptions}
                      value={
                        destinationCityOptions.find((o) => o.value === destinationCityFilter) ||
                        (destinationCityFilter !== "all"
                          ? { value: destinationCityFilter, label: destinationCityFilter }
                          : null)
                      }
                      onChange={(o) => setDestinationCityFilter(o?.value || "all")}
                      placeholder="To City"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                  <div className="w-[155px]">
                    <Select
                      aria-label="To Place / Port"
                      isSearchable
                      isClearable
                      options={destinationPlaceOptions}
                      value={
                        destinationPlaceOptions.find((o) => o.value === destinationPlaceFilter) ||
                        (destinationPlaceFilter !== "all"
                          ? { value: destinationPlaceFilter, label: destinationPlaceFilter }
                          : null)
                      }
                      onChange={(o) => setDestinationPlaceFilter(o?.value || "all")}
                      placeholder="To Place / Port"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                  <div className="w-[120px]">
                    <Select
                      aria-label="ZIP Code"
                      isSearchable
                      isClearable
                      options={zipCodeOptions}
                      value={
                        zipCodeOptions.find((o) => o.value === zipCodeFilter) ||
                        (zipCodeFilter ? { value: zipCodeFilter, label: zipCodeFilter } : null)
                      }
                      onChange={(o) => setZipCodeFilter(o?.value || "")}
                      placeholder="ZIP Code"
                      styles={filterSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                </div>
              </div>

              {hasActiveFilters && (
                <button
                  onClick={resetFilters}
                  className="inline-flex h-[32px] shrink-0 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-gray-500" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <p className="text-[11px] text-gray-500 mt-2">
              Showing {data.length} of {total} filtered result{total !== 1 ? "s" : ""}
            </p>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1200px]">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-600 text-[11px] font-semibold uppercase tracking-wide">
                <th className="px-4 py-3 w-10"></th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3 text-center">Total Quotes</th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort("freightAmount")}
                    className="inline-flex items-center gap-0.5 cursor-pointer hover:text-gray-900"
                  >
                    Lowest Rate <SortIcon col="freightAmount" />
                  </button>
                </th>
                <th className="px-4 py-3">Highest Rate</th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort("updatedAt")}
                    className="inline-flex items-center gap-0.5 cursor-pointer hover:text-gray-900"
                  >
                    Last Updated <SortIcon col="updatedAt" />
                  </button>
                </th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan="9" className="py-16 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600 mx-auto mb-2" />
                    <p className="text-xs text-gray-500">Loading freight quotes...</p>
                  </td>
                </tr>
              ) : normalizedData.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-16 text-center">
                    <Package className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-gray-700">No Freight Quotes Found</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {hasActiveFilters
                        ? "Try adjusting your filters."
                        : 'Click "Add Freight Quote" to create your first quote.'}
                    </p>
                  </td>
                </tr>
              ) : (
                normalizedData.map((quote) => {
                  const isExpanded = expandedQuotes.has(quote.id);
                  return (
                    <React.Fragment key={quote.id}>
                      {/* Main Row */}
                      <tr
                        className={`hover:bg-gray-50 transition-colors cursor-pointer ${quote.isPreferred ? "bg-amber-50/30" : ""
                          } ${isExpanded ? "bg-gray-50/70" : ""}`}
                        onClick={() => toggleQuote(quote.id)}
                      >
                        <td className="px-4 py-3 text-gray-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-gray-600" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-1.5 text-[13px] font-medium text-gray-900">
                            <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                            <span
                              className="min-w-0 whitespace-normal break-words"
                              title={quote.normalizedRoutes?.[0]?.origin}
                            >
                              {quote.normalizedRoutes?.[0]?.origin || "N/A"}
                            </span>
                          </div>
                          {quote.hasPurchaseContract && (
                            <div className="mt-1 ml-5">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 select-none cursor-help"
                                title={
                                  "Source: Purchase Contract\n\nThis location is automatically synced from the Purchase Contract."
                                }
                              >
                                <FileText className="h-2.5 w-2.5 shrink-0" />
                                Purchase Contract
                              </span>
                            </div>
                          )}
                          <div className="mt-1 ml-5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-gray-500 font-mono">
                              {quote.quoteNumber}
                            </span>
                            {quote.isDirect ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Truck className="h-2.5 w-2.5" /> Direct
                              </span>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                  <ClipboardList className="h-2.5 w-2.5" /> Enquiry
                                </span>
                                {quote.logistics?.enquiry?.enquiryNumber && (
                                  <span className="text-[10px] text-gray-500">
                                    Ref: {quote.logistics.enquiry.enquiryNumber}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-1.5 text-[13px] font-medium text-gray-900">
                            <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span
                              className="min-w-0 whitespace-normal break-words"
                              title={quote.normalizedRoutes?.[0]?.destination}
                            >
                              {quote.normalizedRoutes?.[0]?.destination || "N/A"}
                            </span>
                          </div>
                          {quote.hasPurchaseContract && (
                            <div className="mt-1 ml-5">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 select-none cursor-help"
                                title={
                                  "Source: Purchase Contract\n\nThis location is automatically synced from the Purchase Contract."
                                }
                              >
                                <FileText className="h-2.5 w-2.5 shrink-0" />
                                Purchase Contract
                              </span>
                            </div>
                          )}
                          {quote.normalizedRoutes?.length > 1 && (
                            <span className="ml-5 mt-1 inline-block text-[10px] text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded">
                              +{quote.normalizedRoutes.length - 1} more
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-center font-medium text-gray-700 tabular-nums">
                          {quote.stats.totalQuotes}
                        </td>

                        <td className="px-4 py-3 font-semibold text-emerald-700 tabular-nums">
                          {quote.stats.minRate !== null
                            ? formatMoney(quote.stats.minRate, quote.stats.currencyStr)
                            : "—"}
                        </td>

                        <td className="px-4 py-3 font-medium text-gray-700 tabular-nums">
                          {quote.stats.maxRate !== null
                            ? formatMoney(quote.stats.maxRate, quote.stats.currencyStr)
                            : "—"}
                        </td>

                        <td className="px-4 py-3 text-gray-600 tabular-nums">
                          {safeFormatDate(quote.updatedAt)}
                        </td>

                        <td className="px-4 py-3 text-center">
                          <StatusBadge quote={quote} />
                        </td>

                        <td
                          className="px-4 py-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleView(quote)}
                              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                              title="View"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setEditTarget(quote);
                                setAddModalOpen(true);
                              }}
                              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(quote)}
                              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Routes */}
                      {isExpanded && (
                        <tr>
                          <td colSpan="9" className="p-0 bg-gray-50 border-b border-gray-200">
                            <div className="pl-12 pr-4 py-3.5 space-y-3">
                              {/* Metadata Strip */}
                              <div className="flex flex-wrap gap-x-6 gap-y-1.5 items-center bg-white px-3.5 py-2.5 rounded-md border border-gray-200 text-xs">
                                <div>
                                  <span className="text-gray-500 mr-1.5">Business Ref No.:</span>
                                  <span className="font-mono font-semibold text-gray-900">
                                    {quote.businessReference ||
                                      quote.businessTransaction?.businessReference ||
                                      quote.logistics?.enquiry?.businessReference ||
                                      "—"}
                                  </span>
                                </div>
                                {quote.isDirect ? (
                                  <>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Source:</span>
                                      <span className="font-medium text-gray-800">
                                        Created Directly
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Created By:</span>
                                      <span className="font-medium text-gray-800">
                                        {quote.createdBy?.name || quote.createdById || "System"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Created Date:</span>
                                      <span className="font-medium text-gray-800 tabular-nums">
                                        {safeFormatDate(quote.createdAt)}
                                      </span>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Linked Enquiry:</span>
                                      <span className="font-medium text-blue-600 hover:underline cursor-pointer">
                                        {quote.logistics?.enquiry?.enquiryNumber || "N/A"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Buyer:</span>
                                      <span className="font-medium text-gray-800">
                                        {quote.logistics?.enquiry?.companyName ||
                                          quote.logistics?.enquiry?.buyer?.name ||
                                          quote.logistics?.enquiry?.company?.name ||
                                          "N/A"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500 mr-1.5">Enquiry Date:</span>
                                      <span className="font-medium text-gray-800 tabular-nums">
                                        {safeFormatDate(
                                          quote.logistics?.enquiry?.enquiryDate ||
                                          quote.logistics?.enquiry?.createdAt ||
                                          quote.createdAt
                                        )}
                                      </span>
                                    </div>
                                    {quote.logistics?.enquiry?.selectedQuoteId && (
                                      <div>
                                        <span className="text-gray-500 mr-1.5">Selected Quote:</span>
                                        <span className="font-medium text-emerald-700">Yes</span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>

                              {quote.normalizedRoutes.map((route) => (
                                <div
                                  key={route.routeKey}
                                  className="bg-white rounded-md border border-gray-200 overflow-hidden"
                                >
                                  {/* Route Header */}
                                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 border-b border-gray-200 bg-gray-50/70">
                                    <div className="flex items-start gap-6">
                                      <div>
                                        <p className="text-[10px] font-semibold text-gray-500 uppercase mb-0.5 ml-5">
                                          From
                                        </p>
                                        <div className="flex items-center gap-1.5 text-xs font-medium text-gray-900">
                                          <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                          <span
                                            className="min-w-0 whitespace-normal break-words"
                                            title={route.origin}
                                          >
                                            {route.origin}
                                          </span>
                                        </div>
                                        {route.hasPurchaseContract && (
                                          <div className="mt-1 ml-5">
                                            <span
                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 select-none cursor-help"
                                              title={
                                                "Source: Purchase Contract\n\nThis location is automatically synced from the Purchase Contract."
                                              }
                                            >
                                              <FileText className="h-2.5 w-2.5 shrink-0" />
                                              Purchase Contract
                                            </span>
                                          </div>
                                        )}
                                      </div>

                                      <div>
                                        <p className="text-[10px] font-semibold text-gray-500 uppercase mb-0.5 ml-5">
                                          To
                                        </p>
                                        <div className="flex items-center gap-1.5 text-xs font-medium text-gray-900">
                                          <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                          <span
                                            className="min-w-0 whitespace-normal break-words"
                                            title={route.destination}
                                          >
                                            {route.destination}
                                          </span>
                                        </div>
                                        {route.hasPurchaseContract && (
                                          <div className="mt-1 ml-5">
                                            <span
                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 select-none cursor-help"
                                              title={
                                                "Source: Purchase Contract\n\nThis location is automatically synced from the Purchase Contract."
                                              }
                                            >
                                              <FileText className="h-2.5 w-2.5 shrink-0" />
                                              Purchase Contract
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-5 text-[11px] text-gray-600 tabular-nums">
                                      <div>
                                        <span className="text-gray-500">Quotes: </span>
                                        <span className="font-semibold text-gray-900">
                                          {route.stats.quotesCount}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">Lowest: </span>
                                        <span className="font-semibold text-emerald-700">
                                          {route.stats.minRate !== null
                                            ? formatMoney(
                                              route.stats.minRate,
                                              quote.stats.currencyStr
                                            )
                                            : "—"}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">Highest: </span>
                                        <span className="font-semibold text-gray-900">
                                          {route.stats.maxRate !== null
                                            ? formatMoney(
                                              route.stats.maxRate,
                                              quote.stats.currencyStr
                                            )
                                            : "—"}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">Avg Transit: </span>
                                        <span className="font-semibold text-gray-900">
                                          {route.stats.avgTransit ? `${route.stats.avgTransit}d` : "—"}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Inner Rates Table */}
                                  <table className="w-full text-left">
                                    <thead>
                                      <tr className="bg-gray-50/40 text-[10px] uppercase tracking-wide font-semibold text-gray-500 border-b border-gray-200">
                                        <th className="px-3.5 py-2">Partner</th>
                                        <th className="px-3.5 py-2">Equipment</th>
                                        <th className="px-3.5 py-2 text-center">Transit</th>
                                        <th className="px-3.5 py-2">Amount</th>
                                        <th className="px-3.5 py-2">Valid Till</th>
                                        <th className="px-3.5 py-2 text-center">Status</th>
                                        <th className="px-3.5 py-2 text-center">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-xs">
                                      {route.rates.map((rate, rIdx) => {
                                        const dateStr = safeFormatDate(rate.validTill);
                                        const isExpired =
                                          rate.validTill && new Date(rate.validTill) < new Date();
                                        return (
                                          <tr
                                            key={rate.id || rIdx}
                                            className="hover:bg-gray-50 transition-colors"
                                          >
                                            <td
                                              className="px-3.5 py-2 font-medium text-gray-900 truncate max-w-[160px]"
                                              title={rate.partner?.entityName}
                                            >
                                              {rate.partner?.entityName || "N/A"}
                                            </td>
                                            <td className="px-3.5 py-2 text-gray-600 truncate max-w-[140px]">
                                              <div>{rate.equipment || "N/A"}</div>
                                              {formatRoutePath((rate._legacyQuote || quote)?.routePath) && (
                                                <div className="text-[10px] font-medium text-indigo-700 truncate">
                                                  {formatRoutePath((rate._legacyQuote || quote)?.routePath)}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-3.5 py-2 text-center tabular-nums">
                                              <span
                                                className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-medium ${rate.transitDays > 0
                                                    ? "bg-blue-50 text-blue-700"
                                                    : "text-gray-400"
                                                  }`}
                                              >
                                                {rate.transitDays > 0 ? `${rate.transitDays}d` : "N/A"}
                                              </span>
                                            </td>
                                            <td className="px-3.5 py-2 font-semibold text-gray-900 tabular-nums">
                                              {formatMoney(rate.amount, rate.currency)}
                                              {rate.currency && rate.currency !== "INR" && (
                                                <span className="ml-1 text-[10px] text-gray-500 font-mono">
                                                  {rate.currency}
                                                </span>
                                              )}
                                            </td>
                                            <td className="px-3.5 py-2 tabular-nums">
                                              <span
                                                className={
                                                  isExpired ? "text-red-600 font-medium" : "text-gray-600"
                                                }
                                              >
                                                {dateStr}
                                                {isExpired && (
                                                  <span className="ml-1 text-[10px] text-red-500">
                                                    (Expired)
                                                  </span>
                                                )}
                                              </span>
                                            </td>
                                            <td className="px-3.5 py-2 text-center">
                                              <StatusBadge
                                                quote={
                                                  rate._legacyQuote || {
                                                    ...quote,
                                                    status: rate.status,
                                                  }
                                                }
                                              />
                                            </td>
                                            <td className="px-3.5 py-2 text-center">
                                              <div className="inline-flex items-center gap-1">
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleView(rate._legacyQuote || quote);
                                                  }}
                                                  className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                                  title="View"
                                                >
                                                  <Eye className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setEditTarget(rate._legacyQuote || quote);
                                                    setAddModalOpen(true);
                                                  }}
                                                  className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                                  title="Edit"
                                                >
                                                  <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer / Pagination */}
        <div className="border-t border-gray-200 bg-gray-50/50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs text-gray-500 tabular-nums">
            {!isLoading && data.length > 0
              ? `Showing ${(page - 1) * 15 + 1}–${Math.min(
                (page - 1) * 15 + data.length,
                total
              )} of ${total} quotes`
              : "0 quotes"}
          </div>
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </div>

      {/* ── Delete Confirm Modal ─────────────────────────────────────────────── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-200 p-5 max-w-md w-full shadow-lg">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 rounded-md bg-red-50 text-red-600">
                <Trash2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Delete Freight Quote</h3>
                <p className="text-xs text-gray-500">This action cannot be undone.</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-md p-3 mb-4 flex gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-800">
                You are about to permanently delete{" "}
                <strong>{deleteTarget.quoteNumber}</strong> from{" "}
                <strong>{deleteTarget.seller?.entityName}</strong>.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteLoading}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
              >
                {deleteLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {deleteLoading ? "Deleting..." : "Delete Quote"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add/Edit Freight Quote Modal ─────────────────────────────────────── */}
      {addModalOpen &&
        (editTarget?.isDirect ? (
          <DirectFreightQuoteDrawer
            isOpen={addModalOpen}
            onClose={() => {
              setAddModalOpen(false);
              setEditTarget(null);
            }}
            isReadOnly={editTarget?.isViewOnly || false}
            onSave={async (data) => {
              try {
                if (editTarget?.id && !editTarget?.isDuplicate) {
                  if (data.isDirect) {
                    await logisticsApi.updateDirectFreightQuote(editTarget.id, data);
                    toast.success("Direct Freight quote updated.");
                  } else {
                    await logisticsApi.updateFreightQuote(
                      editTarget.logisticsId,
                      editTarget.id,
                      data
                    );
                    toast.success("Freight quote updated.");
                  }
                } else {
                  await logisticsApi.addDirectFreightQuote(data);
                  toast.success("Direct Freight quote added.");
                }
                setAddModalOpen(false);
                setEditTarget(null);
                setRefreshKey((k) => k + 1);
              } catch (err) {
                toast.error(err?.response?.data?.message || "Failed to save quote.");
              }
            }}
            quote={editTarget}
            locationRecords={locationRecords}
            locationsLoading={locationsLoading}
            savedQuoteLocationRecords={quoteLocationRecords}
          />
        ) : (
          <AddFreightQuoteModal
            isOpen={addModalOpen}
            onClose={() => {
              setAddModalOpen(false);
              setEditTarget(null);
            }}
            onSave={async (data) => {
              try {
                if (editTarget?.id && !editTarget?.isDuplicate) {
                  await logisticsApi.updateFreightQuote(
                    editTarget.logisticsId,
                    editTarget.id,
                    data
                  );
                  toast.success("Freight quote updated.");
                } else if (editTarget?.logisticsId) {
                  await logisticsApi.addFreightQuote(editTarget.logisticsId, data);
                  toast.success("Freight quote duplicated.");
                } else {
                  toast.error(
                    "Cannot add quote without a logistics context from this view. Please open Transport Management."
                  );
                  return;
                }
                setAddModalOpen(false);
                setEditTarget(null);
                setRefreshKey((k) => k + 1);
              } catch (err) {
                toast.error(err?.response?.data?.message || "Failed to save quote.");
              }
            }}
            quote={editTarget}
            transportMode={resolveLogisticsTransportMode({
              logisticsTransportMode: editTarget?.logistics?.transportMode,
              salesContract:
                editTarget?.salesContract ||
                editTarget?.logistics?.enquiry?.salesContract,
              enquiry: editTarget?.logistics?.enquiry,
              quote: editTarget,
            })}
            mode={editTarget?.logistics?.mode || "International"}
            isReadOnly={editTarget?.isViewOnly || false}
          />
        ))}
    </div>
  );
}