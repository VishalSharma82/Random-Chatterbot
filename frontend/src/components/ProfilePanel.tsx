import React, { useState } from 'react';
import {
  User,
  KeyRound,
  Search,
  Shuffle,
  Heart,
  X,
  Copy,
  Check,
  Volume2,
  VolumeX,
  HelpCircle,
  Loader2,
  MessageCircle,
  Sparkles,
  Users,
} from 'lucide-react';
import type { UserState } from '../types/chat';
import { Avatar } from './Avatar';

interface ProfilePanelProps {
  connected: boolean;
  onlineCount: number;
  isSearching: boolean;
  soundEnabled: boolean;
  userState: UserState;
  setUserState: React.Dispatch<React.SetStateAction<UserState>>;
  friends: string[];
  onStartChat: (searchCode?: string) => void;
  onCancelSearch: () => void;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  onCopyCode: (code: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const ProfilePanel: React.FC<ProfilePanelProps> = ({
  connected,
  onlineCount,
  isSearching,
  soundEnabled,
  userState,
  setUserState,
  friends,
  onStartChat,
  onCancelSearch,
  onToggleSound,
  onOpenGuide,
  onCopyCode,
  isOpen,
  onClose,
}) => {
  const [mode, setMode] = useState<'random' | 'friend'>('random');
  const [searchCode, setSearchCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!userState.code) return;
    onCopyCode(userState.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleConnect = () => {
    if (mode === 'friend') {
      const cleaned = searchCode.trim();
      if (!cleaned) return;
      onStartChat(cleaned);
    } else {
      onStartChat();
    }
  };

  const isInChat = userState.partnerId !== null;

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[308px] max-w-[88vw] bg-[#0c1324]/95 lg:bg-[#0c1324]/90 backdrop-blur-xl border-r border-white/[0.08] flex flex-col transition-transform duration-300 ease-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0 shadow-2xl shadow-black/60' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="px-5 pt-5 pb-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
              <MessageCircle size={20} className="text-white" strokeWidth={2.4} />
            </div>
            <div>
              <h1 className="text-[15px] font-bold text-white tracking-tight leading-tight">
                Random Chatterbot
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span className="text-[11px] font-medium text-slate-400">
                  {connected ? `${onlineCount} online now` : 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onToggleSound}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors"
              title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            >
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} className="text-rose-400" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors lg:hidden"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-5">
          {/* Profile Card */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-white/[0.06] space-y-3.5">
            <div className="flex items-center gap-3">
              <Avatar name={userState.name || 'Stranger'} size="md" online={connected} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">
                  {userState.name.trim() || 'Stranger'}
                </p>
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Sparkles size={11} className="text-indigo-400" />
                  {isInChat ? 'In a live chat' : isSearching ? 'Finding match...' : 'Ready to chat'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Display Name
                </label>
                <div className="relative mt-1">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} />
                  <input
                    type="text"
                    maxLength={32}
                    value={userState.name}
                    onChange={(e) => setUserState((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Anonymous (Stranger)"
                    className="w-full bg-slate-950/70 border border-white/[0.08] text-sm text-white placeholder:text-slate-500 rounded-xl pl-9 pr-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Gender <span className="text-slate-600 normal-case font-normal">(optional)</span>
                </label>
                <select
                  value={userState.gender}
                  onChange={(e) => setUserState((prev) => ({ ...prev, gender: e.target.value }))}
                  className="w-full mt-1 bg-slate-950/70 border border-white/[0.08] text-sm text-white rounded-xl px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all cursor-pointer"
                >
                  <option value="" className="bg-slate-900">Prefer not to say</option>
                  <option value="male" className="bg-slate-900">Male</option>
                  <option value="female" className="bg-slate-900">Female</option>
                  <option value="other" className="bg-slate-900">Other</option>
                </select>
              </div>
            </div>
          </div>

          {/* Your Access Code Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-violet-500/10 to-transparent border border-indigo-500/20">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <KeyRound size={13} className="text-indigo-400" />
                <span className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                  Your Access Code
                </span>
              </div>
              <button
                onClick={handleCopy}
                disabled={!userState.code}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/35 px-2 py-0.5 rounded-lg transition-colors disabled:opacity-40"
              >
                {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="font-mono text-lg font-semibold text-white tracking-widest select-all">
              {userState.code || '--------'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              Share this code so friends can connect with you directly.
            </p>
          </div>

          {/* Connection Mode Switcher */}
          <div className="space-y-3">
            <div className="p-1 rounded-xl bg-slate-900/90 border border-white/[0.06] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setMode('random')}
                className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  mode === 'random'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shuffle size={13} />
                Random
              </button>
              <button
                type="button"
                onClick={() => setMode('friend')}
                className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  mode === 'friend'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users size={13} />
                Friend Code
              </button>
            </div>

            {mode === 'friend' && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} />
                <input
                  type="text"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchCode.trim()) handleConnect();
                  }}
                  placeholder="Enter friend's access code..."
                  className="w-full bg-slate-900/80 border border-white/[0.09] text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 rounded-xl pl-9 pr-3 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                />
              </div>
            )}

            {isSearching ? (
              <button
                onClick={onCancelSearch}
                className="w-full py-3 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Loader2 size={17} className="animate-spin" />
                Cancel Search
              </button>
            ) : (
              <button
                onClick={handleConnect}
                disabled={isInChat || !connected || (mode === 'friend' && !searchCode.trim())}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-600 hover:from-indigo-400 hover:to-violet-500 disabled:from-slate-800 disabled:via-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-bold shadow-lg shadow-indigo-500/25 disabled:shadow-none flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                {mode === 'friend' ? <Search size={16} /> : <Shuffle size={16} />}
                {isInChat
                  ? 'Already Connected'
                  : mode === 'friend'
                  ? 'Connect to Friend'
                  : 'Start Random Chat'}
              </button>
            )}
          </div>

          {/* Friends List */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <Heart size={14} className="text-pink-400" />
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Saved Friends ({friends.length})
                </h4>
              </div>
            </div>

            {friends.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-slate-900/50 border border-dashed border-white/[0.08] text-center">
                <p className="text-xs text-slate-400 leading-relaxed">
                  No friends saved yet. Tap the <span className="text-pink-400 font-semibold">heart</span> icon during any chat to reconnect later!
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar pr-1">
                {friends.map((code) => (
                  <div
                    key={code}
                    className="group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-800/80 border border-white/[0.06] transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-indigo-400/70 shrink-0" />
                      <span className="font-mono text-xs text-slate-200 truncate">{code}</span>
                    </div>
                    <button
                      onClick={() => onStartChat(code)}
                      disabled={isInChat}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500 text-indigo-300 hover:text-white disabled:opacity-40 transition-colors shrink-0"
                    >
                      Chat
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Guide Button */}
        <div className="p-4 border-t border-white/[0.06]">
          <button
            onClick={onOpenGuide}
            className="w-full py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-slate-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <HelpCircle size={15} className="text-indigo-400" />
            New here? How it works
          </button>
        </div>
      </aside>
    </>
  );
};
