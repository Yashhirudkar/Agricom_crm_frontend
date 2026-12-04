"use client";
import React, { useState, useEffect, useMemo } from "react";
import { X, Save, AlertCircle, Plus, Trash2 } from "lucide-react";
import SearchablePartnerSelect from "@/components/common/SearchablePartnerSelect";
import CountrySelect from "@/components/common/CountrySelect";
import axiosClient from "@/lib/axios";
import Select from "react-select";
import CreatableSelect from "react-select/creatable";
import {
  parseRouteLocation,
  formatOriginLocation,
  formatDestinationLocation,
} from "@/constants/routeLocationsData";
import {
  getPortCityOptions,
  getPortOptions,
} from "@/modules/logistics/utils/portMasterLocations";
import { getAlpha2Code } from "@/lib/countryUtils";
import { useCurrencyMaster } from "@/modules/enquiries/hooks/useCurrencyMaster";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import useFinalizationLock from "@/hooks/useFinalizationLock";
import CompletedBadge from "@/components/badges/CompletedBadge";

function parseDirectRouteLocation(value, knownLocations = []) {
  const parsed = parseRouteLocation(value);
  if (!parsed.country && !parsed.city && parsed.place && getAlpha2Code(parsed.place)) {
    return { ...parsed, country: parsed.place, place: "" };
  }
  if (
    !parsed.city &&
    parsed.place &&
    parsed.country &&
    knownLocations.some(
      (location) =>
        location.countryName?.trim().toUpperCase() === parsed.country.trim().toUpperCase() &&
        location.cityName?.trim().toUpperCase() === parsed.place.trim().toUpperCase(),
    )
  ) {
    return { ...parsed, city: parsed.place, place: "" };
  }
  return parsed;
}

export default function DirectFreightQuoteDrawer({
  isOpen,
  onClose,
  onSave,
  quote = null,
  isReadOnly: propReadOnly = false,
  locationRecords = [],
  locationsLoading = false,
  savedQuoteLocationRecords = { origin: [], destination: [] },
}) {
  useEscapeKey(onClose, isOpen);

  const isFinalized =
    quote?.status === "Finalized" ||
    quote?.status === "Completed" ||
    Boolean(quote?.isPreferred);
  const finalizationLock = useFinalizationLock({
    status: isFinalized ? "Completed" : quote?.status,
    module: "freight_allocation",
    oneTimeEditUsed: quote?.oneTimeCompletedEditUsed,
  });
  const isReadOnly = propReadOnly || finalizationLock.isReadOnly;
  const isOneTimeAllowed = propReadOnly ? false : finalizationLock.isOneTimeAllowed;
  const canOverride = finalizationLock.canOverride;

  const [productId, setProductId] = useState("");

  const [routes, setRoutes] = useState([
    {
      origin: "",
      destination: "",
      originCountry: "",
      originCity: "",
      originPlace: "",
      destCountry: "",
      destCity: "",
      destPlace: "",
      destZip: "",
      rates: [
        {
          partnerId: "",
          equipment: "",
          transitDays: "",
          currency: "INR",
          amount: "",
          validTill: "",
          status: "Active",
        },
      ],
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [productOptionsList, setProductOptionsList] = useState([]);
  const { data: currencies = [] } = useCurrencyMaster({
    enabled: isOpen,
  });

  const currencyOptions = useMemo(() => {
    return currencies.map((c) => ({
      value: c.code,
      label: `${c.code} - ${c.name}`,
    }));
  }, [currencies]);

  const originLocationRecords = useMemo(
    () => [
      ...locationRecords,
      ...(savedQuoteLocationRecords.origin || []),
      ...routes.map((route) => ({
        countryName: route.originCountry,
        cityName: route.originCity,
        portName: route.originPlace,
      })),
    ],
    [locationRecords, savedQuoteLocationRecords.origin, routes],
  );

  const destinationLocationRecords = useMemo(
    () => [
      ...locationRecords,
      ...(savedQuoteLocationRecords.destination || []),
      ...routes.map((route) => ({
        countryName: route.destCountry,
        cityName: route.destCity,
        portName: route.destPlace,
      })),
    ],
    [locationRecords, savedQuoteLocationRecords.destination, routes],
  );

  const reactSelectStyles = {
    control: (base, state) => ({
      ...base,
      minHeight: "34px",
      height: "34px",
      borderRadius: "6px",
      borderColor: state.isFocused ? "#2563eb" : "#d1d5db",
      boxShadow: state.isFocused ? "0 0 0 1px #2563eb" : "none",
      fontSize: "0.75rem",
      fontWeight: "500",
      backgroundColor: isReadOnly ? "#f9fafb" : "#ffffff",
      "&:hover": { borderColor: state.isFocused ? "#2563eb" : "#9ca3af" },
    }),
    valueContainer: (base) => ({ ...base, padding: "0 8px" }),
    input: (base) => ({ ...base, margin: 0, padding: 0, fontSize: "0.75rem" }),
    indicatorSeparator: () => ({ display: "none" }),
    dropdownIndicator: (base) => ({
      ...base,
      padding: "4px 6px",
      color: "#6b7280",
      "& svg": { width: "14px", height: "14px" },
    }),
    clearIndicator: (base) => ({ ...base, padding: "4px", color: "#9ca3af" }),
    singleValue: (base) => ({ ...base, color: "#111827" }),
    placeholder: (base) => ({ ...base, color: "#9ca3af", fontSize: "0.75rem" }),
    option: (base, state) => ({
      ...base,
      fontSize: "0.75rem",
      fontWeight: "500",
      backgroundColor: state.isSelected
        ? "#2563eb"
        : state.isFocused
          ? "#f3f4f6"
          : "#ffffff",
      color: state.isSelected ? "#ffffff" : "#1f2937",
      cursor: "pointer",
      padding: "6px 10px",
    }),
    menu: (base) => ({
      ...base,
      borderRadius: "6px",
      overflow: "hidden",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
      zIndex: 9999,
      width: "max-content",
      minWidth: "100%",
    }),
    menuPortal: (base) => ({ ...base, zIndex: 9999 }),
  };

  const locationSelectStyles = {
    ...reactSelectStyles,
    singleValue: (base) => ({
      ...base,
      color: "#111827",
      fontSize: "0.75rem",
      fontWeight: "500",
      textTransform: "uppercase",
    }),
    input: (base) => ({
      ...base,
      margin: 0,
      padding: 0,
      fontSize: "0.75rem",
      textTransform: "uppercase",
    }),
    placeholder: (base) => ({
      ...base,
      fontSize: "0.75rem",
      color: "#9ca3af",
      textTransform: "uppercase",
    }),
    option: (base, state) => ({
      ...reactSelectStyles.option(base, state),
      textTransform: "uppercase",
    }),
    noOptionsMessage: (base) => ({
      ...base,
      fontSize: "0.75rem",
      color: "#6b7280",
      padding: "8px",
    }),
  };

  useEffect(() => {
    if (isOpen) {
      axiosClient
        .get("/masters/products/options", { params: { limit: 100, isActive: true } })
        .then((res) => setProductOptionsList(res.data?.data || []))
        .catch((err) => console.warn(err));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      if (quote && quote.id) {
        setProductId(quote.productId || "");
        if (quote.freightRoutes && quote.freightRoutes.length > 0) {
          setRoutes(
            quote.freightRoutes.map((r) => {
              const origParsed = parseDirectRouteLocation(r.origin || "", [
                ...locationRecords,
                ...(savedQuoteLocationRecords.origin || []),
              ]);
              const destParsed = parseDirectRouteLocation(r.destination || "", [
                ...locationRecords,
                ...(savedQuoteLocationRecords.destination || []),
              ]);
              return {
                origin: r.origin || "",
                destination: r.destination || "",
                originCountry: origParsed.country || "",
                originCity: origParsed.city || "",
                originPlace: origParsed.place || "",
                destCountry: destParsed.country || "",
                destCity: destParsed.city || "",
                destPlace: destParsed.place || "",
                destZip: destParsed.zipCode || "",
                rates:
                  r.rates && r.rates.length > 0
                    ? r.rates.map((rate) => ({
                      partnerId: rate.partnerId || "",
                      equipment: rate.equipment || "",
                      transitDays: rate.transitDays || "",
                      currency: rate.currency || "INR",
                      amount: rate.amount || "",
                      validTill: rate.validTill ? rate.validTill.split("T")[0] : "",
                      status: rate.status || "Active",
                    }))
                    : [
                      {
                        partnerId: "",
                        equipment: "",
                        transitDays: "",
                        currency: "INR",
                        amount: "",
                        validTill: "",
                        status: "Active",
                      },
                    ],
              };
            }),
          );
        } else {
          const orig = quote.origin || quote.loadingPoint || "";
          const dest = quote.destination || "";
          const origParsed = parseDirectRouteLocation(orig, [
            ...locationRecords,
            ...(savedQuoteLocationRecords.origin || []),
          ]);
          const destParsed = parseDirectRouteLocation(dest, [
            ...locationRecords,
            ...(savedQuoteLocationRecords.destination || []),
          ]);
          setRoutes([
            {
              origin: orig,
              destination: dest,
              originCountry: origParsed.country || "",
              originCity: origParsed.city || "",
              originPlace: origParsed.place || "",
              destCountry: destParsed.country || "",
              destCity: destParsed.city || "",
              destPlace: destParsed.place || "",
              destZip: destParsed.zipCode || "",
              rates: [
                {
                  partnerId: quote.sellerId || "",
                  equipment: quote.vehicleType || "",
                  transitDays: quote.transitDays || "",
                  currency: quote.currency || "INR",
                  amount: quote.freightAmount || "",
                  validTill: quote.validityDate ? quote.validityDate.split("T")[0] : "",
                  status: "Active",
                },
              ],
            },
          ]);
        }
      } else {
        setProductId("");
        setRoutes([
          {
            origin: "",
            destination: "",
            originCountry: "",
            originCity: "",
            originPlace: "",
            destCountry: "",
            destCity: "",
            destPlace: "",
            destZip: "",
            rates: [
              {
                partnerId: "",
                equipment: "",
                transitDays: "",
                currency: "INR",
                amount: "",
                validTill: "",
                status: "Active",
              },
            ],
          },
        ]);
      }
      setError("");
    }
  }, [isOpen, quote, locationRecords, savedQuoteLocationRecords]);

  const handleAddRoute = () => {
    setRoutes([
      ...routes,
      {
        origin: "",
        destination: "",
        originCountry: "",
        originCity: "",
        originPlace: "",
        destCountry: "",
        destCity: "",
        destPlace: "",
        destZip: "",
        rates: [
          {
            partnerId: "",
            equipment: "",
            transitDays: "",
            currency: "INR",
            amount: "",
            validTill: "",
            status: "Active",
          },
        ],
      },
    ]);
  };

  const handleRemoveRoute = (index) => {
    const newRoutes = [...routes];
    newRoutes.splice(index, 1);
    setRoutes(newRoutes);
  };

  const handleAddRate = (routeIndex) => {
    const newRoutes = [...routes];
    newRoutes[routeIndex].rates.push({
      partnerId: "",
      equipment: "",
      transitDays: "",
      currency: "INR",
      amount: "",
      validTill: "",
      status: "Active",
    });
    setRoutes(newRoutes);
  };

  const handleRemoveRate = (routeIndex, rateIndex) => {
    const newRoutes = [...routes];
    newRoutes[routeIndex].rates.splice(rateIndex, 1);
    setRoutes(newRoutes);
  };

  const updateOriginField = (routeIndex, field, value) => {
    const newRoutes = [...routes];
    const targetRoute = { ...newRoutes[routeIndex] };
    const upperVal = (value || "").trim().toUpperCase();

    if (field === "originCountry") {
      targetRoute.originCountry = upperVal;
      targetRoute.originCity = "";
      targetRoute.originPlace = "";
    } else if (field === "originCity") {
      targetRoute.originCity = upperVal;
      targetRoute.originPlace = "";
    } else if (field === "originPlace") {
      targetRoute.originPlace = upperVal;
    }

    targetRoute.origin = formatOriginLocation({
      country: targetRoute.originCountry,
      city: targetRoute.originCity,
      place: targetRoute.originPlace,
    });

    newRoutes[routeIndex] = targetRoute;
    setRoutes(newRoutes);
  };

  const updateDestField = (routeIndex, field, value) => {
    const newRoutes = [...routes];
    const targetRoute = { ...newRoutes[routeIndex] };
    const upperVal = (value || "").trim().toUpperCase();

    if (field === "destCountry") {
      targetRoute.destCountry = upperVal;
      targetRoute.destCity = "";
      targetRoute.destPlace = "";
    } else if (field === "destCity") {
      targetRoute.destCity = upperVal;
      targetRoute.destPlace = "";
    } else if (field === "destPlace") {
      targetRoute.destPlace = upperVal;
    } else if (field === "destZip") {
      targetRoute.destZip = (value || "").toUpperCase();
    }

    targetRoute.destination = formatDestinationLocation({
      country: targetRoute.destCountry,
      city: targetRoute.destCity,
      place: targetRoute.destPlace,
      zipCode: targetRoute.destZip,
    });

    newRoutes[routeIndex] = targetRoute;
    setRoutes(newRoutes);
  };

  const updateRate = (routeIndex, rateIndex, field, value) => {
    const newRoutes = [...routes];
    newRoutes[routeIndex].rates[rateIndex][field] = value;
    setRoutes(newRoutes);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    setLoading(true);
    setError("");
    try {
      if (routes.length === 0) throw new Error("At least one route is required.");

      const payloadRoutes = routes.map((route) => {
        const originVal = (
          formatOriginLocation({
            country: route.originCountry,
            city: route.originCity,
            place: route.originPlace,
          }) ||
          route.origin ||
          ""
        )
          .trim()
          .toUpperCase();

        const destVal = (
          formatDestinationLocation({
            country: route.destCountry,
            city: route.destCity,
            place: route.destPlace,
            zipCode: route.destZip,
          }) ||
          route.destination ||
          ""
        )
          .trim()
          .toUpperCase();

        if (!route.originCountry?.trim())
          throw new Error("Origin Country is required for all routes.");
        if (!originVal) throw new Error("Origin is required for all routes.");
        if (!route.destCountry?.trim())
          throw new Error("Destination Country is required for all routes.");
        if (!destVal) throw new Error("Destination is required for all routes.");
        if (route.rates.length === 0)
          throw new Error("At least one quote is required for each route.");

        const mappedRates = route.rates.map((rate) => {
          if (!rate.partnerId)
            throw new Error("Transport Partner is required for all quotes.");
          if (!rate.currency || !rate.amount)
            throw new Error("Amount and currency are required for all quotes.");

          return {
            partnerId: Number(rate.partnerId),
            equipment: rate.equipment?.trim() || undefined,
            transitDays: rate.transitDays ? parseInt(rate.transitDays, 10) : 0,
            currency: rate.currency,
            amount: parseFloat(rate.amount),
            validTill: rate.validTill || new Date().toISOString().split("T")[0],
            status: rate.status || "Active",
          };
        });

        return {
          origin: originVal,
          destination: destVal,
          rates: mappedRates,
        };
      });

      const payload = {
        isDirect: true,
        ...(productId ? { productId: Number(productId) } : {}),
        quoteDate: new Date().toISOString().split("T")[0],
        freightRoutes: payloadRoutes,
      };

      await onSave(payload);
    } catch (err) {
      console.error(err);
      setError(
        err.message || err.response?.data?.message || "Failed to save direct freight quote.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const isEditing = quote && quote.id;

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/35 transition-opacity"
        onClick={onClose}
      />
      <div className="fixed inset-y-0 right-0 z-[70] w-full md:w-[60vw] md:min-w-[760px] lg:min-w-[860px] bg-white border-l border-gray-200 shadow-xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between shrink-0 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900">
                {isReadOnly
                  ? `View Direct Quote (${quote?.quoteNumber || ""})`
                  : isEditing
                    ? `Edit Direct Quote (${quote.quoteNumber})`
                    : "New Direct Freight Quote"}
              </h3>
              {isFinalized && (
                <CompletedBadge
                  isReadOnly={isReadOnly}
                  isOneTimeAllowed={isOneTimeAllowed}
                  canOverride={canOverride}
                />
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Add routes and partner freight rates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSave}
          className="flex-1 flex flex-col overflow-hidden bg-gray-50"
        >
          <fieldset
            disabled={isReadOnly}
            className="flex-1 flex flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {isOneTimeAllowed && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-800 text-xs font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    You have 1 correction remaining. Saving changes will permanently lock
                    this direct freight quote.
                  </span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-xs font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Product */}
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                  Product
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full h-9 px-3 border border-gray-300 rounded-md text-xs text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50 cursor-pointer"
                >
                  <option value="">Select Product...</option>
                  {productOptionsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Routes */}
              <div className="space-y-4">
                {routes.map((route, routeIdx) => (
                  <div
                    key={routeIdx}
                    className="bg-white rounded-lg border border-gray-200 overflow-hidden"
                  >
                    <div className="bg-gray-50 px-4 py-2.5 border-b border-gray-200 flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-gray-800">
                        Route {routeIdx + 1}
                      </h4>
                      {routes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRoute(routeIdx)}
                          className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove Route"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="p-4 space-y-4">
                      {/* Origin */}
                      <div className="p-3 rounded-md border border-gray-200 bg-gray-50/50 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-800">
                            Origin <span className="text-red-500">*</span>
                          </span>
                          {route.origin && (
                            <span className="text-[11px] font-medium text-gray-700 bg-white border border-gray-200 px-2 py-0.5 rounded uppercase truncate max-w-[340px]">
                              {route.origin}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              Country <span className="text-red-500">*</span>
                            </label>
                            <CountrySelect
                              value={route.originCountry}
                              onChange={(selected) =>
                                updateOriginField(
                                  routeIdx,
                                  "originCountry",
                                  selected?.name || "",
                                )
                              }
                              isDisabled={isReadOnly}
                              placeholder="SELECT COUNTRY..."
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              City <span className="text-red-500">*</span>
                            </label>
                            <CreatableSelect
                              isDisabled={
                                isReadOnly || locationsLoading || !route.originCountry
                              }
                              isClearable
                              isSearchable
                              options={getPortCityOptions(
                                originLocationRecords,
                                route.originCountry,
                              )}
                              value={
                                route.originCity
                                  ? { value: route.originCity, label: route.originCity }
                                  : null
                              }
                              onChange={(sel) =>
                                updateOriginField(
                                  routeIdx,
                                  "originCity",
                                  sel ? sel.value : "",
                                )
                              }
                              formatCreateLabel={(input) => `+ Add "${input}"`}
                              placeholder={
                                route.originCountry
                                  ? "SELECT CITY..."
                                  : "SELECT COUNTRY FIRST"
                              }
                              noOptionsMessage={() =>
                                locationsLoading
                                  ? "Loading cities..."
                                  : "Type a city name to add it"
                              }
                              styles={locationSelectStyles}
                              menuPortalTarget={
                                typeof document !== "undefined" ? document.body : null
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              Place / Port <span className="text-red-500">*</span>
                            </label>
                            <CreatableSelect
                              isDisabled={
                                isReadOnly || locationsLoading || !route.originCity
                              }
                              isClearable
                              isSearchable
                              options={getPortOptions(
                                originLocationRecords,
                                route.originCountry,
                                route.originCity,
                              )}
                              value={
                                route.originPlace
                                  ? { value: route.originPlace, label: route.originPlace }
                                  : null
                              }
                              onChange={(sel) =>
                                updateOriginField(
                                  routeIdx,
                                  "originPlace",
                                  sel ? sel.value : "",
                                )
                              }
                              formatCreateLabel={(input) => `+ Add "${input}"`}
                              placeholder={
                                route.originCity
                                  ? "SELECT PLACE / PORT..."
                                  : "SELECT CITY FIRST"
                              }
                              noOptionsMessage={() =>
                                locationsLoading
                                  ? "Loading places..."
                                  : "Type a place / port name to add it"
                              }
                              styles={locationSelectStyles}
                              menuPortalTarget={
                                typeof document !== "undefined" ? document.body : null
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {/* Destination */}
                      <div className="p-3 rounded-md border border-gray-200 bg-gray-50/50 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-800">
                            Destination <span className="text-red-500">*</span>
                          </span>
                          {route.destination && (
                            <span className="text-[11px] font-medium text-gray-700 bg-white border border-gray-200 px-2 py-0.5 rounded uppercase truncate max-w-[340px]">
                              {route.destination}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              Country <span className="text-red-500">*</span>
                            </label>
                            <CountrySelect
                              value={route.destCountry}
                              onChange={(selected) =>
                                updateDestField(
                                  routeIdx,
                                  "destCountry",
                                  selected?.name || "",
                                )
                              }
                              isDisabled={isReadOnly}
                              placeholder="SELECT COUNTRY..."
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              City
                            </label>
                            <CreatableSelect
                              isDisabled={
                                isReadOnly || locationsLoading || !route.destCountry
                              }
                              isClearable
                              isSearchable
                              options={getPortCityOptions(
                                destinationLocationRecords,
                                route.destCountry,
                              )}
                              value={
                                route.destCity
                                  ? { value: route.destCity, label: route.destCity }
                                  : null
                              }
                              onChange={(sel) =>
                                updateDestField(
                                  routeIdx,
                                  "destCity",
                                  sel ? sel.value : "",
                                )
                              }
                              formatCreateLabel={(input) => `+ Add "${input}"`}
                              placeholder={
                                route.destCountry
                                  ? "SELECT CITY..."
                                  : "SELECT COUNTRY FIRST"
                              }
                              noOptionsMessage={() =>
                                locationsLoading
                                  ? "Loading cities..."
                                  : "Type a city name to add it"
                              }
                              styles={locationSelectStyles}
                              menuPortalTarget={
                                typeof document !== "undefined" ? document.body : null
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              Place / Port
                            </label>
                            <CreatableSelect
                              isDisabled={
                                isReadOnly || locationsLoading || !route.destCity
                              }
                              isClearable
                              isSearchable
                              options={getPortOptions(
                                destinationLocationRecords,
                                route.destCountry,
                                route.destCity,
                              )}
                              value={
                                route.destPlace
                                  ? { value: route.destPlace, label: route.destPlace }
                                  : null
                              }
                              onChange={(sel) =>
                                updateDestField(
                                  routeIdx,
                                  "destPlace",
                                  sel ? sel.value : "",
                                )
                              }
                              formatCreateLabel={(input) => `+ Add "${input}"`}
                              placeholder={
                                route.destCity
                                  ? "SELECT PLACE / PORT..."
                                  : "SELECT CITY FIRST"
                              }
                              noOptionsMessage={() =>
                                locationsLoading
                                  ? "Loading places..."
                                  : "Type a place / port name to add it"
                              }
                              styles={locationSelectStyles}
                              menuPortalTarget={
                                typeof document !== "undefined" ? document.body : null
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-gray-600 mb-1">
                              ZIP Code
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={route.destZip || ""}
                              onChange={(e) =>
                                updateDestField(
                                  routeIdx,
                                  "destZip",
                                  e.target.value.toUpperCase(),
                                )
                              }
                              placeholder="E.G. 1234"
                              className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs text-gray-900 bg-white placeholder:text-gray-400 uppercase focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Rates / Quotes */}
                      <div className="pt-1 space-y-3">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-semibold text-gray-700">
                            Quotes for Route {routeIdx + 1}
                          </h5>
                        </div>

                        <div className="space-y-3">
                          {route.rates.map((rate, rateIdx) => (
                            <div
                              key={rateIdx}
                              className="border border-gray-200 rounded-md p-3.5 bg-white space-y-3"
                            >
                              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                                <span className="text-xs font-semibold text-gray-800">
                                  Quote #{rateIdx + 1}
                                </span>
                                {route.rates.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveRate(routeIdx, rateIdx)}
                                    className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors cursor-pointer"
                                    title="Delete Quote"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              <div>
                                <SearchablePartnerSelect
                                  label="Transport Partner *"
                                  value={rate.partnerId}
                                  onChange={(v) =>
                                    updateRate(routeIdx, rateIdx, "partnerId", v)
                                  }
                                  roleNames={[
                                    "Transport",
                                    "TRANSPORT-DOMESTIC",
                                    "TRANSPORT-INTERNATIONAL",
                                    "Freight Forwarder",
                                    "Shipping Line",
                                  ]}
                                  mode="entity"
                                  placeholder="Search Partner..."
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                  Equipment
                                </label>
                                <input
                                  type="text"
                                  value={rate.equipment}
                                  onChange={(e) =>
                                    updateRate(
                                      routeIdx,
                                      rateIdx,
                                      "equipment",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="e.g. 20 FT Container"
                                  className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50"
                                />
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Transit Days
                                  </label>
                                  <input
                                    type="number"
                                    value={rate.transitDays}
                                    onChange={(e) =>
                                      updateRate(
                                        routeIdx,
                                        rateIdx,
                                        "transitDays",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="15"
                                    className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50 tabular-nums"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Currency <span className="text-red-500">*</span>
                                  </label>
                                  <Select
                                    isDisabled={isReadOnly}
                                    isClearable={false}
                                    options={currencyOptions}
                                    value={
                                      currencyOptions.find(
                                        (c) => c.value === rate.currency,
                                      ) || null
                                    }
                                    onChange={(opt) =>
                                      updateRate(
                                        routeIdx,
                                        rateIdx,
                                        "currency",
                                        opt ? opt.value : "INR",
                                      )
                                    }
                                    styles={reactSelectStyles}
                                    menuPortalTarget={
                                      typeof document !== "undefined"
                                        ? document.body
                                        : null
                                    }
                                    menuPosition="fixed"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Amount <span className="text-red-500">*</span>
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={rate.amount}
                                    onChange={(e) =>
                                      updateRate(
                                        routeIdx,
                                        rateIdx,
                                        "amount",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="Total Amount"
                                    className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs font-medium text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50 tabular-nums"
                                    required
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Valid Till
                                  </label>
                                  <input
                                    type="date"
                                    value={rate.validTill}
                                    onChange={(e) =>
                                      updateRate(
                                        routeIdx,
                                        rateIdx,
                                        "validTill",
                                        e.target.value,
                                      )
                                    }
                                    className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50 tabular-nums"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Status
                                  </label>
                                  <select
                                    value={rate.status}
                                    onChange={(e) =>
                                      updateRate(
                                        routeIdx,
                                        rateIdx,
                                        "status",
                                        e.target.value,
                                      )
                                    }
                                    className="w-full h-[34px] px-2.5 border border-gray-300 rounded-md text-xs text-gray-900 bg-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-gray-50"
                                  >
                                    <option value="Active">Active</option>
                                    <option value="Draft">Draft</option>
                                  </select>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleAddRate(routeIdx)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Quote to Route
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={handleAddRoute}
                  className="w-full py-2.5 border border-dashed border-gray-300 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 hover:text-blue-600 hover:border-blue-400 hover:bg-blue-50/40 transition-colors cursor-pointer bg-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add New Route
                </button>
              )}
            </div>
          </fieldset>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-gray-200 bg-white flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
            >
              {isReadOnly ? "Close" : "Cancel"}
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <div className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {loading
                  ? "Saving..."
                  : isOneTimeAllowed
                    ? "Save Final Correction"
                    : isEditing
                      ? "Update Quotes"
                      : "Save Quotes"}
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  );
}