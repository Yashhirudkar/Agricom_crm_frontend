import React from "react";
import { Edit2, Trash2, RefreshCcw, ShieldAlert, Ban, Eye, MessageCircle, FileText } from "lucide-react";
import HasPermission from "@/components/rbac/HasPermission";
import { usePermissions } from "@/hooks/usePermissions";

function PartnersTable({
  partners,
  openViewDrawer,
  openEditModal,
  openFollowUpDrawer,
  openPartnerQuotationsDrawer,
  setDeleteTarget,
  setRestoreTarget,
  setPermanentDeleteTarget,
  isLoading,
}) {
  const { hasAnyPermission } = usePermissions();
  const canViewQuotation = hasAnyPermission([
    "quotation:view",
    "quotation:read",
    "quotation:create",
    "quotation:update",
    "quotation:delete",
  ]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse ">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/30 text-gray-400 uppercase tracking-widest text-[10px] font-bold">
            <th className="px-6 py-4">Entity / Role</th>
            <th className="px-6 py-4">Contact Detail</th>
            <th className="px-6 py-4">Country</th>
            <th className="px-6 py-4">Associations</th>
            <th className="px-6 py-4">Follow Ups</th>
            {canViewQuotation && <th className="px-6 py-4">Quotation</th>}
            <th className="px-6 py-4">Status</th>
            <th className="px-6 py-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className={`divide-y divide-gray-100 text-xs ${isLoading && partners.length > 0 ? 'opacity-70' : ''} transition-opacity duration-200`}>
          {(() => {
            const today = new Date().toLocaleDateString("en-CA");
            const completedStatuses = ['Confirmed', 'Closed', 'Deal Finalized', 'Completed'];

            if (isLoading && partners.length === 0) {
              return Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="animate-pulse">
                  <td className="px-6 py-4">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-1"></div>
                    <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="h-3.5 bg-gray-100 rounded w-2/3 mb-1"></div>
                    <div className="h-3 bg-gray-50 rounded w-1/3"></div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="h-3.5 bg-gray-100 rounded w-1/2"></div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-1.5">
                      <div className="h-5 bg-gray-100 rounded w-14"></div>
                      <div className="h-5 bg-gray-100 rounded w-14"></div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="h-3.5 bg-gray-100 rounded w-16"></div>
                  </td>
                  {canViewQuotation && (
                    <td className="px-6 py-4">
                      <div className="h-5 bg-gray-100 rounded w-12"></div>
                    </td>
                  )}
                  <td className="px-6 py-4 text-right">
                    <div className="h-4 bg-gray-200 rounded w-20 ml-auto"></div>
                  </td>
                </tr>
              ));
            }

            return partners.length > 0 ? (
              partners.map((item) => {
                const dueTodayCount = item.followUps?.filter(f => {
                  if (!f.nextFollowupDate) return false;
                  const localNextDate = new Date(f.nextFollowupDate).toLocaleDateString("en-CA");
                  return localNextDate <= today && !completedStatuses.includes(f.status);
                }).length || 0;
                const upcomingCount = item.followUps?.filter(f => {
                  if (!f.nextFollowupDate) return false;
                  const localNextDate = new Date(f.nextFollowupDate).toLocaleDateString("en-CA");
                  return localNextDate > today && !completedStatuses.includes(f.status);
                }).length || 0;
                const completedCount = item.followUps?.filter(f =>
                  completedStatuses.includes(f.status)
                ).length || 0;

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-gray-50/30 transition-colors group/row"
                  >
                    <td className="px-6 py-4">
                      <div className="font-bold text-gray-800 group-hover/row:text-[#007aff] transition-colors">
                        {item.entityName.length > 30
                          ? `${item.entityName.slice(0, 30)}...`
                          : item.entityName}
                      </div>
                      <div className="text-[11px] text-[#007aff] font-medium mt-0.5 flex items-center gap-2">
                        <span>{item.partnerRole?.name || "-"}</span>
                        {item.yearOfEstablishment && (
                          <span className="text-[10px] text-gray-500 font-semibold bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                            Est. {item.yearOfEstablishment}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="px-6 py-4 text-gray-900 cursor-pointer hover:bg-blue-50/60 transition-colors rounded-lg group/contact"
                      onClick={() => openViewDrawer(item, "contacts")}
                      title="View Contacts"
                    >
                      {(() => {
                        const primaryContact = item.contacts?.find((c) => c.isPrimary) || item.contacts?.[0];
                        const displayEmail = primaryContact?.email || item.contactEmail;
                        const displayPhone = primaryContact?.phone;
                        if (!displayEmail && !displayPhone) {
                          return <div className="text-gray-400">-</div>;
                        }
                        return (
                          <>
                            {displayEmail && (
                              <div className="truncate max-w-[200px] text-[#007aff] group-hover/contact:underline font-medium text-[11px]">
                                {displayEmail}
                              </div>
                            )}
                            {displayPhone && (
                              <div className="text-[10px] text-gray-500 truncate max-w-[200px]">
                                {displayPhone}
                              </div>
                            )}
                          </>
                        );
                      })()}
                      {item.city && <div className="text-[10px] text-gray-400">{item.city}</div>}
                    </td>
                    <td className="px-6 py-4 text-gray-800">
                      <div className="font-semibold text-gray-800">{item.country || "-"}</div>
                      {item.yearOfEstablishment && (
                        <div className="text-[10px] text-gray-400 font-semibold mt-0.5">
                          Est. {item.yearOfEstablishment}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap gap-1.5 items-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openViewDrawer(item, "contacts");
                          }}
                          className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 hover:border-blue-200 rounded text-[10px] font-bold transition-colors cursor-pointer"
                          title="View Contacts"
                        >
                          {item.contacts?.length || 0} Contacts
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openViewDrawer(item, "products");
                          }}
                          className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 text-purple-600 border border-purple-100 hover:border-purple-200 rounded text-[10px] font-bold transition-colors cursor-pointer"
                          title="View Products"
                        >
                          {item.products?.length || 0} Products
                        </button>
                        {item.latestDnbReport && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openViewDrawer(item, "dnb");
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer hover:opacity-80 transition-opacity ${
                              item.latestDnbReport.riskFactor === "LOW"
                                ? "bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]"
                                : item.latestDnbReport.riskFactor === "MODERATE"
                                  ? "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]"
                                  : item.latestDnbReport.riskFactor === "HIGH"
                                    ? "bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]"
                                    : "bg-gray-100 text-gray-700 border-gray-200"
                            }`}
                            title={`Click to view D&B Section | PAYDEX: ${item.latestDnbReport.paydex ?? "—"} | Rating: ${item.latestDnbReport.dnbRating || "—"}`}
                          >
                            {item.latestDnbReport.riskFactor === "LOW"
                              ? "D&B: 🟢 Low"
                              : item.latestDnbReport.riskFactor === "MODERATE"
                                ? "D&B: 🟡 Moderate"
                                : item.latestDnbReport.riskFactor === "HIGH"
                                  ? "D&B: 🔴 High"
                                  : "D&B: ⚪ Saved"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-col gap-1.5">
                        {dueTodayCount > 0 && <span className="flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-50 border border-red-100 px-2 py-0.5 rounded w-max">🔴 {dueTodayCount} Due Today</span>}
                        {upcomingCount > 0 && <span className="flex items-center gap-1 text-[10px] font-bold text-yellow-700 bg-yellow-50 border border-yellow-200 px-2 py-0.5 rounded w-max">🟡 {upcomingCount} Upcoming</span>}
                        {completedCount > 0 && <span className="flex items-center gap-1 text-[10px] font-bold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded w-max">🟢 {completedCount} Completed</span>}
                        {dueTodayCount === 0 && upcomingCount === 0 && completedCount === 0 && <span className="text-[10px] text-gray-400 font-semibold">-</span>}
                      </div>
                    </td>
                    {canViewQuotation && (
                      <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openPartnerQuotationsDrawer && openPartnerQuotationsDrawer(item)}
                          className="px-2.5 py-1 bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200/80 rounded-lg text-[11px] font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs flex items-center gap-1.5"
                          title="View Partner Quotations"
                        >
                          <FileText className="h-3 w-3 text-violet-500" />
                          <span>{item.quotationCount ?? 0}</span>
                        </button>
                      </td>
                    )}
                    <td className="px-6 py-4">
                      {item.isActive ? (
                        <span className="px-2 py-0.5 bg-green-50 text-green-600 border border-green-100 rounded text-[10px] font-bold">
                          Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-600 border border-gray-200 rounded text-[10px] font-bold">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => { e.stopPropagation(); openViewDrawer(item, "overview"); }}
                        className="p-1 rounded-lg text-gray-500 hover:text-[#007aff] hover:bg-blue-50 transition-colors cursor-pointer"
                        title="View Details"
                      >
                        <Eye className="h-4 w-4 inline" />
                      </button>

                      <HasPermission permission="follow_up:create">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (typeof openFollowUpDrawer === 'function') openFollowUpDrawer(item);
                          }}
                          className="p-1 rounded-lg text-gray-500 hover:text-purple-600 hover:bg-purple-50 transition-colors cursor-pointer"
                          title="Follow Up"
                        >
                          <MessageCircle className="h-4 w-4 inline" />
                        </button>
                      </HasPermission>

                      {item.isActive ? (
                        <>
                          <HasPermission permission="partner:update">
                            <button
                              onClick={(e) => { e.stopPropagation(); openEditModal(item); }}
                              className="p-1 rounded-lg text-gray-500 hover:text-[#007aff] hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4 inline" />
                            </button>
                          </HasPermission>
                          <HasPermission permission="partner:delete">
                            <button
                              onClick={(e) => { e.stopPropagation(); setDeleteTarget(item); }}
                              className="p-1 rounded-lg text-gray-500 hover:text-orange-500 hover:bg-orange-50 transition-colors cursor-pointer"
                              title="Deactivate"
                            >
                              <Ban className="h-4 w-4 inline" />
                            </button>
                          </HasPermission>
                        </>
                      ) : (
                        <>
                          <HasPermission permission="partner:update">
                            <button
                              onClick={(e) => { e.stopPropagation(); setRestoreTarget(item); }}
                              className="p-1 rounded-lg text-gray-500 hover:text-green-600 hover:bg-green-50 transition-colors cursor-pointer"
                              title="Restore"
                            >
                              <RefreshCcw className="h-4 w-4 inline" />
                            </button>
                          </HasPermission>
                          <HasPermission permission="partner:force_delete">
                            <button
                              onClick={(e) => { e.stopPropagation(); setPermanentDeleteTarget(item); }}
                              className="p-1 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              title="Permanent Delete"
                            >
                              <ShieldAlert className="h-4 w-4 inline" />
                            </button>
                          </HasPermission>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={canViewQuotation ? 8 : 7} className="px-6 py-12 text-center text-gray-400 font-semibold">
                  No partners found.
                </td>
              </tr>
            );
          })()}
        </tbody>
      </table>
    </div>
  );
}

export default React.memo(PartnersTable);

