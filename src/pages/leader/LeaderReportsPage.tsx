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
        <span className="w-8 h-8 border-2 border-slate-300 border-t-[#0A3C6E] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Solid Brand Navy Summary Header */}
      <div className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-300">
            {currentGroup?.name || "የብልጽግና ቤተሰብ"}
            {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
          </div>
          <h1 className="text-xl sm:text-2xl font-medium font-heading mt-0.5">
            የቀረቡ ሪፖርቶች
          </h1>
          <p className="text-xs text-slate-300 mt-1 tabular-nums">
            እስካሁን የተላኩ {reports.length} የውይይት ሪፖርቶች
          </p>
        </div>

        <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#113B7B] border border-white/10 self-start sm:self-auto">
          <FileText size={20} weight="fill" className="text-[#E5B84B]" />
          <div>
            <div className="text-lg font-medium tabular-nums leading-none">
              {reports.length}
            </div>
            <div className="text-[11px] text-slate-200 mt-0.5">
              የተመዘገቡ ሪፖርቶች
            </div>
          </div>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-12 text-center space-y-2">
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
              className="text-left bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#113B7B]/45 overflow-hidden transition-colors flex flex-col justify-between group"
            >
              <div className="h-1 bg-[#113B7B]" />
              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-xs font-medium text-emerald-700">
                      <ShieldCheck size={13} weight="fill" />
                      <span>የፀደቀ</span>
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {new Date(item.report_date).toLocaleDateString("am-ET", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-medium text-slate-900 group-hover:text-[#113B7B] line-clamp-2 font-heading transition-colors">
                    {item.agenda_topic}
                  </h3>

                  {item.detected_headcount != null && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#113B7B] bg-[#EBF2FC] px-2.5 py-1 rounded-md tabular-nums">
                      <Camera size={13} weight="bold" />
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
                    <UsersThree size={15} weight="bold" className="text-[#113B7B]" />
                    <span>
                      {item.discussed_total_count} ተሳታፊ ·{" "}
                      {item.not_discussed_total_count} ቀሪ
                    </span>
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-[#EBF2FC] text-[#113B7B] group-hover:bg-[#113B7B] group-hover:text-white flex items-center justify-center transition-colors">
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
