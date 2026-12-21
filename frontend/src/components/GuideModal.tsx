import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Shuffle,
  KeyRound,
  Phone,
  Video,
  Heart,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  SkipForward,
} from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartRandom: () => void;
}

const STEPS = [
  {
    icon: <Sparkles size={20} className="text-indigo-400" />,
    title: '1. Set Your Name (Optional)',
    desc: 'Pick a nickname in the left sidebar or stay completely anonymous as "Stranger".',
    bg: 'bg-indigo-500/10 border-indigo-500/20',
  },
  {
    icon: <Shuffle size={20} className="text-emerald-400" />,
    title: '2. Start Random Match',
    desc: 'Click "Start Random Chat" to instantly pair with someone online around the world.',
    bg: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    icon: <KeyRound size={20} className="text-cyan-400" />,
    title: '3. Connect With a Friend Code',
    desc: 'Share your unique Access Code or switch to "Friend Code" mode to talk directly with someone you know.',
    bg: 'bg-cyan-500/10 border-cyan-500/20',
  },
  {
    icon: <Phone size={20} className="text-violet-400" />,
    title: '4. Voice & Video Calls',
    desc: 'Once matched, tap Voice or Video in the chat header. You can mute mic, pause camera, minimize the call, or hang up anytime.',
    bg: 'bg-violet-500/10 border-violet-500/20',
  },
  {
    icon: <Video size={20} className="text-fuchsia-400" />,
    title: '5. Switch Voice → Video Anytime',
    desc: 'Already on a voice call? Click "Switch to Video" to send a polite request — your partner can accept or decline.',
    bg: 'bg-fuchsia-500/10 border-fuchsia-500/20',
  },
  {
    icon: <Heart size={20} className="text-pink-400" />,
    title: '6. Save Friends & Skip Next',
    desc: 'Tap the heart icon to save a friend permanently, or tap Next to jump straight to a new match.',
    bg: 'bg-pink-500/10 border-pink-500/20',
  },
];

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose, onStartRandom }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar bg-[#0f172a] border border-white/10 rounded-3xl shadow-2xl shadow-black/60 p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 text-xs font-semibold mb-2">
                  <Sparkles size={13} />
                  Quick Start Guide
                </div>
                <h2 className="text-2xl font-bold text-white tracking-tight">
                  How to use Random Chatterbot
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Everything you need to start chatting, calling, and connecting in seconds.
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close guide"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
              {STEPS.map((step) => (
                <div
                  key={step.title}
                  className={`p-4 rounded-2xl border ${step.bg} flex flex-col gap-2`}
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-center">
                    {step.icon}
                  </div>
                  <h3 className="text-sm font-bold text-white">{step.title}</h3>
                  <p className="text-xs text-slate-300/85 leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-800/60 border border-white/5 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck size={19} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Private & Peer-to-Peer</p>
                  <p className="text-xs text-slate-400">
                    Voice & video calls go directly between you and your partner. No account needed.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 shrink-0">
                <SkipForward size={13} className="text-amber-400" />
                <span>Press M / V in calls</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                Got it
              </button>
              <button
                onClick={() => {
                  onClose();
                  onStartRandom();
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/25 flex items-center gap-2 transition-all active:scale-95"
              >
                Start Random Chat
                <ArrowRight size={16} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
