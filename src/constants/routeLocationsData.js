export function parseRouteLocation(str = "") {
  if (!str) return { place: "", city: "", country: "", zipCode: "" };
  let main = str.trim().toUpperCase();
  let zipCode = "";

  if (main.includes(" - ")) {
    const parts = main.split(" - ");
    main = parts[0].trim();
    zipCode = parts[1]?.trim() || "";
  }

  const chunks = main.split(",").map((part) => part.trim()).filter(Boolean);

  if (chunks.length >= 3) {
    return {
      place: chunks[0],
      city: chunks[1],
      country: chunks.slice(2).join(", "),
      zipCode,
    };
  }
  if (chunks.length === 2) {
    return { place: chunks[0], city: "", country: chunks[1], zipCode };
  }
  if (chunks.length === 1) {
    return { place: chunks[0], city: "", country: "", zipCode };
  }

  return { place: "", city: "", country: "", zipCode };
}

export function formatOriginLocation({
  country = "",
  city = "",
  place = "",
} = {}) {
  return [place.trim(), city.trim(), country.trim()]
    .filter(Boolean)
    .join(", ")
    .toUpperCase();
}

export function formatDestinationLocation({
  country = "",
  city = "",
  place = "",
  zipCode = "",
} = {}) {
  const parts = [place.trim(), city.trim(), country.trim()].filter(Boolean);
  const base = parts.join(", ").toUpperCase();
  const cleanZip = zipCode.trim().toUpperCase();
  if (base && cleanZip) return `${base} - ${cleanZip}`;
  return base || cleanZip;
}
