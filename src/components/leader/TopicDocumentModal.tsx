import { useEffect, useRef, useState } from "react";
import {
  ArrowSquareOut,
  ArrowsClockwise,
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

export type DocumentKind =
  | "image"
  | "pdf"
  | "docx"
  | "text"
  | "office"
  | "other";

export function detectDocumentKind(
  documentUrl?: string | null,
  documentName?: string | null,
  documentMimeType?: string | null,
): DocumentKind {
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
    mime.includes(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ) ||
    /\.docx(\?|$)/.test(lowerUrl) ||
    lowerName.endsWith(".docx")
  ) {
    return "docx";
  }

  if (
    mime.startsWith("text/") ||
    /\.(txt|csv|md|log)(\?|$)/.test(lowerUrl) ||
    /\.(txt|csv|md|log)$/.test(lowerName)
  ) {
    return "text";
  }

  if (
    mime.includes("msword") ||
    mime.includes("powerpoint") ||
    mime.includes("presentation") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    /\.(doc|ppt|pptx|xls|xlsx|odt|rtf)(\?|$)/.test(lowerUrl) ||
    /\.(doc|ppt|pptx|xls|xlsx|odt|rtf)$/.test(lowerName)
  ) {
    return "office";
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
  if (kind === "docx" || kind === "office") {
    return <FileDoc size={size} weight={weight} className={className} />;
  }
  return <FileText size={size} weight={weight} className={className} />;
}

/**
 * Strips potentially unsafe markup before rendering converted Word HTML inline.
 */
function sanitizeMammothHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, "text/html");

  parsed
    .querySelectorAll("script, style, iframe, object, embed, link, meta, base, form")
    .forEach((node) => node.remove());

  parsed.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === "href" || name === "src" || name === "xlink:href") &&
        (val.startsWith("javascript:") ||
          val.startsWith("vbscript:") ||
          val.startsWith("data:text/html"))
      ) {
        el.removeAttribute(attr.name);
      }
    }
    if (el.tagName === "A" && el.getAttribute("href")) {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }
  });

  return parsed.body.innerHTML;
}

function PdfCanvasViewer({
  documentUrl,
  isAm,
  onFallbackError,
}: {
  documentUrl: string;
  isAm: boolean;
  onFallbackError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageCount, setPageCount] = useState(0);
  const [renderedCount, setRenderedCount] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [retrySeed, setRetrySeed] = useState(0);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth((prev) =>
          Math.abs(prev - el.clientWidth) >= 8 ? el.clientWidth : prev,
        );
      }
    };
    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);
    setPdfBuffer(null);

    fetch(documentUrl, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (!controller.signal.aborted) {
          setPdfBuffer(buf);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setFetchError(
          err instanceof Error ? err.message : "Failed to load PDF",
        );
        setLoading(false);
        onFallbackError();
      });

    return () => controller.abort();
  }, [documentUrl, retrySeed, onFallbackError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!pdfBuffer || !container) return;

    let cancelled = false;
    let pdfInstance: {
      numPages: number;
      getPage: (n: number) => Promise<{
        getViewport: (opts: { scale: number }) => { width: number; height: number };
        render: (opts: {
          canvasContext: CanvasRenderingContext2D;
          viewport: { width: number; height: number };
        }) => { promise: Promise<void>; cancel: () => void };
      }>;
      destroy: () => Promise<void> | void;
    } | null = null;
    const activeTasks: Array<{ cancel: () => void }> = [];

    (async () => {
      try {
        setLoading(true);
        const [pdfjsLib, workerMod] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"),
          import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
        ]);
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

        pdfInstance = await pdfjsLib.getDocument({
          data: new Uint8Array(pdfBuffer),
        }).promise;
        if (cancelled) {
          await pdfInstance.destroy();
          return;
        }

        setPageCount(pdfInstance.numPages);
        setRenderedCount(0);
        container.innerHTML = "";

        const targetWidth = Math.max(
          260,
          (containerWidth || container.clientWidth || 640) - 8,
        );
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfInstance.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfInstance.getPage(pageNum);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const cssScale = Math.min(2.2, targetWidth / baseViewport.width);
          const cssViewport = page.getViewport({ scale: cssScale });
          const renderViewport = page.getViewport({ scale: cssScale * dpr });

          const wrapper = document.createElement("div");
          wrapper.className =
            "bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden mx-auto";
          wrapper.style.width = `${Math.floor(cssViewport.width)}px`;

          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(renderViewport.width);
          canvas.height = Math.floor(renderViewport.height);
          canvas.style.width = `${Math.floor(cssViewport.width)}px`;
          canvas.style.height = `${Math.floor(cssViewport.height)}px`;
          canvas.className = "block max-w-full h-auto";

          const ctx = canvas.getContext("2d");
          if (!ctx) continue;

          wrapper.appendChild(canvas);
          container.appendChild(wrapper);

          const renderTask = page.render({
            canvasContext: ctx,
            viewport: renderViewport,
          });
          activeTasks.push(renderTask);
          await renderTask.promise;
          if (!cancelled) {
            setRenderedCount(pageNum);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setFetchError(
            err instanceof Error ? err.message : "Unable to render PDF",
          );
          onFallbackError();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      activeTasks.forEach((t) => {
        try {
          t.cancel();
        } catch {
          // ignore
        }
      });
      if (pdfInstance) {
        void pdfInstance.destroy();
      }
    };
  }, [pdfBuffer, containerWidth, onFallbackError]);

  if (fetchError) {
    return (
      <div className="p-6 text-center space-y-3">
        <p className="text-xs text-slate-600">
          {isAm
            ? "PDF ሰነዱን በቀጥታ መጫን አልተቻለም።"
            : "Could not render PDF inline directly."}
        </p>
        <button
          type="button"
          onClick={() => setRetrySeed((s) => s + 1)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0077BE] text-white text-xs font-medium hover:bg-[#005F99]"
        >
          <ArrowsClockwise size={13} weight="bold" />
          <span>{isAm ? "እንደገና ሞክር" : "Retry"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 space-y-3">
      {pageCount > 0 && (
        <div className="text-[11px] font-mono text-slate-500 text-center tabular-nums">
          {loading
            ? `${renderedCount}/${pageCount} ${isAm ? "ገጾች" : "pages"}`
            : `${pageCount} ${isAm ? "ገጾች" : "pages"}`}
        </div>
      )}
      {loading && renderedCount === 0 && (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-600">
          <span className="w-4 h-4 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
          <span>{isAm ? "PDF በመክፈት ላይ..." : "Rendering PDF..."}</span>
        </div>
      )}
      <div ref={containerRef} className="space-y-3 w-full" />
    </div>
  );
}

export function TopicDocumentModal({
  doc,
  onClose,
}: {
  doc: TopicDocumentPreview | null;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  const isAm = locale === "am";

  const [renderedHtml, setRenderedHtml] = useState<string | null>(null);
  const [renderedText, setRenderedText] = useState<string | null>(null);
  const [loadingInline, setLoadingInline] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [embedProvider, setEmbedProvider] = useState<"office" | "google">(
    "office",
  );
  const [pdfFallbackMode, setPdfFallbackMode] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const kind = doc
    ? detectDocumentKind(
        doc.documentUrl,
        doc.documentName,
        doc.documentMimeType,
      )
    : "other";

  useEffect(() => {
    setRenderedHtml(null);
    setRenderedText(null);
    setInlineError(null);
    setPdfFallbackMode(false);
    setEmbedProvider("office");

    if (!doc) return;
    if (kind !== "docx" && kind !== "text") {
      setLoadingInline(false);
      return;
    }

    const controller = new AbortController();
    setLoadingInline(true);

    (async () => {
      try {
        const res = await fetch(doc.documentUrl, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        if (kind === "docx") {
          const [buffer, mammothMod] = await Promise.all([
            res.arrayBuffer(),
            import("mammoth/mammoth.browser.min.js"),
          ]);
          const mammoth =
            typeof mammothMod.convertToHtml === "function"
              ? mammothMod
              : mammothMod.default;
          const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
          if (!controller.signal.aborted) {
            setRenderedHtml(sanitizeMammothHtml(result.value || ""));
          }
        } else {
          const text = await res.text();
          if (!controller.signal.aborted) {
            setRenderedText(text);
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setInlineError(
          err instanceof Error
            ? err.message
            : "Could not render document inline",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingInline(false);
        }
      }
    })();

    return () => controller.abort();
  }, [doc, kind, retryCount]);

  if (!doc) return null;

  const googleViewerUrl = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(doc.documentUrl)}`;
  const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(doc.documentUrl)}`;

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
                {isAm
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
          {kind === "image" ? (
            <div className="p-3 sm:p-4 flex items-center justify-center flex-1">
              <img
                src={doc.documentUrl}
                alt={doc.documentName || doc.title}
                className="max-w-full max-h-[62dvh] rounded-xl border border-slate-200 shadow-xs object-contain bg-white"
              />
            </div>
          ) : kind === "docx" ? (
            <div className="p-3 sm:p-5 flex-1">
              {loadingInline ? (
                <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-600">
                  <span className="w-4 h-4 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
                  <span>
                    {isAm ? "ሰነዱን በመክፈት ላይ..." : "Opening Word document..."}
                  </span>
                </div>
              ) : inlineError ? (
                <div className="flex-1 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
                    <span>
                      {isAm
                        ? "በቀጥታ መክፈት ስላልተቻለ በመስመር ላይ መመልከቻ ቀርቧል።"
                        : "Inline reader fallback active."}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRetryCount((c) => c + 1)}
                      className="inline-flex items-center gap-1 font-medium underline"
                    >
                      <ArrowsClockwise size={12} weight="bold" />
                      <span>{isAm ? "እንደገና ሞክር" : "Retry"}</span>
                    </button>
                  </div>
                  <iframe
                    src={embedProvider === "office" ? officeViewerUrl : googleViewerUrl}
                    title={doc.documentName || doc.title}
                    className="w-full flex-1 min-h-[300px] sm:min-h-[420px] border-0 bg-white rounded-xl"
                  />
                </div>
              ) : renderedHtml ? (
                <article
                  className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 sm:p-6 text-sm text-slate-800 leading-relaxed break-words max-w-full [&_h1]:text-lg [&_h1]:font-semibold [&_h1]:text-slate-900 [&_h1]:mb-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-slate-900 [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_a]:text-[#0077BE] [&_a]:underline [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_table]:block [&_table]:overflow-x-auto [&_th]:bg-slate-100 [&_th]:border [&_th]:border-slate-200 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-slate-200 [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs"
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200/80 p-6 text-center text-xs text-slate-500">
                  {isAm
                    ? "በዚህ ሰነድ ውስጥ የሚታይ ጽሑፍ አልተገኘም።"
                    : "No readable text found inside this document."}
                </div>
              )}
            </div>
          ) : kind === "text" ? (
            <div className="p-3 sm:p-5 flex-1">
              {loadingInline ? (
                <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-600">
                  <span className="w-4 h-4 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
                  <span>{isAm ? "በመጫን ላይ..." : "Loading document..."}</span>
                </div>
              ) : inlineError ? (
                <iframe
                  src={doc.documentUrl}
                  title={doc.documentName || doc.title}
                  className="w-full flex-1 min-h-[280px] sm:min-h-[420px] border-0 bg-white rounded-xl"
                />
              ) : (
                <pre className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 sm:p-5 text-xs sm:text-sm text-slate-800 font-sans whitespace-pre-wrap break-words leading-relaxed">
                  {renderedText ?? ""}
                </pre>
              )}
            </div>
          ) : kind === "pdf" ? (
            pdfFallbackMode ? (
              <iframe
                src={googleViewerUrl}
                title={doc.documentName || doc.title}
                className="w-full flex-1 min-h-[280px] sm:min-h-[420px] border-0 bg-white"
              />
            ) : (
              <PdfCanvasViewer
                documentUrl={doc.documentUrl}
                isAm={isAm}
                onFallbackError={() => setPdfFallbackMode(true)}
              />
            )
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="px-3 sm:px-4 py-2 bg-white/90 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  {isAm
                    ? "በመስመር ላይ መመልከቻ (ያለ ማውረድ)"
                    : "Inline document viewer"}
                </span>
                <div className="inline-flex items-center gap-1 bg-slate-100 rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setEmbedProvider("office")}
                    className={`px-2 py-0.5 rounded font-medium transition-colors ${
                      embedProvider === "office"
                        ? "bg-white text-[#005894] shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Office Viewer
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmbedProvider("google")}
                    className={`px-2 py-0.5 rounded font-medium transition-colors ${
                      embedProvider === "google"
                        ? "bg-white text-[#005894] shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Google Viewer
                  </button>
                </div>
              </div>
              <iframe
                src={embedProvider === "office" ? officeViewerUrl : googleViewerUrl}
                title={doc.documentName || doc.title}
                className="w-full flex-1 min-h-[280px] sm:min-h-[420px] border-0 bg-white"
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
              <span>{isAm ? "አውርድ" : "Download"}</span>
            </a>
            <a
              href={doc.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowSquareOut size={15} weight="bold" />
              <span>
                {isAm ? "በአዲስ መስኮት ክፈት" : "Open Fullscreen"}
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
