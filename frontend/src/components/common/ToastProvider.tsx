"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
} from "lucide-react";

export type ToastTone = "success" | "info" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  hash?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  const toneStyles: Record<
    ToastTone,
    { ring: string; iconBg: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    success: {
      ring: "border-emerald-200 bg-white",
      iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
      Icon: CheckCircle2,
    },
    info: {
      ring: "border-blue-200 bg-white",
      iconBg: "bg-blue-50 text-blue-700 border-blue-200",
      Icon: Info,
    },
    warning: {
      ring: "border-amber-200 bg-white",
      iconBg: "bg-amber-50 text-amber-700 border-amber-200",
      Icon: AlertTriangle,
    },
    error: {
      ring: "border-rose-200 bg-white",
      iconBg: "bg-rose-50 text-rose-700 border-rose-200",
      Icon: ShieldAlert,
    },
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2.5 pointer-events-none px-4 sm:px-0"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = toneStyles[t.tone];
            const Icon = cfg.Icon;
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className={`pointer-events-auto rounded-xl border ${cfg.ring} p-3.5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)]`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cfg.iconBg}`}
                  >
                    <Icon className="h-4 w-4 stroke-[1.75]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-slate-900">
                      {t.title}
                    </p>
                    {t.description && (
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {t.description}
                      </p>
                    )}
                    {t.hash && (
                      <div className="mt-1.5 rounded-md bg-slate-950 px-2 py-1 text-[10px] font-num text-emerald-300 truncate">
                        SHA-256: {t.hash}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
