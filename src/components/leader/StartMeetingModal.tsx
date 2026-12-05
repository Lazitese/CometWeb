import { useEffect, useState } from "react";
import {
  CaretRight,
  CheckCircle,
  Compass,
  FileText,
  Play,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { LeaderService } from "@/services/leaderService";
import type { DiscussionTopic } from "@/services/reportService";
import { getPreciseLocation, type MeetingLocationInfo } from "@/lib/geo";
import { TopicDocumentModal } from "@/components/leader/TopicDocumentModal";

interface StartMeetingModalProps {
  open: boolean;
  topic: DiscussionTopic | null;
  onClose: () => void;
  onStarted: () => void;
}

export function StartMeetingModal({
  open,
  topic,
  onClose,
  onStarted,
}: StartMeetingModalProps) {
  const { currentGroup, member } = useAuth();
  const { locale } = useI18n();
  const [location, setLocation] = useState<MeetingLocationInfo | null>(null);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [starting, setStarting] = useState(false);
  const [docOpen, setDocOpen] = useState(false);

  const isAm = locale === "am";

  useEffect(() => {
    if (!open || !topic) return;

    setDetectingLoc(true);
    getPreciseLocation({ defaultWoreda: currentGroup?.woreda || "" })
      .then(setLocation)
      .finally(() => setDetectingLoc(false));
  }, [open, topic, currentGroup]);

  if (!open || !topic) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGroup || !member) return;
    setStarting(true);

    try {
      const loc =
        location ||
        (await getPreciseLocation({
          defaultWoreda: currentGroup.woreda || "",
        }));

      const res = await LeaderService.startMeeting({
        groupId: currentGroup.id,
        leaderId: member.id,
        title: topic.title,
        agenda: topic.description || "የሳምንቱ አጀንዳ እና የመገኘት ማረጋገጫ",
        latitude: loc.latitude,
        longitude: loc.longitude,
        locationName: loc.locationName,
        meetingType: "SCHEDULED",
        topicId: topic.id,
      });

      if (res.error) {
        toast.error(res.error);
      } else if (res.meetingId) {
        toast.success(
          isAm
            ? "ስብሰባው በተሳካ ሁኔታ ተጀምሯል!"
            : "Official meeting started successfully!",
        );
        onStarted();
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Prosperity Royal Blue Header */}
          <div className="bg-[#005894] text-white px-5 py-4 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0086D1] border border-white/20 text-white flex items-center justify-center shrink-0">
                <Play size={18} weight="fill" />
              </div>
              <div>
                <h3 className="text-base font-medium font-heading">
                  {isAm ? "ይፋዊ ስብሰባ አስጀምር" : "Start Official Session"}
                </h3>
                <p className="text-xs text-sky-100/80 mt-0.5">
                  {isAm
                    ? "በአስተዳዳሪ የተላከውን አጀንዳ በቀጥታ ያስጀምሩ"
                    : "Launch this Admin-assigned family session"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <form
            onSubmit={handleConfirm}
            className="p-5 sm:p-6 space-y-4 pb-safe sm:pb-6"
          >
            <div className="bg-[#F5F8FC] border border-slate-900/[0.06] rounded-xl p-4 space-y-3">
              <div>
                <div className="text-xs text-slate-500 mb-1">
                  {isAm ? "የውይይት ርዕስ" : "Official Topic"}
                </div>
                <div className="text-sm font-medium text-slate-900">
                  {topic.title}
                </div>
              </div>

              {topic.description && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    {isAm ? "አጀንዳ ነጥቦች" : "Agenda Notes"}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {topic.description}
                  </p>
                </div>
              )}

              {topic.document_url && (
                <button
                  type="button"
                  onClick={() => setDocOpen(true)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#E8F4FC] hover:bg-[#D6ECFA] border border-[#0077BE]/15 text-xs font-medium text-[#005F99] transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText size={16} weight="fill" className="shrink-0" />
                    <span className="truncate">
                      {topic.document_name ||
                        (isAm ? "የስብሰባው ሰነድ" : "Briefing document")}
                    </span>
                  </span>
                  <span className="shrink-0 underline">
                    {isAm ? "ሰነድ ክፈት" : "View doc"}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 bg-emerald-50/75 border border-emerald-200 rounded-xl p-3.5">
              <Compass
                size={20}
                color="#059669"
                weight="regular"
                className="shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-emerald-900">
                  {isAm ? "ቦታ እና ጂፒኤስ" : "Location & GPS"}
                </div>
                <div className="text-xs text-emerald-700 truncate tabular-nums">
                  {detectingLoc
                    ? isAm
                      ? "ጂፒኤስ በማረጋገጥ ላይ..."
                      : "Verifying GPS..."
                    : location?.latitude
                      ? `${location.locationName} (${location.latitude.toFixed(4)}° N, ${location.longitude.toFixed(4)}° E)`
                      : isAm
                        ? "ጂፒኤስ የለም"
                        : "Location ready"}
                </div>
              </div>
              {detectingLoc ? (
                <span className="w-4 h-4 border-2 border-emerald-300 border-t-emerald-700 rounded-full animate-spin" />
              ) : (
                <CheckCircle size={18} color="#059669" weight="fill" />
              )}
            </div>

            <button
              type="submit"
              disabled={starting || detectingLoc}
              className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] active:scale-[0.985] text-white font-medium text-sm flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 disabled:opacity-50"
            >
              {starting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>
                    {isAm ? "ስብሰባውን አረጋግጥና ጀምር" : "Confirm & Start Session"}
                  </span>
                  <CaretRight size={15} weight="bold" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <TopicDocumentModal
        doc={
          docOpen && topic.document_url
            ? {
                title: topic.title,
                documentUrl: topic.document_url,
                documentName: topic.document_name,
                documentMimeType: topic.document_mime_type,
              }
            : null
        }
        onClose={() => setDocOpen(false)}
      />
    </>
  );
}
