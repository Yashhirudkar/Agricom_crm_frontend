function normalize(value) {
  return String(value || "").trim().toUpperCase();
}

function makeOptions(values) {
  return Array.from(new Set(values.filter(Boolean)))
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }));
}

function makeSourceOptions(values) {
  const unique = new Map();
  values.forEach((value) => {
    const label = String(value || "").trim();
    const key = normalize(label);
    if (key && !unique.has(key)) unique.set(key, label);
  });
  return Array.from(unique.values())
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }));
}

export function getPortCountryOptions(records = []) {
  return makeOptions(records.map((record) => normalize(record.countryName)));
}

export function getPortMasterCountryOptions(records = []) {
  return makeSourceOptions(records.map((record) => record.countryName));
}

export function getPortCityOptions(records = [], country = "") {
  const countryName = normalize(country);
  return makeOptions(
    records
      .filter(
        (record) =>
          !countryName || normalize(record.countryName) === countryName,
      )
      .map((record) => normalize(record.cityName)),
  );
}

export function getPortOptions(records = [], country = "", city = "") {
  const countryName = normalize(country);
  const cityName = normalize(city);
  return makeOptions(
    records
      .filter(
        (record) =>
          (!countryName || normalize(record.countryName) === countryName) &&
          (!cityName || normalize(record.cityName) === cityName),
      )
      .map((record) => normalize(record.portName)),
  );
}

export function getPortLocationSelectOptions(
  records = [],
  country = "",
  transportMode = "sea",
) {
  const countryName = normalize(country);
  const mode = String(transportMode || "").toLowerCase();
  if (mode === "road" || mode === "rail") {
    return makeSourceOptions(
      records
        .filter((record) => normalize(record.countryName) === countryName)
        .map((record) => record.cityName),
    );
  }

  const portTypes = mode === "air" ? ["AIR"] : ["SEA"];
  return makeSourceOptions(
    records
      .filter(
        (record) =>
          normalize(record.countryName) === countryName &&
          portTypes.includes(normalize(record.portType)),
      )
      .map((record) => record.portName),
  );
}
