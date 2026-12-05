import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle,
  ClockCountdown,
  FileText,
  SignIn,
  SignOut,
  XCircle,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { formatEthiopianDate } from "@/lib/ethiopianDate";
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
import { MemberService } from "@/services/memberService";

export function MemberHistoryPage() {
  const { member } = useAuth();
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<
    "ALL" | "COMPLETED" | "INCOMPLETE" | "ABSENT"
  >("ALL");

  const { data: history = [], isLoading } = useQuery({
    queryKey: ["member-history", member?.id],
    enabled: Boolean(member?.id),
    queryFn: () => MemberService.getAttendanceHistory(member!.id),
  });

  const filtered = history.filter((item) =>
    filter === "ALL" ? true : item.status === filter,
  );

  const filters = [
    { key: "ALL", label: "ሁሉም (All)" },
    { key: "COMPLETED", label: "ተገኝቷል (Present)" },
    { key: "INCOMPLETE", label: "በከፊል (Incomplete)" },
    { key: "ABSENT", label: "አልተገኘም (Absent)" },
  ] as const;

  return (
    <div className="space-y-5">
      <ProsperityHeaderCard title={t.historyTitle} />

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
              filter === f.key
                ? "bg-[#0077BE] text-white border-[#0077BE]"
                : "bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center">
          <span className="w-7 h-7 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center space-y-2 shadow-xs">
          <FileText
            size={36}
            className="text-slate-300 mx-auto"
            weight="duotone"
          />
          <p className="text-sm font-semibold text-slate-600">
            {t.noHistoryRecords}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isCompleted = item.status === "COMPLETED";
            const isIncomplete = item.status === "INCOMPLETE";
            const isAbsent = item.status === "ABSENT";
            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate font-heading">
                      {item.meeting_title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {formatEthiopianDate(item.meeting_date, {
                        lang: locale,
                        includeEra: true,
                      })}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                      isCompleted
                        ? "text-emerald-700"
                        : isIncomplete
                          ? "text-[#B87D0B]"
                          : "text-red-600"
                    }`}
                  >
                    {isCompleted && <CheckCircle size={14} weight="fill" />}
                    {isIncomplete && <ClockCountdown size={14} weight="fill" />}
                    {isAbsent && <XCircle size={14} weight="fill" />}
                    <span>
                      {isCompleted
                        ? "ተገኝቷል"
                        : isIncomplete
                          ? "በከፊል"
                          : "አልተገኘም"}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center shrink-0">
                      <SignIn size={14} weight="bold" />
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">መግቢያ</div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {item.check_in_at || "—"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <SignOut size={14} weight="bold" />
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">መውጫ</div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {item.check_out_at || "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
