"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useForm, useFieldArray, Controller, useWatch } from "react-hook-form";
import Select from "react-select";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Plus,
  Trash2,
  Edit2,
  Globe,
  Building2,
  Mail,
  Phone,
  MapPin,
  CreditCard,
  Users2,
  Package,
  CheckCircle,
  FileText,
  User,
  Lock,
  ShieldCheck,
} from "lucide-react";
import Drawer from "@/components/common/Drawer";
import HasPermission from "@/components/rbac/HasPermission";
import useSystemOptions from "@/hooks/useSystemOptions";
import axiosClient from "@/lib/axios";
import { toast } from "@/lib/toast";
import DynamicFieldRenderer from "@/components/common/DynamicFieldRenderer";
import { City } from "country-state-city";
import CountrySelect from "@/components/common/CountrySelect";
import PartnerDnbTab from "./PartnerDnbTab";
import { buildDnbReferenceNotes } from "./dnb-import/dnbImportApi";
import { getAlpha2Code } from "@/lib/countryUtils";
import ConfirmModal from "@/components/modals/ConfirmModal";

// Custom virtualized MenuList for react-select to handle large options (e.g. cities) smoothly
const VirtualMenuList = (props) => {
  const { children, maxHeight } = props;
  const parentRef = React.useRef(null);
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
      style={{
        maxHeight: maxHeight || 300,
        overflow: "auto",
      }}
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
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: `${virtualRow.size}px`,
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

function PartnerDrawer({
  isOpen,
  onClose,
  onSubmit,
  editData,
  isSaving,
  error,
  isEditMode: initialEditMode,
  initialTab = "contacts",
  countries = [],
  partnerRoles = [],
  products = [],
  onSelectExistingPartner,
  onDnbSaved,
}) {
  const [isEditMode, setIsEditMode] = useState(initialEditMode);
  const [activeTab, setActiveTab] = useState("general");
  const { options } = useSystemOptions();

  const [dynamicSchema, setDynamicSchema] = useState(null);
  const [dynamicConfigId, setDynamicConfigId] = useState(null);
  const [dynamicConfigName, setDynamicConfigName] = useState("");
  const [dynamicValues, setDynamicValues] = useState({});
  const [loadingDynamic, setLoadingDynamic] = useState(false);
  const [isSavingAdditional, setIsSavingAdditional] = useState(false);
  const [previousRoleId, setPreviousRoleId] = useState("");
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [showRoleChangeModal, setShowRoleChangeModal] = useState(false);
  const [pendingRoleId, setPendingRoleId] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues: {
      entityName: "",
      partnerRoleId: "",
      country: "",
      yearOfEstablishment: "",
      address: "",
      loadingAddress: "",
      city: "",
      website: "",
      contactEmail: "",
      taxId: "",
      panNo: "",
      innNo: "",
      financialStatus: "",
      annualTurnover: "",
      isActive: true,
      productIds: [],
      productNotes: "",
      contacts: [],
    },
  });

  // Watch country to drive city dropdown
  const watchedCountry = useWatch({ control, name: "country" });
  const watchedRoleId = useWatch({ control, name: "partnerRoleId" });

  // Determine if selected role is SELLER or SUPPLIER
  const isSellerOrSupplier = useMemo(() => {
    if (!watchedRoleId || !partnerRoles.length) return false;
    const role = partnerRoles.find((r) => r.id === parseInt(watchedRoleId, 10));
    if (!role || !role.name) return false;
    const roleName = role.name.toUpperCase();
    return roleName.includes("SELLER") || roleName.includes("SUPPLIER");
  }, [watchedRoleId, partnerRoles]);

  const watchedCountryIso2 = useMemo(() => {
    if (!watchedCountry) return "";
    return getAlpha2Code(watchedCountry) || "";
  }, [watchedCountry]);

  const [citySearchInput, setCitySearchInput] = useState("");
  const [dnbDraft, setDnbDraft] = useState(null);
  const [productInfoText, setProductInfoText] = useState("");
  const [savingProductInfo, setSavingProductInfo] = useState(false);
  const pendingDnbImportRef = React.useRef(null);

  const applyDnbImportToPartnerForm = React.useCallback(
    (partnerFields) => {
      if (!partnerFields) return;
      const setIfPresent = (field, val) => {
        if (val !== null && val !== undefined && String(val).trim() !== "") {
          setValue(field, String(val), { shouldDirty: true, shouldValidate: true });
        }
      };

      setIfPresent("entityName", partnerFields.entityName);
      setIfPresent("country", partnerFields.country);
      setIfPresent("city", partnerFields.city);
      setIfPresent("address", partnerFields.address);
      setIfPresent("website", partnerFields.website);
      setIfPresent("contactEmail", partnerFields.contactEmail);
      setIfPresent("taxId", partnerFields.taxId);
      setIfPresent("yearOfEstablishment", partnerFields.yearOfEstablishment);
      setIfPresent("annualTurnover", partnerFields.annualTurnover);

      if (partnerFields.report) {
        const nextNotes = buildDnbReferenceNotes(
          partnerFields.report,
          getValues("productNotes")
        );
        if (nextNotes) {
          setValue("productNotes", nextNotes, { shouldDirty: true });
        }
      }

      const existingContacts = getValues("contacts") || [];
      const nonEmptyContacts = existingContacts.filter(
        (c) => c && (c.name?.trim() || c.email?.trim() || c.phone?.trim())
      );

      const directors = Array.isArray(partnerFields.directors)
        ? partnerFields.directors
        : [];
      const extractedPhone = partnerFields.phone || "";
      const extractedEmail = partnerFields.contactEmail || "";

      const candidates =
        directors.length > 0
          ? directors.map((d, idx) => ({
              name: d.name,
              designation: d.role || "Director / Key Principal",
              phone: idx === 0 ? extractedPhone : "",
              email: idx === 0 ? extractedEmail : "",
              communicationType: idx === 0 && extractedPhone ? "Phone" : "",
              isPrimary: idx === 0 && nonEmptyContacts.length === 0,
            }))
          : extractedPhone || extractedEmail
            ? [
                {
                  name: partnerFields.entityName || "Primary Contact",
                  designation: "Primary Contact",
                  phone: extractedPhone,
                  email: extractedEmail,
                  communicationType: extractedPhone ? "Phone" : "",
                  isPrimary: nonEmptyContacts.length === 0,
                },
              ]
            : [];

      if (candidates.length > 0) {
        const merged = [...nonEmptyContacts];
        for (const cand of candidates) {
          const dup = merged.some(
            (ex) =>
              (cand.name && ex.name?.toLowerCase() === cand.name.toLowerCase()) ||
              (cand.email && ex.email?.toLowerCase() === cand.email.toLowerCase())
          );
          if (!dup) merged.push(cand);
        }
        setValue("contacts", merged, { shouldDirty: true });
      }
    },
    [setValue, getValues]
  );

  const handleDuplicateSwitchToExisting = React.useCallback(
    async (existingPartnerId, partnerFields) => {
      if (!existingPartnerId || typeof onSelectExistingPartner !== "function") {
        return;
      }
      pendingDnbImportRef.current = partnerFields || null;
      await onSelectExistingPartner(existingPartnerId);
    },
    [onSelectExistingPartner]
  );

  const handleSaveProductInfo = async () => {
    if (!editData?.id) return;
    setSavingProductInfo(true);
    try {
      await axiosClient.put(`/masters/partners/${editData.id}`, {
        productNotes: productInfoText,
      });
      toast.success("Product information saved successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save product information.");
    } finally {
      setSavingProductInfo(false);
    }
  };

  // Reset city search input when country changes
  useEffect(() => {
    setCitySearchInput("");
  }, [watchedCountryIso2]);

  // Derive available cities from selected country (top 10 max)
  const availableCities = useMemo(() => {
    if (!watchedCountryIso2) return [];
    const cities = City.getCitiesOfCountry(watchedCountryIso2) || [];
    if (!cities.length) return [];

    let filtered = cities;
    if (citySearchInput && citySearchInput.trim()) {
      const q = citySearchInput.trim().toLowerCase();
      filtered = cities.filter((c) => c.name.toLowerCase().includes(q));
    }

    return filtered.slice(0, 10).map((city) => ({
      value: city.name,
      label: city.name,
    }));
  }, [watchedCountryIso2, citySearchInput]);

  const { fields, append, remove } = useFieldArray({
    control,
    name: "contacts",
  });

  // Sync edit mode state when drawer opens or mode changes from parent
  useEffect(() => {
    setIsEditMode(initialEditMode);
    if (isOpen) {
      const targetTab = initialTab || (initialEditMode ? "general" : "overview");
      setActiveTab(targetTab);

      // Auto-open contact form card if opened on contacts tab and no contacts exist
      if (targetTab === "contacts") {
        setTimeout(() => {
          const currentContacts = control._formValues?.contacts || [];
          if (!currentContacts || currentContacts.length === 0) {
            append({
              name: "",
              designation: "",
              phone: "",
              email: "",
              communicationType: "Phone",
              isPrimary: true,
            });
          }
        }, 50);
      }
    }
  }, [isOpen, initialEditMode, initialTab, append, control]);

  // Load dynamic schema and values for existing partner
  useEffect(() => {
    if (isOpen) {
      if (editData) {
        setPreviousRoleId(editData.partnerRoleId || "");
        const loadAdditionalInfo = async () => {
          setLoadingDynamic(true);
          try {
            const res = await axiosClient.get(`/masters/partners/${editData.id}/additional-info`);
            if (res.data && res.data.hasConfig) {
              setDynamicSchema(res.data.schemaJson);
              setDynamicConfigId(res.data.configId);
              setDynamicConfigName(res.data.configName || "");
              setDynamicValues(res.data.values || {});
            } else {
              setDynamicSchema(null);
              setDynamicConfigId(null);
              setDynamicConfigName("");
              setDynamicValues({});
            }
          } catch (err) {
            console.error("Failed to load additional info", err);
          } finally {
            setLoadingDynamic(false);
          }
        };
        loadAdditionalInfo();
      } else {
        setPreviousRoleId("");
        setDynamicSchema(null);
        setDynamicConfigId(null);
        setDynamicConfigName("");
        setDynamicValues({});
      }
    }
  }, [isOpen, editData]);

  const handleRoleChange = async (e) => {
    const newRoleId = e.target.value;
    const hasValues = Object.values(dynamicValues).some(
      (v) => v !== "" && v !== null && !(Array.isArray(v) && v.length === 0)
    );

    if (dynamicSchema && hasValues) {
      setPendingRoleId(newRoleId);
      setShowRoleChangeModal(true);
      return;
    }

    await executeRoleChange(newRoleId);
  };

  const executeRoleChange = async (newRoleId) => {
    setPreviousRoleId(newRoleId);
    setDynamicSchema(null);
    setDynamicConfigId(null);
    setDynamicConfigName("");
    setDynamicValues({});
    setValue("partnerRoleId", newRoleId);

    if (newRoleId) {
      setLoadingDynamic(true);
      try {
        const res = await axiosClient.get(`/masters/partner-roles/${newRoleId}/dynamic-config`);
        if (res.data && res.data.hasConfig && res.data.config) {
          setDynamicSchema(res.data.config.schemaJson);
          setDynamicConfigId(res.data.config.id);
          setDynamicConfigName(res.data.config.configName || "");
        }
      } catch (err) {
        console.error("Failed to load role dynamic config", err);
      } finally {
        setLoadingDynamic(false);
      }
    }
  };

  const confirmRoleChange = async () => {
    setShowRoleChangeModal(false);
    if (pendingRoleId) {
      await executeRoleChange(pendingRoleId);
    }
    setPendingRoleId(null);
  };

  const cancelRoleChange = () => {
    setShowRoleChangeModal(false);
    setValue("partnerRoleId", previousRoleId);
    setPendingRoleId(null);
  };

  useEffect(() => {
    if (isOpen) {
      if (editData) {
        reset({
          entityName: editData.entityName || "",
          partnerRoleId: editData.partnerRoleId || "",
          country: editData.country || "",
          yearOfEstablishment: editData.yearOfEstablishment || "",
          address: editData.address || "",
          loadingAddress: editData.loadingAddress || "",
          city: editData.city || "",
          website: editData.website || "",
          contactEmail: editData.contactEmail || "",
          taxId: editData.taxId || "",
          panNo: editData.panNo || "",
          innNo: editData.innNo || "",
          financialStatus: editData.financialStatus || "",
          annualTurnover: editData.annualTurnover !== null && editData.annualTurnover !== undefined ? editData.annualTurnover : "",
          isActive: editData.isActive,
          productNotes: editData.productNotes || "",
          productIds: editData.products ? editData.products.map((p) => p.id) : [],
          contacts: editData.contacts
            ? editData.contacts.map((c) => ({
              name: c.name,
              designation: c.designation || "",
              phone: c.phone || "",
              email: c.email || "",
              communicationType: c.communicationType || "",
              isPrimary: c.isPrimary || false,
            }))
            : [],
        });
        setProductInfoText(editData.productNotes || "");
        if (pendingDnbImportRef.current) {
          const pending = pendingDnbImportRef.current;
          pendingDnbImportRef.current = null;
          setTimeout(() => {
            applyDnbImportToPartnerForm(pending);
            toast.success("Loaded existing partner and mapped D&B report fields for review.");
          }, 0);
        }
      } else {
        reset({
          entityName: "",
          partnerRoleId: "",
          country: "",
          yearOfEstablishment: "",
          address: "",
          loadingAddress: "",
          city: "",
          website: "",
          contactEmail: "",
          taxId: "",
          panNo: "",
          innNo: "",
          financialStatus: "",
          annualTurnover: "",
          isActive: true,
          productNotes: "",
          productIds: [],
          contacts: [],
        });
        setProductInfoText("");
      }
    }
    setDnbDraft(null);
  }, [isOpen, editData, reset, applyDnbImportToPartnerForm]);

  const onFormSubmit = (data) => {
    const payload = { ...data };

    // Convert empty string fields to null so backend updates the DB column to NULL
    const optionalStringFields = [
      "address",
      "loadingAddress",
      "city",
      "website",
      "contactEmail",
      "taxId",
      "panNo",
      "innNo",
      "financialStatus",
      "productNotes",
    ];
    optionalStringFields.forEach((k) => {
      if (payload[k] === "" || payload[k] === undefined) {
        payload[k] = null;
      } else if (typeof payload[k] === "string") {
        const trimmed = payload[k].trim();
        payload[k] = trimmed === "" ? null : trimmed;
      }
    });

    if (payload.contacts) {
      payload.contacts = payload.contacts
        .filter((c) => c.name && c.name.trim().length > 0)
        .map((c) => {
          const contact = { ...c, name: c.name.trim() };
          ["designation", "phone", "email", "communicationType"].forEach((k) => {
            if (contact[k] === "" || contact[k] === null || contact[k] === undefined) {
              contact[k] = null;
            } else if (typeof contact[k] === "string") {
              const trimmed = contact[k].trim();
              contact[k] = trimmed === "" ? null : trimmed;
            }
          });
          return contact;
        });
    }

    if (payload.yearOfEstablishment) {
      payload.yearOfEstablishment = parseInt(payload.yearOfEstablishment, 10);
    } else {
      payload.yearOfEstablishment = null;
    }

    payload.partnerRoleId = parseInt(payload.partnerRoleId, 10);

    if (payload.annualTurnover !== undefined && payload.annualTurnover !== "" && payload.annualTurnover !== null) {
      payload.annualTurnover = Number(payload.annualTurnover);
    } else {
      payload.annualTurnover = null;
    }

    if (dnbDraft) {
      if (dnbDraft.yearOfEstablishment && !payload.yearOfEstablishment) {
        payload.yearOfEstablishment = parseInt(dnbDraft.yearOfEstablishment, 10);
      }
      if (
        dnbDraft.annualTurnover !== undefined &&
        dnbDraft.annualTurnover !== "" &&
        dnbDraft.annualTurnover !== null &&
        payload.annualTurnover === null
      ) {
        payload.annualTurnover = Number(dnbDraft.annualTurnover);
      }
      if (dnbDraft.selectedFile) {
        payload.dnbDraft = dnbDraft;
      }
    }

    onSubmit(payload);
  };

  const onFormInvalid = (errors) => {
    if (errors.entityName || errors.partnerRoleId || errors.country) {
      setActiveTab("general");
    } else if (
      errors.contactEmail ||
      errors.taxId ||
      errors.panNo ||
      errors.innNo ||
      errors.financialStatus
    ) {
      setActiveTab("financial");
    } else if (errors.productIds) {
      setActiveTab("products");
    } else if (errors.contacts) {
      setActiveTab("contacts");
    }
  };

  const handleCloseAttempt = () => {
    onClose();
  };

  const handleDiscardConfirm = () => {
    setShowDiscardModal(false);
    onClose();
  };

  // Convert products array to react-select options format
  const productOptions = products.map((p) => ({ value: p.id, label: p.name }));

  const primaryContact = editData?.contacts?.find((c) => c.isPrimary);

  const hasDynamicFields =
    dynamicSchema && Array.isArray(dynamicSchema.fields) && dynamicSchema.fields.length > 0;

  // Tabs define depending on edit mode or view mode
  const tabs = isEditMode
    ? [
      { id: "general", label: "General Information" },
      { id: "dnb", label: editData?.id ? "D&B Section" : "🔒 D&B" },
      { id: "financial", label: "Financial Details" },
      { id: "contacts", label: "Contacts" },
      { id: "products", label: "Products" },
      ...(editData && hasDynamicFields ? [{ id: "additional", label: "Additional Information" }] : []),
    ]
    : [
      { id: "overview", label: "Overview" },
      { id: "general", label: "General Information" },
      { id: "dnb", label: "D&B Section" },
      { id: "financial", label: "Financial Details" },
      { id: "contacts", label: "Contacts" },
      { id: "products", label: "Products" },
      ...(editData && hasDynamicFields ? [{ id: "additional", label: "Additional Information" }] : []),
    ];

  const currentCountry = countries.find(
    (c) => c.id === parseInt(editData?.countryId || editData?.country?.id, 10)
  );
  const currentRole = partnerRoles.find(
    (r) => r.id === parseInt(editData?.partnerRoleId || editData?.partnerRole?.id, 10)
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={handleCloseAttempt}
      title={editData ? (isEditMode ? `Edit: ${editData.entityName}` : editData.entityName) : "New Partner"}
      widthClass="w-full md:w-[750px] lg:w-[850px]"
    >
      <div className="flex flex-col h-full bg-slate-50/50">
        {/* CRM Info Summary Bar in View Mode */}
        {!isEditMode && editData && (
          <div className="bg-white border-b border-gray-100 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 font-bold text-sm">
                {editData.entityName?.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-400">
                    {currentRole?.name || "Business Partner"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${editData.isActive
                      ? "bg-green-50 text-green-700 border border-green-200"
                      : "bg-gray-100 text-gray-600 border border-gray-200"
                      }`}
                  >
                    {editData.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="text-sm font-bold text-gray-800 flex items-center gap-1.5 mt-0.5">
                  {editData.country || "-"}
                  {editData.city && <span className="text-gray-400 font-normal">({editData.city})</span>}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <HasPermission permission="partner:update">
                <button
                  onClick={() => {
                    setIsEditMode(true);
                    setActiveTab("general");
                  }}
                  className="px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Edit2 className="h-3.5 w-3.5 text-gray-500" /> Edit Partner
                </button>
              </HasPermission>
            </div>
          </div>
        )}

        {/* Tabs Bar */}
        <div className="bg-white border-b border-gray-200 px-6 shrink-0 flex items-center justify-between overflow-x-auto">
          <div className="flex gap-6">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3.5 text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors border-b-2 -mb-[1px] ${activeTab === tab.id
                  ? "border-[#007aff] text-[#007aff]"
                  : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Main Area */}
        <form
          onSubmit={handleSubmit(onFormSubmit, onFormInvalid)}
          className="flex-1 overflow-y-auto p-6 flex flex-col"
        >
          {/* VIEW MODE CONTAINER */}
          {!isEditMode && editData && (
            <div className="flex-1 space-y-6">
              {/* Overview Tab */}
              {activeTab === "overview" && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Highlights Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Role & Classification
                      </span>
                      <span className="text-sm font-bold text-gray-800 mt-2 flex items-center gap-1.5">
                        <Building2 className="h-4 w-4 text-[#007aff]" />
                        {currentRole?.name || "-"}
                      </span>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Financial Status
                      </span>
                      <span className="text-sm font-bold text-gray-800 mt-2 flex items-center gap-1.5">
                        <CreditCard className="h-4 w-4 text-emerald-500" />
                        {editData.financialStatus || "N/A"}
                      </span>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Associations Summary
                      </span>
                      <div className="flex items-center gap-3 mt-2 text-xs font-semibold text-gray-600">
                        <button
                          type="button"
                          onClick={() => setActiveTab("contacts")}
                          className="flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-[#007aff] px-2 py-0.5 rounded cursor-pointer transition-colors"
                          title="Switch to Contacts tab"
                        >
                          <Users2 className="h-3.5 w-3.5" />
                          {editData.contacts?.length || 0} Contacts
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("products")}
                          className="flex items-center gap-1 bg-purple-50 hover:bg-purple-100 text-purple-700 px-2 py-0.5 rounded cursor-pointer transition-colors"
                          title="Switch to Products tab"
                        >
                          <Package className="h-3.5 w-3.5" />
                          {editData.products?.length || 0} Products
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Primary Contact Card */}
                  <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs">
                    <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-b border-gray-100 pb-3 mb-4 flex items-center gap-2">
                      <User className="h-4 w-4 text-[#007aff]" />
                      Primary Contact Representative
                    </h3>
                    {primaryContact ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            Name
                          </div>
                          <div className="text-xs font-bold text-gray-800 mt-0.5">
                            {primaryContact.name}
                          </div>
                        </div>
                        {primaryContact.designation && (
                          <div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              Designation
                            </div>
                            <div className="text-xs text-gray-700 mt-0.5">
                              {primaryContact.designation}
                            </div>
                          </div>
                        )}
                        {primaryContact.email && (
                          <div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              Email
                            </div>
                            <a
                              href={`mailto:${primaryContact.email}`}
                              className="text-xs text-[#007aff] hover:underline font-medium flex items-center gap-1 mt-0.5"
                            >
                              <Mail className="h-3.5 w-3.5" /> {primaryContact.email}
                            </a>
                          </div>
                        )}
                        {primaryContact.phone && (
                          <div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              Phone
                            </div>
                            <div className="text-xs text-gray-700 font-medium flex items-center gap-1 mt-0.5">
                              <Phone className="h-3.5 w-3.5 text-gray-400" /> {primaryContact.phone}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-xs text-gray-400 font-semibold border border-dashed border-gray-100 rounded-xl">
                        No primary contact specified for this partner.
                      </div>
                    )}
                  </div>

                  {/* Company Level Info */}
                  <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-gray-400" /> Address Details
                      </h4>
                      <p className="text-xs text-gray-700 leading-relaxed">
                        {editData.address || "No address specified."}
                      </p>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5 text-gray-400" /> Web & Digital
                      </h4>
                      {editData.website ? (
                        <a
                          href={editData.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-[#007aff] hover:underline font-bold"
                        >
                          {editData.website}
                        </a>
                      ) : (
                        <p className="text-xs text-gray-400 font-semibold">No website listed.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* General Information Tab */}
              {activeTab === "general" && (
                <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-6 shadow-xs animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Entity Name
                      </div>
                      <div className="text-sm font-bold text-gray-800 mt-1 uppercase">
                        {editData.entityName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Partner Role
                      </div>
                      <div className="text-sm font-bold text-gray-850 mt-1">
                        {currentRole?.name || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Country
                      </div>
                      <div className="text-xs font-bold text-gray-800 mt-1">
                        {editData.country || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Year of Establishment
                      </div>
                      <div className="text-xs font-bold text-gray-800 mt-1">
                        {editData.yearOfEstablishment || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        City
                      </div>
                      <div className="text-xs font-bold text-gray-800 mt-1">
                        {editData.city || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Full Address
                      </div>
                      <div className="text-xs text-gray-700 mt-1 font-medium leading-relaxed">
                        {editData.address || "-"}
                      </div>
                    </div>

                    {editData.loadingAddress && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Loading Address
                        </div>
                        <div className="text-xs text-gray-700 mt-1 font-medium leading-relaxed">
                          {editData.loadingAddress}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Website
                      </div>
                      <div className="text-xs text-gray-800 mt-1 font-medium">
                        {editData.website ? (
                          <a
                            href={editData.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#007aff] hover:underline"
                          >
                            {editData.website}
                          </a>
                        ) : (
                          "-"
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* D&B Information Tab (View Mode) */}
              {activeTab === "dnb" && (
                <PartnerDnbTab
                  partnerId={editData?.id}
                  isEditMode={isEditMode}
                  dnbDraft={dnbDraft}
                  onDnbDraftChange={setDnbDraft}
                  onApplyPartnerImport={applyDnbImportToPartnerForm}
                  onSwitchToExistingPartner={handleDuplicateSwitchToExisting}
                  onDnbSaved={onDnbSaved}
                />
              )}

              {/* Financial & Tax Details Tab */}
              {activeTab === "financial" && (
                <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-6 shadow-xs animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Primary Contact Email (Company Level)
                      </div>
                      <div className="text-xs font-bold text-gray-800 mt-1">
                        {editData.contactEmail ? (
                          <a href={`mailto:${editData.contactEmail}`} className="text-[#007aff]">
                            {editData.contactEmail}
                          </a>
                        ) : (
                          "-"
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Tax ID / VAT
                      </div>
                      <div className="text-xs font-mono font-bold text-gray-805 mt-1">
                        {editData.taxId || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        PAN No (India)
                      </div>
                      <div className="text-xs font-mono font-bold text-gray-805 mt-1 uppercase">
                        {editData.panNo || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        INN No (Russia/CIS)
                      </div>
                      <div className="text-xs font-mono font-bold text-gray-850 mt-1">
                        {editData.innNo || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Financial Status
                      </div>
                      <div className="text-xs font-bold text-gray-800 mt-1">
                        {editData.financialStatus || "-"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Contacts List Tab */}
              {activeTab === "contacts" && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {(!editData.contacts || editData.contacts.length === 0) ? (
                    <div className="text-center py-12 bg-white rounded-2xl  border-dashed border-gray-300 shadow-xs">
                      <p className="text-xs font-semibold text-gray-400">No representative contacts mapped.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {editData.contacts.map((c, index) => (
                        <div key={index} className="bg-white border border-dashed border-gray-300 p-4 rounded-xl shadow-md relative">
                          {c.isPrimary && (
                            <span className="absolute top-4 right-4 bg-blue-50 border border-blue-200 text-[#007aff] text-[9px] font-bold px-2 py-0.5 rounded">
                              Primary
                            </span>
                          )}
                          <div className="font-bold text-gray-800 text-xs">{c.name}</div>
                          {c.designation && <div className="text-[10px] text-gray-400 font-semibold mt-0.5">{c.designation}</div>}

                          <div className="mt-3 space-y-1.5">
                            {c.email && (
                              <div className="text-[11px] flex items-center gap-1.5 text-gray-600">
                                <Mail className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                <a href={`mailto:${c.email}`} className="text-[#007aff] hover:underline truncate">{c.email}</a>
                              </div>
                            )}
                            {c.phone && (
                              <div className="text-[11px] flex items-center gap-1.5 text-gray-600">
                                <Phone className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                <span>{c.phone}</span>
                              </div>
                            )}
                            {c.communicationType && (
                              <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-1.5 bg-gray-50 px-2 py-0.5 rounded inline-block">
                                Comm: {c.communicationType}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Products List Tab */}
              {activeTab === "products" && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-5 shadow-xs">
                    <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-4 border-b border-dashed border-gray-300 pb-2">
                      Authorized Products ({editData.products?.length || 0})
                    </h3>
                    {(!editData.products || editData.products.length === 0) ? (
                      <p className="text-xs text-gray-400 font-semibold py-4 text-center">No authorized products mapped to this business partner.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {editData.products.map((p) => (
                          <span key={p.id} className="px-3 py-1 bg-slate-50 border border-blue-300 text-gray-700 rounded-lg text-xs font-semibold shadow-xs">
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Product Info / Sales Specs Display Box */}
                  <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#007aff]" />
                        Product Information / Sales Notes
                      </label>
                      <span className="text-[10px] text-gray-400 font-medium">Sales Notes</span>
                    </div>
                    <div className="p-3.5 bg-gray-50/50 rounded-xl border border-gray-100">
                      {editData?.productNotes ? (
                        <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap font-normal">
                          {editData.productNotes}
                        </p>
                      ) : (
                        <p className="text-xs text-gray-400 font-normal italic">
                          No product information or sales notes provided.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Additional Information Tab (View Mode) */}
              {activeTab === "additional" && (
                <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-6 shadow-xs animate-in fade-in duration-200">
                  <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2 border-b border-gray-100 pb-2">
                    Additional Information
                  </h3>
                  {loadingDynamic ? (
                    <div className="flex justify-center py-6">
                      <div className="h-5 w-5 rounded-full border-2 border-[#007aff] border-t-transparent animate-spin" />
                    </div>
                  ) : (
                    <DynamicFieldRenderer
                      schema={dynamicSchema}
                      values={dynamicValues}
                      onChange={setDynamicValues}
                      isReadOnly={true}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* EDIT/CREATE MODE CONTAINER */}
          {isEditMode && (
            <div className="flex-1 space-y-6">
              {/* TAB: General Information */}
              {activeTab === "general" && (
                <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-5 shadow-xs animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Entity Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        {...register("entityName", { required: "Entity Name is required", maxLength: 200 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 uppercase bg-gray-50/30"
                        placeholder="e.g. GLOBAL AGRI CORP"
                      />
                      {errors.entityName && (
                        <p className="text-red-500 text-[10px] mt-1 font-semibold">
                          {errors.entityName.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Partner Role <span className="text-red-500">*</span>
                      </label>
                      <select
                        {...register("partnerRoleId", {
                          required: "Partner Role is required",
                          onChange: (e) => handleRoleChange(e),
                        })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                      >
                        <option value="">Select Role...</option>
                        {partnerRoles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                      {errors.partnerRoleId && (
                        <p className="text-red-500 text-[10px] mt-1 font-semibold">
                          {errors.partnerRoleId.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Country <span className="text-red-500">*</span>
                      </label>
                      <Controller
                        control={control}
                        name="country"
                        rules={{ required: "Country is required" }}
                        render={({ field }) => (
                          <CountrySelect
                            value={field.value}
                            onChange={(val) => field.onChange(val?.name || "")}
                          />
                        )}
                      />
                      {errors.country && (
                        <p className="text-red-500 text-[10px] mt-1 font-semibold">
                          {errors.country.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Year of Establishment
                      </label>
                      <input
                        type="number"
                        min="1900"
                        max={new Date().getFullYear()}
                        {...register("yearOfEstablishment", {
                          min: { value: 1900, message: "Year must be >= 1900" },
                          max: { value: new Date().getFullYear(), message: "Year cannot be in the future" },
                        })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                        placeholder="e.g. 2018"
                      />
                      {errors.yearOfEstablishment && (
                        <p className="text-red-500 text-[10px] mt-1 font-semibold">
                          {errors.yearOfEstablishment.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Address
                      </label>
                      <input
                        {...register("address", { maxLength: 1000 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                        placeholder="Full street address..."
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        City
                      </label>
                      <Controller
                        name="city"
                        control={control}
                        render={({ field }) => (
                          <Select
                            {...field}
                            onInputChange={(inputValue, { action }) => {
                              if (action === "input-change") setCitySearchInput(inputValue);
                            }}
                            options={availableCities}
                            isDisabled={!watchedCountry || availableCities.length === 0}
                            placeholder={
                              !watchedCountry
                                ? "Select Country first..."
                                : "Search City..."
                            }
                            isClearable
                            components={{ MenuList: VirtualMenuList }}
                            className="react-select-container text-xs"
                            classNamePrefix="react-select"
                            value={
                              field.value
                                ? { value: field.value, label: field.value }
                                : null
                            }
                            onChange={(option) => field.onChange(option ? option.value : "")}
                            styles={{
                              control: (base) => ({
                                ...base,
                                backgroundColor: "rgba(249, 250, 251, 0.3)",
                                borderColor: "#e5e7eb",
                                borderRadius: "0.5rem",
                                minHeight: "38px",
                                padding: "0",
                                boxShadow: "none",
                                "&:hover": { borderColor: "#d1d5db" }
                              }),
                              menu: (base) => ({
                                ...base,
                                zIndex: 50,
                              }),
                              option: (base) => ({
                                ...base,
                                fontSize: "12px",
                              }),
                              singleValue: (base) => ({
                                ...base,
                                fontSize: "12px",
                                color: "#374151"
                              }),
                              placeholder: (base) => ({
                                ...base,
                                fontSize: "12px",
                                color: "#9ca3af"
                              })
                            }}
                          />
                        )}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Website
                      </label>
                      <input
                        {...register("website", { maxLength: 300 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                        placeholder="https://example.com"
                      />
                    </div>

                    {isSellerOrSupplier && (
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-amber-500" />
                          Loading Address
                        </label>
                        <input
                          {...register("loadingAddress", { maxLength: 1000 })}
                          className="w-full border border-amber-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 focus:border-amber-400 text-gray-700 bg-amber-50/30"
                          placeholder="e.g. Plot 45, APMC Yard, Unjha, Gujarat - 384170"
                        />
                        <p className="text-[10px] text-gray-400 mt-1">Where goods are loaded / dispatched from</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: D&B Information */}
              {activeTab === "dnb" && (
                <PartnerDnbTab
                  partnerId={editData?.id}
                  isEditMode={isEditMode}
                  dnbDraft={dnbDraft}
                  onDnbDraftChange={setDnbDraft}
                  onApplyPartnerImport={applyDnbImportToPartnerForm}
                  onSwitchToExistingPartner={handleDuplicateSwitchToExisting}
                  onDnbSaved={onDnbSaved}
                />
              )}

              {/* TAB: Financial Details */}
              {activeTab === "financial" && (
                <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-5 shadow-xs animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Primary Contact Email (Company Level)
                      </label>
                      <input
                        type="email"
                        {...register("contactEmail", { maxLength: 255 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                        placeholder="info@company.com"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Tax ID / VAT
                      </label>
                      <input
                        {...register("taxId", { maxLength: 50 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white font-mono"
                        placeholder="Tax Identification Number"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        PAN No (India)
                      </label>
                      <input
                        {...register("panNo", { maxLength: 50 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white font-mono uppercase"
                        placeholder="ABCDE1234F"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        INN No (Russia/CIS)
                      </label>
                      <input
                        {...register("innNo", { maxLength: 50 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Financial Status
                      </label>
                      <select
                        {...register("financialStatus", { maxLength: 100 })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                      >
                        <option value="">Select Status...</option>
                        {options?.masters?.financialStatuses?.map(s => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: Contacts (Array) */}
              {activeTab === "contacts" && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between border-b border-gray-150 pb-3 bg-white p-4 rounded-xl shadow-xs">
                    <p className="text-[11px] font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#007aff]"></span>
                      Partner Representatives
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        append({
                          name: "",
                          designation: "",
                          phone: "",
                          email: "",
                          communicationType: "",
                          isPrimary: false,
                        })
                      }
                      className="px-3 py-1.5 bg-[#007aff]/10 hover:bg-[#007aff]/20 text-[#007aff] rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Contact
                    </button>
                  </div>

                  {fields.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-gray-200 shadow-xs">
                      <p className="text-xs font-semibold text-gray-400">No contacts added yet.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {fields.map((field, index) => (
                        <div
                          key={field.id}
                          className="relative p-4 bg-white border border-gray-200 rounded-2xl shadow-xs group"
                        >
                          <button
                            type="button"
                            onClick={() => remove(index)}
                            className="absolute -top-2 -right-2 p-1.5 bg-white border border-gray-250 text-gray-400 hover:text-red-500 hover:border-red-200 rounded-full shadow-md transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                            title="Remove Contact"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="md:col-span-1">
                              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                Contact Name <span className="text-red-500">*</span>
                              </label>
                              <input
                                {...register(`contacts.${index}.name`, {
                                  required: "Name is required",
                                  maxLength: 200,
                                })}
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-gray-50/30"
                                placeholder="Full Name"
                              />
                              {errors.contacts?.[index]?.name && (
                                <p className="text-red-500 text-[10px] mt-0.5 font-semibold">
                                  {errors.contacts[index].name.message}
                                </p>
                              )}
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                Designation
                              </label>
                              <input
                                {...register(`contacts.${index}.designation`, { maxLength: 100 })}
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                                placeholder="e.g. Sales Manager"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                Email
                              </label>
                              <input
                                type="email"
                                {...register(`contacts.${index}.email`, { maxLength: 255 })}
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                                placeholder="email@company.com"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                Phone
                              </label>
                              <input
                                {...register(`contacts.${index}.phone`, { maxLength: 50 })}
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                                placeholder="+1 234 567 8900"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                Comm. Type
                              </label>
                              <select
                                {...register(`contacts.${index}.communicationType`, {
                                  maxLength: 50,
                                })}
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-0 text-gray-700 bg-white"
                              >
                                <option value="">Select...</option>
                                <option value="WhatsApp">WhatsApp</option>
                                <option value="WeChat">WeChat</option>
                                <option value="Telegram">Telegram</option>
                                <option value="Skype">Skype</option>
                                <option value="Other">Other</option>
                              </select>
                            </div>
                            <div className="flex items-center gap-2 pt-5">
                              <input
                                type="checkbox"
                                {...register(`contacts.${index}.isPrimary`)}
                                className="h-4 w-4 rounded border-gray-300 text-[#007aff] focus:ring-[#007aff]"
                              />
                              <label className="text-[11px] font-bold text-gray-700">
                                Primary Contact
                              </label>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: Products Mapping */}
              {activeTab === "products" && (
                <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-5 shadow-xs animate-in fade-in duration-200">
                  <div className="bg-[#f8f9fc] p-5 rounded-xl border border-gray-100">
                    <p className="text-[11px] font-bold text-gray-700 mb-4 uppercase tracking-wider flex items-center gap-2 border-b border-gray-200 pb-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#007aff]"></span>
                      Select Permitted Products for this Partner
                    </p>
                    <div className="mb-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Search and Multi-Select Products (Max 100)
                      </label>
                      <Controller
                        name="productIds"
                        control={control}
                        render={({ field }) => (
                          <Select
                            {...field}
                            isMulti
                            options={productOptions}
                            className="text-xs"
                            classNamePrefix="select"
                            placeholder="Type to search products..."
                            value={productOptions.filter((c) => field.value.includes(c.value))}
                            onChange={(val) => field.onChange(val.map((c) => c.value))}
                            styles={{
                              control: (base) => ({
                                ...base,
                                minHeight: "42px",
                                borderColor: "#e5e7eb",
                                borderRadius: "0.5rem",
                                boxShadow: "none",
                                "&:hover": { borderColor: "#007aff" },
                              }),
                              option: (base, state) => ({
                                ...base,
                                backgroundColor: state.isSelected
                                  ? "#007aff"
                                  : state.isFocused
                                    ? "#f0f7ff"
                                    : "white",
                                color: state.isSelected ? "white" : "#374151",
                                fontSize: "12px",
                              }),
                              multiValue: (base) => ({
                                ...base,
                                backgroundColor: "#eff6ff",
                                borderRadius: "0.25rem",
                                border: "1px solid #bfdbfe",
                              }),
                              multiValueLabel: (base) => ({
                                ...base,
                                color: "#1d4ed8",
                                fontSize: "11px",
                                fontWeight: "600",
                              }),
                              multiValueRemove: (base) => ({
                                ...base,
                                color: "#1d4ed8",
                                ":hover": {
                                  backgroundColor: "#bfdbfe",
                                  color: "#1e3a8a",
                                },
                              }),
                            }}
                          />
                        )}
                      />
                    </div>
                    <p className="text-[10px] text-gray-400 font-medium mt-2">
                      Select the exact products this partner is authorized to supply or buy. This mapping
                      restricts their available products in transactions.
                    </p>
                  </div>

                  {/* Product Info / Sales Specs Input Field */}
                  <div className="bg-white p-5 rounded-xl border border-gray-200 space-y-2">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Product Information / Sales Notes
                    </label>
                    <textarea
                      {...register("productNotes")}
                      rows={3}
                      placeholder="Enter product details, specifications, quality requirements, or sales remarks..."
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#007aff]/20 focus:border-[#007aff] bg-white transition-all resize-y placeholder:text-gray-400"
                    />
                    <p className="text-[10px] text-gray-400 font-medium">
                      Sales team can reference and save custom product info and remarks for this partner.
                    </p>
                  </div>
                </div>
              )}

              {/* TAB: Additional Information (Edit Mode) */}
              {activeTab === "additional" && (
                <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-6 shadow-xs animate-in fade-in duration-200">
                  <h3 className="text-xs font-bold text-[#007aff] uppercase tracking-wider mb-2 border-b border-gray-100 pb-2">
                    Additional Information
                  </h3>
                  {loadingDynamic ? (
                    <div className="flex justify-center py-6">
                      <div className="h-5 w-5 rounded-full border-2 border-[#007aff] border-t-transparent animate-spin" />
                    </div>
                  ) : (
                    <>
                      <DynamicFieldRenderer
                        schema={dynamicSchema}
                        values={dynamicValues}
                        onChange={setDynamicValues}
                        isReadOnly={false}
                      />

                      {/* Separate Save Flow Button */}
                      <div className="flex justify-end pt-4 border-t border-gray-100">
                        <button
                          type="button"
                          disabled={isSavingAdditional}
                          onClick={async () => {
                            if (!editData) return;
                            setIsSavingAdditional(true);
                            try {
                              await axiosClient.put(`/masters/partners/${editData.id}/additional-info`, {
                                configId: dynamicConfigId,
                                valuesJson: dynamicValues,
                              });
                              toast.success("Additional information updated successfully.");
                            } catch (err) {
                              toast.error(err.response?.data?.message || "Failed to save additional information.");
                              console.error(err);
                            } finally {
                              setIsSavingAdditional(false);
                            }
                          }}
                          className="px-4 py-2 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {isSavingAdditional && (
                            <span className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          )}
                          Save Additional Information
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Edit Mode Actions Block */}
          {isEditMode && (
            <div className="shrink-0 pt-4 border-t border-gray-150 flex items-center justify-between mt-auto bg-slate-50/50">
              {editData ? (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isActivePartner"
                    {...register("isActive")}
                    className="h-4 w-4 rounded border-gray-300 text-[#007aff] focus:ring-[#007aff]"
                  />
                  <label htmlFor="isActivePartner" className="text-xs font-semibold text-gray-700">
                    Active Status
                  </label>
                </div>
              ) : (
                <div />
              )}

              <div className="flex gap-3">
                {error && <p className="text-red-500 text-xs font-semibold self-center mr-2">{error}</p>}
                <button
                  type="button"
                  onClick={() => {
                    if (editData) {
                      setIsEditMode(false);
                      setActiveTab("overview");
                    } else {
                      onClose();
                    }
                  }}
                  className="px-5 py-2.5 border border-gray-200 hover:bg-gray-100 text-gray-600 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-[#007aff] hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-md shadow-blue-500/20"
                >
                  {isSaving && (
                    <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {editData ? "Save Changes" : "Create Partner"}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
      
      <ConfirmModal
        isOpen={showDiscardModal}
        onClose={() => setShowDiscardModal(false)}
        onConfirm={handleDiscardConfirm}
        title="Discard Changes"
        message="You have unsaved changes. Are you sure you want to discard them?"
        confirmText="Discard"
        confirmButtonClass="bg-red-500 hover:bg-red-600"
      />

      <ConfirmModal
        isOpen={showRoleChangeModal}
        onClose={cancelRoleChange}
        onConfirm={confirmRoleChange}
        title="Change Partner Role"
        message="Changing Partner Role will reset Additional Information fields. Are you sure you want to continue?"
        confirmText="Continue"
        confirmButtonClass="bg-blue-500 hover:bg-blue-600"
        iconBgClass="bg-blue-50"
        iconColorClass="text-blue-500"
      />
    </Drawer>
  );
}

export default React.memo(PartnerDrawer);
