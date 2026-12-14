"use client";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { DollarSign, ChevronDown, Truck, Plane, Ship, Train, MapPin } from "lucide-react";
import Select from "react-select";
import CreatableSelect from "react-select/creatable";
import { toast } from "sonner";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  TRANSPORT_MODES,
  TRANSPORT_MODE_CONFIG,
} from "../services/locationProvider";
import { portsApi } from "@/api/ports.api";
import {
  getPortLocationSelectOptions,
} from "@/modules/logistics/utils/portMasterLocations";
import { getAllCountryOptions, normalizeCountryName } from "@/lib/countryUtils";
import { getShipmentTypeShortForm } from "../utils/formatUtils";

function findLocationOption(options, value) {
  const normalizedValue = String(value || "").trim().toUpperCase();
  return options.find(
    (option) => option.value.trim().toUpperCase() === normalizedValue,
  ) || null;
}

function mergeLocationOptions(masterOptions, savedLocations = []) {
  const optionsByName = new Map(
    masterOptions.map((option) => [option.value.toLowerCase(), option]),
  );
  savedLocations.forEach((location) => {
    optionsByName.set(location.locationName.toLowerCase(), {
      value: location.locationName,
      label: location.locationName,
    });
  });
  return [...optionsByName.values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
}

// ---------------------------------------------------------------------------
// VirtualMenuList — reused from PartnerDrawer for large city dropdowns
// Ensures smooth scrolling for 1000+ city options
// ---------------------------------------------------------------------------
const VirtualMenuList = (props) => {
  const { children, maxHeight } = props;
  const parentRef = useRef(null);
  const childrenArray = React.Children.toArray(children);

  const rowVirtualizer = useVirtualizer({
    count: childrenArray.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 35,
    overscan: 5,
  });

  return (
    <div
      ref={parentRef}
      style={{ maxHeight: maxHeight || 300, overflow: "auto" }}
    >
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => (
          <div
            key={virtualRow.index}
            ref={rowVirtualizer.measureElement}
            data-index={virtualRow.index}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            {childrenArray[virtualRow.index]}
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Transport mode icon map
// ---------------------------------------------------------------------------
const TRANSPORT_ICONS = {
  sea: Ship,
  air: Plane,
  road: Truck,
  rail: Train,
};

// ---------------------------------------------------------------------------
// react-select shared styles (matches existing design system)
// ---------------------------------------------------------------------------
const selectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: "36px",
    fontSize: "12px",
    borderRadius: "12px",
    borderColor: state.isFocused ? "#007aff" : "#e5e7eb",
    boxShadow: state.isFocused ? "0 0 0 3px rgba(0,122,255,0.12)" : "none",
    "&:hover": { borderColor: state.isDisabled ? "#e5e7eb" : "#007aff" },
    backgroundColor: state.isDisabled ? "#f3f4f6" : "#fff",
    opacity: state.isDisabled ? 0.75 : 1,
    cursor: state.isDisabled ? "not-allowed" : "default",
  }),
  option: (base, state) => ({
    ...base,
    fontSize: "12px",
    backgroundColor: state.isSelected
      ? "#007aff"
      : state.isFocused
        ? "#eff6ff"
        : "#fff",
    color: state.isSelected ? "#fff" : "#111827",
    cursor: "pointer",
    padding: "8px 12px",
  }),
  singleValue: (base) => ({ ...base, fontSize: "12px", color: "#111827" }),
  placeholder: (base) => ({ ...base, fontSize: "12px", color: "#9ca3af" }),
  menu: (base) => ({ ...base, borderRadius: "12px", zIndex: 50, fontSize: "12px" }),
  menuList: (base) => ({ ...base, borderRadius: "12px", padding: 0 }),
  input: (base) => ({ ...base, fontSize: "12px" }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (base) => ({ ...base, padding: "4px 8px", color: "#9ca3af" }),
  clearIndicator: (base) => ({ ...base, padding: "4px 6px", color: "#9ca3af" }),
  noOptionsMessage: (base) => ({ ...base, fontSize: "12px" }),
  loadingMessage: (base) => ({ ...base, fontSize: "12px" }),
};

// ---------------------------------------------------------------------------
// Main CommercialSection component
// ---------------------------------------------------------------------------
export default function CommercialSection({ form, setForm, errors, masters, isView }) {
  const inp = "w-full h-[36px] min-h-[36px] box-border px-3 py-1 text-xs leading-5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#007aff]/20 focus:border-[#007aff] bg-white transition-all";
  const lbl = "block text-[11px] font-semibold text-gray-600 mb-1";
  const err = "text-[10px] text-red-500 mt-1";

  // Current transport modes
  const originTransportMode = form.originTransportMode || "sea";
  const destTransportMode = form.destinationTransportMode || "sea";
  const destinationSelectionMode = form.destinationSelectionMode || "enquiry";

  const originConfig = TRANSPORT_MODE_CONFIG[originTransportMode] || TRANSPORT_MODE_CONFIG.sea;
  const destConfig = TRANSPORT_MODE_CONFIG[destTransportMode] || TRANSPORT_MODE_CONFIG.sea;

  const [portMasterRecords, setPortMasterRecords] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  const [railwayStations, setRailwayStations] = useState([]);
  const [railwayStationsCountry, setRailwayStationsCountry] = useState("");
  const [customOriginLocations, setCustomOriginLocations] = useState({ key: "", records: [] });
  const [customDestinationLocations, setCustomDestinationLocations] = useState({ key: "", records: [] });
  const [stationDialogOpen, setStationDialogOpen] = useState(false);
  const [stationNameDraft, setStationNameDraft] = useState("");
  const [stationCodeDraft, setStationCodeDraft] = useState("");
  const [stationSaving, setStationSaving] = useState(false);
  const masterCountries = masters?.countries;

  const countryOptions = useMemo(() => {
    const optionsByName = new Map();

    getAllCountryOptions().forEach((country) => {
      optionsByName.set(country.label.toLowerCase(), {
        value: country.label,
        label: country.label,
      });
    });

    (Array.isArray(masterCountries) ? masterCountries : []).forEach((country) => {
      const name = String(country?.name || country?.country_name || "").trim();
      if (!name) return;
      const canonicalName = normalizeCountryName(name) || name;
      optionsByName.set(canonicalName.toLowerCase(), {
        value: canonicalName,
        label: canonicalName,
      });
    });

    portMasterRecords.forEach((record) => {
      const name = String(record?.countryName || "").trim();
      if (!name) return;
      const canonicalName = normalizeCountryName(name) || name;
      optionsByName.set(canonicalName.toLowerCase(), {
        value: canonicalName,
        label: canonicalName,
      });
    });

    return [...optionsByName.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [masterCountries, portMasterRecords]);
  const originCountry = findLocationOption(countryOptions, form.originCountry)?.value;
  const destinationCountry = findLocationOption(
    countryOptions,
    form.destinationCountry,
  )?.value;

  useEffect(() => {
    let active = true;
    portsApi.getLocationOptions()
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error("Port Master location response is invalid");
        }
        if (active) setPortMasterRecords(response.data);
      })
      .catch((error) => {
        console.error("Failed to load Port Master locations for Sales Contract", error);
        if (active) setLocationsError("Unable to load Port Master locations.");
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (originTransportMode !== "rail" || !originCountry) return undefined;

    let active = true;
    portsApi.getRailwayStations(originCountry)
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error("Railway station response is invalid");
        }
        if (active) {
          setRailwayStations(response.data);
          setRailwayStationsCountry(originCountry);
        }
      })
      .catch((error) => {
        console.error("Failed to load railway stations", error);
        if (active) {
          setRailwayStations([]);
          setRailwayStationsCountry(originCountry);
          toast.error(error?.response?.data?.message || "Unable to load railway stations.");
        }
      });

    return () => {
      active = false;
    };
  }, [originTransportMode, originCountry]);

  useEffect(() => {
    if (originTransportMode === "rail" || !originCountry) return undefined;

    let active = true;
    const key = `${originCountry.toLowerCase()}:${originTransportMode}`;
    portsApi.getContractTransportLocations(originCountry, originTransportMode)
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error("Origin transport location response is invalid");
        }
        if (active) setCustomOriginLocations({ key, records: response.data });
      })
      .catch((error) => {
        console.error("Failed to load saved origin transport locations", error);
        if (active) {
          setCustomOriginLocations({ key, records: [] });
          toast.error(error?.response?.data?.message || "Unable to load saved origin locations.");
        }
      });

    return () => { active = false; };
  }, [originTransportMode, originCountry]);

  useEffect(() => {
    if (destinationSelectionMode === "enquiry" || !destinationCountry) {
      return undefined;
    }

    let active = true;
    const key = `${destinationCountry.toLowerCase()}:${destTransportMode}`;
    portsApi.getContractTransportLocations(destinationCountry, destTransportMode)
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error("Destination transport location response is invalid");
        }
        if (active) setCustomDestinationLocations({ key, records: response.data });
      })
      .catch((error) => {
        console.error("Failed to load saved destination transport locations", error);
        if (active) {
          setCustomDestinationLocations({ key, records: [] });
          toast.error(error?.response?.data?.message || "Unable to load saved destination locations.");
        }
      });

    return () => { active = false; };
  }, [destTransportMode, destinationCountry, destinationSelectionMode]);
  const originOptions = useMemo(
    () => {
      const baseOptions = getPortLocationSelectOptions(portMasterRecords, form.originCountry, originTransportMode);
      const key = `${String(form.originCountry || "").toLowerCase()}:${originTransportMode}`;
      const saved = customOriginLocations.key === key ? customOriginLocations.records : [];
      return mergeLocationOptions(baseOptions, saved);
    },
    [portMasterRecords, form.originCountry, originTransportMode, customOriginLocations],
  );
  const destOptions = useMemo(
    () => {
      const baseOptions = getPortLocationSelectOptions(portMasterRecords, form.destinationCountry, destTransportMode);
      const key = `${String(form.destinationCountry || "").toLowerCase()}:${destTransportMode}`;
      const saved = customDestinationLocations.key === key ? customDestinationLocations.records : [];
      return mergeLocationOptions(baseOptions, saved);
    },
    [portMasterRecords, form.destinationCountry, destTransportMode, customDestinationLocations],
  );

  const handleLocationCountryChange = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value || "",
      [field === "originCountry" ? "originLocationName" : "destinationLocationName"]: "",
      ...(field === "originCountry" ? { originStationCode: "" } : {}),
    }));
  };

  // Transport mode icons
  const OriginTransportIcon = TRANSPORT_ICONS[originTransportMode] || Ship;

  // Handler: change origin transport mode → clear location
  const handleOriginTransportModeChange = (newMode) => {
    setForm((f) => ({
      ...f,
      originTransportMode: newMode,
      originLocationName: "",
      originStationCode: "",
    }));
  };

  const railwayStationOptions = useMemo(() => {
    const optionsByName = new Map(
      originOptions.map((option) => [
        option.value.toLowerCase(),
        { ...option, stationCode: "" },
      ]),
    );
    const stationsForCountry = railwayStationsCountry === form.originCountry
      ? railwayStations
      : [];
    stationsForCountry.forEach((station) => {
      optionsByName.set(station.stationName.toLowerCase(), {
        value: station.stationName,
        label: `${station.stationName} (${station.stationCode})`,
        stationCode: station.stationCode,
      });
    });
    return [...optionsByName.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [originOptions, railwayStations, railwayStationsCountry, form.originCountry]);

  const selectedRailwayStation =
    railwayStationOptions.find(
      (station) =>
        station.value.toLowerCase() ===
        String(form.originLocationName || "").toLowerCase(),
    ) ||
    (form.originLocationName
      ? {
          value: form.originLocationName,
          label: form.originStationCode
            ? `${form.originLocationName} (${form.originStationCode})`
            : form.originLocationName,
          stationCode: form.originStationCode || "",
        }
      : null);

  const handleCreateTransportLocation = async (side, value) => {
    const isOrigin = side === "origin";
    const countryName = isOrigin ? form.originCountry : form.destinationCountry;
    const transportMode = isOrigin ? originTransportMode : destTransportMode;
    const locationName = value.trim();
    if (!countryName || !locationName) return;

    try {
      const response = await portsApi.createContractTransportLocation({
        countryName,
        transportMode,
        locationName,
      });
      const location = response?.data;
      if (!location) throw new Error("Saved transport location was not returned.");

      const key = `${countryName.toLowerCase()}:${transportMode}`;
      if (isOrigin) {
        setCustomOriginLocations((current) => ({
          key,
          records: current.key === key
            ? [...current.records.filter((item) => item.id !== location.id), location]
            : [location],
        }));
        setForm((current) => ({ ...current, originLocationName: location.locationName }));
      } else {
        setCustomDestinationLocations((current) => ({
          key,
          records: current.key === key
            ? [...current.records.filter((item) => item.id !== location.id), location]
            : [location],
        }));
        setForm((current) => ({
          ...current,
          destinationLocationName: location.locationName,
          deliveryPlace: location.locationName,
        }));
      }
      toast.success(`${isOrigin ? "Origin" : "Destination"} location saved.`);
    } catch (error) {
      console.error("Failed to save contract transport location", error);
      toast.error(error?.response?.data?.message || error.message || "Failed to save transport location.");
    }
  };

  const handleSaveRailwayStation = async () => {
    const stationName = stationNameDraft.trim();
    const stationCode = stationCodeDraft.trim().toUpperCase();
    if (!stationName || !stationCode || stationSaving) return;

    setStationSaving(true);
    try {
      const response = await portsApi.createRailwayStation({
        countryName: form.originCountry,
        stationName,
        stationCode,
      });
      const station = response?.data;
      if (!station) throw new Error("Saved railway station was not returned.");

      setRailwayStations((current) => [
        ...current.filter((item) => item.id !== station.id),
        station,
      ]);
      setForm((current) => ({
        ...current,
        originLocationName: station.stationName,
        originStationCode: station.stationCode,
      }));
      setStationDialogOpen(false);
      setStationNameDraft("");
      setStationCodeDraft("");
      toast.success("Railway station saved successfully.");
    } catch (error) {
      console.error("Failed to save railway station", error);
      toast.error(error?.response?.data?.message || error.message || "Failed to save railway station.");
    } finally {
      setStationSaving(false);
    }
  };

  // Handler: change destination transport mode → clear location
  const handleDestTransportModeChange = (newMode) => {
    setForm((f) => ({
      ...f,
      destinationTransportMode: newMode,
      destinationLocationName: "",
    }));
  };

  const selectedShipmentTypeObj = (masters?.shipmentTypes || []).find(
    (s) => String(s.id) === String(form.shipmentTypeId)
  );
  const currentShipmentType =
    selectedShipmentTypeObj ||
    (typeof form.shipmentType === "object" ? form.shipmentType : null);

  const isDeliveryPlaceRequired = currentShipmentType
    ? currentShipmentType.salesContractDeliveryPlaceRequired !== false
    : true;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-2.5 border-b border-gray-100 flex items-center gap-2.5">
        <div className="h-7 w-7 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
          <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-gray-900">Commercial Details</h2>
          <p className="text-[10px] text-gray-400">Shipment, payment, and currency terms</p>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-4">

        {/* ── Split Section: Origin vs Destination ──────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Origin Section */}
          <div className="bg-slate-50 px-3.5 py-3 rounded-xl border border-slate-100">
            <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <OriginTransportIcon className="h-3.5 w-3.5 text-blue-500" />
              Origin / Shipment
            </h3>

            <div className={`grid grid-cols-1 md:grid-cols-2 gap-3 ${
              originTransportMode === "rail"
                ? "lg:grid-cols-[1fr_1fr_minmax(0,1.5fr)_minmax(110px,0.8fr)]"
                : "lg:grid-cols-[1fr_1fr_1.4fr]"
            }`}>
              <div>
                <label className={lbl}>Transport Mode</label>
                <div className="relative">
                  <select
                    id="originTransportMode"
                    value={originTransportMode}
                    onChange={(e) => handleOriginTransportModeChange(e.target.value)}
                    disabled={isView}
                    className={`${inp} appearance-none pr-8`}
                  >
                    {TRANSPORT_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                </div>
              </div>

              {/* Origin Country */}
              <div>
                <label className={lbl}>
                  Country <span className="text-red-500">*</span>
                </label>
                {isView ? (
                  <div className={`${inp} text-gray-700 bg-gray-50/50`}>
                    {form.originCountry || "—"}
                  </div>
                ) : (
                  <Select
                    value={findLocationOption(countryOptions, form.originCountry)}
                    onChange={(option) => handleLocationCountryChange("originCountry", option?.value)}
                    options={countryOptions}
                    placeholder="Select country"
                    isSearchable
                    isClearable
                    styles={selectStyles}
                  />
                )}
                {locationsError && <p className={err}>{locationsError}</p>}
                {errors.originCountry && <p className={err}>{errors.originCountry}</p>}
              </div>

              {/* Origin Location */}
              <div>
                <label className={lbl}>
                  {originConfig.originLabel}
                </label>
                {isView ? (
                  <div className={`${inp} text-gray-700`}>
                    {form.originLocationName || "—"}
                  </div>
                ) : originTransportMode === "rail" ? (
                  <CreatableSelect
                    value={selectedRailwayStation}
                    options={railwayStationOptions}
                    onChange={(option) => setForm((current) => ({
                      ...current,
                      originLocationName: option?.value || "",
                      originStationCode: option?.stationCode || "",
                    }))}
                    onCreateOption={(value) => {
                      setStationNameDraft(value.trim());
                      setStationCodeDraft("");
                      setStationDialogOpen(true);
                    }}
                    isDisabled={!form.originCountry || locationsLoading}
                    isLoading={locationsLoading}
                    isClearable
                    isSearchable
                    formatCreateLabel={(value) => `+ Add "${value}"`}
                    noOptionsMessage={({ inputValue }) =>
                      !form.originCountry
                        ? "Select a country first"
                        : inputValue.trim()
                          ? "No station found — type to add"
                          : "Search or type a station name..."
                    }
                    placeholder={form.originCountry ? "Search origin station..." : originConfig.noCountryHint}
                    styles={selectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    menuPosition="fixed"
                    components={{ MenuList: VirtualMenuList }}
                  />
                ) : (
                  <CreatableSelect
                    value={findLocationOption(originOptions, form.originLocationName) || (form.originLocationName ? { value: form.originLocationName, label: form.originLocationName } : null)}
                    onChange={(option) => setForm((current) => ({ ...current, originLocationName: option?.value || "" }))}
                    options={originOptions}
                    placeholder={form.originCountry ? originConfig.originPlaceholder : originConfig.noCountryHint}
                    isDisabled={!form.originCountry || locationsLoading}
                    isSearchable={originConfig.isSearchable}
                    isClearable
                    formatCreateLabel={(value) => `+ Add "${value}"`}
                    onCreateOption={(value) => handleCreateTransportLocation("origin", value)}
                    noOptionsMessage={({ inputValue }) =>
                      !form.originCountry
                        ? "Select a country first"
                        : inputValue.trim()
                          ? "No location found — type to add"
                          : "Search or type a location..."
                    }
                    styles={{
                      ...selectStyles,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      control: (base, state) => ({
                        ...selectStyles.control(base, state),
                        borderColor: errors.originLocationName
                          ? "#fca5a5"
                          : state.isFocused
                            ? "#007aff"
                            : "#e5e7eb",
                      }),
                    }}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    menuPosition="fixed"
                    components={{ MenuList: VirtualMenuList }}
                  />
                )}
                {stationDialogOpen && originTransportMode === "rail" && !isView && (
                  <div className="mt-2 p-3 bg-white border border-blue-100 rounded-xl space-y-2">
                    <p className="text-[11px] font-semibold text-gray-700">
                      Add railway station in {form.originCountry}
                    </p>
                    <input
                      type="text"
                      value={stationNameDraft}
                      onChange={(event) => setStationNameDraft(event.target.value)}
                      placeholder="Station name"
                      maxLength={150}
                      className={inp}
                    />
                    <input
                      type="text"
                      value={stationCodeDraft}
                      onChange={(event) => setStationCodeDraft(event.target.value.toUpperCase())}
                      placeholder="Station code"
                      maxLength={30}
                      className={`${inp} uppercase`}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setStationDialogOpen(false)}
                        disabled={stationSaving}
                        className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveRailwayStation}
                        disabled={stationSaving || !stationNameDraft.trim() || !stationCodeDraft.trim()}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#007aff] rounded-lg hover:bg-blue-600 disabled:opacity-50"
                      >
                        {stationSaving ? "Saving..." : "Save Station"}
                      </button>
                    </div>
                  </div>
                )}
                {errors.originLocationName && (
                  <p className={err}>{errors.originLocationName}</p>
                )}
                {!form.originCountry && !isView && (
                  <p className="text-[10px] text-gray-400 mt-1">
                    {originConfig.noCountryHint}
                  </p>
                )}
              </div>

              {originTransportMode === "rail" && (
                <div>
                  <label className={lbl}>Station Code</label>
                  {isView ? (
                    <div className={`${inp} text-gray-700`}>
                      {form.originStationCode || "—"}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={form.originStationCode || ""}
                      onChange={(event) => setForm((current) => ({
                        ...current,
                        originStationCode: event.target.value.toUpperCase(),
                      }))}
                      disabled={!form.originCountry}
                      maxLength={30}
                      placeholder="Enter code"
                      className={`${inp} uppercase`}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Destination Section */}
          <div className="bg-slate-50 px-3.5 py-3 rounded-xl border border-slate-100">
            <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-500" />
              Destination
            </h3>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className={lbl}>Destination Option</label>
                <div className="relative">
                  <select
                    id="destinationSelectionMode"
                    value={destinationSelectionMode}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        destinationSelectionMode: e.target.value,
                      }))
                    }
                    disabled={isView}
                    className={`${inp} appearance-none pr-8`}
                  >
                    <option value="enquiry">Enquiry Destination</option>
                    <option value="select">Select Destination</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                </div>
              </div>

              <div>
                <label className={lbl}>Transport Mode</label>
                <div className="relative">
                  <select
                    id="destinationTransportMode"
                    value={destTransportMode}
                    onChange={(e) => handleDestTransportModeChange(e.target.value)}
                    disabled={isView}
                    className={`${inp} appearance-none pr-8`}
                  >
                    {TRANSPORT_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                </div>
              </div>
            </div>

            {destinationSelectionMode === "enquiry" ? (
              <div>
                <label className={lbl}>
                  Enquiry Destination <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="enquiryDestination"
                  value={form.enquiryDestination || ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      enquiryDestination: e.target.value,
                    }))
                  }
                  disabled={isView}
                  className={`${inp} ${errors.enquiryDestination ? "border-red-300" : ""}`}
                  placeholder="Enter or confirm delivery destination"
                />
                {errors.enquiryDestination && (
                  <p className={err}>{errors.enquiryDestination}</p>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Destination Country */}
              <div>
                <label className={lbl}>
                  Country <span className="text-red-500">*</span>
                </label>
                {isView ? (
                  <div className={`${inp} text-gray-700 bg-gray-50/50`}>
                    {form.destinationCountry || "—"}
                  </div>
                ) : (
                  <Select
                    value={findLocationOption(countryOptions, form.destinationCountry)}
                    onChange={(option) => handleLocationCountryChange("destinationCountry", option?.value)}
                    options={countryOptions}
                    placeholder="Select country"
                    isSearchable
                    isClearable
                    styles={selectStyles}
                  />
                )}
                {errors.destinationCountry && (
                  <p className={err}>{errors.destinationCountry}</p>
                )}
              </div>

              {/* Destination Location */}
              <div>
                <label className={lbl}>
                  {destConfig.destLabel}
                </label>
                {isView ? (
                  <div className={`${inp} text-gray-700`}>
                    {!isDeliveryPlaceRequired
                      ? "Not applicable for this Shipment Type"
                      : (form.destinationLocationName || "—")}
                  </div>
                ) : (
                  <CreatableSelect
                    value={!isDeliveryPlaceRequired
                      ? null
                      : findLocationOption(destOptions, form.destinationLocationName) ||
                        (form.destinationLocationName
                          ? { value: form.destinationLocationName, label: form.destinationLocationName }
                          : null)}
                    onChange={(option) => setForm((current) => ({
                      ...current,
                      destinationLocationName: option?.value || "",
                      deliveryPlace: option?.value || "",
                    }))}
                    options={destOptions}
                    placeholder={
                      !isDeliveryPlaceRequired
                        ? "Not applicable for this Shipment Type"
                        : form.destinationCountry
                          ? destConfig.destPlaceholder
                          : destConfig.noDestCountryHint
                    }
                    isDisabled={!form.destinationCountry || locationsLoading || !isDeliveryPlaceRequired}
                    isSearchable={destConfig.isSearchable}
                    isClearable
                    formatCreateLabel={(value) => `+ Add "${value}"`}
                    onCreateOption={(value) => handleCreateTransportLocation("destination", value)}
                    noOptionsMessage={({ inputValue }) =>
                      !form.destinationCountry
                        ? "Select a country first"
                        : inputValue.trim()
                          ? "No location found — type to add"
                          : "Search or type a location..."
                    }
                    styles={{
                      ...selectStyles,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      control: (base, state) => ({
                        ...selectStyles.control(base, state),
                        borderColor: isDeliveryPlaceRequired && errors.destinationLocationName
                          ? "#fca5a5"
                          : state.isFocused
                            ? "#007aff"
                            : "#e5e7eb",
                      }),
                    }}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    menuPosition="fixed"
                    components={{ MenuList: VirtualMenuList }}
                  />
                )}
                {errors.destinationLocationName && isDeliveryPlaceRequired && (
                  <p className={err}>{errors.destinationLocationName}</p>
                )}
                {!form.destinationCountry && !isView && isDeliveryPlaceRequired && (
                  <p className="text-[10px] text-gray-400 mt-1">
                    {destConfig.noDestCountryHint}
                  </p>
                )}
              </div>
            </div>
            )}
          </div>

        </div>

        {/* ── Common Commercial Terms ────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1.5 border-t border-gray-100">

          {/* Shipment Type */}
          <div className="sm:col-span-3">
            <label className={lbl}>
              Shipment Type / Incoterms <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <select
                id="shipmentTypeId"
                value={form.shipmentTypeId || ""}
                onChange={(e) => {
                  const nextId = e.target.value ? Number(e.target.value) : "";
                  const nextType = (masters?.shipmentTypes || []).find(
                    (s) => String(s.id) === String(nextId)
                  );
                  const requiresDelivery = nextType
                    ? nextType.salesContractDeliveryPlaceRequired !== false
                    : true;

                  setForm((f) => ({
                    ...f,
                    shipmentTypeId: nextId,
                    ...(requiresDelivery
                      ? {}
                      : { destinationLocationName: "", deliveryPlace: "" }),
                  }));
                }}
                disabled={isView}
                className={`${inp} appearance-none pr-8 ${errors.shipmentTypeId ? "border-red-300" : ""}`}
              >
                <option value="">Select Shipment Type</option>
                {masters.shipmentTypes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getShipmentTypeShortForm(s)}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
            </div>
            {errors.shipmentTypeId && <p className={err}>{errors.shipmentTypeId}</p>}
          </div>

          {/* Payment Terms + Advance (%) */}
          <div className="sm:col-span-6">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
              <div className="sm:col-span-8">
                <label className={lbl}>
                  Payment Terms <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    id="paymentTermId"
                    value={form.paymentTermId || ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        paymentTermId: e.target.value ? Number(e.target.value) : "",
                      }))
                    }
                    disabled={isView}
                    className={`${inp} appearance-none pr-8 ${errors.paymentTermId ? "border-red-300" : ""}`}
                  >
                    <option value="">Select Payment Terms</option>
                    {masters.paymentTerms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                </div>
                {errors.paymentTermId && <p className={err}>{errors.paymentTermId}</p>}
                <div className="mt-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(form.generateProformaInvoice)}
                      disabled={isView}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          generateProformaInvoice: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Generate Proforma Invoice (PI)</span>
                  </label>
                  {errors.generateProformaInvoice && (
                    <p className={err}>{errors.generateProformaInvoice}</p>
                  )}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="advancePercentage" className={lbl}>
                  Advance (%)
                </label>
                <input
                  id="advancePercentage"
                  type="text"
                  inputMode="decimal"
                  disabled={isView}
                  placeholder="0 - 100"
                  value={
                    form.advancePercentage === null ||
                    form.advancePercentage === undefined
                      ? ""
                      : String(form.advancePercentage)
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setForm((f) => ({ ...f, advancePercentage: "" }));
                      return;
                    }
                    if (!/^\d*(\.\d{0,2})?$/.test(raw)) return;
                    const num = Number(raw);
                    if (num > 100) return;
                    setForm((f) => ({ ...f, advancePercentage: raw }));
                  }}
                  onBlur={() => {
                    const val = form.advancePercentage;
                    if (val === "" || val === null || val === undefined) return;
                    const num = Number(val);
                    if (!Number.isFinite(num)) return;
                    const normalized = Math.max(
                      0,
                      Math.min(100, Math.round(num * 100) / 100),
                    );
                    setForm((f) => ({
                      ...f,
                      advancePercentage: String(normalized),
                    }));
                  }}
                  className={`${inp} ${errors.advancePercentage ? "border-red-300" : ""}`}
                />
                {errors.advancePercentage && (
                  <p className={err}>{errors.advancePercentage}</p>
                )}
                {form.advancePercentage !== "" &&
                  form.advancePercentage !== null &&
                  form.advancePercentage !== undefined &&
                  Number.isFinite(Number(form.advancePercentage)) && (
                    <div className="mt-2 text-xs text-gray-600 font-medium select-none">
                      Balance (%):{" "}
                      <span className="font-semibold text-gray-800">
                        {(() => {
                          const bal =
                            Math.round(
                              Math.max(
                                0,
                                100 -
                                  Math.max(
                                    0,
                                    Math.min(100, Number(form.advancePercentage)),
                                  ),
                              ) * 100,
                            ) / 100;
                          return Number.isInteger(bal) ? String(bal) : String(bal);
                        })()}
                        %
                      </span>
                    </div>
                  )}
              </div>
            </div>
          </div>

          {/* Currency */}
          <div className="sm:col-span-3">
            <label className={lbl}>
              Currency <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <select
                id="currencyCode"
                value={form.currencyCode || ""}
                onChange={(e) => {
                  const newCurrency = e.target.value;
                  setForm((f) => ({
                    ...f,
                    currencyCode: newCurrency,
                    // Sync Contract Currency to every shipment row immediately
                    shipments: (f.shipments || []).map((s) => ({
                      ...s,
                      currencyCode: newCurrency,
                    })),
                  }));
                }}
                disabled={isView}
                className={`${inp} appearance-none pr-8 ${errors.currencyCode ? "border-red-300" : ""}`}
              >
                <option value="">Select Currency</option>
                {masters.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
            </div>
            {errors.currencyCode && <p className={err}>{errors.currencyCode}</p>}
          </div>

        </div>

      </div>
    </div>
  );
}
