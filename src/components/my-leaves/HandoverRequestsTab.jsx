"use client";

import React, { useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Check,
  X,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  Users,
  History,
  Loader2,
} from "lucide-react";
import Modal from "@/components/modals/Modal";

export default function HandoverRequestsTab({
  requests = [],
  isLoading,
  subTab,
  setSubTab,
  pendingCount = 0,
  onApprove,
  onReject,
  onViewTimeline,
  highlightedId,
  rowRefs,
}) {
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const handleApproveClick = async (leave) => {
    if (actionLoadingId) return;
    setActionLoadingId(leave.id);
    try {
      await onApprove(leave);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectReason.trim() || !rejectTarget) return;
    setIsRejecting(true);
    try {
      await onReject(rejectTarget, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason("");
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <div className="p-5 space-y-4">
      {/* Sub-filter bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 bg-gray-100/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab("PENDING")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "PENDING"
                ? "bg-white text-[#007aff] shadow-2xs"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Pending Action
            {pendingCount > 0 && (
              <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("HISTORY")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "HISTORY"
                ? "bg-white text-[#007aff] shadow-2xs"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History
          </button>
        </div>
        <p className="text-[11px] text-gray-400 font-medium">
          Showing only leave requests where you were assigned work handover.
        </p>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-14 text-gray-400">
          <Loader2 className="h-7 w-7 animate-spin text-[#007aff] mb-2" />
          <span className="text-xs font-medium">Loading handover requests...</span>
        </div>
      ) : requests.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((leave) => {
            const myHandover = leave.myHandover || {};
            const myStatus = myHandover.status || "PENDING";
            const canAct =
              myStatus === "PENDING" && leave.status === "PENDING_HANDOVER";
            const isHighlighted = highlightedId === leave.id;
            const empName = `${leave.employee?.firstName || ""} ${
              leave.employee?.lastName || ""
            }`.trim();

            return (
              <div
                key={leave.id}
                ref={(el) => {
                  if (rowRefs?.current && el) rowRefs.current[leave.id] = el;
                }}
                style={
                  isHighlighted
                    ? { animation: "notif-highlight 2.5s ease-out forwards" }
                    : undefined
                }
                className="bg-white border border-gray-200/80 rounded-2xl p-4 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between space-y-3.5"
              >
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-full bg-blue-50 text-[#007aff] flex items-center justify-center font-bold text-xs shrink-0">
                        {leave.employee?.firstName?.charAt(0)}
                        {leave.employee?.lastName?.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-gray-900">
                          {empName || "Employee"}
                        </h4>
                        <p className="text-[10px] text-gray-400 font-medium">
                          {[
                            leave.employee?.employeeCode,
                            leave.employee?.department?.name,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "Team Member"}
                        </p>
                      </div>
                    </div>

                    {myStatus === "APPROVED" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        <CheckCircle2 className="h-3 w-3" /> You Approved
                      </span>
                    ) : myStatus === "REJECTED" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                        <XCircle className="h-3 w-3" /> You Rejected
                      </span>
                    ) : leave.status !== "PENDING_HANDOVER" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-bold">
                        {leave.status.replaceAll("_", " ")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                        <Clock className="h-3 w-3" /> Awaiting Your Action
                      </span>
                    )}
                  </div>

                  {/* Leave Info */}
                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#007aff]">
                        {leave.leaveType?.name || "Leave"}
                      </span>
                      <span className="text-[11px] font-bold text-gray-600">
                        {leave.totalDays}{" "}
                        {Number(leave.totalDays) === 1 ? "day" : "days"}
                        {leave.isHalfDay ? " (Half Day)" : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                      <Calendar className="h-3.5 w-3.5 text-gray-400" />
                      {leave.fromDate
                        ? format(parseISO(leave.fromDate), "MMM dd, yyyy")
                        : "—"}
                      {leave.fromDate !== leave.toDate && leave.toDate
                        ? ` - ${format(parseISO(leave.toDate), "MMM dd, yyyy")}`
                        : ""}
                    </div>
                    {leave.reason && (
                      <p className="text-[11px] text-gray-600 pt-1 border-t border-gray-200/60">
                        &quot;{leave.reason}&quot;
                      </p>
                    )}
                  </div>

                  {/* Colleagues Handover Status */}
                  {leave.handoverUsers && leave.handoverUsers.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                        <Users className="h-3 w-3 text-[#007aff]" /> Assigned
                        Handover Team
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {leave.handoverUsers.map((hu) => {
                          const st = hu.status || "PENDING";
                          const cls =
                            st === "APPROVED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : st === "REJECTED"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200";
                          const sym =
                            st === "APPROVED"
                              ? "✔"
                              : st === "REJECTED"
                              ? "✕"
                              : "⏳";
                          return (
                            <span
                              key={hu.id || hu.userId}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${cls}`}
                            >
                              <span>{sym}</span>
                              <span>
                                {hu.displayLabel ||
                                  (hu.employeeCode
                                    ? `${hu.name} (${hu.employeeCode})`
                                    : hu.name)}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {myHandover.rejectionReason && (
                    <div className="text-[11px] text-red-600 bg-red-50/70 p-2 rounded-lg border border-red-100 italic">
                      Rejection Reason: &quot;{myHandover.rejectionReason}&quot;
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => onViewTimeline?.(leave)}
                    className="px-3 py-2 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" /> Timeline
                  </button>

                  {canAct && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(leave);
                          setRejectReason("");
                        }}
                        disabled={Boolean(actionLoadingId)}
                        className="flex-1 py-2 bg-white border border-red-200 text-red-600 rounded-xl hover:bg-red-50 text-xs font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveClick(leave)}
                        disabled={Boolean(actionLoadingId)}
                        className="flex-1 py-2 bg-green-500 text-white rounded-xl hover:bg-green-600 text-xs font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm shadow-green-500/20 cursor-pointer"
                      >
                        {actionLoadingId === leave.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {actionLoadingId === leave.id
                          ? "Approving..."
                          : "Approve"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-12 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
          <CheckCircle2 className="h-9 w-9 text-gray-300 mx-auto mb-2" />
          <p className="text-xs font-bold text-gray-700">
            {subTab === "PENDING"
              ? "No Pending Handover Requests"
              : "No Handover History Found"}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {subTab === "PENDING"
              ? "You are all caught up on work handover approvals."
              : "Completed or rejected handover requests will appear here."}
          </p>
        </div>
      )}

      {/* Mandatory Rejection Reason Modal */}
      {rejectTarget && (
        <Modal
          isOpen={true}
          onClose={() => setRejectTarget(null)}
          title="Reject Work Handover"
          size="sm"
        >
          <div className="space-y-4">
            <div className="bg-red-50 p-3 rounded-xl border border-red-100 flex gap-2.5">
              <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
              <p className="text-xs text-red-800 font-medium">
                Rejecting this work handover will immediately reject the leave
                request for{" "}
                <span className="font-bold">
                  {rejectTarget.employee?.firstName}{" "}
                  {rejectTarget.employee?.lastName}
                </span>
                . It will not be forwarded to HR.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Rejection Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Provide a mandatory reason for rejecting handover..."
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 text-gray-700 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={isRejecting || !rejectReason.trim()}
                className="px-4 py-2 bg-red-500 text-white rounded-xl hover:bg-red-600 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {isRejecting ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
