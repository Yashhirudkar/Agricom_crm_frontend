"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Building2 } from "lucide-react";
import banksApi from "@/api/banksApi";
import { createBankDetailsSnapshot } from "@/modules/export-invoices/utils/bankDetailsFormatter";

const getNostroAccounts = (bank) =>
  (bank?.linkedNostroAccounts || bank?.nostroAccounts || []).filter(
    (account) => account.status === "Active",
  );

function BankValue({ label, value, mono = false }) {
  return (
    <div>
      <span className="block text-[10px] font-semibold uppercase text-gray-500">
        {label}
      </span>
      <span className={`font-medium text-gray-900 ${mono ? "font-mono" : ""}`}>
        {value || "—"}
      </span>
    </div>
  );
}

export default function InternationalBankDetailsSection({
  value,
  onChange,
  beneficiaryName,
  currencyCode,
  showNostroDetails = true,
  compact = false,
  readOnly = false,
}) {
  const [domesticBanks, setDomesticBanks] = useState([]);
  const [selectedDomesticBankId, setSelectedDomesticBankId] = useState(
    value?.selectedDomesticBankId || value?.domesticBank?.id || "",
  );
  const [loadingBanks, setLoadingBanks] = useState(!readOnly);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedDomesticBankId(
      value?.selectedDomesticBankId || value?.domesticBank?.id || "",
    );
  }, [
    value?.selectedDomesticBankId,
    value?.domesticBank?.id,
  ]);

  useEffect(() => {
    if (readOnly) return undefined;
    let active = true;

    banksApi
      .getDomesticBanks({ status: "Active" })
      .then((response) => {
        if (!active) return;
        const rows = response.data?.rows || response.data || [];
        setDomesticBanks(rows);
      })
      .catch((error) => {
        console.error("Failed to load domestic banks", error);
        if (active) setLoadError("Domestic banks could not be loaded.");
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });

    return () => {
      active = false;
    };
  }, [readOnly]);

  const currentDomesticBank = useMemo(
    () =>
      domesticBanks.find(
        (bank) => Number(bank.id) === Number(selectedDomesticBankId),
      ) || null,
    [domesticBanks, selectedDomesticBankId],
  );

  const selectedCurrency = String(
    currencyCode || value?.selectedCurrency || value?.currency ||
      currentDomesticBank?.currency || "",
  ).toUpperCase();

  const resolvedNostro =
    getNostroAccounts(currentDomesticBank).find(
      (account) =>
        String(account.currency || "").toUpperCase() ===
        String(selectedCurrency || "").toUpperCase(),
    ) || null;

  const updateSnapshot = (bank, currency) => {
    if (!bank || !currency) {
      onChange?.(null);
      return;
    }

    const nostro = getNostroAccounts(bank).find(
      (account) =>
        String(account.currency || "").toUpperCase() ===
        String(currency).toUpperCase(),
    );
    onChange?.(
      createBankDetailsSnapshot({
        domesticBank: bank,
        nostroBank: nostro || null,
        currency,
        beneficiaryName,
      }),
    );
  };

  const handleDomesticBankChange = (rawId) => {
    const bank = domesticBanks.find(
      (item) => Number(item.id) === Number(rawId),
    );
    if (!bank) {
      setSelectedDomesticBankId("");
      onChange?.(null);
      return;
    }

    setSelectedDomesticBankId(bank.id);
    updateSnapshot(bank, selectedCurrency || bank.currency || "INR");
  };

  const handleFormattedTextChange = (text) => {
    onChange?.({
      ...value,
      formattedText: text,
      bankDetailsText: text,
      additionalDetails: text,
    });
  };

  const handleResetFormattedText = () => {
    if (!currentDomesticBank || !selectedCurrency) return;
    onChange?.(
      createBankDetailsSnapshot({
        domesticBank: currentDomesticBank,
        nostroBank: resolvedNostro,
        currency: selectedCurrency,
        beneficiaryName,
      }),
    );
  };

  useEffect(() => {
    if (
      readOnly ||
      loadingBanks ||
      !currentDomesticBank ||
      !selectedCurrency ||
      value?.selectedCurrency === selectedCurrency
    ) {
      return;
    }

    updateSnapshot(currentDomesticBank, selectedCurrency);
    // Snapshot refreshes only when the Commercial Details currency changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentDomesticBank,
    loadingBanks,
    readOnly,
    selectedCurrency,
    value?.selectedCurrency,
  ]);

  const domesticBank =
    value?.domesticBank ||
    (currentDomesticBank
      ? {
          bankName: currentDomesticBank.bankName,
          accountName: value?.accountName || value?.beneficiaryName,
          accountNumber: currentDomesticBank.accountNumber,
          swiftCode: currentDomesticBank.swiftCode,
          bankAddress: currentDomesticBank.bankAddress,
        }
      : null);
  const nostroBank = value?.nostroBank || resolvedNostro;
  const currency = selectedCurrency || value?.selectedCurrency || value?.currency;
  const hasBankDetails = Boolean(
    domesticBank || value?.bankName || value?.domesticBankName,
  );

  if (readOnly && compact) {
    const bankDetailsLine = [
      domesticBank?.bankName || value?.bankName || value?.domesticBankName,
      domesticBank?.accountNumber ||
        value?.accountNumber ||
        value?.domesticAccountNumber,
      domesticBank?.swiftCode || value?.swiftCode || value?.domesticSwiftCode,
      domesticBank?.bankAddress ||
        value?.branch ||
        value?.bankAddress ||
        value?.domesticBankAddress,
    ]
      .filter(Boolean)
      .map((part) => String(part).replace(/\s+/g, " ").trim())
      .join(", ");

    return (
      <div className="flex mb-4 print-avoid-break">
        <div className="w-[18%] font-bold uppercase pr-4 flex-shrink-0">
          Bank Details
        </div>
        <div className="w-[82%] uppercase leading-snug">
          {bankDetailsLine || "—"}
        </div>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
      <div className="flex items-center gap-2.5 border-b border-gray-100 px-5 py-3.5">
        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-blue-50">
          <Building2 className="h-3.5 w-3.5 text-blue-600" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Bank Details (International Banking)
          </h2>
          <p className="text-[10px] text-gray-400">
            {showNostroDetails
              ? "Uses Commercial Details currency to automatically resolve the Nostro bank"
              : "Domestic bank details for this Sales Contract"}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-5">
        {!readOnly && (
          <>
            <div className="rounded-xl border border-gray-200/60 bg-gray-50/50 p-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">
                  Domestic Bank
                </label>
                <select
                  value={selectedDomesticBankId || ""}
                  onChange={(event) =>
                    handleDomesticBankChange(event.target.value)
                  }
                  disabled={loadingBanks || domesticBanks.length === 0}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-900 focus:ring-1 focus:ring-blue-500 disabled:bg-gray-100"
                >
                  <option value="">
                    {loadingBanks
                      ? "Loading domestic banks..."
                      : "Select Domestic Bank..."}
                  </option>
                  {domesticBanks.map((bank) => (
                    <option key={bank.id} value={bank.id}>
                      {bank.bankName} ({bank.currency || "INR"})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {loadError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {loadError}
              </div>
            )}
          </>
        )}

        {hasBankDetails ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200/70 bg-gray-50/70 p-3 sm:grid-cols-2 lg:grid-cols-3">
              <BankValue label="Domestic Bank" value={domesticBank?.bankName || value?.bankName || value?.domesticBankName} />
              <BankValue label="Beneficiary Name" value={domesticBank?.accountName || value?.accountName || value?.beneficiaryName} />
              <BankValue label="Account Number" value={domesticBank?.accountNumber || value?.accountNumber || value?.domesticAccountNumber} mono />
              <BankValue label="SWIFT / BIC" value={domesticBank?.swiftCode || value?.swiftCode || value?.domesticSwiftCode} mono />
              <BankValue label="Address / Branch" value={domesticBank?.bankAddress || value?.branch || value?.bankAddress || value?.domesticBankAddress} />
            </div>

            {showNostroDetails && (
              <>
                {nostroBank ? (
                  <div className="rounded-xl border border-blue-200/60 bg-blue-50/50 p-3 text-xs">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-900">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                      Auto-Linked Nostro Bank ({currency || nostroBank.currency})
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      <BankValue label="Bank" value={nostroBank.bankName || value?.nostroBankName} />
                      <BankValue label="Account Name" value={nostroBank.accountName || value?.nostroAccountName} />
                      <BankValue label="Account No. / IBAN" value={nostroBank.accountNumber || value?.nostroAccountNumber} mono />
                      <BankValue label="SWIFT Code" value={nostroBank.swiftCode || value?.nostroSwiftCode} mono />
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    No active Nostro bank is mapped for this currency.
                  </p>
                )}
              </>
            )}

            {!readOnly && showNostroDetails && (
              <div className="space-y-1 pt-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-gray-700">
                    Bank Details Text (printed on the Export Invoice)
                  </label>
                  <button
                    type="button"
                    onClick={handleResetFormattedText}
                    disabled={!currentDomesticBank}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Reset to Standard Format
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={
                    value?.formattedText ||
                    value?.bankDetailsText ||
                    value?.additionalDetails ||
                    ""
                  }
                  onChange={(event) =>
                    handleFormattedTextChange(event.target.value)
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-xs font-medium text-gray-900"
                  placeholder="Bank details will appear here after selecting a bank and currency."
                  disabled={!value}
                />
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-500">
            {readOnly
              ? "No bank details have been saved for this contract."
              : "Select a domestic bank. Nostro routing follows the Commercial Details currency."}
          </p>
        )}
      </div>
    </section>
  );
}
