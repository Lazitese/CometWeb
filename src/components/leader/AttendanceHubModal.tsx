import { useMemo, useState } from "react";
import {
  CheckCircle,
  Key,
  MagnifyingGlass,
  Phone,
  QrCode,
  Stop,
  X,
} from "@phosphor-icons/react";
import type { GroupMemberItem } from "@/services/leaderService";

export interface AttendanceStatusEntry {
  status: string;
  method?: string;
  checkedInAt?: string;
}

interface AttendanceHubModalProps {
  open: boolean;
  roster: GroupMemberItem[];
  attendanceMap: Record<string, AttendanceStatusEntry>;
  onClose: () => void;
  onSelectPinMember: (member: GroupMemberItem) => void;
  onOpenQr: () => void;
  onRequestEndMeeting: () => void;
}

export function AttendanceHubModal({
  open,
  roster,
  attendanceMap,
  onClose,
  onSelectPinMember,
  onOpenQr,
  onRequestEndMeeting,
}: AttendanceHubModalProps) {
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"ALL" | "WAITING" | "VERIFIED">(
    "ALL",
  );

  const stats = useMemo(() => {
    let pinCount = 0;
    let qrCount = 0;
    let verified = 0;

    for (const m of roster) {
      const att = attendanceMap[m.id];
      if (att?.status === "CHECKED_IN" || att?.status === "COMPLETED") {
        verified++;
        if (att.method === "QR_GPS") qrCount++;
        else pinCount++;
      }
    }

    return {
      total: roster.length,
      verified,
      waiting: Math.max(0, roster.length - verified),
      pinCount,
      qrCount,
    };
  }, [roster, attendanceMap]);

  const filtered = useMemo(() => {
    return roster.filter((m) => {
      const att = attendanceMap[m.id];
      const isVerified =
        att?.status === "CHECKED_IN" || att?.status === "COMPLETED";

      if (filterTab === "WAITING" && isVerified) return false;
      if (filterTab === "VERIFIED" && !isVerified) return false;

      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          m.full_name.toLowerCase().includes(q) ||
          m.unique_member_id.toLowerCase().includes(q) ||
          (m.phone_number || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [roster, attendanceMap, filterTab, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prosperity Royal Blue Header */}
        <div className="bg-[#005894] text-white px-5 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0086D1] border border-white/20 flex items-center justify-center shrink-0">
              <CheckCircle size={18} color="#34D399" weight="fill" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-medium font-heading truncate">
                የአባላት መገኘት ማረጋገጫ ማዕከል
              </h3>
              <p className="text-xs text-sky-100/80 truncate">
                በባለ 4 አሃዝ PIN ወይም በስማርትፎን QR ኮድ መገኘት ያረጋግጡ
              </p>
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* 2 Verification Channels */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5">
              <div className="flex items-center justify-between mb-1">
                <Key size={16} color="#059669" weight="bold" />
                <span className="text-xl font-medium text-emerald-700 tabular-nums font-heading">
                  {stats.pinCount}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-900">
                1. በባለ 4 አሃዝ PIN
              </div>
              <div className="text-[11px] text-slate-500">
                አባሉ PIN በማስገባት
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenQr}
              className="text-left rounded-xl border border-[#0077BE]/15 bg-[#E8F4FC] hover:bg-[#D6ECFA] p-3.5 transition-colors"
            >
              <div className="flex items-center justify-between mb-1">
                <QrCode size={16} color="#0077BE" weight="bold" />
                <span className="text-xl font-medium text-[#0077BE] tabular-nums font-heading">
                  {stats.qrCount}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-900">
                2. በስማርትፎን QR
              </div>
              <div className="text-[11px] text-[#005F99] font-medium">
                QR ለማሳየት ይጫኑ →
              </div>
            </button>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 flex items-center gap-2 bg-[#F5F8FC] border border-slate-900/[0.08] focus-within:bg-white focus-within:border-[#0077BE] rounded-lg px-3 h-10 transition-colors">
              <MagnifyingGlass size={15} className="text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="በስም፣ ስልክ ወይም መለያ ፈልግ"
                className="flex-1 bg-transparent text-sm text-slate-900 outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={14} weight="bold" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1 bg-[#F5F8FC] p-1 rounded-lg border border-slate-900/[0.08] shrink-0">
              {(
                [
                  { id: "ALL", label: `ሁሉም (${stats.total})` },
                  { id: "WAITING", label: `እየጠበቁ (${stats.waiting})` },
                  { id: "VERIFIED", label: `የተረጋገጡ (${stats.verified})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 h-8 rounded-md text-xs font-medium whitespace-nowrap tabular-nums transition-colors ${
                    filterTab === tab.id
                      ? "bg-[#0077BE] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Roster Grid */}
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              ምንም የተገኘ አባል የለም
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((item) => {
                const att = attendanceMap[item.id];
                const isVerified =
                  att?.status === "CHECKED_IN" || att?.status === "COMPLETED";

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                      isVerified
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-slate-900/[0.08] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center font-medium text-xs shrink-0 ${
                            isVerified
                              ? "bg-emerald-700 text-white"
                              : "bg-[#E8F4FC] text-[#0077BE]"
                          }`}
                        >
                          {item.full_name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {item.full_name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate tabular-nums">
                            {item.unique_member_id}
                            {item.phone_number ? ` • ${item.phone_number}` : ""}
                          </div>
                        </div>
                      </div>

                      {isVerified && (
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium inline-flex items-center gap-1 shrink-0 ${
                            att?.method === "QR_GPS"
                              ? "bg-[#E8F4FC] text-[#005F99]"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {att?.method === "QR_GPS" ? (
                            <>
                              <QrCode size={12} weight="bold" />
                              <span>በስልክ QR</span>
                            </>
                          ) : (
                            <>
                              <Key size={12} weight="bold" />
                              <span>በPIN</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    {!isVerified && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectPinMember(item)}
                          className="h-9 px-3 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Key size={14} weight="bold" />
                          <span>{item.has_pin ? "በ4-አሃዝ PIN" : "PIN ፍጠር"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenQr}
                          className="h-9 px-3 rounded-lg bg-[#F5F8FC] hover:bg-slate-200/70 text-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Phone size={14} weight="bold" />
                          <span>በስልክ QR</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 pb-safe sm:pb-4 border-t border-slate-900/[0.08] bg-[#F5F8FC] grid grid-cols-2 gap-3 shrink-0">
          <button
            type="button"
            onClick={onRequestEndMeeting}
            className="h-10 px-4 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-600 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Stop size={15} weight="bold" />
            <span>ስብሰባ አጠናቅ (ካሜራ)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg bg-[#005894] hover:bg-[#0077BE] text-white font-medium text-xs flex items-center justify-center gap-1.5 tabular-nums transition-colors"
          >
            <CheckCircle size={15} weight="bold" />
            <span>
              ዝጋ ({stats.verified}/{stats.total})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
