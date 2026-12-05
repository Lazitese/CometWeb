import { useEffect, useState } from "react";
import {
  Camera,
  CheckCircle,
  DownloadSimple,
  FileText,
  ShieldCheck,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { formatEthiopianDate } from "@/lib/ethiopianDate";
import {
  downloadDiscussionReportPdf,
  type ReportPdfAttendee,
} from "@/lib/pdfGenerator";
import type { DiscussionReportRecord } from "@/services/reportService";

interface ReportDetailsModalProps {
  report: DiscussionReportRecord | null;
  onClose: () => void;
}

export function ReportDetailsModal({
  report,
  onClose,
}: ReportDetailsModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [attendance, setAttendance] = useState<ReportPdfAttendee[]>([]);

  useEffect(() => {
    if (!report?.meeting_id) {
      setAttendance([]);
      return;
    }

    supabase
      .from("attendance_records")
      .select("status, members(full_name)")
      .eq("meeting_id", report.meeting_id)
      .then(({ data }) => {
        if (!data) return;
        const list = data.map((d: any) => ({
          name: d.members?.full_name || "የቤተሰብ አባል",
          status: d.status,
        }));
        list.sort((a, b) =>
          a.status === "COMPLETED" || a.status === "CHECKED_IN" ? -1 : 1,
        );
        setAttendance(list);
      });
  }, [report]);

  if (!report) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadDiscussionReportPdf(report, attendance);
      toast.success("PDF ሪፖርቱ ወርዷል!");
    } catch {
      toast.error("ፒዲኤፍ ማዘጋጀት አልተቻለም (Failed to generate PDF)");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prosperity Royal Blue Header */}
        <div className="bg-[#005894] text-white px-5 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0086D1] border border-white/20 flex items-center justify-center text-white shrink-0">
              <FileText size={18} weight="bold" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-medium font-heading truncate">
                የውይይት ሪፖርት ማህደር
              </h3>
              <div className="flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle size={13} weight="fill" />
                <span>የፀደቀ ሪፖርት ሰነድ</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-sm">
          <div className="bg-[#E8F4FC] border border-[#0077BE]/15 rounded-xl p-4">
            <div className="text-xs text-[#005F99] mb-1">
              የአጀንዳው ርዕስ
            </div>
            <div className="text-base font-medium text-slate-900 font-heading">
              {report.agenda_topic}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-900/[0.08]">
              <div className="text-slate-500 mb-0.5">ክፍለ ከተማ / ወረዳ</div>
              <div className="font-medium text-slate-900">
                {report.subcity} • {report.institution_name}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-900/[0.08]">
              <div className="text-slate-500 mb-0.5">የሪፖርቱ ቀን / ዓ.ም</div>
              <div className="font-medium text-slate-900 tabular-nums">
                {formatEthiopianDate(report.report_date, {
                  lang: "am",
                  includeEra: true,
                })}{" "}
                ({report.year})
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="text-emerald-700 mb-0.5">በውይይቱ የተሳተፉ</div>
              <div className="font-medium text-emerald-900 tabular-nums">
                {report.discussed_male_count} ወንድ፣{" "}
                {report.discussed_female_count} ሴት፣ አጠቃላይ{" "}
                {report.discussed_total_count} አባላት
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-red-50/55 border border-red-200">
              <div className="text-red-700 mb-0.5">ያልተሳተፉ አባላት</div>
              <div className="font-medium text-red-900 tabular-nums">
                {report.not_discussed_total_count > 0
                  ? `${report.not_discussed_male_count} ወንድ፣ ${report.not_discussed_female_count} ሴት፣ አጠቃላይ ${report.not_discussed_total_count}`
                  : "ሁሉም አባላት ተሳትፈዋል"}
              </div>
            </div>
          </div>

          {/* Live Camera Headcount Proof */}
          {report.live_verification_photo_url && (
            <div className="rounded-xl border border-slate-900/[0.08] bg-[#F5F8FC] p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 font-medium text-xs text-slate-900">
                  <Camera size={16} weight="bold" className="text-[#0077BE]" />
                  <span>የቀጥታ ካሜራ የሰው ብዛት ማረጋገጫ</span>
                </div>
                {report.headcount_match_status === "MATCHED" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-medium">
                    <ShieldCheck size={14} weight="fill" />
                    ተዛምዷል (±2)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#FEF8EC] border border-amber-200 text-[#B87D0B] text-xs font-medium">
                    <Warning size={14} weight="fill" />
                    ልዩነት ተመዝግቧል
                  </span>
                )}
              </div>
              <img
                src={report.live_verification_photo_url}
                alt="Live crowd proof"
                className="w-full max-h-64 object-cover rounded-lg border border-slate-900/[0.08]"
              />
              <div className="text-xs text-slate-600 tabular-nums">
                በAI የተቆጠረ: <b>{report.detected_headcount ?? "-"}</b> • በPIN/QR
                የተመዘገበ:{" "}
                <b>
                  {report.recorded_attendance_count ??
                    report.discussed_total_count}
                </b>{" "}
                • ልዩነት: <b>{report.headcount_difference ?? "-"}</b>
              </div>
            </div>
          )}

          {[
            { title: "1. መግቢያ", body: report.introduction },
            { title: "2. ጠንካራ ጎኖች", body: report.main_ideas_strengths },
            { title: "3. ደካማ ጎኖች / እጥረቶች", body: report.main_ideas_weaknesses },
            { title: "4. የተነሱ ጥያቄዎች", body: report.questions_raised },
            { title: "5. ልዩነት የታየባቸው ሀሳቦች", body: report.dissenting_opinions },
            {
              title: "6. አጠቃላይ አዝማሚያ",
              body: `አዎንታዊ: ${report.trend_positive || "-"}\nአሉታዊ: ${report.trend_negative || "-"}`,
            },
            { title: "7. ማጠቃለያ እና ስምምነቶች", body: report.conclusion_agreements },
            { title: "8. የውሳኔ አቅጣጫዎች", body: report.summary },
          ].map((sec) => (
            <div key={sec.title} className="space-y-1">
              <h4 className="text-xs font-medium text-slate-700">{sec.title}</h4>
              <div className="p-3 rounded-xl bg-[#F5F8FC] border border-slate-900/[0.08] text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                {sec.body || "-"}
              </div>
            </div>
          ))}

          {attendance.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-slate-700 tabular-nums">
                9. የአባላት ተሳትፎ ዝርዝር ({attendance.length})
              </h4>
              <div className="rounded-xl border border-slate-900/[0.08] divide-y divide-slate-900/[0.06] overflow-hidden">
                {attendance.map((att, idx) => {
                  const ok =
                    att.status === "COMPLETED" || att.status === "CHECKED_IN";
                  return (
                    <div
                      key={idx}
                      className="px-4 py-2.5 flex items-center justify-between text-xs bg-white"
                    >
                      <span className="font-medium text-slate-800">
                        {att.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          ok
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-600"
                        }`}
                      >
                        {ok ? "ተገኝተዋል" : "ቀሪ"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 pb-safe sm:pb-4 border-t border-slate-900/[0.08] bg-[#F5F8FC] shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {downloading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <DownloadSimple size={17} weight="bold" />
                <span>ፒዲኤፍ አውርድ</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
