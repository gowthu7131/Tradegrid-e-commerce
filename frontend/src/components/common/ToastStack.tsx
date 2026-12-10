import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../store";
import { dismissToast } from "../../store/slices/uiSlice";

export function ToastStack() {
  const dispatch = useAppDispatch();
  const toasts = useAppSelector((s) => s.ui.toasts);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) =>
      setTimeout(() => {
        dispatch(dismissToast(t.id));
      }, 3600)
    );
    return () => timers.forEach(clearTimeout);
  }, [toasts, dispatch]);

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-[#262624] bg-ink px-4 py-3 text-canvas shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              {toast.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
              ) : toast.tone === "error" ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amberalert" />
              )}
              <div>
                <p className="text-xs font-bold text-white">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 font-data text-[11px] text-white/70">
                    {toast.description}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dispatch(dismissToast(toast.id))}
              className="text-white/50 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
