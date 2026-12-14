"use client";
import React from "react";
import { Users } from "lucide-react";
import SearchablePartnerSelect from "@/components/common/SearchablePartnerSelect";

export default function PartySection({ form, setForm, errors, masters = {}, isView }) {
  const buyers = masters.buyers || [];
  const sellers = masters.sellers || [];
  const brokers = masters.brokers || [];

  const buyerRoleId = masters.buyerRoleId || buyers[0]?.partnerRoleId;
  const sellerRoleId = masters.sellerRoleId || sellers[0]?.partnerRoleId;
  const brokerRoleId = masters.brokerRoleId || brokers[0]?.partnerRoleId;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-xs">
      <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2.5 rounded-t-2xl">
        <div className="h-7 w-7 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
          <Users className="h-3.5 w-3.5 text-purple-600" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-gray-900">Parties</h2>
          <p className="text-[10px] text-gray-400">Buyer, seller, and broker information</p>
        </div>
      </div>

      <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Buyer */}
        <SearchablePartnerSelect
          label="Buyer"
          required
          value={form.buyerId}
          onChange={(val) => setForm((f) => ({ ...f, buyerId: val ? Number(val) : "" }))}
          roleNames={["IMPORTER", "EXPORTER"]}
          initialPartners={form.buyer ? [form.buyer, ...buyers] : buyers}
          disabled={isView}
          error={errors.buyerId}
          placeholder="Select Buyer"
          searchPlaceholder="Search partner by name..."
        />

        {/* Seller */}
        <SearchablePartnerSelect
          label="Seller"
          required
          value={form.sellerId}
          onChange={(val, selectedPartner) => {
            const nextSellerId = val ? Number(val) : "";
            const nextLinkedCompanyId =
              selectedPartner?.linkedCompanyId !== undefined
                ? selectedPartner.linkedCompanyId
                : null;
            const nextSellerName =
              selectedPartner?.entityName || selectedPartner?.name || "";
            setForm((f) => {
              const sellerChanged =
                Number(f.sellerId || 0) !== Number(nextSellerId || 0);
              return {
                ...f,
                sellerId: nextSellerId,
                sellerName: nextSellerId
                  ? nextSellerName || (sellerChanged ? "" : f.sellerName || "")
                  : "",
                sellerCompanyId: sellerChanged
                  ? nextLinkedCompanyId
                  : (nextLinkedCompanyId ?? f.sellerCompanyId ?? null),
                ...(sellerChanged
                  ? {
                      domesticBankId: null,
                      bankDetails: null,
                    }
                  : {}),
              };
            });
          }}
          requireRoleId={false}
          disabled={isView}
          error={errors.sellerId}
          placeholder="Select Seller"
          searchPlaceholder="Search partner by name..."
          allowedPrefixes={['agricom', 'ace trade link', 'ragini commodities']}
        />

        {/* Broker */}
        <div className="space-y-2">
          <SearchablePartnerSelect
            label="Broker"
            optionalText="Optional"
            value={form.brokerId}
            onChange={(val) =>
              setForm((f) => ({
                ...f,
                brokerId: val ? Number(val) : null,
                brokerSignatureRequired: val
                  ? Boolean(f.brokerSignatureRequired)
                  : false,
              }))
            }
            initialPartners={masters.partners || []}
            disabled={isView}
            placeholder="Select Broker (Optional)"
            searchPlaceholder="Search partner by name..."
          />
          {!isView && form.brokerId && (
            <label className="flex items-center gap-2 text-[11px] font-medium text-gray-600">
              <input
                type="checkbox"
                checked={Boolean(form.brokerSignatureRequired)}
                onChange={(event) =>
                  setForm((f) => ({
                    ...f,
                    brokerSignatureRequired: event.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 rounded accent-[#007aff]"
              />
              Include broker signature section in contract
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
