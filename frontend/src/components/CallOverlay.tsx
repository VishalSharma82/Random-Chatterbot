import React, { useEffect, useRef } from 'react';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  RefreshCw,
  Minimize2,
  Maximize2,
  ShieldCheck,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CallState, IncomingCallData, RemoteMediaState } from '../types/chat';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  callState: CallState;
  incomingCall: IncomingCallData | null;
  partnerName: string;
  isVideoCall: boolean;
  isMuted: boolean;
  isCameraOn: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteHasVideo: boolean;
  remoteMediaState: RemoteMediaState;
  callDuration: number;
  switchRequest: { from: string; name: string } | null;
  switchPending: boolean;
  hasMultipleCameras: boolean;
  isMinimized: boolean;
  onToggleMinimize: () => void;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onSwitchToVideo: () => void;
  onRespondSwitch: (accepted: boolean) => void;
}

function formatDuration(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  callState,
  incomingCall,
  partnerName,
  isVideoCall,
  isMuted,
  isCameraOn,
  localStream,
  remoteStream,
  remoteHasVideo,
  remoteMediaState,
  callDuration,
  switchRequest,
  switchPending,
  hasMultipleCameras,
  isMinimized,
  onToggleMinimize,
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onSwitchToVideo,
  onRespondSwitch,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const displayName = incomingCall?.name || partnerName || 'Stranger';
  const showRemoteVideo = Boolean(
    remoteStream && remoteHasVideo && remoteMediaState.videoEnabled
  );
  const hasLocalVideoTrack = Boolean(
    localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const showLocalVideo = hasLocalVideoTrack && isCameraOn;

  // ALWAYS attach remote stream to dedicated <audio> element so voice calls NEVER go silent
  // and audio NEVER drops when upgrading voice <-> video!
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      if (remoteStream) {
        if (audioEl.srcObject !== remoteStream) {
          audioEl.srcObject = remoteStream;
        }
        audioEl.play().catch(() => {
          // Autoplay may wait for user gesture (already unlocked on button click)
        });
      } else {
        audioEl.srcObject = null;
      }
    }
  }, [remoteStream, callState]);

  // Attach remote stream to <video> element whenever stream or visibility changes
  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (videoEl) {
      if (remoteStream && showRemoteVideo) {
        if (videoEl.srcObject !== remoteStream) {
          videoEl.srcObject = remoteStream;
        }
        videoEl.play().catch(() => {});
      } else {
        videoEl.srcObject = null;
      }
    }
  }, [remoteStream, showRemoteVideo, isMinimized]);

  // Attach local stream to preview <video> element
  useEffect(() => {
    const localEl = localVideoRef.current;
    if (localEl) {
      if (localStream && showLocalVideo) {
        if (localEl.srcObject !== localStream) {
          localEl.srcObject = localStream;
        }
        localEl.play().catch(() => {});
      } else {
        localEl.srcObject = null;
      }
    }
  }, [localStream, showLocalVideo, isMinimized]);

  // Keyboard shortcuts during active call: M = mute, V = toggle camera / switch to video
  useEffect(() => {
    if (callState !== 'connected') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key.toLowerCase() === 'm') {
        onToggleMute();
      } else if (e.key.toLowerCase() === 'v') {
        onToggleCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [callState, onToggleMute, onToggleCamera]);

  if (callState === 'idle') return null;

  const isRinging = callState === 'ringing' && incomingCall !== null;
  const isCalling = callState === 'calling';
  const isConnecting = callState === 'connecting';
  const isConnected = callState === 'connected';

  // Always keep hidden audio element mounted across minimized/expanded transitions!
  const remoteAudioElement = (
    <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
  );

  /* ================= MINIMIZED CALL BAR ================= */
  if (isMinimized && isConnected) {
    return (
      <>
        {remoteAudioElement}
        <motion.div
          initial={{ y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -24, opacity: 0 }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-emerald-500/30 shadow-2xl shadow-black/50 backdrop-blur-xl max-w-[94vw]"
        >
          <div className="relative">
            <Avatar name={displayName} size="xs" online />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate max-w-[120px]">{displayName}</p>
            <p className="text-[11px] font-mono text-emerald-400 leading-tight">
              {formatDuration(callDuration)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 ml-1">
            <button
              onClick={onToggleMute}
              className={`p-2 rounded-xl transition-colors ${
                isMuted
                  ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              title={isMuted ? 'Unmute mic' : 'Mute mic'}
            >
              {isMuted ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
            <button
              onClick={onToggleMinimize}
              className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 transition-colors"
              title="Expand call"
            >
              <Maximize2 size={15} />
            </button>
            <button
              onClick={onEnd}
              className="p-2 rounded-xl bg-rose-500 text-white hover:bg-rose-600 transition-colors"
              title="End call"
            >
              <PhoneOff size={15} />
            </button>
          </div>
        </motion.div>
      </>
    );
  }

  /* ================= INCOMING CALL MODAL ================= */
  if (isRinging) {
    return (
      <>
        {remoteAudioElement}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-[#060914]/85 backdrop-blur-lg flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, y: 20, opacity: 0 }}
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-slate-900 to-[#0b1020] border border-white/10 shadow-2xl shadow-black/70 p-8 flex flex-col items-center text-center relative overflow-hidden"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-xs font-semibold mb-7">
              {incomingCall.video ? <Video size={13} /> : <Phone size={13} />}
              Incoming {incomingCall.video ? 'Video' : 'Voice'} Call
            </div>

            <div className="relative flex items-center justify-center mb-6">
              <span className="absolute w-28 h-28 rounded-full bg-emerald-500/20 animate-pulse-ring" />
              <span className="absolute w-28 h-28 rounded-full bg-indigo-500/20 animate-pulse-ring-delay" />
              <Avatar name={incomingCall.name} size="xl" />
            </div>

            <h3 className="text-2xl font-bold text-white tracking-tight mb-1">
              {incomingCall.name}
            </h3>
            <p className="text-sm text-slate-400 mb-9">
              {incomingCall.video
                ? 'Wants to start a video call with you'
                : 'Is voice calling you...'}
            </p>

            <div className="flex items-center justify-center gap-8 w-full">
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onReject}
                  className="w-16 h-16 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/30 transition-all hover:scale-105 active:scale-95"
                  aria-label="Decline call"
                >
                  <PhoneOff size={26} />
                </button>
                <span className="text-xs font-semibold text-slate-400">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onAccept}
                  className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/35 transition-all hover:scale-105 active:scale-95"
                  aria-label="Accept call"
                >
                  {incomingCall.video ? <Video size={26} /> : <Phone size={26} />}
                </button>
                <span className="text-xs font-semibold text-emerald-300">Accept</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </>
    );
  }

  /* ================= OUTGOING / CONNECTING / ACTIVE CALL ================= */
  return (
    <>
      {remoteAudioElement}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[60] bg-[#060914]/95 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-5"
      >
        {/* Main Stage */}
        <div
          ref={containerRef}
          className="relative w-full max-w-5xl flex-1 max-h-[78vh] min-h-[340px] rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-[#0e1529] to-slate-950 border border-white/10 shadow-2xl shadow-black/70"
        >
          {/* Remote Video (kept mounted and faded smoothly so srcObject stays crisp) */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted // audio comes seamlessly from dedicated <audio> element!
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              showRemoteVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Audio / Calling / Camera-off Avatar Backdrop */}
          {!showRemoteVideo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center ambient-grid">
              <div className="relative flex items-center justify-center mb-6">
                {(isCalling || isConnecting) && (
                  <>
                    <span className="absolute w-32 h-32 rounded-full bg-indigo-500/25 animate-pulse-ring" />
                    <span className="absolute w-32 h-32 rounded-full bg-violet-500/20 animate-pulse-ring-delay" />
                  </>
                )}
                {isConnected && remoteMediaState.audioEnabled && (
                  <span className="absolute w-28 h-28 rounded-full border-2 border-emerald-400/25 animate-pulse" />
                )}
                <Avatar name={displayName} size="xl" />
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {displayName}
              </h3>

              <p className="text-sm text-slate-400 mt-1.5 flex items-center gap-2">
                {isCalling && (
                  <>
                    <Loader2 size={14} className="animate-spin text-indigo-400" />
                    {isVideoCall ? 'Calling with video...' : 'Ringing...'}
                  </>
                )}
                {isConnecting && (
                  <>
                    <Loader2 size={14} className="animate-spin text-emerald-400" />
                    Establishing secure peer connection...
                  </>
                )}
                {isConnected && (
                  <span className="text-emerald-400 font-medium">
                    {isVideoCall && !remoteMediaState.videoEnabled
                      ? 'Partner turned camera off'
                      : 'Voice call active · crystal clear P2P'}
                  </span>
                )}
              </p>

              {isConnected && !isVideoCall && (
                <button
                  onClick={onSwitchToVideo}
                  disabled={switchPending}
                  className="mt-6 px-4 py-2 rounded-full bg-white/[0.07] hover:bg-indigo-600/80 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 transition-all disabled:opacity-60"
                >
                  {switchPending ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      Waiting for partner...
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} className="text-indigo-300" />
                      Upgrade to Video Call
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Subtle vignette for video legibility */}
          {showRemoteVideo && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
          )}

          {/* Top Bar Inside Stage */}
          <div className="absolute inset-x-0 top-0 p-4 sm:p-5 flex items-center justify-between gap-3 z-10">
            <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-white text-xs font-semibold">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-pulse'
                }`}
              />
              {isConnected ? (
                <span className="font-mono">{formatDuration(callDuration)}</span>
              ) : isCalling ? (
                <span>Calling...</span>
              ) : (
                <span>Connecting...</span>
              )}
              <span className="text-white/30">|</span>
              <span className="flex items-center gap-1 text-slate-300 font-medium">
                <ShieldCheck size={12} className="text-emerald-400" />
                P2P
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!remoteMediaState.audioEnabled && isConnected && (
                <div className="px-3 py-1.5 rounded-full bg-rose-500/80 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5">
                  <MicOff size={13} />
                  {displayName} muted
                </div>
              )}

              {isConnected && (
                <button
                  onClick={onToggleMinimize}
                  className="p-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/10 text-white transition-colors"
                  title="Minimize to chat"
                  aria-label="Minimize call"
                >
                  <Minimize2 size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Local Self-View PiP (Draggable within stage!) */}
          <motion.div
            drag
            dragConstraints={containerRef}
            dragElastic={0.12}
            dragMomentum={false}
            whileDrag={{ scale: 1.04 }}
            className="absolute bottom-4 right-4 sm:bottom-5 sm:right-5 w-28 sm:w-44 md:w-52 aspect-video rounded-2xl overflow-hidden bg-slate-900/90 border-2 border-white/20 shadow-2xl cursor-grab active:cursor-grabbing z-20"
            title="Drag to move preview"
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover scale-x-[-1] ${
                showLocalVideo ? 'block' : 'hidden'
              }`}
            />
            {!showLocalVideo && (
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800/90 text-slate-300">
                {isMuted ? (
                  <MicOff size={18} className="text-rose-400 mb-1" />
                ) : (
                  <Mic size={18} className="text-indigo-400 mb-1" />
                )}
                <span className="text-[10px] font-semibold tracking-wide text-slate-300">
                  {hasLocalVideoTrack ? 'Camera Off' : 'You (Audio)'}
                </span>
              </div>
            )}
            <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-sm text-[10px] font-semibold text-white/90">
              You
            </div>
          </motion.div>

          {/* Video Switch Request Prompt */}
          <AnimatePresence>
            {switchRequest && (
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                className="absolute inset-x-4 bottom-6 flex justify-center z-30"
              >
                <div className="w-full max-w-md bg-slate-900/95 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-indigo-500/35 shadow-2xl shadow-black/60 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3 text-center sm:text-left">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                      <Video size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">Switch to Video Call?</p>
                      <p className="text-xs text-slate-400">
                        {switchRequest.name} wants to turn on video.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onRespondSwitch(false)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold transition-colors"
                    >
                      Decline
                    </button>
                    <button
                      onClick={() => onRespondSwitch(true)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold shadow-lg shadow-emerald-500/25 transition-colors"
                    >
                      Accept
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Floating Control Bar */}
        <div className="mt-5 px-4 py-3 rounded-full bg-slate-900/85 backdrop-blur-xl border border-white/10 shadow-2xl flex items-center gap-3 sm:gap-4">
          {/* Mute / Unmute */}
          <button
            onClick={onToggleMute}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all active:scale-90 ${
              isMuted
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 hover:bg-rose-500/30'
                : 'bg-white/10 border-white/10 text-white hover:bg-white/20'
            }`}
            title={isMuted ? 'Unmute microphone (M)' : 'Mute microphone (M)'}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
          </button>

          {/* Camera Toggle / Switch to Video */}
          <button
            onClick={hasLocalVideoTrack ? onToggleCamera : onSwitchToVideo}
            disabled={!isConnected || (!hasLocalVideoTrack && switchPending)}
            className={`h-12 sm:h-14 rounded-full flex items-center justify-center gap-2 border transition-all active:scale-90 disabled:opacity-50 ${
              hasLocalVideoTrack
                ? isCameraOn
                  ? 'w-12 sm:w-14 bg-indigo-600 border-indigo-400/60 text-white hover:bg-indigo-500'
                  : 'w-12 sm:w-14 bg-rose-500/20 border-rose-500/40 text-rose-400 hover:bg-rose-500/30'
                : 'px-4 sm:px-5 bg-white/10 border-white/15 text-white hover:bg-indigo-600 hover:border-indigo-400/50'
            }`}
            title={
              hasLocalVideoTrack
                ? isCameraOn
                  ? 'Turn camera off (V)'
                  : 'Turn camera on (V)'
                : 'Request switch to video call'
            }
          >
            {hasLocalVideoTrack ? (
              isCameraOn ? <Video size={22} /> : <VideoOff size={22} />
            ) : (
              <>
                {switchPending ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Video size={20} />
                )}
                <span className="text-xs font-semibold hidden sm:inline">
                  {switchPending ? 'Waiting...' : 'Switch to Video'}
                </span>
              </>
            )}
          </button>

          {/* Flip Camera (if multiple video inputs exist) */}
          {hasLocalVideoTrack && isCameraOn && hasMultipleCameras && (
            <button
              onClick={onFlipCamera}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white flex items-center justify-center transition-all active:scale-90"
              title="Flip camera"
              aria-label="Flip camera"
            >
              <RefreshCw size={20} />
            </button>
          )}

          {/* End / Cancel Call */}
          <button
            onClick={onEnd}
            className="w-14 h-12 sm:w-16 sm:h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/35 transition-all hover:scale-105 active:scale-90"
            title={isCalling ? 'Cancel call' : 'End call'}
            aria-label={isCalling ? 'Cancel call' : 'End call'}
          >
            <PhoneOff size={24} />
          </button>
        </div>

        {/* Helpful tiny shortcut hint */}
        {isConnected && (
          <p className="mt-3 text-[11px] text-slate-500 hidden sm:block">
            Tip: Press <kbd className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-slate-300">M</kbd> to mute ·{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-slate-300">V</kbd> for video · Drag your preview anywhere
          </p>
        )}
      </motion.div>
    </>
  );
};
