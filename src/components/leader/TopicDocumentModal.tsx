import {
  ArrowSquareOut,
  DownloadSimple,
  FileDoc,
  FilePdf,
  FileText,
  X,
} from "@phosphor-icons/react";
import { useI18n } from "@/contexts/I18nContext";

export interface TopicDocumentPreview {
  title: string;
  documentUrl: string;
  documentName?: string | null;
  documentMimeType?: string | null;
}

export function detectDocumentKind(
  documentUrl?: string | null,
  documentName?: string | null,
  documentMimeType?: string | null,
): "image" | "pdf" | "word" | "other" {
  const mime = (documentMimeType || "").toLowerCase();
  const lowerUrl = (documentUrl || "").toLowerCase();
  const lowerName = (documentName || "").toLowerCase();

  if (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)(\?|$)/.test(lowerUrl) ||
    /\.(png|jpe?g|webp|gif)$/.test(lowerName)
  ) {
    return "image";
  }

  if (
    mime.includes("pdf") ||
    /\.pdf(\?|$)/.test(lowerUrl) ||
    lowerName.endsWith(".pdf")
  ) {
    return "pdf";
  }

  if (
    mime.includes("word") ||
    mime.includes("document") ||
    /\.(docx?|odt|rtf)(\?|$)/.test(lowerUrl) ||
    /\.(docx?|odt|rtf)$/.test(lowerName)
  ) {
    return "word";
  }

  return "other";
}

export function AttachmentFileIcon({
  documentUrl,
  documentName,
  documentMimeType,
  size = 16,
  weight = "fill",
  className,
}: {
  documentUrl?: string | null;
  documentName?: string | null;
  documentMimeType?: string | null;
  size?: number;
  weight?: "regular" | "fill" | "bold";
  className?: string;
}) {
  const kind = detectDocumentKind(documentUrl, documentName, documentMimeType);
  if (kind === "pdf") {
    return <FilePdf size={size} weight={weight} className={className} />;
  }
  if (kind === "word") {
    return <FileDoc size={size} weight={weight} className={className} />;
  }
  return <FileText size={size} weight={weight} className={className} />;
}

export function TopicDocumentModal({
  doc,
  onClose,
}: {
  doc: TopicDocumentPreview | null;
  onClose: () => void;
}) {
  const { locale } = useI18n();

  if (!doc) return null;

  const docKind = detectDocumentKind(
    doc.documentUrl,
    doc.documentName,
    doc.documentMimeType,
  );
  const mime = (doc.documentMimeType || "").toLowerCase();
  const lowerUrl = doc.documentUrl.toLowerCase();
  const lowerName = (doc.documentName || "").toLowerCase();

  const isImage = docKind === "image";
  const isPdf = docKind === "pdf";

  const isText =
    mime.startsWith("text/") ||
    /\.txt(\?|$)/.test(lowerUrl) ||
    lowerName.endsWith(".txt");

  const googleViewerUrl = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(doc.documentUrl)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200/80 animate-sheet-rise">
        {/* Prosperity Royal Blue Header */}
        <div className="bg-[#005894] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0086D1] border border-white/20 flex items-center justify-center shrink-0">
              <AttachmentFileIcon
                documentUrl={doc.documentUrl}
                documentName={doc.documentName}
                documentMimeType={doc.documentMimeType}
                size={18}
                weight="fill"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-sky-100/80 truncate">
                {locale === "am"
                  ? "ከአስተዳዳሪ የተላከ የስብሰባ ሰነድ"
                  : "Official Admin Briefing Document"}
              </div>
              <h3 className="text-sm sm:text-base font-medium truncate font-heading">
                {doc.documentName || doc.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 transition-colors"
            aria-label="Close document"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {/* Viewer Surface */}
        <div className="flex-1 min-h-0 bg-[#F4F8FC] overflow-auto flex flex-col">
          {isImage ? (
            <div className="p-3 sm:p-4 flex items-center justify-center flex-1">
              <img
                src={doc.documentUrl}
                alt={doc.documentName || doc.title}
                className="max-w-full max-h-[60dvh] rounded-xl border border-slate-200 shadow-xs object-contain bg-white"
              />
            </div>
          ) : isPdf || isText ? (
            <iframe
              src={doc.documentUrl}
              title={doc.documentName || doc.title}
              className="w-full flex-1 min-h-[260px] sm:min-h-[420px] border-0 bg-white"
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <iframe
                src={googleViewerUrl}
                title={doc.documentName || doc.title}
                className="w-full flex-1 min-h-[260px] sm:min-h-[420px] border-0 bg-white"
              />
            </div>
          )}
        </div>

        {/* Bottom Action Bar */}
        <div className="p-3.5 sm:p-4 pb-safe sm:pb-4 bg-white border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-500 truncate min-w-0">
            {doc.title}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={doc.documentUrl}
              download={doc.documentName || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <DownloadSimple size={15} weight="bold" />
              <span>{locale === "am" ? "አውርድ" : "Download"}</span>
            </a>
            <a
              href={doc.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowSquareOut size={15} weight="bold" />
              <span>
                {locale === "am" ? "በአዲስ መስኮት ክፈት" : "Open Fullscreen"}
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
