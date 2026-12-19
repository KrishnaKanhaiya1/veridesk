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
    setToasts((prev) => [...prev.slice(-1), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const toneStyles: Record<
    ToastTone,
    { ring: string; iconBg: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    success: {
      ring: "border-[var(--vd-emerald-border)] bg-[var(--vd-surface-solid)]/96",
      iconBg:
        "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]",
      Icon: CheckCircle2,
    },
    info: {
      ring: "border-[var(--vd-accent-border)] bg-[var(--vd-surface-solid)]/96",
      iconBg:
        "bg-[var(--vd-accent-soft)] vd-accent border-[var(--vd-accent-border)]",
      Icon: Info,
    },
    warning: {
      ring: "border-[var(--vd-amber-border)] bg-[var(--vd-surface-solid)]/96",
      iconBg:
        "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
      Icon: AlertTriangle,
    },
    error: {
      ring: "border-[var(--vd-rose-border)] bg-[var(--vd-surface-solid)]/96",
      iconBg:
        "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]",
      Icon: ShieldAlert,
    },
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        data-toast-region="true"
        className="fixed bottom-16 right-4 z-[70] flex w-full max-w-[332px] flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = toneStyles[t.tone];
            const Icon = cfg.Icon;
            return (
              <motion.div
                key={t.id}
                data-toast-item="true"
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => dismiss(t.id)}
                className={`pointer-events-auto cursor-pointer rounded-xl border backdrop-blur-2xl ${cfg.ring} px-3 py-2.5 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.75)]`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${cfg.iconBg}`}
                  >
                    <Icon className="h-3.5 w-3.5 stroke-[1.75]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold vd-text truncate">
                      {t.title}
                    </p>
                    {t.description && (
                      <p className="mt-0.5 text-xs leading-snug vd-muted line-clamp-2">
                        {t.description}
                      </p>
                    )}
                    {t.hash && (
                      <p className="mt-1 font-mono text-[11px] vd-emerald truncate">
                        SHA-256 {t.hash.slice(0, 16)}…
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismiss(t.id);
                    }}
                    className="rounded p-0.5 vd-muted hover:bg-[var(--vd-surface-hover)] hover:vd-text transition-colors shrink-0"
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
