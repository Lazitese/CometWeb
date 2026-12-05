import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Camera,
  DownloadSimple,
  FileText,
  ShieldCheck,
  UsersThree,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import {
  DiscussionReportService,
  type DiscussionReportRecord,
} from "@/services/reportService";
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
import { ReportDetailsModal } from "@/components/leader/ReportDetailsModal";

export function LeaderReportsPage() {
  const { currentGroup } = useAuth();
  const [selectedReport, setSelectedReport] =
    useState<DiscussionReportRecord | null>(null);

  const groupId = currentGroup?.id || "";

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["leader-reports", groupId],
    enabled: Boolean(groupId),
    queryFn: () => DiscussionReportService.getGroupReports(groupId),
  });

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center">
        <span className="w-8 h-8 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Prosperity Blue Header Card with Top-Right Logo */}
      <ProsperityHeaderCard
        title="የቀረቡ ሪፖርቶች"
        subtitle={
          <span className="tabular-nums">
            {currentGroup?.name ? `${currentGroup.name} · ` : ""}
            እስካሁን የተላኩ {reports.length} የውይይት ሪፖርቶች
          </span>
        }
        actions={
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-medium text-white tabular-nums">
            <FileText size={15} weight="regular" />
            <span>{reports.length} የተመዘገቡ ሪፖርቶች</span>
          </span>
        }
      />

      {reports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-12 text-center space-y-2 animate-card-enter">
          <FileText
            size={38}
            className="text-slate-300 mx-auto"
            weight="duotone"
          />
          <h3 className="text-base font-medium text-slate-700 font-heading">
            ምንም ሪፖርት የለም
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            ስብሰባዎችን አጠናቀው የቤተሰብ ቢጋር ሪፖርት ሲልኩ እዚህ በዝርዝር ይቀመጣሉ።
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reports.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedReport(item)}
              className="text-left bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#0077BE]/40 active:scale-[0.99] overflow-hidden transition-[border-color,transform] duration-150 flex flex-col justify-between group"
            >
              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                      <ShieldCheck size={14} weight="regular" />
                      <span>የፀደቀ</span>
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {new Date(item.report_date).toLocaleDateString("am-ET", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-medium text-slate-900 group-hover:text-[#0077BE] line-clamp-2 font-heading transition-colors">
                    {item.agenda_topic}
                  </h3>

                  {item.detected_headcount != null && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-[#F5F8FC] px-2.5 py-1 rounded-md tabular-nums">
                      <Camera size={13} weight="regular" />
                      <span>
                        AI {item.detected_headcount} / Attendance{" "}
                        {item.recorded_attendance_count ??
                          item.discussed_total_count}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-900/[0.06] text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <UsersThree size={15} weight="regular" className="text-slate-400" />
                    <span>
                      {item.discussed_total_count} ተሳታፊ ·{" "}
                      {item.not_discussed_total_count} ቀሪ
                    </span>
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-[#E8F4FC] text-[#0077BE] group-hover:bg-[#0077BE] group-hover:text-white flex items-center justify-center transition-colors">
                    <DownloadSimple size={15} weight="bold" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <ReportDetailsModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
      />
    </div>
  );
}
