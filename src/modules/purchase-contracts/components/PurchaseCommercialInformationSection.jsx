"use client";
import React, { useRef, useState, useEffect } from "react";
import { DollarSign, ChevronDown, CreditCard, CalendarDays } from "lucide-react";
import { mastersApi } from "@/modules/sales-contracts/services/salesContractApi";
import CountrySelect from "@/components/common/CountrySelect";
import { getShipmentTypeShortForm } from "@/modules/sales-contracts/utils/formatUtils";
import { formatDateOnly } from "../utils/dateUtils";
import { evaluateFreightRequired } from "@/modules/shipments/utils/freightRuleEngine";
import { getContractTransportMode } from "@/modules/sales-contracts/utils/quantityUtils";
import {
  fromMilliUnits,
  getAllowedPurchaseQuantities,
  toMilliUnits,
} from "@/modules/sales-contracts/utils/scheduleUtils";

export default function PurchaseCommercialInformationSection({
  contract,
  summary,
  form,
  setForm,
  masters = {},
  isView = false,
}) {
  const lbl = "block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider";
  const inp =
    "w-full text-xs bg-gray-50/60 border border-gray-200 rounded-xl p-2.5 font-medium text-gray-900 focus:bg-white focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/20 focus:outline-none transition-all disabled:opacity-75 disabled:bg-gray-100";

  const paymentDueDateRef = useRef(null);
  const [qtyError, setQtyError] = useState("");

  const isManual = contract?.purchaseType === "MTT" || !contract?.salesContractId;
  const isRailFreight =
    !isManual && getContractTransportMode(contract?.salesContract || {}) === "RAIL";
  const scItems = contract?.salesContract?.items || [];
  const scShipments = contract?.salesContract?.shipments || [];
  const qtyPerCount =
    Number(contract?.qtyPerCount) ||
    Number(scItems.find((it) => Number(it.qtyPerCount) > 0)?.qtyPerCount) ||
    Number(scShipments.find((s) => Number(s.quantity) > 0)?.quantity) ||
    0;

  const scTotalQty = fromMilliUnits(
    toMilliUnits(
      Number(contract?.salesContract?.totalQuantity) ||
        scItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0) ||
        scShipments.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0) ||
        0,
    ),
  );

  const activePcs = contract?.activePurchaseContracts || [];
  const otherAllocated =
    activePcs.length > 0
      ? fromMilliUnits(
          activePcs
            .filter((p) => Number(p.id) !== Number(contract?.id))
            .reduce((sum, p) => sum + toMilliUnits(p.quantity), 0),
        )
      : fromMilliUnits(
          toMilliUnits(
            summary?.allocationSummary?.alreadyAllocatedQty ??
              contract?.allocationSummary?.alreadyAllocatedQty ??
              0,
          ),
        );

  const precedingAllocated =
    activePcs.length > 0
      ? fromMilliUnits(
          activePcs
            .filter((p) =>
              contract?.id != null ? Number(p.id) < Number(contract.id) : true,
            )
            .reduce((sum, p) => sum + toMilliUnits(p.quantity), 0),
        )
      : otherAllocated;

  const maxAllowedForThisPc = Math.max(
    0,
    fromMilliUnits(toMilliUnits(scTotalQty) - toMilliUnits(otherAllocated)),
  );

  const allowedQuantities = isRailFreight
    ? []
    : getAllowedPurchaseQuantities({
        salesContractQty: scTotalQty,
        qtyPerCount,
        salesShipments: scShipments,
        precedingAllocated,
        maxAllowedForThisPc,
        allowRemainder: false,
      });

  const allowedQuantitiesKey = allowedQuantities.join(",");

  const validateQty = (val) => {
    if (!val || isManual || (qtyPerCount <= 0 && allowedQuantities.length === 0)) {
      setQtyError("");
      return;
    }
    const q = Number(val);
    if (isNaN(q) || q <= 0) {
      setQtyError("Quantity must be greater than 0");
      return;
    }
    if (scTotalQty > 0 && q + otherAllocated > scTotalQty + 0.0001) {
      setQtyError(
        `Exceeds available quantity (${maxAllowedForThisPc} MT). Other Purchase Contracts: ${otherAllocated} MT (SC Total: ${scTotalQty} MT).`,
      );
    } else if (scTotalQty > 0 && q > scTotalQty + 0.0001) {
      setQtyError(`Exceeds Sales Contract total (${scTotalQty} MT)`);
    } else if (
      !isRailFreight &&
      allowedQuantities.length > 0 &&
      !allowedQuantities.some((allowedVal) => Math.abs(q - allowedVal) < 0.0001)
    ) {
      setQtyError(
        `Invalid quantity. Allowed values: ${allowedQuantities.join(", ")} MT`,
      );
    } else {
      setQtyError("");
    }
  };

  useEffect(() => {
    if (form.quantity) {
      validateQty(form.quantity);
    }
  }, [maxAllowedForThisPc, qtyPerCount, form.quantity, isRailFreight, allowedQuantitiesKey]);
  const contractType = isManual ? "MTT" : (contract?.salesContract?.contractType || "Import");
  const brokerRoleId = contractType.toLowerCase() === "export"
    ? masters?.domesticBrokerRoleId
    : masters?.internationalBrokerRoleId;
  const [brokerOptionsState, setBrokerOptionsState] = useState({
    roleId: null,
    options: [],
  });
  const brokersMaster = String(brokerOptionsState.roleId) === String(brokerRoleId)
    ? brokerOptionsState.options
    : [];
  const productsMaster = masters?.products || [];
  const paymentTermsMaster = masters?.paymentTerms || [];
  useEffect(() => {
    if (!brokerRoleId) return undefined;

    let active = true;
    mastersApi.getPartnersOptions({ partnerRoleId: brokerRoleId, limit: 50, isActive: true })
      .then((response) => {
        const options = Array.isArray(response.data)
          ? response.data
          : (response.data?.data || []);
        if (active) setBrokerOptionsState({ roleId: brokerRoleId, options });
      })
      .catch((error) => {
        console.error("Failed to load brokers for purchase contract", error);
        if (active) setBrokerOptionsState({ roleId: brokerRoleId, options: [] });
      });

    return () => {
      active = false;
    };
  }, [brokerRoleId]);

  const selectedBrokerRoleId = form.brokerPartnerRoleId
    || contract?.broker?.partnerRoleId;
  const selectedBrokerId = form.brokerId
    && selectedBrokerRoleId
    && String(selectedBrokerRoleId) !== String(brokerRoleId)
    ? ""
    : (form.brokerId || "");

  const existingProducts = summary?.productSummary || contract?.items || contract?.salesContract?.items || [];
  const defaultProductName = existingProducts.map((p) => p.product?.name || p.productName || "Commodity").join(", ") || "";
  const defaultPaymentTermName = summary?.commercialInfo?.paymentTerm?.name || contract?.salesContract?.paymentTerm?.name || "";

  // Master-driven dropdown option builder
  const getDropdownOptions = (masterList, currentValue) => {
    let options = (masterList && Array.isArray(masterList))
      ? masterList.map((item) => ({
        id: item.id || item.code || item.name || item,
        name: item.name || item.code || item,
        code: item.code,
      }))
      : [];

    if (currentValue) {
      const existingOpt = options.find(
        (opt) =>
          opt.name === currentValue ||
          opt.id === currentValue ||
          (opt.code && opt.code === currentValue) ||
          String(opt.id) === String(currentValue)
      );
      if (!existingOpt) {
        options = [{ id: currentValue, name: currentValue }, ...options];
      }
    }
    return options;
  };

  const packingOptions = getDropdownOptions(masters?.packingTypes, form.packing);
  const bagTypeOptions = getDropdownOptions(masters?.bagTypes, form.bagType);
  const bagSpecMasterList = masters?.bagSpecifications?.map((b) => {
    const label = [(b.width && b.length) ? `${b.width}x${b.length}` : '', b.emptyBagWeight ? `${b.emptyBagWeight}g` : ''].filter(Boolean).join(' - ') || `Spec #${b.id}`;
    return { id: b.id, name: label };
  });
  const bagSpecOptions = getDropdownOptions(bagSpecMasterList, form.bagSpec);
  const stitchingOptions = getDropdownOptions(masters?.stitchingTypes, form.stitching);
  const markingOptions = getDropdownOptions(masters?.markingTypes, form.marking);

  const selectedShipmentTypeObj = (masters?.shipmentTypes || []).find(
    (s) => String(s.id) === String(form.shipmentTypeId)
  ) || (typeof form.shipmentType === "object" ? form.shipmentType : null) || null;

  const scShipmentTypeObj =
    contract?.salesContract?.shipmentType ||
    (masters?.shipmentTypes || []).find(
      (s) => String(s.id) === String(contract?.salesContract?.shipmentTypeId)
    ) ||
    null;

  const isScLinked = Boolean(contract?.salesContractId || contract?.salesContract);
  const freightDecision = isScLinked
    ? evaluateFreightRequired(selectedShipmentTypeObj, scShipmentTypeObj)
    : null;

  // Dynamic Freight Decision Engine:
  // If Freight Required = NO -> Hide Delivery Place completely, remove validation, not mandatory
  // If Freight Required = YES -> Show Delivery Place, mandatory validation, save normally
  const isFreightRequired = isScLinked
    ? freightDecision.freightRequired
    : (selectedShipmentTypeObj?.purchaseContractDeliveryPlaceRequired !== false);

  const isDeliveryPlaceVisible = isFreightRequired;
  const isDeliveryPlaceRequired = isFreightRequired;



  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2.5">
        <div className="h-7 w-7 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
          <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-gray-900">Commercial Information</h2>
          <p className="text-[10px] text-gray-400">Product specs, incoterms, payment conditions, and broker details</p>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Row 1: Product, Quantity, Price, Currency, Quality, Packing */}
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
          <div>
            <label className={lbl}>Product <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-bold text-gray-900 py-1.5">{form.productName || defaultProductName || "\u00A0"}</div>
            ) : isManual && productsMaster.length > 0 ? (
              <div className="relative">
                <select
                  value={form.productId || ""}
                  onChange={(e) => {
                    const pId = Number(e.target.value);
                    const pObj = productsMaster.find((p) => p.id === pId);

                    let newQuality = "";
                    if (pObj) {
                      newQuality = [pObj.qualitySubType, pObj.specification].filter(Boolean).join(" - ");
                    }

                    setForm((f) => {
                      const updatedItems = [...(f.items || [])];
                      if (updatedItems.length === 0) {
                        updatedItems.push({
                          productId: pId,
                          productName: pObj?.name || "",
                          quantity: f.quantity || 0,
                          productQuality: newQuality || f.productQuality || "",
                          packing: f.packing || "",
                        });
                      } else {
                        updatedItems[0] = {
                          ...updatedItems[0],
                          productId: pId,
                          productName: pObj?.name || "",
                          productQuality: newQuality || updatedItems[0].productQuality || "",
                        };
                      }
                      return {
                        ...f,
                        productId: pId || null,
                        productName: pObj?.name || "",
                        productQuality: newQuality || f.productQuality || "",
                        items: updatedItems,
                      };
                    });
                  }}
                  className={`${inp} appearance-none pr-8 font-bold text-gray-900`}
                >
                  <option value="">Select Product Item</option>
                  {productsMaster.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.code ? `(${p.code})` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            ) : (
              <input
                type="text"
                value={form.productName || defaultProductName}
                onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
                readOnly={!isManual}
                className={`${inp} ${!isManual ? "bg-gray-50" : ""} font-bold text-gray-900`}
              />
            )}
          </div>

          <div>
            <label className={lbl}>Qty (MT) <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-bold text-gray-900 py-1.5">{form.quantity || "\u00A0"}</div>
            ) : (
              <>
                <input
                  type="number"
                  step="0.001"
                  min={!isManual && !isRailFreight && allowedQuantities.length > 0 ? allowedQuantities[0] : undefined}
                  max={!isManual && maxAllowedForThisPc > 0 ? maxAllowedForThisPc : undefined}
                  value={form.quantity ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => {
                      const updatedItems = [...(f.items || [])];
                      if (updatedItems.length > 0) {
                        updatedItems[0] = { ...updatedItems[0], quantity: parseFloat(val) || 0 };
                      }
                      return { ...f, quantity: val, items: updatedItems };
                    });
                    validateQty(val);
                  }}
                  onBlur={(e) => validateQty(e.target.value)}
                  placeholder={!isManual && !isRailFreight && allowedQuantities.length > 0 ? `Allowed: ${allowedQuantities.join(", ")}` : "e.g. 200"}
                  className={`${inp} ${qtyError ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200" : ""} font-bold text-gray-900 tabular-nums`}
                />
                {qtyError ? (
                  <p className="mt-1 text-[11px] text-rose-600 font-medium">{qtyError}</p>
                ) : (!isManual && !isRailFreight && allowedQuantities.length > 0) ? (
                  <p className="mt-1 text-[10px] text-gray-500 font-medium">
                    Allowed: {allowedQuantities.join(", ")} MT{otherAllocated > 0 ? ` · Max Available: ${maxAllowedForThisPc} MT` : ""}
                  </p>
                ) : (!isManual && maxAllowedForThisPc <= 0 && scTotalQty > 0) ? (
                  <p className="mt-1 text-[10px] text-rose-600 font-medium">
                    Fully allocated: All {scTotalQty} MT is allocated to other Purchase Contracts ({otherAllocated} MT).
                  </p>
                ) : null}
              </>
            )}
          </div>

          <div>
            <label className={lbl}>Price <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-bold text-gray-900 py-1.5">
                {form.ratePerMt != null && form.ratePerMt !== ""
                  ? (Number(form.ratePerMt) % 1 === 0 ? Math.floor(Number(form.ratePerMt)) : form.ratePerMt)
                  : "\u00A0"}
              </div>
            ) : (
              <input
                type="number"
                step="0.01"
                value={form.ratePerMt ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => {
                    const updatedItems = [...(f.items || [])];
                    if (updatedItems.length > 0) {
                      updatedItems[0] = { ...updatedItems[0], ratePerMt: parseFloat(val) || 0 };
                    }
                    return { ...f, ratePerMt: val, items: updatedItems };
                  });
                }}
                placeholder="e.g. 500"
                className={`${inp} font-bold text-gray-900 tabular-nums`}
              />
            )}
          </div>

          <div>
            <label className={lbl}>Currency <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-bold text-gray-900 py-1.5">{form.currencyCode || "\u00A0"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.currencyCode || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => {
                      const updatedItems = [...(f.items || [])];
                      if (updatedItems.length > 0) {
                        updatedItems[0] = { ...updatedItems[0], currencyCode: val };
                      }
                      return { ...f, currencyCode: val, items: updatedItems };
                    });
                  }}
                  className={`${inp} appearance-none pr-8 font-bold text-gray-900`}
                >
                  <option value="">Select</option>
                  {(masters?.currencies || [
                    { code: 'USD' }, { code: 'EUR' }, { code: 'INR' }, { code: 'CNY' }, { code: 'GBP' }
                  ]).map(c => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>

          <div>
            <label className={lbl}>Product Quality <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.productQuality || "\u00A0"}</div>
            ) : (
              <input
                type="text"
                value={form.productQuality || ""}
                onChange={(e) => setForm((f) => ({ ...f, productQuality: e.target.value }))}
                placeholder="e.g. Export Grade A Specification"
                className={`${inp} font-medium text-gray-900`}
              />
            )}
          </div>

          <div>
            <label className={lbl}>Packing <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.packing || "\u00A0"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.packing || ""}
                  onChange={(e) => setForm((f) => ({ ...f, packing: e.target.value }))}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Packing</option>
                  {packingOptions.map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Bag Type, Bag Spec, Stitching, Marking */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className={lbl}>Bag Type <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.bagType || "—"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.bagType || ""}
                  onChange={(e) => setForm((f) => ({ ...f, bagType: e.target.value }))}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Bag Type</option>
                  {bagTypeOptions.map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>

          <div>
            <label className={lbl}>Bag Dimension <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.bagSpec || "—"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.bagSpec || ""}
                  onChange={(e) => setForm((f) => ({ ...f, bagSpec: e.target.value }))}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Bag Spec</option>
                  {bagSpecOptions.map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>

          <div>
            <label className={lbl}>Stitching</label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.stitching || "—"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.stitching || ""}
                  onChange={(e) => setForm((f) => ({ ...f, stitching: e.target.value }))}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Stitching</option>
                  {stitchingOptions.map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>

          <div>
            <label className={lbl}>Marking</label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.marking || "—"}</div>
            ) : (
              <div className="relative">
                <select
                  value={form.marking || ""}
                  onChange={(e) => setForm((f) => ({ ...f, marking: e.target.value }))}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Marking</option>
                  {markingOptions.map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>
        </div>

        {/* Row 3: Place of Loading, Delivery Place & Date */}
        <div className={`grid grid-cols-1 ${isDeliveryPlaceVisible ? "sm:grid-cols-6" : "sm:grid-cols-5"} gap-4 pt-2 border-t border-gray-100`}>
          <div>
            <label className={lbl}>Incoterms <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">
                {getShipmentTypeShortForm(
                  masters?.shipmentTypes?.find(
                    (shipmentType) =>
                      String(shipmentType.id) === String(form.shipmentTypeId),
                  ) ||
                  contract?.shipmentType ||
                  contract?.salesContract?.shipmentType
                ) || "—"}
              </div>
            ) : (
              <div className="relative">
                <select
                  value={form.shipmentTypeId || ""}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : "";
                    const nextType = (masters?.shipmentTypes || []).find(
                      (s) => String(s.id) === String(nextId)
                    );
                    const decision = isScLinked
                      ? evaluateFreightRequired(nextType, scShipmentTypeObj)
                      : null;
                    const req = isScLinked
                      ? decision.freightRequired
                      : (nextType ? nextType.purchaseContractDeliveryPlaceRequired !== false : true);

                    const scDestination =
                      contract?.salesContract?.deliveryPlace ||
                      contract?.salesContract?.destinationLocationName ||
                      contract?.salesContract?.enquiryDestination ||
                      contract?.salesContract?.portOfDischarge ||
                      "";

                    setForm((f) => ({
                      ...f,
                      shipmentTypeId: nextId,
                      freightRequired: req,
                      deliveryPlace: req ? (f.deliveryPlace || scDestination) : "",
                    }));
                  }}
                  className={`${inp} appearance-none pr-8`}
                >
                  <option value="">Select Shipment Type</option>
                  {(masters?.shipmentTypes || []).map((shipmentType) => (
                    <option key={shipmentType.id} value={shipmentType.id}>
                      {getShipmentTypeShortForm(shipmentType)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}

          </div>

          <div>
            <label className={lbl}>Place of Loading <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.placeOfLoading || "—"}</div>
            ) : (
              <input
                type="text"
                value={form.placeOfLoading || ""}
                onChange={(e) => setForm((f) => ({ ...f, placeOfLoading: e.target.value }))}
                className={`${inp}`}
                placeholder="e.g. Loading Port / Location"
              />
            )}
          </div>

          <div>
            <label className={lbl}>Country <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.loadingCountry || "—"}</div>
            ) : (
              <CountrySelect
                value={form.loadingCountry || ""}
                onChange={(val) => setForm((f) => ({ ...f, loadingCountry: val?.name || "" }))}
              />
            )}
          </div>

          {isDeliveryPlaceVisible && (
            <div>
              <label className={lbl}>
                Delivery Place <span className="text-red-500">*</span>
              </label>
              {isView ? (
                <div className="text-sm font-semibold text-gray-900 py-1.5">
                  {form.deliveryPlace || "—"}
                </div>
              ) : (
                <input
                  type="text"
                  value={form.deliveryPlace || ""}
                  onChange={(e) => setForm((f) => ({ ...f, deliveryPlace: e.target.value }))}
                  className={inp}
                  placeholder="e.g. Port of Discharge / Location"
                />
              )}
            </div>
          )}

          <div>
            <label className={lbl}>Shipment (From) <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.deliveryDate || "—"}</div>
            ) : (
              <input
                type="date"
                value={form.deliveryDate || ""}
                onChange={(e) => setForm((f) => ({ ...f, deliveryDate: e.target.value }))}
                className={`${inp}`}
              />
            )}
          </div>

          <div>
            <label className={lbl}>To <span className="text-red-500">*</span></label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.deliveryToDate || "—"}</div>
            ) : (
              <input
                type="date"
                value={form.deliveryToDate || ""}
                onChange={(e) => setForm((f) => ({ ...f, deliveryToDate: e.target.value }))}
                className={`${inp}`}
              />
            )}
          </div>
        </div>

        {/* Payment Terms Sub-Section */}
        <div className="bg-blue-50/40 rounded-xl border border-blue-100 overflow-hidden">
          {/* Sub-header */}
          <div className="px-4 py-2.5 border-b border-blue-100 flex items-center gap-2">
            <div className="h-5 w-5 rounded-md bg-blue-100 flex items-center justify-center flex-shrink-0">
              <CreditCard className="h-3 w-3 text-blue-600" />
            </div>
            <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">Payment Terms</span>
          </div>

          <div className="p-4 flex flex-col gap-4">

            {/* Row 1: Payment Terms text — full width */}
            <div>
              <label className={lbl} htmlFor="pc-paymentTermsText">
                Payment Terms Condition
              </label>
              {isView ? (
                <div className="text-sm font-semibold text-gray-900 py-1.5">{form.paymentTermsText || "—"}</div>
              ) : (
                <input
                  id="pc-paymentTermsText"
                  type="text"
                  value={form.paymentTermsText || ""}
                  onChange={(e) => setForm((f) => ({ ...f, paymentTermsText: e.target.value }))}
                  placeholder="e.g. 100% Before Unloading, 100% CAD Against Documents, 20% Advance + 80% Before Dispatch"
                  className={inp}
                />
              )}
            </div>

            {/* Row 2: Advance / Balance (auto) / Due Date / Unloading Date */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">

              {/* Advance % */}
              <div>
                <label className={lbl} htmlFor="pc-advancePercent">Advance (%)</label>
                {isView ? (
                  <div className="text-sm font-semibold text-gray-900 py-1.5">{form.advancePercent ?? "\u00A0"}</div>
                ) : (
                  <input
                    id="pc-advancePercent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.advancePercent ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const val = raw === "" ? "" : Math.min(100, Math.max(0, Number(raw)));
                      const balance = val === "" ? "" : Math.max(0, 100 - Number(val));
                      setForm((f) => ({ ...f, advancePercent: val, balancePercent: balance }));
                    }}
                    placeholder="Enter Advance %"
                    className={inp}
                  />
                )}
              </div>

              {/* Balance % — read-only, auto-calculated as 100 - Advance */}
              <div>
                <label className={lbl} htmlFor="pc-balancePercent">
                  Balance (%)
                  <span className="ml-1.5 text-[9px] font-normal text-gray-400 normal-case tracking-normal">auto</span>
                </label>
                {isView ? (
                  <div className="text-sm font-semibold text-gray-900 py-1.5">{form.balancePercent ?? "\u00A0"}</div>
                ) : (
                  <input
                    id="pc-balancePercent"
                    type="number"
                    readOnly
                    tabIndex={-1}
                    value={form.balancePercent ?? ""}
                    className={`${inp} !bg-gray-100 text-gray-500 cursor-not-allowed`}
                    style={{ WebkitUserSelect: "none" }}
                  />
                )}
              </div>
              {/* Payment Due Date */}
              <div>
                <label className={lbl} htmlFor="pc-paymentDueDate">
                  Payment Due Date
                  <span className="ml-1 text-[10px] font-normal text-gray-500">(Tentative)</span>
                </label>
                {isView ? (
                  <div className="text-sm font-semibold text-gray-900 py-1.5">{formatDateOnly(form.paymentDueDate) || form.paymentDueDate || "-"}</div>
                ) : (
                  <input
                    id="pc-paymentDueDate"
                    type="date"
                    value={form.paymentDueDate || ""}
                    readOnly
                    className={`${inp} !bg-gray-100 text-gray-500 cursor-not-allowed`}
                  />
                )}
              </div>

              {/* Unloading Date */}
              <div>
                <label className={lbl} htmlFor="pc-unloadingDate">Unloading Date (Tentative)</label>
                {isView ? (
                  <div className="text-sm font-semibold text-gray-900 py-1.5">{form.unloadingDate || "—"}</div>
                ) : (
                  <div className="relative">
                    <input
                      id="pc-unloadingDate"
                      type="date"
                      value={form.unloadingDate || ""}
                      onChange={(e) => setForm((f) => ({ ...f, unloadingDate: e.target.value }))}
                      className={`${inp}`}
                    />
                  </div>
                )}
              </div>

            </div>

            {/* Payment Terms Master Dropdown (optional override for MTT) */}
            {isManual && paymentTermsMaster.length > 0 && !isView && (
              <div className="pt-3 border-t border-blue-100">
                <label className={lbl}>Payment Term (Master)</label>
                <div className="relative">
                  <select
                    value={form.paymentTermId || ""}
                    onChange={(e) => {
                      const ptId = Number(e.target.value);
                      const ptObj = paymentTermsMaster.find((p) => p.id === ptId);
                      setForm((f) => ({
                        ...f,
                        paymentTermId: ptId || null,
                        paymentTermName: ptObj?.name || "",
                        paymentTermsText: f.paymentTermsText || ptObj?.name || "",
                      }));
                    }}
                    className={`${inp} appearance-none pr-8 font-semibold text-gray-800`}
                  >
                    <option value="">Select from Master (optional)</option>
                    {paymentTermsMaster.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                </div>
                <p className="text-[10px] text-gray-400 mt-1">Selecting a master term will auto-fill the Payment Terms text above if empty.</p>
              </div>
            )}

          </div>
        </div>

        {/* Row 4: Broker / Agent & Broker Commission */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-gray-100">
          <div>
            <label className={lbl}>Broker / Agent</label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.brokerName || "—"}</div>
            ) : (
              <div className="relative">
                <select
                  value={selectedBrokerId}
                  onChange={(e) => {
                    const brId = Number(e.target.value);
                    const brObj = brokersMaster.find((b) => b.id === brId);
                    setForm((f) => ({
                      ...f,
                      brokerId: brId || null,
                      brokerName: brObj?.entityName || brObj?.name || "",
                      brokerPartnerRoleId: brId ? (brObj?.partnerRoleId || brokerRoleId) : null,
                    }));
                  }}
                  className={`${inp} appearance-none pr-8 font-medium text-gray-900`}
                >
                  <option value="">Select Broker</option>
                  {brokersMaster.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.entityName || br.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
              </div>
            )}
          </div>

          <div>
            <label className={lbl}>Broker Commission</label>
            {isView ? (
              <div className="text-sm font-semibold text-gray-900 py-1.5">{form.brokerCommission ? `${form.brokerCommission}%` : "—"}</div>
            ) : (
              <input
                type="text"
                value={form.brokerCommission || ""}
                onChange={(e) => setForm((f) => ({ ...f, brokerCommission: e.target.value }))}
                className={`${inp} font-medium text-gray-900`}
                placeholder="e.g. 1.00 %"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}