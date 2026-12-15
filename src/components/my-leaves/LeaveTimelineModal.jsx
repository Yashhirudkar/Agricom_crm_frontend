"use client";

import React, { useEffect, useState } from "react";
import Modal from "@/components/modals/Modal";
import axiosClient from "@/lib/axios";
import { format, parseISO } from "date-fns";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  FileText,
  BellRing,
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";

const ACTION_META = {
  CREATED: {
    label: "Leave Applied",
    icon: FileText,
    dotClass: "bg-blue-50 text-[#007aff] border-blue-200",
  },
  HANDOVER_REQUESTED: {
    label: "Work Handover Sent",
    icon: Send,
    dotClass: "bg-indigo-50 text-indigo-600 border-indigo-200",
  },
  HANDOVER_APPROVED: {
    label: "Work Handover Approved",
    icon: CheckCircle2,
    dotClass: "bg-emerald-50 text-emerald-600 border-emerald-200",
  },
  HANDOVER_REJECTED: {
    label: "Work Handover Rejected",
    icon: XCircle,
    dotClass: "bg-red-50 text-red-600 border-red-200",
  },
  HANDOVER_REMINDER_SENT: {
    label: "24h Reminder Sent",
    icon: BellRing,
    dotClass: "bg-amber-50 text-amber-600 border-amber-200",
  },
  FORWARDED_TO_HR: {
    label: "Forwarded to HR",
    icon: ArrowRight,
    dotClass: "bg-purple-50 text-purple-600 border-purple-200",
  },
  APPROVED: {
    label: "HR Approved",
    icon: CheckCircle2,
    dotClass: "bg-green-50 text-green-600 border-green-200",
  },
  REJECTED: {
    label: "HR Rejected",
    icon: XCircle,
    dotClass: "bg-red-50 text-red-600 border-red-200",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: AlertCircle,
    dotClass: "bg-gray-100 text-gray-600 border-gray-200",
  },
  CANCELLED_AFTER_APPROVAL: {
    label: "Cancelled After Approval",
    icon: AlertCircle,
    dotClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  RECALCULATED: {
    label: "Days Recalculated",
    icon: Clock,
    dotClass: "bg-slate-50 text-slate-600 border-slate-200",
  },
};

export default function LeaveTimelineModal({ isOpen, onClose, leave }) {
  const [fetchedTimeline, setFetchedTimeline] = useState([]);
  const [fetchedHandovers, setFetchedHandovers] = useState([]);
  const [loading, setLoading] = useState(false);

  const hasInlineTimeline =
    Array.isArray(leave?.timeline) && leave.timeline.length > 0;

  useEffect(() => {
    if (!isOpen || !leave?.id || hasInlineTimeline) return;

    let active = true;
    const timer = setTimeout(() => {
      if (active) setLoading(true);
    }, 0);

    axiosClient
      .get(`/leave-requests/${leave.id}/timeline`)
      .then((res) => {
        if (!active) return;
        setFetchedTimeline(res.data?.timeline || []);
        setFetchedHandovers(res.data?.handoverUsers || leave.handoverUsers || []);
      })
      .catch(() => {
        if (!active) return;
        setFetchedTimeline([]);
        setFetchedHandovers(leave.handoverUsers || []);
      })
      .finally(() => {
        clearTimeout(timer);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, leave, hasInlineTimeline]);

  if (!isOpen || !leave) return null;

  const timeline = hasInlineTimeline ? leave.timeline : fetchedTimeline;
  const handovers = hasInlineTimeline
    ? leave.handoverUsers || []
    : fetchedHandovers.length > 0
    ? fetchedHandovers
    : leave.handoverUsers || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Leave Approval Timeline"
      size="md"
    >
      <div className="space-y-4">
        <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-gray-900">
              {leave.leaveType?.name || "Leave"}
            </span>
            <span className="text-gray-400 mx-1.5">•</span>
            <span className="text-gray-600 font-medium">
              {leave.fromDate ? format(parseISO(leave.fromDate), "MMM dd, yyyy") : "—"}
              {leave.fromDate !== leave.toDate && leave.toDate
                ? ` - ${format(parseISO(leave.toDate), "MMM dd, yyyy")}`
                : ""}
            </span>
          </div>
          <span className="text-[11px] font-bold text-[#007aff] bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-100">
            {leave.totalDays} {Number(leave.totalDays) === 1 ? "Day" : "Days"}
          </span>
        </div>

        {/* Work Handover Progress Summary */}
        {handovers && handovers.length > 0 && (
          <div className="bg-slate-50/70 rounded-xl p-3 border border-gray-100 space-y-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Work Handover Progress
            </span>
            <div className="flex flex-wrap gap-1.5">
              {handovers.map((hu) => {
                const st = hu.status || "PENDING";
                const pillStyle =
                  st === "APPROVED"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : st === "REJECTED"
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-amber-50 text-amber-700 border-amber-200";
                const symbol = st === "APPROVED" ? "✔" : st === "REJECTED" ? "✕" : "⏳";
                return (
                  <span
                    key={hu.id || hu.userId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${pillStyle}`}
                  >
                    <span>{symbol}</span>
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

        {/* Chronological Timeline */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 text-gray-400">
            <Loader2 className="h-6 w-6 animate-spin text-[#007aff] mb-2" />
            <span className="text-xs">Loading timeline...</span>
          </div>
        ) : timeline.length > 0 ? (
          <div className="relative pl-6 space-y-4 max-h-[340px] overflow-y-auto pr-2">
            <div className="absolute left-[11px] top-2 bottom-2 w-0.5 bg-gray-200" />
            {timeline.map((event, idx) => {
              const meta = ACTION_META[event.action] || {
                label: event.action,
                icon: Clock,
                dotClass: "bg-gray-50 text-gray-600 border-gray-200",
              };
              const Icon = meta.icon;
              return (
                <div key={event.id || idx} className="relative">
                  <div
                    className={`absolute -left-6 top-0.5 h-6 w-6 rounded-full border flex items-center justify-center ${meta.dotClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="bg-white border border-gray-100 rounded-xl p-2.5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-800">
                        {meta.label}
                      </span>
                      {event.createdAt && (
                        <span className="text-[10px] text-gray-400 font-medium">
                          {format(parseISO(event.createdAt), "dd MMM, hh:mm a")}
                        </span>
                      )}
                    </div>
                    {event.remarks && (
                      <p className="text-[11px] text-gray-600 mt-1">
                        {event.remarks}
                      </p>
                    )}
                    {event.performerName && (
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        By {event.performerName}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {leave.status === "APPROVED" && (
              <div className="relative">
                <div className="absolute -left-6 top-0.5 h-6 w-6 rounded-full border flex items-center justify-center bg-emerald-50 text-emerald-600 border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </div>
                <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-2.5">
                  <span className="text-xs font-bold text-emerald-700">
                    Leave Completed
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8 text-xs text-gray-400">
            No timeline events recorded yet.
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
