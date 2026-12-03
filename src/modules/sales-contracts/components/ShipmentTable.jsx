"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Ship, CheckCircle2, AlertTriangle, RotateCcw } from "lucide-react";
import { getShipmentReferencePreview } from "../utils/shipmentReference";
import {
  distributeShipmentQuantities,
  doShipmentQuantitiesMatch,
  formatShipmentQtyTwoDecimals,
  fromCentiUnits,
  generateAutoShipments,
  getShipmentScheduleMetrics,
  resolveInitialShipmentSchedule,
  toCentiUnits,
} from "../utils/scheduleUtils";
import { formatNumberDisplay } from "../utils/formatUtils";
import { getContractTransportMode } from "../utils/quantityUtils";

// Returns the unit label based on transport mode
function getTransportUnitLabel(mode) {
  if (!mode) return "Containers";
  const m = mode.toLowerCase();
  if (m.includes("road")) return "Trucks";
  if (m.includes("rail") || m.includes("wagon")) return "Wagons";
  if (m.includes("air")) return "Flights";
  return "Containers"; // sea or default
}

export default function ShipmentTable({
  form,
  setForm,
  errors,
  isView,
  isReady = true,
  hydrationKey = "default",
  totalProductQty: propTotalProductQty,
  numberOfShipments: propNumberOfShipments,
  productItems: propProductItems,
}) {
  const productItems = useMemo(
    () => propProductItems || form.items || [],
    [propProductItems, form.items]
  );
  const isRailFreight = getContractTransportMode(form) === "RAIL";
  const {
    totalProductQty,
    qtyPerCount,
    calculatedCount,
  } = getShipmentScheduleMetrics({
    items: productItems,
    numShipments: form.numShipments,
    shipments: form.shipments,
    isRailFreight,
    totalProductQtyOverride: propTotalProductQty,
  });

  const shipments = form.shipments || [];
  const hasManualEdits = Boolean(form.hasManualShipmentEdits);
  const [editingQtyIdx, setEditingQtyIdx] = useState(null);
  const transportUnitLabel = getTransportUnitLabel(
    form.originTransportMode || form.destinationTransportMode || form.transportMode
  );

  const totalShipmentCents = shipments.reduce(
    (sum, s) => sum + toCentiUnits(s.quantity),
    0
  );
  const totalShipmentQty = fromCentiUnits(totalShipmentCents);
  const totalProductCents = toCentiUnits(totalProductQty);
  const totalContainers = shipments.reduce(
    (sum, s) => sum + (parseInt(s.noOfContainers, 10) || 0),
    0
  );

  // Trigger signature: product total qty, active qtyPerCount, shipment count, or Rail mode
  const syncSignature = [
    totalProductQty,
    qtyPerCount,
    calculatedCount,
    isRailFreight ? 1 : 0,
  ].join("|");

  const hydratedKeyRef = useRef(null);
  const prevSignatureRef = useRef(null);
  const preservedShipmentsRef = useRef([]);

  useEffect(() => {
    if (isView || !isReady) return;

    if (hydratedKeyRef.current !== hydrationKey) {
      hydratedKeyRef.current = hydrationKey;
      prevSignatureRef.current = syncSignature;

      if (form.hasManualShipmentEdits !== undefined) {
        if (!form.hasManualShipmentEdits && (form.shipments || []).length > 0) {
          preservedShipmentsRef.current = form.shipments;
        }
        return;
      }

      setForm((f) => {
        const resolved = resolveInitialShipmentSchedule({
          items: productItems,
          shipments: f.shipments || [],
          numShipments: f.numShipments,
          isRailFreight,
          currencyCode: f.currencyCode,
          defaultShipmentDate: f.contractDate || "",
        });
        if (!resolved.hasManualShipmentEdits && resolved.shipments.length > 0) {
          preservedShipmentsRef.current = resolved.shipments;
        }
        return {
          ...f,
          ...resolved,
        };
      });
      return;
    }

    if (prevSignatureRef.current !== syncSignature) {
      prevSignatureRef.current = syncSignature;

      // Never overwrite user-edited shipment quantities automatically
      if (hasManualEdits) {
        return;
      }

      setForm((f) => {
        const existingSource =
          (f.shipments || []).length > 0 ? f.shipments : preservedShipmentsRef.current;

        if (totalProductQty <= 0) {
          if (qtyPerCount > 0) {
            if ((f.shipments || []).length > 0) {
              preservedShipmentsRef.current = f.shipments;
            }
            return {
              ...f,
              numShipments: 0,
              shipments: [],
            };
          }
          if ((f.shipments || []).length === 0) {
            return f;
          }
        }

        const nextShipments = generateAutoShipments({
          totalProductQty,
          qtyPerCount,
          numShipments: calculatedCount,
          existingShipments: existingSource,
          currencyCode: f.currencyCode,
          defaultShipmentDate: f.contractDate || "",
          allowRemainder: isRailFreight,
        });

        if (nextShipments.length > 0) {
          preservedShipmentsRef.current = nextShipments;
        }

        return {
          ...f,
          numShipments: nextShipments.length || calculatedCount,
          shipments: nextShipments,
        };
      });
    }
  }, [
    isReady,
    hydrationKey,
    syncSignature,
    totalProductQty,
    qtyPerCount,
    calculatedCount,
    isRailFreight,
    hasManualEdits,
    isView,
    setForm,
    productItems,
    form.hasManualShipmentEdits,
    form.shipments,
  ]);

  const updateShipment = (idx, field, value) => {
    setForm((f) => {
      const s = [...(f.shipments || [])];
      const prevRow = s[idx] || {};
      const isQuantityEdited =
        field === "quantity" && String(prevRow.quantity ?? "") !== String(value ?? "");

      s[idx] = {
        ...prevRow,
        [field]: value,
        ...(field === "shipmentDate" ? { isDateCustomized: true } : {}),
      };
      return {
        ...f,
        shipments: s,
        ...(isQuantityEdited ? { hasManualShipmentEdits: true } : {}),
      };
    });
  };

  const handleShipmentQtyBlur = (idx) => {
    setForm((f) => {
      const s = [...(f.shipments || [])];
      const prevRow = s[idx];
      if (!prevRow) return f;
      const raw = prevRow.quantity;
      if (raw === "" || raw === null || raw === undefined) return f;
      const normalized = fromCentiUnits(toCentiUnits(raw));
      if (normalized === prevRow.quantity) return f;
      s[idx] = { ...prevRow, quantity: normalized };
      return { ...f, shipments: s };
    });
  };

  const handleNumShipmentsChange = (rawValue) => {
    const nextCount = Math.max(1, Math.min(100, parseInt(rawValue, 10) || 1));
    setForm((f) => {
      const currentShipments = f.shipments || [];
      if (f.hasManualShipmentEdits) {
        const resized = Array.from({ length: nextCount }, (_, i) => {
          const prev = currentShipments[i];
          if (prev) {
            return { ...prev, shipmentNo: i + 1 };
          }
          return {
            shipmentNo: i + 1,
            shipmentDate: f.contractDate || "",
            isDateCustomized: false,
            noOfContainers: 1,
            quantity: 0,
            ratePerMt: 0,
            purchaseRate: 0,
            forex: 0,
            freight: 0,
            currencyCode: f.currencyCode || "",
            remarks: "",
          };
        });
        return {
          ...f,
          numShipments: nextCount,
          shipments: resized,
        };
      }

      return {
        ...f,
        numShipments: nextCount,
      };
    });
  };

  const handleRecalculate = () => {
    if (isView) return;
    prevSignatureRef.current = syncSignature;

    setForm((f) => {
      const existingSource =
        (f.shipments || []).length > 0 ? f.shipments : preservedShipmentsRef.current;
      const targetCount =
        qtyPerCount > 0
          ? calculatedCount
          : Math.max(1, parseInt(f.numShipments, 10) || existingSource.length || 1);

      const nextShipments = generateAutoShipments({
        totalProductQty,
        qtyPerCount,
        numShipments: targetCount,
        existingShipments: existingSource,
        currencyCode: f.currencyCode,
        defaultShipmentDate: f.contractDate || "",
        allowRemainder: isRailFreight,
      });

      if (nextShipments.length > 0) {
        preservedShipmentsRef.current = nextShipments;
      }

      return {
        ...f,
        hasManualShipmentEdits: false,
        numShipments: nextShipments.length || targetCount,
        shipments: nextShipments,
      };
    });
  };

  const diffCents = totalShipmentCents - totalProductCents;
  const isBalanced = totalProductCents > 0 && diffCents === 0;
  const isMismatched = totalProductCents > 0 && diffCents !== 0;
  const diffQtyFormatted = formatNumberDisplay(
    fromCentiUnits(Math.abs(diffCents)),
    2,
    2
  );
  const canEditShipmentCount = !isView && (!qtyPerCount || qtyPerCount <= 0);
  const displayedShipmentCount = isView
    ? propNumberOfShipments ?? (shipments.length || calculatedCount)
    : hasManualEdits && shipments.length > 0
      ? shipments.length
      : calculatedCount;
  const expectedQuantities =
    totalProductQty > 0
      ? distributeShipmentQuantities(totalProductQty, qtyPerCount, {
          allowRemainder: isRailFreight,
          numShipments: calculatedCount,
        })
      : [];
  const showRecalculateButton =
    !isView &&
    totalProductQty > 0 &&
    (hasManualEdits ||
      isMismatched ||
      (expectedQuantities.length > 0 &&
        !doShipmentQuantitiesMatch(shipments, expectedQuantities)));

  const inpCls =
    "w-full px-2 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#007aff]/30 focus:border-[#007aff] bg-white";

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden transition-opacity duration-200">
      <div className="px-5 py-3.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg bg-cyan-50 flex items-center justify-center flex-shrink-0">
            <Ship className="h-3.5 w-3.5 text-cyan-600" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-gray-900">Shipment Schedule</h2>
              {isBalanced && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Balanced ({formatNumberDisplay(totalShipmentQty, 2, 2)} MT)
                </span>
              )}
              {isMismatched && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                  <AlertTriangle className="h-3 w-3" />
                  Diff: {diffCents > 0 ? `+${diffQtyFormatted}` : `-${diffQtyFormatted}`} MT
                </span>
              )}
              {hasManualEdits && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Manual Override
                </span>
              )}
            </div>
            <p className="text-[10px] text-gray-400">
              Delivery schedule and {transportUnitLabel.toLowerCase()} details (auto-distributed from {formatNumberDisplay(totalProductQty, 2, 2)} MT product quantity)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {showRecalculateButton && (
            <button
              type="button"
              onClick={handleRecalculate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#007aff] bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
              title="Redistribute shipment quantities from Product Total Qty"
            >
              <RotateCcw className="h-3 w-3" />
              Recalculate
            </button>
          )}

          {/* No. of Shipments: editable when qtyPerCount is not set; auto-calculated otherwise */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">No. of Shipments:</span>
            {canEditShipmentCount ? (
              <input
                type="number"
                min={1}
                max={100}
                value={displayedShipmentCount}
                onChange={(e) => handleNumShipmentsChange(e.target.value)}
                className="w-16 px-2 py-1 text-xs font-bold text-center text-gray-800 bg-white rounded-lg border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#007aff]/30 focus:border-[#007aff]"
              />
            ) : (
              <span className="text-xs font-bold text-gray-800 px-3 py-1 bg-gray-50 rounded-lg border border-gray-200">
                {displayedShipmentCount}
              </span>
            )}
          </div>
        </div>
      </div>

      {errors?.shipments && (
        <p className="text-[11px] text-red-500 px-5 pt-3">{errors.shipments}</p>
      )}

      {shipments.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-xs text-gray-400 font-medium">
            Enter Product Quantity and Qty Per Count to generate shipment rows.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                {["Ship #", "Shipment Ref", "Date", transportUnitLabel, "Qty (MT)", "Remarks"].map((h) => (
                  <th
                    key={h}
                    className="px-3 py-2.5 text-left text-[10px] font-semibold text-gray-500 whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {shipments.map((s, idx) => {
                const displayRef =
                  s.shipmentReference ??
                  getShipmentReferencePreview(
                    form.contractNumber,
                    idx + 1,
                    s.noOfContainers,
                    s.shipmentDate,
                    s.quantity
                  );

                return (
                  <tr key={s.id || idx} className="hover:bg-gray-50/50">
                    <td className="px-3 py-2 font-bold text-gray-600">{idx + 1}</td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-600 select-all whitespace-nowrap">
                      {displayRef}
                    </td>
                    <td className="px-3 py-2 min-w-[130px]">
                      <input
                        type="date"
                        value={s.shipmentDate || ""}
                        onChange={(e) => updateShipment(idx, "shipmentDate", e.target.value)}
                        disabled={isView}
                        className={inpCls}
                      />
                    </td>
                    <td className="px-3 py-2 min-w-[80px]">
                      <input
                        type="number"
                        min="1"
                        value={s.noOfContainers != null && s.noOfContainers !== "" ? s.noOfContainers : 1}
                        onChange={(e) =>
                          updateShipment(
                            idx,
                            "noOfContainers",
                            e.target.value ? Math.max(1, parseInt(e.target.value, 10)) : 1
                          )
                        }
                        disabled={isView}
                        className={inpCls}
                        placeholder="1"
                        title={transportUnitLabel}
                      />
                    </td>
                    <td className="px-3 py-2 min-w-[90px]">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={
                          editingQtyIdx === idx
                            ? (s.quantity ?? "")
                            : formatShipmentQtyTwoDecimals(s.quantity)
                        }
                        onFocus={() => setEditingQtyIdx(idx)}
                        onChange={(e) => updateShipment(idx, "quantity", e.target.value)}
                        onBlur={() => {
                          setEditingQtyIdx(null);
                          handleShipmentQtyBlur(idx);
                        }}
                        disabled={isView}
                        className={inpCls}
                        placeholder="0"
                      />
                    </td>
                    <td className="px-3 py-2 min-w-[130px]">
                      <input
                        type="text"
                        value={s.remarks || ""}
                        onChange={(e) => updateShipment(idx, "remarks", e.target.value)}
                        disabled={isView}
                        className={inpCls}
                        placeholder="Remarks"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {shipments.length > 0 && (
              <tfoot>
                <tr className="bg-gray-50/80 border-t border-gray-200 font-bold text-xs">
                  <td colSpan={3} className="px-3 py-2 text-right text-gray-500 font-normal">
                    Containers: <span className="font-bold text-gray-900">{totalContainers}</span>
                  </td>
                  <td className="px-3 py-2 text-right text-gray-700 whitespace-nowrap">
                    Total Qty (MT):
                  </td>
                  <td className="px-3 py-2 font-mono text-gray-900 whitespace-nowrap">
                    <span className={isMismatched ? "text-red-600 font-bold" : "text-gray-900 font-bold"}>
                      {formatNumberDisplay(totalShipmentQty, 2, 2)} MT
                    </span>
                  </td>
                  <td className="px-3 py-2"></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
