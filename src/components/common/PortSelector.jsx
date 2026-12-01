import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import { portsApi } from "@/api/ports.api";
import { getPortLocationSelectOptions } from "@/modules/logistics/utils/portMasterLocations";

export default function PortSelector({ value, onChange, label, placeholder, isView, error, countryName }) {
  const lbl = "block text-[11px] font-semibold text-gray-600 mb-1.5";
  const inp = "w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50/50 text-gray-700 transition-all";
  const err = "text-[10px] text-red-500 mt-1";

  const [portMasterRecords, setPortMasterRecords] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  useEffect(() => {
    let active = true;
    portsApi.getLocationOptions()
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error("Port Master location response is invalid");
        }
        if (active) setPortMasterRecords(response.data);
      })
      .catch((loadError) => {
        console.error("Failed to load Port Master locations for port selector", loadError);
        if (active) setLocationsError("Unable to load Port Master ports.");
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const options = useMemo(
    () => getPortLocationSelectOptions(portMasterRecords, countryName, "sea"),
    [portMasterRecords, countryName],
  );
  const selectedOption = useMemo(() => {
    if (!value) return null;
    return options.find((option) => option.value.toLowerCase() === value.toLowerCase()) || null;
  }, [value, options]);

  const selectStyles = {
    control: (base, state) => ({
      ...base,
      borderColor: error ? "#ef4444" : state.isFocused ? "#007aff" : "#e2e8f0",
      borderRadius: "0.75rem",
      fontSize: "12px",
      boxShadow: "none",
      minHeight: "38px",
      backgroundColor: "white",
      "&:hover": { borderColor: error ? "#ef4444" : state.isFocused ? "#007aff" : "#cbd5e1" },
    }),
    option: (base, state) => ({
      ...base,
      backgroundColor: state.isSelected ? "#007aff" : state.isFocused ? "#f8fafc" : "white",
      color: state.isSelected ? "white" : "#334155",
      fontSize: "12px",
      cursor: "pointer",
    }),
    menuPortal: (base) => ({
      ...base,
      zIndex: 9999,
    }),
  };

  if (isView) {
    return (
      <div>
        <label className={lbl}>{label}</label>
        <div className={inp}>{value || "—"}</div>
      </div>
    );
  }

  return (
    <div>
      <label className={lbl}>{label}</label>
      <Select
        isClearable
        isSearchable
        options={options}
        value={selectedOption}
        onChange={(val) => onChange(val ? val.value : "")}
        isLoading={locationsLoading}
        isDisabled={!countryName || locationsLoading || Boolean(locationsError)}
        styles={selectStyles}
        placeholder={
          locationsError ||
          (!countryName ? "Select Country first" : placeholder || "Search port...")
        }
        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
        menuPosition="fixed"
        className="text-xs"
        noOptionsMessage={() => !countryName ? "Select Country first" : "No ports found"}
      />
      {locationsError && <p className={err}>{locationsError}</p>}
      {error && <p className={err}>{error}</p>}
    </div>
  );
}
