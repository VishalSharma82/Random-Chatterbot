import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Phone,
  Video,
  SkipForward,
  LogOut,
  Heart,
  Menu,
  Shuffle,
  KeyRound,
  HelpCircle,
  Sparkles,
  Smile,
  X,
  Users,
  ShieldCheck,
  Lightbulb,
  ArrowRight,
} from 'lucide-react';
import type { CallState, Message } from '../types/chat';
import { motion, AnimatePresence } from 'framer-motion';
import { Avatar } from './Avatar';

const ICEBREAKERS = [
  "Hey! How's your day going? 👋",
  'Where are you connecting from? 🌍',
  'Listening to any good music lately? 🎧',
  'Want to hop on a quick voice call? 🎙️',
];

const QUICK_EMOJIS = ['😊', '😂', '👋', '🔥', '❤️', '👍', '🎉', '😮', '🤔', '🙏', '✨', '😎'];

const WAITING_TIPS = [
  'Tip: Share your Access Code from the sidebar to invite a friend directly.',
  'Tip: During any voice call, tap "Switch to Video" to upgrade seamlessly.',
  'Tip: Found someone cool? Tap the Heart icon to save them as a friend.',
  'Tip: Use keyboard shortcuts M (mute) and V (video) during calls.',
];

const HINT_STORAGE_KEY = 'chatterbot_hint_dismissed';

interface ChatAreaProps {
  connected: boolean;
  onlineCount: number;
  isSearching: boolean;
  searchSeconds: number;
  messages: Message[];
  partnerName: string | null;
  partnerCode: string | null;
  partnerTyping: boolean;
  callState: CallState;
  isPartnerFriend: boolean;
  onOpenSidebar: () => void;
  onOpenGuide: () => void;
  onStartRandom: () => void;
  onCancelSearch: () => void;
  onSendMessage: (text: string) => void;
  onSendTyping: (status: boolean) => void;
  onSkip: () => void;
  onLeave: () => void;
  onAddFriend: () => void;
  onStartCall: (video: boolean) => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  connected,
  onlineCount,
  isSearching,
  searchSeconds,
  messages,
  partnerName,
  partnerCode,
  partnerTyping,
  callState,
  isPartnerFriend,
  onOpenSidebar,
  onOpenGuide,
  onStartRandom,
  onCancelSearch,
  onSendMessage,
  onSendTyping,
  onSkip,
  onLeave,
  onAddFriend,
  onStartCall,
}) => {
  const [inputText, setInputText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [showChatHint, setShowChatHint] = useState(() => {
    try {
      return localStorage.getItem(HINT_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping]);

  // Rotate helpful tips while waiting
  useEffect(() => {
    if (!isSearching) return;
    const id = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % WAITING_TIPS.length);
    }, 4500);
    return () => clearInterval(id);
  }, [isSearching]);

  // Auto-focus message input when matched
  useEffect(() => {
    if (partnerName) {
      inputRef.current?.focus();
    }
  }, [partnerName]);

  const dismissChatHint = () => {
    setShowChatHint(false);
    try {
      localStorage.setItem(HINT_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
  };

  const handleSend = () => {
    const text = inputText.trim();
    if (!text) return;
    onSendMessage(text);
    setInputText('');
    setShowEmoji(false);
    onSendTyping(false);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    onSendTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      onSendTyping(false);
    }, 1000);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const userMessagesCount = messages.filter((m) => m.type !== 'system').length;
  const inCall = callState !== 'idle';

  /* ================= SEARCHING STATE ================= */
  if (isSearching && !partnerName) {
    return (
      <div className="flex-1 flex flex-col bg-[#080d1a] ambient-grid relative overflow-hidden">
        {/* Top bar for mobile */}
        <div className="px-4 py-3.5 border-b border-white/[0.06] flex items-center justify-between lg:justify-end">
          <button
            onClick={onOpenSidebar}
            className="lg:hidden p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors"
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            Searching · {searchSeconds}s
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="relative flex items-center justify-center mb-8">
            <span className="absolute w-32 h-32 rounded-full bg-indigo-500/20 animate-pulse-ring" />
            <span className="absolute w-32 h-32 rounded-full bg-violet-500/20 animate-pulse-ring-delay" />
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-2xl shadow-indigo-500/35 ring-4 ring-white/10">
              <Shuffle size={36} className="text-white animate-pulse" />
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Finding someone to chat with...
          </h2>
          <p className="text-sm text-slate-400 mt-2 max-w-md">
            Hold tight! As soon as another user joins the queue, we'll connect you instantly.
          </p>

          {/* Rotating Tip Card */}
          <div className="mt-7 max-w-md w-full p-4 rounded-2xl bg-slate-900/70 border border-white/[0.08] flex items-start gap-3 text-left">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
              <Lightbulb size={16} />
            </div>
            <AnimatePresence mode="wait">
              <motion.p
                key={tipIndex}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="text-xs text-slate-300 leading-relaxed pt-0.5"
              >
                {WAITING_TIPS[tipIndex]}
              </motion.p>
            </AnimatePresence>
          </div>

          <button
            onClick={onCancelSearch}
            className="mt-7 px-6 py-2.5 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/30 text-slate-200 hover:text-rose-300 text-sm font-semibold transition-all"
          >
            Cancel Search
          </button>
        </div>
      </div>
    );
  }

  /* ================= WELCOME / ONBOARDING STATE ================= */
  if (!partnerName) {
    return (
      <div className="flex-1 flex flex-col bg-[#080d1a] ambient-grid relative overflow-y-auto custom-scrollbar">
        {/* Top bar */}
        <header className="px-4 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between sticky top-0 bg-[#080d1a]/75 backdrop-blur-xl z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenSidebar}
              className="lg:hidden p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span className="text-sm font-semibold text-slate-300 hidden sm:inline">
              Welcome to Random Chatterbot
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 border border-white/[0.08] text-xs font-medium text-slate-300">
              <Users size={13} className="text-emerald-400" />
              <span>{connected ? `${onlineCount} online` : 'Connecting...'}</span>
            </div>
            <button
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/25 text-indigo-300 text-xs font-semibold transition-colors"
            >
              <HelpCircle size={13} />
              <span className="hidden sm:inline">How it works</span>
            </button>
          </div>
        </header>

        {/* Hero Onboarding Content */}
        <div className="flex-1 flex flex-col items-center justify-center px-5 py-10 sm:py-14 max-w-4xl mx-auto w-full text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-xs font-semibold mb-5">
              <Sparkles size={13} />
              Instant Text, Voice & HD Video Calls
            </div>

            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.12] max-w-2xl">
              Meet someone new in{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
                one click
              </span>
            </h2>

            <p className="text-sm sm:text-base text-slate-400 mt-4 max-w-xl leading-relaxed">
              Chat anonymously with random people around the world, or use a Friend Code to jump
              straight into a private chat, voice call, or video call.
            </p>

            {/* Primary CTA Buttons */}
            <div className="mt-7 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <button
                onClick={onStartRandom}
                disabled={!connected}
                className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-600 hover:from-indigo-400 hover:to-violet-500 disabled:from-slate-800 disabled:via-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white text-sm font-bold shadow-xl shadow-indigo-500/25 flex items-center justify-center gap-2.5 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Shuffle size={18} />
                Start Random Chat
                <ArrowRight size={16} />
              </button>
              <button
                onClick={onOpenSidebar}
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors lg:hidden"
              >
                <KeyRound size={16} className="text-indigo-400" />
                Use Friend Code
              </button>
              <button
                onClick={onOpenGuide}
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 text-sm font-semibold hidden lg:flex items-center justify-center gap-2 transition-colors"
              >
                <HelpCircle size={16} className="text-indigo-400" />
                Quick Guide
              </button>
            </div>
          </motion.div>

          {/* 3-Step Visual Onboarding Cards */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12 w-full text-left"
          >
            <div className="p-5 rounded-2xl bg-slate-900/65 border border-white/[0.07] hover:border-indigo-500/30 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 text-indigo-300 flex items-center justify-center mb-3.5">
                <Shuffle size={20} />
              </div>
              <h3 className="text-sm font-bold text-white mb-1">1. Match or Invite</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Start a random chat instantly, or paste your friend's Access Code in the sidebar.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900/65 border border-white/[0.07] hover:border-emerald-500/30 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/20 text-emerald-300 flex items-center justify-center mb-3.5">
                <Phone size={20} />
              </div>
              <h3 className="text-sm font-bold text-white mb-1">2. Call Seamlessly</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Crystal-clear P2P voice & video calls with ringtone, mute, minimize, and one-tap end.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900/65 border border-white/[0.07] hover:border-fuchsia-500/30 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/20 text-fuchsia-300 flex items-center justify-center mb-3.5">
                <Video size={20} />
              </div>
              <h3 className="text-sm font-bold text-white mb-1">3. Switch to Video</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                On a voice call? Upgrade to video smoothly anytime with your partner's permission.
              </p>
            </div>
          </motion.div>

          {/* Privacy Trust Footer */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              No signup required
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart size={14} className="text-pink-400" />
              Save friends permanently
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SkipForward size={14} className="text-amber-400" />
              Skip anytime in 1 tap
            </span>
          </div>
        </div>
      </div>
    );
  }

  /* ================= ACTIVE CHAT STATE ================= */
  return (
    <div className="flex-1 flex flex-col bg-[#080d1a] overflow-hidden relative">
      {/* Header */}
      <header className="px-3 sm:px-5 py-3 bg-[#0c1324]/90 backdrop-blur-xl border-b border-white/[0.07] flex items-center justify-between gap-2 z-10 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={onOpenSidebar}
            className="lg:hidden p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors shrink-0"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>

          <Avatar name={partnerName} size="md" online />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-bold text-white text-sm sm:text-base truncate leading-tight">
                {partnerName}
              </p>
              {partnerCode && (
                <span className="hidden md:inline-block font-mono text-[10px] px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-slate-400">
                  #{partnerCode}
                </span>
              )}
            </div>
            <p className="text-xs font-medium leading-tight mt-0.5">
              {partnerTyping ? (
                <span className="text-indigo-400">typing...</span>
              ) : inCall ? (
                <span className="text-emerald-400">In call</span>
              ) : (
                <span className="text-emerald-400/90">Online</span>
              )}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => onStartCall(false)}
            disabled={inCall}
            className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500 border border-indigo-500/25 text-indigo-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-xs font-semibold transition-all active:scale-95"
            title="Start voice call"
          >
            <Phone size={15} />
            <span className="hidden md:inline">Voice</span>
          </button>

          <button
            onClick={() => onStartCall(true)}
            disabled={inCall}
            className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-violet-500/15 hover:bg-violet-500 border border-violet-500/25 text-violet-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-xs font-semibold transition-all active:scale-95"
            title="Start video call"
          >
            <Video size={15} />
            <span className="hidden md:inline">Video</span>
          </button>

          <button
            onClick={onAddFriend}
            disabled={isPartnerFriend}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-95 ${
              isPartnerFriend
                ? 'bg-pink-500/20 border-pink-500/35 text-pink-400 cursor-default'
                : 'bg-white/[0.05] hover:bg-pink-500/20 border-white/[0.08] hover:border-pink-500/30 text-slate-300 hover:text-pink-400'
            }`}
            title={isPartnerFriend ? 'Already in your friends list' : 'Save as friend'}
            aria-label={isPartnerFriend ? 'Already friends' : 'Add friend'}
          >
            <Heart size={16} fill={isPartnerFriend ? 'currentColor' : 'none'} />
          </button>

          <div className="w-px h-6 bg-white/10 mx-0.5 hidden sm:block" />

          <button
            onClick={onSkip}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500 border border-amber-500/25 text-amber-300 hover:text-slate-950 flex items-center gap-1.5 text-xs font-semibold transition-all active:scale-95"
            title="Skip to next random person"
          >
            <SkipForward size={15} />
            <span className="hidden sm:inline">Next</span>
          </button>

          <button
            onClick={onLeave}
            className="w-9 h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500 border border-rose-500/25 text-rose-300 hover:text-white flex items-center justify-center transition-all active:scale-95"
            title="Leave chat"
            aria-label="Leave chat"
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      {/* Subtle First-Time Contextual Hint Strip */}
      <AnimatePresence>
        {showChatHint && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-indigo-500/15 bg-indigo-500/[0.07] shrink-0"
          >
            <div className="px-4 py-2 flex items-center justify-between gap-3 text-xs text-indigo-200/90">
              <div className="flex items-center gap-2 min-w-0">
                <Lightbulb size={14} className="text-indigo-400 shrink-0" />
                <span className="truncate">
                  Use <strong>Voice</strong> or <strong>Video</strong> above to call, <strong>Heart</strong> to save friend, or <strong>Next</strong> to meet someone new.
                </span>
              </div>
              <button
                onClick={dismissChatHint}
                className="text-indigo-300/70 hover:text-white p-0.5 rounded shrink-0"
                aria-label="Dismiss tip"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 custom-scrollbar ambient-grid">
        <div className="max-w-4xl mx-auto flex flex-col gap-2.5">
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              if (msg.type === 'system') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-center my-2"
                  >
                    <span className="px-3.5 py-1 rounded-full bg-slate-900/80 border border-white/[0.07] text-[11px] font-medium text-slate-400 text-center">
                      {msg.text}
                    </span>
                  </motion.div>
                );
              }

              const isMe = msg.from === 'You';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] sm:max-w-[70%] px-4 py-2.5 rounded-2xl shadow-lg text-sm ${
                      isMe
                        ? 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white rounded-br-md shadow-indigo-950/40'
                        : 'bg-slate-800/85 border border-white/[0.07] text-slate-100 rounded-bl-md shadow-black/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-0.5">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isMe ? 'text-indigo-200/90' : 'text-indigo-300'
                        }`}
                      >
                        {isMe ? 'You' : msg.from}
                      </span>
                      <span
                        className={`text-[10px] ${isMe ? 'text-indigo-200/75' : 'text-slate-500'}`}
                      >
                        {msg.timestamp}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Icebreaker Suggestions when chat just started */}
          {userMessagesCount === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex flex-col items-center gap-3 text-center"
            >
              <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Sparkles size={13} className="text-indigo-400" />
                Not sure what to say? Try an icebreaker:
              </p>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {ICEBREAKERS.map((line) => (
                  <button
                    key={line}
                    onClick={() => onSendMessage(line)}
                    className="px-3.5 py-2 rounded-full bg-slate-900/80 hover:bg-indigo-600/25 border border-white/[0.09] hover:border-indigo-500/40 text-xs text-slate-200 hover:text-white transition-all active:scale-95"
                  >
                    {line}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {/* Typing Indicator */}
          <AnimatePresence>
            {partnerTyping && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="flex items-center gap-2 mt-1"
              >
                <div className="px-4 py-2.5 rounded-2xl rounded-bl-md bg-slate-800/80 border border-white/[0.07] inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" />
                </div>
                <span className="text-[11px] text-slate-500">{partnerName} is typing</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="px-3 sm:px-6 py-3 bg-[#0c1324]/90 backdrop-blur-xl border-t border-white/[0.07] relative shrink-0">
        <div className="max-w-4xl mx-auto relative">
          {/* Quick Emoji Popover */}
          <AnimatePresence>
            {showEmoji && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className="absolute bottom-full left-0 mb-2 p-2 rounded-2xl bg-slate-900 border border-white/10 shadow-2xl grid grid-cols-6 gap-1 z-20"
              >
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setInputText((prev) => prev + emoji);
                      inputRef.current?.focus();
                    }}
                    className="w-9 h-9 rounded-xl hover:bg-white/10 text-lg flex items-center justify-center transition-transform active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-2 bg-slate-950/80 border border-white/[0.09] focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20 rounded-2xl px-2 py-1.5 transition-all">
            <button
              type="button"
              onClick={() => setShowEmoji((prev) => !prev)}
              className={`p-2 rounded-xl transition-colors shrink-0 ${
                showEmoji
                  ? 'bg-indigo-500/20 text-indigo-300'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
              title="Add emoji"
              aria-label="Add emoji"
            >
              <Smile size={20} />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              maxLength={2000}
              placeholder={`Message ${partnerName}...`}
              className="flex-1 bg-transparent border-none outline-none py-2 px-1 text-sm text-white placeholder:text-slate-500 min-w-0"
            />

            <button
              onClick={handleSend}
              disabled={!inputText.trim()}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center gap-1.5 shadow-lg shadow-indigo-500/20 disabled:shadow-none transition-all active:scale-95 shrink-0"
              aria-label="Send message"
            >
              <Send size={16} />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
