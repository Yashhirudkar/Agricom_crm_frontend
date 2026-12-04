"use client";
import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { selectUserType } from "@/store/slices/authSlice";
import { selectActiveCompanyId } from "@/store/slices/companyContextSlice";
import { Plus, Check, AlertCircle } from "lucide-react";
import { useEnquiries, useEnquiriesMasters } from "../hooks/useEnquiries";
import { enquiriesApi } from "../services/enquiriesApi";
import EnquiriesTable from "../components/EnquiriesTable";
import EnquiriesFilter from "../components/EnquiriesFilter";
import Pagination from "@/components/common/Pagination";
import ConfirmModal from "@/components/modals/ConfirmModal";
import PartnerFollowUpDrawer from "@/components/masters/partners/PartnerFollowUpDrawer";
import EnquiryDrawer from "../components/EnquiryDrawer";
import TransportDrawer from "@/modules/logistics/components/TransportDrawer";

export default function EnquiriesListPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const searchParams = useSearchParams();
  const enquiryIdParam = searchParams.get("enquiryId");
  const newParam = searchParams.get("new");

  const userType = useSelector(selectUserType);
  const activeCompanyId = useSelector(selectActiveCompanyId) || "";

  const [search, setSearch] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [productId, setProductId] = useState("");
  const [businessReference, setBusinessReference] = useState("");
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [followUpPartner, setFollowUpPartner] = useState(null);

  // Form Drawer states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editEnquiry, setEditEnquiry] = useState(null);
  const [isViewMode, setIsViewMode] = useState(false);

  // Transport Drawer state (View Only)
  const [transportEnquiry, setTransportEnquiry] = useState(null);

  const activeQuery = useEnquiries(
    activeCompanyId,
    "NEW,PENDING,WAITING_RESPONSE,IN_PROGRESS",
    search,
    false,
    false,
    createdBy,
    productId,
    businessReference
  );
  const { masters } = useEnquiriesMasters();

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Deep-link: auto-open the follow-up drawer for the enquiry from notification
  useEffect(() => {
    if (!enquiryIdParam) return;
    const id = enquiryIdParam;
    enquiriesApi
      .getOne(id)
      .then((enquiry) => {
        if (!enquiry) return;
        const pId = enquiry.partner?.id || enquiry.partnerId || 0;
        const pName = enquiry.partner?.entityName || enquiry.partnerName || "Unknown Partner";
        const roleName = enquiry.partner?.partnerRole?.name || "";
        setFollowUpPartner({
          partner: { id: pId, entityName: pName, partnerRole: { name: roleName } },
          enquiryId: enquiry.id,
          partnerId: pId,
        });
      })
      .catch(() => {
        // silently fail
      });
  }, [enquiryIdParam]);

  // Deep-link: auto-open Create drawer if ?new=true is present
  useEffect(() => {
    if (newParam === "true") {
      setEditEnquiry(null);
      setIsViewMode(false);
      setIsFormOpen(true);

      const url = new URL(window.location.href);
      url.searchParams.delete("new");
      window.history.replaceState({}, "", url.toString());
    }
  }, [newParam]);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await enquiriesApi.remove(deleteTarget.id);
      showToast("Enquiry deleted successfully");
      setDeleteTarget(null);
      activeQuery.fetchEnquiries();
    } catch (e) {
      showToast("Failed to delete enquiry", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFollowUp = (e) => {
    const pId = e.partner?.id || e.partnerId || e.partner_id || e.partner || 0;
    const pName = e.partner?.entityName || e.partnerName || e.partner_name || "Unknown Partner";
    const roleName = e.partner?.partnerRole?.name || e.roleName || e.role_name || "";

    setFollowUpPartner({
      partner: { id: pId, entityName: pName, partnerRole: { name: roleName } },
      enquiryId: e.id,
      partnerId: pId,
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-full mx-auto space-y-4">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[100] flex items-center gap-2 px-4 py-2.5 rounded-md border text-xs font-medium text-white ${toast.type === "error"
              ? "bg-red-600 border-red-700"
              : "bg-gray-900 border-gray-800"
            }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <Check className="h-4 w-4 shrink-0 text-green-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Enquiries</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage product enquiries and follow-ups.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/enquiries/view-orders")}
            className="px-3.5 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-md text-xs font-medium cursor-pointer"
          >
            View Completed Enquiries
          </button>
          <button
            type="button"
            onClick={() => {
              setEditEnquiry(null);
              setIsViewMode(false);
              setIsFormOpen(true);
            }}
            className="px-3.5 py-2 bg-[#007aff] hover:bg-blue-600 text-white rounded-md flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Enquiry
          </button>
        </div>
      </div>

      {/* Combined Filter + Table + Pagination Block */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="bg-gray-50/70 border-b border-gray-200">
          <EnquiriesFilter
            search={search}
            setSearch={setSearch}
            businessReference={businessReference}
            setBusinessReference={setBusinessReference}
            createdBy={createdBy}
            setCreatedBy={setCreatedBy}
            productId={productId}
            setProductId={setProductId}
            masters={masters}
            setPage={activeQuery.setPage}
            total={activeQuery.total}
          />
        </div>

        <div className="[&_th]:px-2.5 [&_td]:px-2.5 [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
          <EnquiriesTable
            enquiries={activeQuery.enquiries}
            loading={activeQuery.loading}
            highlightOverdue={true}
            onSortBusinessReference={activeQuery.toggleBusinessReferenceSort}
            onFollowUp={handleFollowUp}
            onDelete={(e) => setDeleteTarget(e)}
            onExecute={(e) => router.push(`/sales-contracts/new?enquiryId=${e.id}`)}
            onEdit={(e) => {
              setEditEnquiry(e);
              setIsViewMode(false);
              setIsFormOpen(true);
            }}
            onView={(e) => {
              setEditEnquiry(e);
              setIsViewMode(true);
              setIsFormOpen(true);
            }}
            onOpenTransport={(e) => setTransportEnquiry(e)}
          />
        </div>

        <div className="border-t border-gray-200 bg-gray-50/50">
          <Pagination
            currentPage={activeQuery.page}
            totalPages={activeQuery.totalPages}
            onPageChange={activeQuery.setPage}
          />
        </div>
      </div>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        isLoading={isDeleting}
        title="Delete Enquiry"
        message={`Are you sure you want to delete enquiry "${deleteTarget?.enquiryNo}"?`}
      />

      {/* Follow Up Drawer */}
      <PartnerFollowUpDrawer
        isOpen={followUpPartner !== null}
        onClose={() => setFollowUpPartner(null)}
        partner={followUpPartner?.partner}
        enquiryId={followUpPartner?.enquiryId}
        partnerId={followUpPartner?.partnerId}
        entityType="enquiry"
        onSaveSuccess={() => {
          activeQuery.fetchEnquiries();
        }}
      />

      {/* Enquiry View/Create/Edit Drawer */}
      <EnquiryDrawer
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditEnquiry(null);
        }}
        editData={editEnquiry}
        isViewMode={isViewMode}
        onSaveSuccess={() => {
          activeQuery.fetchEnquiries();
          showToast(
            editEnquiry ? "Enquiry updated successfully" : "Enquiry created successfully"
          );
        }}
      />

      {/* Transport Drawer (View Only Mode) */}
      <TransportDrawer
        isOpen={transportEnquiry !== null}
        onClose={() => setTransportEnquiry(null)}
        enquiry={transportEnquiry}
        isReadOnly={true}
      />
    </div>
  );
}