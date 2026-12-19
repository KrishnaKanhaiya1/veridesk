"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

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

  const dotStyles: Record<ToastTone, string> = {
    success: "bg-[var(--vd-sage)]",
    info: "bg-[var(--vd-brass)]",
    warning: "bg-[var(--vd-ochre)]",
    error: "bg-[var(--vd-vermilion)]",
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        data-toast-region="true"
        className="fixed bottom-16 right-5 z-[70] flex w-full max-w-[336px] flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              data-toast-item="true"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => dismiss(t.id)}
              className="pointer-events-auto cursor-pointer rounded-md border desk-border-strong desk-surface px-3.5 py-2.5"
              style={{ boxShadow: "var(--vd-shadow-float)" }}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${dotStyles[t.tone]}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium ink truncate">{t.title}</p>
                  {t.description && (
                    <p className="mt-0.5 text-xs leading-snug ink-2 line-clamp-2">
                      {t.description}
                    </p>
                  )}
                  {t.hash && (
                    <p className="mt-1 font-mono text-xs tone-sage truncate">
                      {t.hash.slice(0, 16)}…
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss(t.id);
                  }}
                  className="p-0.5 ink-muted hover:ink transition-colors shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
