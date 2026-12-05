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
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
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
      {/* Prosperity Blue Header Card with Top-Right Logo */}
      <ProsperityHeaderCard
        title="የቤተሰብ አባላት"
        subtitle={
          <>
            {currentGroup?.name || "የብልጽግና ቤተሰብ"}
            {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
            {currentGroup?.union_name ? ` · ${currentGroup.union_name}` : ""}
          </>
        }
        actions={
          <button
            type="button"
            onClick={() => {
              if (!currentGroup) {
                toast.error("ይህ የሰብሳቢ አካውንት ከማንኛውም ቡድን ጋር አልተገናኘም።");
                return;
              }
              setShowRegister(true);
            }}
            className="h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-white hover:bg-sky-50 active:scale-[0.98] text-[#005F99] text-xs sm:text-sm font-medium shadow-sm transition-[background-color,transform] duration-150 shrink-0"
          >
            <UserPlus size={16} weight="regular" />
            <span>አባል መዝግብ</span>
          </button>
        }
      >
        <div className="rounded-xl bg-white/12 border border-white/20 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
              {isOptimal ? (
                <CheckCircle size={15} weight="fill" className="text-emerald-300" />
              ) : (
                <Warning size={15} weight="regular" className="text-[#F5C451]" />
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
              <span className="text-xs font-normal text-sky-100/80">
                / 35 ቋሚ አባላት
              </span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isOptimal ? "bg-emerald-400" : "bg-[#F5C451]"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="text-xs text-sky-50/85 leading-relaxed">
            {isUnder
              ? `ይህ የብልጽግና ቤተሰብ በሴቶች ክንፍ መስፈርት መሰረት ሙሉዕ እንዲሆን ቢያንስ 11 አባላት ያስፈልጉታል። አሁን ተጨማሪ ${11 - count} አባላትን መመዝገብ ይችላሉ።`
              : isOptimal
                ? "ይህ የብልጽግና ቤተሰብ በፓርቲው የሴቶች ክንፍ አደረጃጀት መስፈርት መሰረት የተሟላ ምጣኔ ላይ ይገኛል።"
                : "የአባላት ቁጥር 35 ስለበለጠ አዲሶቹን አባላት ወደ አዲስ ቤተሰብ ማሸጋገር ይመረጣል።"}
          </p>
        </div>
      </ProsperityHeaderCard>

      {/* Active Meeting Banner */}
      {activeMeeting && (
        <button
          type="button"
          onClick={() => navigate("/leader/dashboard")}
          className="w-full text-left bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="text-xs font-medium text-emerald-950 truncate">
            ቀጥታ ስብሰባ በሂደት ላይ: {activeMeeting.title}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
            <span>የመገኘት ማዕከል</span>
            <CaretRight size={13} weight="bold" />
          </span>
        </button>
      )}

      {/* Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 flex items-center gap-2.5 bg-white border border-slate-900/[0.08] focus-within:border-[#0077BE] rounded-lg px-3.5 h-10 max-w-md transition-colors">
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
          <span className="w-7 h-7 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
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
              className="bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#0077BE]/40 p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-mono text-slate-400 w-5 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#EBF5FF] text-[#0077BE] font-medium text-sm flex items-center justify-center shrink-0">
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
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#EBF5FF] hover:bg-[#DCEDFD] text-[#0077BE] text-[11px] font-medium transition-colors"
                    >
                      <Key size={12} weight="bold" />
                      <span>PIN መዝግብ</span>
                    </button>
                  )}

                  {item.phone_number && (
                    <a
                      href={`tel:${item.phone_number.replace(/\s+/g, "")}`}
                      className="w-8 h-8 rounded-lg bg-[#F5F8FC] hover:bg-[#0077BE] hover:text-white flex items-center justify-center text-[#00589E] transition-colors"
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
