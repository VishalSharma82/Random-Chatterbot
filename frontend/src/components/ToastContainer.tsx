import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastItem } from '../types/chat';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const STYLES: Record<
  ToastItem['type'],
  { icon: React.ReactNode; border: string; bg: string; accent: string }
> = {
  success: {
    icon: <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />,
    border: 'border-emerald-500/25',
    bg: 'bg-slate-900/95',
    accent: 'text-emerald-300',
  },
  error: {
    icon: <AlertCircle size={18} className="text-rose-400 shrink-0" />,
    border: 'border-rose-500/25',
    bg: 'bg-slate-900/95',
    accent: 'text-rose-300',
  },
  warning: {
    icon: <AlertTriangle size={18} className="text-amber-400 shrink-0" />,
    border: 'border-amber-500/25',
    bg: 'bg-slate-900/95',
    accent: 'text-amber-300',
  },
  info: {
    icon: <Info size={18} className="text-indigo-400 shrink-0" />,
    border: 'border-indigo-500/25',
    bg: 'bg-slate-900/95',
    accent: 'text-indigo-300',
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed top-4 right-4 z-[80] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const style = STYLES[toast.type];
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.95 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-2xl border ${style.border} ${style.bg} backdrop-blur-xl shadow-2xl shadow-black/40`}
            >
              <div className="mt-0.5">{style.icon}</div>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold ${style.accent}`}>{toast.title}</p>
                {toast.message && (
                  <p className="text-xs text-slate-300/90 mt-0.5 leading-relaxed">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                onClick={() => onDismiss(toast.id)}
                className="text-slate-500 hover:text-slate-200 transition-colors p-0.5 rounded-lg"
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
