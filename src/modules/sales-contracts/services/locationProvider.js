/**
 * locationProvider.js
 *
 * Transport-mode labels and validation copy for Sales Contract routing.
 * Location options are loaded from Port Master by CommercialSection.
 */

// ---------------------------------------------------------------------------
// Transport Mode config — labels, placeholders, validation messages per mode
// ---------------------------------------------------------------------------

export const TRANSPORT_MODES = [
  { value: 'sea', label: 'Sea Freight' },
  { value: 'road', label: 'Road Transport' },
  { value: 'bulk', label: 'Bulk Vessel' },
  { value: 'rail', label: 'Rail Freight / Wagon' },
  { value: 'air', label: 'Air Freight' },
];

export const TRANSPORT_MODE_CONFIG = {
  sea: {
    originLabel: 'Port of Loading',
    destLabel: 'Port of Discharge',
    originPlaceholder: 'Select port of loading',
    destPlaceholder: 'Select port of discharge',
    originError: 'Port of Loading is required',
    destError: 'Port of Discharge is required',
    noCountryHint: 'Select origin country first',
    noDestCountryHint: 'Select destination country first',
    isSearchable: true,
  },
  bulk: {
    originLabel: 'Port of Loading',
    destLabel: 'Port of Discharge',
    originPlaceholder: 'Select port of loading',
    destPlaceholder: 'Select port of discharge',
    originError: 'Port of Loading is required',
    destError: 'Port of Discharge is required',
    noCountryHint: 'Select origin country first',
    noDestCountryHint: 'Select destination country first',
    isSearchable: true,
  },
  air: {
    originLabel: 'Origin Airport',
    destLabel: 'Destination Airport',
    originPlaceholder: 'Search origin airport…',
    destPlaceholder: 'Search destination airport…',
    originError: 'Origin Airport is required',
    destError: 'Destination Airport is required',
    noCountryHint: 'Select origin country first',
    noDestCountryHint: 'Select destination country first',
    isSearchable: true,
  },
  road: {
    originLabel: 'Pickup City',
    destLabel: 'Delivery City',
    originPlaceholder: 'Search pickup city…',
    destPlaceholder: 'Search delivery city…',
    originError: 'Pickup City is required',
    destError: 'Delivery City is required',
    noCountryHint: 'Select origin country first',
    noDestCountryHint: 'Select destination country first',
    isSearchable: true,
  },
  rail: {
    originLabel: 'Origin Railway Station',
    destLabel: 'Destination Railway Station',
    originPlaceholder: 'Search origin city / station…',
    destPlaceholder: 'Search destination city / station…',
    originError: 'Origin Railway Station is required',
    destError: 'Destination Railway Station is required',
    noCountryHint: 'Select origin country first',
    noDestCountryHint: 'Select destination country first',
    isSearchable: true,
  },
};
