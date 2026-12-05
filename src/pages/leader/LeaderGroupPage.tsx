import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CaretRight,
  CheckCircle,
  Key,
  MagnifyingGlass,
  PhoneCall,
  UserPlus,
  UsersThree,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { LeaderService, type GroupMemberItem } from "@/services/leaderService";
import { RegisterMemberModal } from "@/components/leader/RegisterMemberModal";
import { MemberPinModal } from "@/components/leader/MemberPinModal";

export function LeaderGroupPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentGroup } = useAuth();

  const [search, setSearch] = useState("");
  const [showRegister, setShowRegister] = useState(false);
  const [pinTarget, setPinTarget] = useState<GroupMemberItem | null>(null);

  const groupId = currentGroup?.id || "";

  const { data, isLoading } = useQuery({
    queryKey: ["leader-group-roster", groupId],
    enabled: Boolean(groupId),
    queryFn: async () => {
      const [roster, activeMeetings] = await Promise.all([
        LeaderService.getGroupRoster(groupId),
        LeaderService.getActiveMeetings(groupId),
      ]);
      return { roster, activeMeeting: activeMeetings[0] || null };
    },
  });

  const members = data?.roster || [];
  const activeMeeting = data?.activeMeeting || null;

  const filtered = useMemo(() => {
    if (!search.trim()) return members;
    const q = search.toLowerCase().trim();
    return members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.unique_member_id.toLowerCase().includes(q) ||
        (m.phone_number || "").toLowerCase().includes(q),
    );
  }, [members, search]);

  const count = members.length;
  const isUnder = count < 11;
  const isOptimal = count >= 11 && count <= 35;
  const isOver = count > 35;
  const pct = Math.min(Math.round((count / 35) * 100), 100);

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["leader-group-roster", groupId],
    });
    queryClient.invalidateQueries({ queryKey: ["leader-dashboard", groupId] });
  };

  return (
    <div className="space-y-5">
      {/* Solid Navy Group Header & 11-35 Compliance Hero */}
      <div className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-300">
              {currentGroup?.name || "የብልጽግና ቤተሰብ"}
              {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
              {currentGroup?.union_name ? ` · ${currentGroup.union_name}` : ""}
            </div>
            <h1 className="text-xl sm:text-2xl font-medium font-heading mt-0.5">
              የቤተሰብ አባላት
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!currentGroup) {
                toast.error("ይህ የሰብሳቢ አካውንት ከማንኛውም ቡድን ጋር አልተገናኘም።");
                return;
              }
              setShowRegister(true);
            }}
            className="h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-white hover:bg-slate-100 text-[#0B1D33] text-xs sm:text-sm font-medium transition-colors shrink-0"
          >
            <UserPlus size={16} weight="bold" />
            <span>አባል መዝግብ</span>
          </button>
        </div>

        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100">
              {isOptimal ? (
                <CheckCircle size={15} weight="fill" className="text-emerald-400" />
              ) : (
                <Warning size={15} weight="bold" className="text-[#E5B84B]" />
              )}
              <span>
                {isOptimal
                  ? "ትክክለኛ የአባላት ምጣኔ (11 – 35)"
                  : isUnder
                    ? "ተጨማሪ አባላት ያስፈልጋል (ቢያንስ 11)"
                    : "የቤተሰብ ጣሪያ አልፏል (ከፍተኛ 35)"}
              </span>
            </span>

            <div className="text-sm font-medium text-white tabular-nums">
              {count}{" "}
              <span className="text-xs font-normal text-slate-300">
                / 35 ቋሚ አባላት
              </span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                isOptimal
                  ? "bg-emerald-400"
                  : isUnder
                    ? "bg-[#E5B84B]"
                    : "bg-blue-300"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {isUnder
              ? `ይህ የብልጽግና ቤተሰብ በሴቶች ክንፍ መስፈርት መሰረት ሙሉዕ እንዲሆን ቢያንስ 11 አባላት ያስፈልጉታል። አሁን ተጨማሪ ${11 - count} አባላትን መመዝገብ ይችላሉ።`
              : isOptimal
                ? "ይህ የብልጽግና ቤተሰብ በፓርቲው የሴቶች ክንፍ አደረጃጀት መስፈርት መሰረት የተሟላ ምጣኔ ላይ ይገኛል።"
                : "የአባላት ቁጥር 35 ስለበለጠ አዲሶቹን አባላት ወደ አዲስ ቤተሰብ ማሸጋገር ይመረጣል።"}
          </p>
        </div>
      </div>

      {/* Active Meeting Banner */}
      {activeMeeting && (
        <button
          type="button"
          onClick={() => navigate("/leader/dashboard")}
          className="w-full text-left bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
            <span className="text-xs font-medium text-emerald-950 truncate">
              ቀጥታ ስብሰባ በሂደት ላይ: {activeMeeting.title}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
            <span>የመገኘት ማዕከል</span>
            <CaretRight size={13} weight="bold" />
          </span>
        </button>
      )}

      {/* Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 flex items-center gap-2.5 bg-white border border-slate-900/[0.08] focus-within:border-[#113B7B] rounded-lg px-3.5 h-10 max-w-md transition-colors">
          <MagnifyingGlass size={16} className="text-slate-400" weight="bold" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="በስም፣ ስልክ ወይም መለያ ፈልግ"
            className="flex-1 bg-transparent text-sm outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-slate-400 hover:text-slate-600"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          አጠቃላይ {filtered.length} አባላት
        </div>
      </div>

      {/* Roster Grid */}
      {isLoading ? (
        <div className="py-16 flex justify-center">
          <span className="w-7 h-7 border-2 border-slate-300 border-t-[#113B7B] rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-12 text-center space-y-2">
          <UsersThree
            size={36}
            className="text-slate-300 mx-auto"
            weight="duotone"
          />
          <div className="text-sm font-medium text-slate-700">
            {search ? "የተገኘ አባል የለም" : "ምንም አባል አልተመዘገበም"}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item, idx) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#113B7B]/40 p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-mono text-slate-400 w-5 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] font-medium text-sm flex items-center justify-center shrink-0">
                    {item.full_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.full_name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate tabular-nums">
                      {item.role_in_family || "ቋሚ አባል"} · {item.unique_member_id}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-xs font-medium text-emerald-700 tabular-nums shrink-0">
                  {item.attendance_rate}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-900/[0.06]">
                <span className="text-xs text-slate-500 truncate tabular-nums">
                  {item.phone_number || "ስልክ የለም"}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.has_pin ? (
                    <span className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[11px] font-medium">
                      <Key size={12} weight="bold" />
                      <span>PIN አለ</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPinTarget(item)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#EBF2FC] hover:bg-[#DFEAFB] text-[#113B7B] text-[11px] font-medium transition-colors"
                    >
                      <Key size={12} weight="bold" />
                      <span>PIN መዝግብ</span>
                    </button>
                  )}

                  {item.phone_number && (
                    <a
                      href={`tel:${item.phone_number.replace(/\s+/g, "")}`}
                      className="w-8 h-8 rounded-lg bg-[#F5F7FA] hover:bg-[#113B7B] hover:text-white flex items-center justify-center text-[#0B1D33] transition-colors"
                      title="Call member"
                    >
                      <PhoneCall size={14} weight="bold" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <RegisterMemberModal
        open={showRegister}
        groupId={groupId}
        woredaDefault={currentGroup?.woreda || ""}
        currentMemberCount={count}
        onClose={() => setShowRegister(false)}
        onSuccess={() => {
          setShowRegister(false);
          refresh();
        }}
      />

      <MemberPinModal
        open={Boolean(pinTarget)}
        member={pinTarget}
        onClose={() => setPinTarget(null)}
        onVerified={() => {
          setPinTarget(null);
          refresh();
        }}
      />
    </div>
  );
}
