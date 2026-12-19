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

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const toneStyles: Record<
    ToastTone,
    { ring: string; iconBg: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    success: {
      ring: "border-emerald-400/30 bg-[#0B1120]/95",
      iconBg: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
      Icon: CheckCircle2,
    },
    info: {
      ring: "border-indigo-400/30 bg-[#0B1120]/95",
      iconBg: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
      Icon: Info,
    },
    warning: {
      ring: "border-amber-400/30 bg-[#0B1120]/95",
      iconBg: "bg-amber-500/15 text-amber-300 border-amber-400/30",
      Icon: AlertTriangle,
    },
    error: {
      ring: "border-rose-400/40 bg-[#0B1120]/95",
      iconBg: "bg-rose-500/20 text-rose-300 border-rose-400/40",
      Icon: ShieldAlert,
    },
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-16 right-5 z-[60] flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = toneStyles[t.tone];
            const Icon = cfg.Icon;
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className={`pointer-events-auto rounded-2xl border backdrop-blur-xl ${cfg.ring} p-3.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75)]`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cfg.iconBg}`}
                  >
                    <Icon className="h-4 w-4 stroke-[1.5]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-white">
                      {t.title}
                    </p>
                    {t.description && (
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-300">
                        {t.description}
                      </p>
                    )}
                    {t.hash && (
                      <div className="mt-1.5 rounded-md bg-black/50 border border-white/10 px-2 py-1 text-[10.5px] font-mono text-emerald-300 truncate">
                        SHA-256: {t.hash.slice(0, 28)}...
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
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
