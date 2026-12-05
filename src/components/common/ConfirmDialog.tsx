import { Warning, X } from "@phosphor-icons/react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "አረጋግጥ",
  cancelLabel = "ይቅር",
  variant = "primary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1D33]/55 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise">
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  variant === "danger"
                    ? "bg-red-50 text-red-600 border border-red-200/80"
                    : "bg-[#EBF2FC] text-[#113B7B]"
                }`}
              >
                <Warning size={18} weight="bold" />
              </div>
              <h3 className="text-base font-medium text-slate-900 font-heading">
                {title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="w-8 h-8 rounded-lg bg-[#F5F7FA] hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">{message}</p>

          <div className="flex items-center gap-3 pt-2 pb-safe sm:pb-0">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="flex-1 h-10 px-4 rounded-lg border border-slate-900/12 bg-white text-slate-700 font-medium text-sm hover:bg-[#F5F7FA] transition-colors disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className={`flex-1 h-10 px-4 rounded-lg font-medium text-sm text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2 ${
                variant === "danger"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-[#113B7B] hover:bg-[#0D2F64]"
              }`}
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                confirmLabel
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
