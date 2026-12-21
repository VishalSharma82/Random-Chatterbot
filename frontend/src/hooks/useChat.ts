import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type {
  CallState,
  IncomingCallData,
  Message,
  RemoteMediaState,
  ToastItem,
  UserState,
} from "../types/chat";
import { soundEngine } from "../utils/sounds";

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
  ],
};

const RING_TIMEOUT_MS = 30000;

function formatTimeNow() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationShort(totalSeconds: number) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getFriendlyMediaError(err: unknown, wantsVideo: boolean): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return wantsVideo
      ? "Camera/microphone permission denied. Please allow access in your browser."
      : "Microphone permission denied. Please allow mic access in your browser.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return wantsVideo
      ? "No camera or microphone found on this device."
      : "No microphone found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Your camera or mic is already in use by another app.";
  }
  return "Could not access media devices. Check permissions and try again.";
}

function getSavedProfile() {
  try {
    return {
      name: localStorage.getItem("userName") || "",
      gender: localStorage.getItem("userGender") || "",
      code: localStorage.getItem("userCode") || null,
    };
  } catch {
    return { name: "", gender: "", code: null };
  }
}

export function useChat() {
  const saved = getSavedProfile();

  const socketRef = useRef<Socket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream>(new MediaStream());
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);

  const partnerIdRef = useRef<string | null>(null);
  const partnerNameRef = useRef<string | null>(null);
  const callPeerRef = useRef<string | null>(null);
  const userNameRef = useRef<string>(saved.name || "Stranger");
  const userGenderRef = useRef<string>(saved.gender || "");
  const callStateRef = useRef<CallState>("idle");
  const callDurationRef = useRef<number>(0);
  const facingModeRef = useRef<"user" | "environment">("user");

  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const disconnectGraceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchSeconds, setSearchSeconds] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(soundEngine.isEnabled());

  const [userState, setUserState] = useState<UserState>({
    code: saved.code,
    name: saved.name || "Stranger",
    gender: saved.gender || "",
    partnerId: null,
    partnerName: null,
    partnerCode: null,
    partnerGender: "",
  });

  const [messages, setMessages] = useState<Message[]>([]);
  const [friends, setFriends] = useState<string[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Call states
  const [callState, setCallState] = useState<CallState>("idle");
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [remoteMediaState, setRemoteMediaState] = useState<RemoteMediaState>({
    audioEnabled: true,
    videoEnabled: false,
  });
  const [callDuration, setCallDuration] = useState(0);
  const [switchRequest, setSwitchRequest] = useState<{ from: string; name: string } | null>(null);
  const [switchPending, setSwitchPending] = useState(false);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  // Keep refs synced with state
  useEffect(() => {
    partnerIdRef.current = userState.partnerId;
    partnerNameRef.current = userState.partnerName;
    userNameRef.current = userState.name.trim() || "Stranger";
    userGenderRef.current = userState.gender;
  }, [userState]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);

  // Persist profile changes & notify server
  useEffect(() => {
    try {
      localStorage.setItem("userName", userState.name);
      localStorage.setItem("userGender", userState.gender);
    } catch {
      // ignore storage errors
    }
    if (socketRef.current?.connected) {
      socketRef.current.emit("set-profile", {
        name: userState.name.trim() || "Stranger",
        gender: userState.gender,
      });
    }
  }, [userState.name, userState.gender]);

  // Check multiple cameras for flip button
  const refreshCameraList = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      setHasMultipleCameras(videoInputs.length > 1);
    } catch {
      setHasMultipleCameras(false);
    }
  }, []);

  // Toast helpers
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastItem["type"], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  // Message helpers
  const appendMessage = useCallback(
    (from: string, text: string, timestamp?: string, type: "user" | "system" = "user") => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          from,
          text,
          timestamp: timestamp || formatTimeNow(),
          type,
        },
      ]);
    },
    []
  );

  const appendSystemMessage = useCallback(
    (text: string) => {
      appendMessage("System", text, formatTimeNow(), "system");
    },
    [appendMessage]
  );

  // Search timer helper
  const stopSearchTimer = useCallback(() => {
    if (searchIntervalRef.current) {
      clearInterval(searchIntervalRef.current);
      searchIntervalRef.current = null;
    }
    setSearchSeconds(0);
  }, []);

  const startSearchTimer = useCallback(() => {
    stopSearchTimer();
    setSearchSeconds(0);
    searchIntervalRef.current = setInterval(() => {
      setSearchSeconds((prev) => prev + 1);
    }, 1000);
  }, [stopSearchTimer]);

  // Call timer helpers
  const stopCallTimers = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    if (disconnectGraceRef.current) {
      clearTimeout(disconnectGraceRef.current);
      disconnectGraceRef.current = null;
    }
  }, []);

  const startCallDurationTimer = useCallback(() => {
    if (durationIntervalRef.current) return;
    setCallDuration(0);
    durationIntervalRef.current = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
  }, []);

  // Broadcast media state (mute/camera) to partner
  const emitMediaState = useCallback((to: string | null, audioEnabled: boolean, videoEnabled: boolean) => {
    if (!to || !socketRef.current?.connected) return;
    socketRef.current.emit("media-state", {
      to,
      audioEnabled,
      videoEnabled,
    });
  }, []);

  // Reset & cleanup active WebRTC session
  const closeCall = useCallback(
    (options: { logMessage?: string; playSound?: boolean } = {}) => {
      const { logMessage, playSound = false } = options;

      soundEngine.stopAllLoops();
      stopCallTimers();

      if (pcRef.current) {
        try {
          pcRef.current.ontrack = null;
          pcRef.current.onicecandidate = null;
          pcRef.current.onconnectionstatechange = null;
          pcRef.current.close();
        } catch {
          // ignore
        }
        pcRef.current = null;
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // ignore
          }
        });
        localStreamRef.current = null;
      }

      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          remoteStreamRef.current.removeTrack(track);
        } catch {
          // ignore
        }
      });
      remoteStreamRef.current = new MediaStream();

      iceCandidatesQueue.current = [];
      callPeerRef.current = null;

      setLocalStream(null);
      setRemoteStream(null);
      setRemoteHasVideo(false);
      setRemoteMediaState({ audioEnabled: true, videoEnabled: false });
      setIncomingCall(null);
      setCallState("idle");
      setIsVideoCall(false);
      setIsMuted(false);
      setIsCameraOn(false);
      setSwitchRequest(null);
      setSwitchPending(false);
      setCallDuration(0);
      setIsCallMinimized(false);
      setCallError(null);

      if (playSound) {
        soundEngine.playCallEnded();
      }
      if (logMessage) {
        appendSystemMessage(logMessage);
      }
    },
    [stopCallTimers, appendSystemMessage]
  );

  // Sync remote stream to React state (always fresh reference so video/audio updates immediately)
  const syncRemoteStream = useCallback(() => {
    const tracks = remoteStreamRef.current.getTracks();
    const fresh = new MediaStream(tracks);
    setRemoteStream(fresh);
    const hasLiveVideo = fresh
      .getVideoTracks()
      .some((t) => t.readyState === "live" && !t.muted);
    setRemoteHasVideo(hasLiveVideo);
  }, []);

  // Process buffered ICE candidates safely
  const flushIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const pending = [...iceCandidatesQueue.current];
    iceCandidatesQueue.current = [];
    for (const cand of pending) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (err) {
        console.warn("Failed adding queued ICE candidate:", err);
      }
    }
  }, []);

  // Acquire audio (+ optional video) stream
  const getInitialMedia = useCallback(
    async (wantsVideo: boolean): Promise<{ stream: MediaStream; hasVideo: boolean }> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: wantsVideo
            ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: facingModeRef.current,
              }
            : false,
        });
        localStreamRef.current = stream;
        setLocalStream(new MediaStream(stream.getTracks()));
        const hasVideo = stream.getVideoTracks().length > 0;
        setIsMuted(false);
        setIsCameraOn(hasVideo);
        if (hasVideo) {
          refreshCameraList();
        }
        return { stream, hasVideo };
      } catch (err) {
        // Fallback: if video was requested and camera fails, try audio-only
        if (wantsVideo) {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          localStreamRef.current = audioOnly;
          setLocalStream(new MediaStream(audioOnly.getTracks()));
          setIsMuted(false);
          setIsCameraOn(false);
          pushToast(
            "warning",
            "Camera unavailable",
            "Joined with audio only. Check camera permissions if needed."
          );
          return { stream: audioOnly, hasVideo: false };
        }
        throw err;
      }
    },
    [pushToast, refreshCameraList]
  );

  // Add video track to existing local stream without interrupting audio
  const ensureLocalVideoTrack = useCallback(async (): Promise<MediaStreamTrack | null> => {
    const existingStream = localStreamRef.current;
    const existingVideo = existingStream?.getVideoTracks().find((t) => t.readyState === "live");
    if (existingVideo) {
      existingVideo.enabled = true;
      setIsCameraOn(true);
      setIsVideoCall(true);
      if (existingStream) {
        setLocalStream(new MediaStream(existingStream.getTracks()));
      }
      return existingVideo;
    }

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: facingModeRef.current,
        },
      });
      const newTrack = videoStream.getVideoTracks()[0];
      if (!newTrack) return null;

      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((old) => {
          localStreamRef.current?.removeTrack(old);
          old.stop();
        });
        localStreamRef.current.addTrack(newTrack);
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      } else {
        localStreamRef.current = videoStream;
        setLocalStream(new MediaStream(videoStream.getTracks()));
      }

      const pc = pcRef.current;
      if (pc) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((tr) => tr.receiver.track?.kind === "video" || tr.sender.track?.kind === "video");
        if (videoTransceiver) {
          if (videoTransceiver.direction === "recvonly" || videoTransceiver.direction === "inactive") {
            videoTransceiver.direction = "sendrecv";
          }
          await videoTransceiver.sender.replaceTrack(newTrack);
        } else if (localStreamRef.current) {
          pc.addTrack(newTrack, localStreamRef.current);
        }
      }

      setIsCameraOn(true);
      setIsVideoCall(true);
      refreshCameraList();
      return newTrack;
    } catch (err) {
      pushToast("error", "Camera error", getFriendlyMediaError(err, true));
      return null;
    }
  }, [pushToast, refreshCameraList]);

  // Create RTCPeerConnection cleanly (NO onnegotiationneeded auto-offers!)
  const createPeerConnection = useCallback(
    (peerSocketId: string) => {
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // ignore
        }
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      callPeerRef.current = peerSocketId;
      remoteStreamRef.current = new MediaStream();

      // Add existing local tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.ontrack = (event) => {
        const track = event.track;
        // Avoid duplicating track
        const existing = remoteStreamRef.current.getTracks().find((t) => t.id === track.id);
        if (!existing) {
          remoteStreamRef.current.addTrack(track);
        }

        // Listen for dynamic video track state changes
        if (track.kind === "video") {
          track.onunmute = () => {
            syncRemoteStream();
          };
          track.onmute = () => {
            syncRemoteStream();
          };
          track.onended = () => {
            syncRemoteStream();
          };
          setIsVideoCall(true);
        }

        syncRemoteStream();
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current?.connected) {
          socketRef.current.emit("ice-candidate", {
            to: peerSocketId,
            candidate: event.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") {
          if (disconnectGraceRef.current) {
            clearTimeout(disconnectGraceRef.current);
            disconnectGraceRef.current = null;
          }
          if (ringTimeoutRef.current) {
            clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
          }
          soundEngine.stopAllLoops();
          setCallState("connected");
          startCallDurationTimer();
        } else if (state === "disconnected") {
          if (!disconnectGraceRef.current) {
            disconnectGraceRef.current = setTimeout(() => {
              if (pcRef.current?.connectionState === "disconnected") {
                pushToast("warning", "Connection lost", "Call ended due to network disconnect.");
                closeCall({
                  logMessage: `Call ended · ${formatDurationShort(callDurationRef.current)}`,
                  playSound: true,
                });
              }
            }, 5000);
          }
        } else if (state === "failed") {
          pushToast("error", "Call connection failed", "Please check your internet and try again.");
          closeCall({ logMessage: "Call connection failed", playSound: true });
        }
      };

      return pc;
    },
    [closeCall, pushToast, startCallDurationTimer, syncRemoteStream]
  );

  // Send renegotiation offer (used when upgrading voice -> video)
  const sendRenegotiationOffer = useCallback(async (peerSocketId: string) => {
    const pc = pcRef.current;
    if (!pc || !socketRef.current?.connected) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current.emit("renegotiate-offer", {
        to: peerSocketId,
        offer,
      });
    } catch (err) {
      console.error("Renegotiation offer error:", err);
    }
  }, []);

  /* ================= SOCKET INITIALIZATION ================= */
  useEffect(() => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || "/";
    const socket = io(backendUrl, {
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      let code = localStorage.getItem("userCode");
      if (!code) {
        code = Math.random().toString(36).substring(2, 10).toUpperCase();
        localStorage.setItem("userCode", code);
      }
      socket.emit("set-code", code);
      socket.emit("set-profile", {
        name: userNameRef.current,
        gender: userGenderRef.current,
      });
      setUserState((prev) => ({ ...prev, code }));
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("online-count", (count: number) => {
      setOnlineCount(Math.max(1, count));
    });

    socket.on("your-code", (code: string) => {
      setUserState((prev) => ({ ...prev, code }));
    });

    socket.on("friends-list", (list: string[]) => {
      if (Array.isArray(list)) {
        setFriends(list);
      }
    });

    socket.on("searching", () => {
      setIsSearching(true);
      startSearchTimer();
    });

    socket.on("search-cancelled", () => {
      setIsSearching(false);
      stopSearchTimer();
    });

    socket.on("friend-offline", ({ code }: { code: string }) => {
      setIsSearching(false);
      stopSearchTimer();
      pushToast("warning", "Friend is offline", `Code "${code}" isn't online right now.`);
    });

    socket.on("friend-busy", ({ code }: { code: string }) => {
      setIsSearching(false);
      stopSearchTimer();
      pushToast("warning", "Friend is busy", `Code "${code}" is currently in another chat.`);
    });

    socket.on("invalid-code", ({ message }: { message: string }) => {
      setIsSearching(false);
      stopSearchTimer();
      pushToast("error", "Invalid code", message || "Please check the friend code.");
    });

    socket.on(
      "partner-found",
      (data: { partnerId: string; name: string; code?: string; gender?: string }) => {
        setIsSearching(false);
        stopSearchTimer();
        setPartnerTyping(false);
        setUserState((prev) => ({
          ...prev,
          partnerId: data.partnerId,
          partnerName: data.name || "Stranger",
          partnerCode: data.code || null,
          partnerGender: data.gender || "",
        }));
        setMessages([
          {
            id: `sys-${Date.now()}`,
            from: "System",
            text: `Connected with ${data.name || "Stranger"} — say hi or start a call!`,
            timestamp: formatTimeNow(),
            type: "system",
          },
        ]);
        soundEngine.playPartnerMatched();
        pushToast("success", "Matched!", `You are now chatting with ${data.name || "Stranger"}.`);
      }
    );

    socket.on("partner-updated", ({ name, gender }: { name: string; gender?: string }) => {
      setUserState((prev) => ({
        ...prev,
        partnerName: name || prev.partnerName,
        partnerGender: gender ?? prev.partnerGender,
      }));
    });

    socket.on(
      "receive-message",
      (data: { from: string; text: string; timestamp?: string }) => {
        appendMessage(data.from, data.text, data.timestamp, "user");
        soundEngine.playMessageReceived();
      }
    );

    socket.on("typing", ({ status }: { status: boolean }) => {
      setPartnerTyping(Boolean(status));
    });

    socket.on("friend-added", (code: string) => {
      setFriends((prev) => (prev.includes(code) ? prev : [...prev, code]));
      soundEngine.playNotification();
      pushToast("success", "Friend added!", `Saved code ${code} to your friends list.`);
      appendSystemMessage(`You and your partner are now friends (${code}).`);
    });

    socket.on("partner-disconnected", ({ reason }: { reason?: string } = {}) => {
      const prevName = partnerNameRef.current || "Partner";
      setPartnerTyping(false);
      setIsSearching(false);
      stopSearchTimer();

      if (callStateRef.current !== "idle") {
        closeCall({ playSound: true });
      }

      setUserState((prev) => ({
        ...prev,
        partnerId: null,
        partnerName: null,
        partnerCode: null,
        partnerGender: "",
      }));

      if (reason === "skipped") {
        pushToast("info", "Partner skipped", `${prevName} moved to another chat.`);
      } else {
        pushToast("info", "Partner disconnected", `${prevName} left the conversation.`);
      }
    });

    socket.on("left-chat", () => {
      setIsSearching(false);
      stopSearchTimer();
      setPartnerTyping(false);
      if (callStateRef.current !== "idle") {
        closeCall();
      }
      setUserState((prev) => ({
        ...prev,
        partnerId: null,
        partnerName: null,
        partnerCode: null,
        partnerGender: "",
      }));
      setMessages([]);
    });

    /* ---------- WEBRTC SIGNALING EVENTS ---------- */
    socket.on("call-offer", (data: IncomingCallData) => {
      if (callStateRef.current !== "idle") {
        socket.emit("call-busy", { to: data.from });
        return;
      }

      callPeerRef.current = data.from;
      setIncomingCall(data);
      setIsVideoCall(data.video);
      setCallState("ringing");
      setIsCallMinimized(false);
      setRemoteMediaState({ audioEnabled: true, videoEnabled: data.video });
      soundEngine.startIncomingRing();

      // Auto-miss if unanswered after 30s
      if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === "ringing") {
          socket.emit("call-rejected", { to: data.from, reason: "timeout" });
          closeCall({ logMessage: `Missed call from ${data.name}`, playSound: true });
          pushToast("info", "Missed call", `${data.name} stopped calling.`);
        }
      }, RING_TIMEOUT_MS);
    });

    socket.on("call-answer", async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        soundEngine.stopOutgoingRingback();
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushIceCandidates(pc);
        setCallState("connected");
        soundEngine.playCallConnected();
        startCallDurationTimer();
        emitMediaState(
          callPeerRef.current,
          localStreamRef.current?.getAudioTracks().some((t) => t.enabled) ?? true,
          localStreamRef.current?.getVideoTracks().some((t) => t.enabled) ?? false
        );
      } catch (err) {
        console.error("Failed handling call-answer:", err);
        closeCall({ logMessage: "Call failed to connect", playSound: true });
      }
    });

    socket.on("ice-candidate", async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      const pc = pcRef.current;
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn("Failed adding ICE candidate:", err);
        }
      } else {
        iceCandidatesQueue.current.push(candidate);
      }
    });

    socket.on("call-rejected", ({ reason }: { reason?: string } = {}) => {
      const wasActive = callStateRef.current === "connected";
      const dur = callDurationRef.current;
      const msg =
        reason === "timeout"
          ? "No answer"
          : reason === "cancelled"
          ? "Caller cancelled the call"
          : wasActive
          ? `Call ended · ${formatDurationShort(dur)}`
          : "Call declined";
      pushToast(
        "info",
        reason === "timeout" ? "No answer" : wasActive ? "Call ended" : "Call declined",
        reason === "cancelled" ? "Partner cancelled the incoming call." : undefined
      );
      closeCall({ logMessage: msg, playSound: true });
    });

    socket.on("call-end", ({ reason }: { reason?: string } = {}) => {
      const wasConnected = callStateRef.current === "connected";
      const dur = callDurationRef.current;
      const label =
        reason === "disconnect" || reason === "partner-left"
          ? "Call ended (partner left)"
          : wasConnected
          ? `Call ended · ${formatDurationShort(dur)}`
          : "Call cancelled";
      closeCall({ logMessage: label, playSound: true });
      if (wasConnected) {
        pushToast("info", "Call ended", `Duration: ${formatDurationShort(dur)}`);
      }
    });

    socket.on("call-busy", () => {
      pushToast("warning", "Partner is busy", "They are currently in another call.");
      closeCall({ logMessage: "Partner is busy", playSound: true });
    });

    socket.on("call-failed", ({ reason }: { reason?: string }) => {
      pushToast("error", "Call failed", reason || "Could not reach partner.");
      closeCall({ playSound: true });
    });

    /* ---------- IN-CALL VIDEO SWITCH & RENEGOTIATION ---------- */
    socket.on("video-switch-request", ({ from, name }: { from: string; name?: string }) => {
      if (callStateRef.current !== "connected") return;
      setSwitchRequest({ from, name: name || partnerNameRef.current || "Partner" });
      soundEngine.playSwitchRequest();
    });

    socket.on(
      "video-switch-response",
      async ({ accepted, reason }: { accepted: boolean; reason?: string }) => {
        setSwitchPending(false);
        const peerId = callPeerRef.current || partnerIdRef.current;
        if (!accepted) {
          pushToast(
            "info",
            "Video request declined",
            reason || "Partner preferred to stay on voice."
          );
          return;
        }
        if (!pcRef.current || !peerId) return;

        pushToast("success", "Switching to video", "Turning on your camera...");
        const track = await ensureLocalVideoTrack();
        if (track) {
          emitMediaState(
            peerId,
            localStreamRef.current?.getAudioTracks().some((t) => t.enabled) ?? true,
            true
          );
        }
        // Requester always drives the renegotiation offer to prevent glare!
        await sendRenegotiationOffer(peerId);
        appendSystemMessage("Switched to video call");
      }
    );

    socket.on("renegotiate-offer", async ({ from, offer }: { from: string; offer: RTCSessionDescriptionInit }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("renegotiate-answer", { to: from, answer });
        syncRemoteStream();
      } catch (err) {
        console.error("Failed handling renegotiate-offer:", err);
      }
    });

    socket.on("renegotiate-answer", async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        syncRemoteStream();
      } catch (err) {
        console.error("Failed handling renegotiate-answer:", err);
      }
    });

    socket.on(
      "media-state",
      ({ audioEnabled, videoEnabled }: { audioEnabled: boolean; videoEnabled: boolean }) => {
        setRemoteMediaState({ audioEnabled, videoEnabled });
        setRemoteHasVideo(videoEnabled && remoteStreamRef.current.getVideoTracks().some((t) => t.readyState === "live"));
      }
    );

    return () => {
      stopSearchTimer();
      stopCallTimers();
      soundEngine.stopAllLoops();
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // ignore
        }
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      socket.disconnect();
    };
  }, [
    appendMessage,
    appendSystemMessage,
    closeCall,
    emitMediaState,
    ensureLocalVideoTrack,
    flushIceCandidates,
    pushToast,
    sendRenegotiationOffer,
    startCallDurationTimer,
    startSearchTimer,
    stopCallTimers,
    stopSearchTimer,
    syncRemoteStream,
  ]);

  /* ================= USER ACTIONS ================= */
  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    soundEngine.setEnabled(next);
    setSoundEnabled(next);
    if (next) {
      soundEngine.playToggle(true);
    }
    pushToast("info", next ? "Sounds enabled" : "Sounds muted");
  }, [soundEnabled, pushToast]);

  const findPartner = useCallback(
    (searchCode?: string) => {
      soundEngine.unlock();
      if (!socketRef.current?.connected) {
        pushToast("error", "Not connected", "Connecting to server, please wait a moment.");
        return;
      }

      if (callStateRef.current !== "idle") {
        closeCall();
      }

      const cleanedCode = searchCode?.trim() || "";
      socketRef.current.emit("set-profile", {
        name: userNameRef.current,
        gender: userGenderRef.current,
      });
      socketRef.current.emit("find-partner", { searchCode: cleanedCode });

      if (!cleanedCode) {
        setIsSearching(true);
        startSearchTimer();
      } else {
        setIsSearching(false);
        stopSearchTimer();
        pushToast("info", "Connecting...", `Looking for friend code "${cleanedCode}".`);
      }
    },
    [closeCall, pushToast, startSearchTimer, stopSearchTimer]
  );

  const cancelSearch = useCallback(() => {
    socketRef.current?.emit("cancel-search");
    setIsSearching(false);
    stopSearchTimer();
  }, [stopSearchTimer]);

  const sendMessage = useCallback(
    (text: string) => {
      soundEngine.unlock();
      const cleaned = text.trim();
      if (!cleaned || !partnerIdRef.current) return;
      appendMessage("You", cleaned, formatTimeNow(), "user");
      socketRef.current?.emit("send-message", cleaned);
      soundEngine.playMessageSent();
    },
    [appendMessage]
  );

  const sendTyping = useCallback((status: boolean) => {
    if (!partnerIdRef.current) return;
    socketRef.current?.emit("typing", status);
  }, []);

  const addFriend = useCallback(() => {
    if (!partnerIdRef.current) return;
    socketRef.current?.emit("add-friend");
  }, []);

  const skipPartner = useCallback(() => {
    soundEngine.unlock();
    if (callStateRef.current !== "idle") {
      if (callPeerRef.current) {
        socketRef.current?.emit("call-end", { to: callPeerRef.current, reason: "skipped" });
      }
      closeCall();
    }
    setPartnerTyping(false);
    setMessages([]);
    setUserState((prev) => ({
      ...prev,
      partnerId: null,
      partnerName: null,
      partnerCode: null,
      partnerGender: "",
    }));
    setIsSearching(true);
    startSearchTimer();
    socketRef.current?.emit("skip-partner");
    pushToast("info", "Finding next match...", "Skipping to someone new.");
  }, [closeCall, pushToast, startSearchTimer]);

  const leaveChat = useCallback(() => {
    if (callStateRef.current !== "idle") {
      if (callPeerRef.current) {
        socketRef.current?.emit("call-end", { to: callPeerRef.current, reason: "left" });
      }
      closeCall();
    }
    setIsSearching(false);
    stopSearchTimer();
    setPartnerTyping(false);
    setMessages([]);
    setUserState((prev) => ({
      ...prev,
      partnerId: null,
      partnerName: null,
      partnerCode: null,
      partnerGender: "",
    }));
    socketRef.current?.emit("leave-chat");
  }, [closeCall, stopSearchTimer]);

  /* ================= CALL ACTIONS ================= */
  const startCall = useCallback(
    async (wantsVideo: boolean) => {
      soundEngine.unlock();
      const targetId = partnerIdRef.current;
      if (!targetId) {
        pushToast("warning", "No partner connected", "Start a chat first before calling.");
        return;
      }
      if (callStateRef.current !== "idle") return;

      setCallError(null);
      setCallState("calling");
      setIsVideoCall(wantsVideo);
      setIsCallMinimized(false);
      callPeerRef.current = targetId;

      try {
        const { hasVideo } = await getInitialMedia(wantsVideo);
        const pc = createPeerConnection(targetId);

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true, // Always negotiate video slot gracefully!
        });
        await pc.setLocalDescription(offer);

        socketRef.current?.emit("call-offer", {
          to: targetId,
          offer,
          video: hasVideo,
          name: userNameRef.current,
        });

        setIsVideoCall(hasVideo);
        soundEngine.startOutgoingRingback();

        if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = setTimeout(() => {
          if (callStateRef.current === "calling") {
            socketRef.current?.emit("call-end", { to: targetId, reason: "timeout" });
            pushToast("info", "No answer", "Partner didn't pick up in time.");
            closeCall({ logMessage: "Unanswered call", playSound: true });
          }
        }, RING_TIMEOUT_MS);
      } catch (err) {
        const message = getFriendlyMediaError(err, wantsVideo);
        setCallError(message);
        pushToast("error", "Unable to start call", message);
        closeCall();
      }
    },
    [closeCall, createPeerConnection, getInitialMedia, pushToast]
  );

  const acceptCall = useCallback(async () => {
    soundEngine.unlock();
    if (!incomingCall) return;

    const { from, offer, video } = incomingCall;
    soundEngine.stopIncomingRing();
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }

    setCallState("connecting");
    setIncomingCall(null);

    try {
      const { hasVideo } = await getInitialMedia(video);
      const pc = createPeerConnection(from);

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushIceCandidates(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socketRef.current?.emit("call-answer", { to: from, answer });
      setIsVideoCall(video || hasVideo);
      setCallState("connected");
      soundEngine.playCallConnected();
      startCallDurationTimer();
      emitMediaState(from, true, hasVideo);
    } catch (err) {
      const message = getFriendlyMediaError(err, video);
      pushToast("error", "Could not accept call", message);
      socketRef.current?.emit("call-rejected", { to: from, reason: "media-error" });
      closeCall();
    }
  }, [
    closeCall,
    createPeerConnection,
    emitMediaState,
    flushIceCandidates,
    getInitialMedia,
    incomingCall,
    pushToast,
    startCallDurationTimer,
  ]);

  const rejectCall = useCallback(() => {
    soundEngine.unlock();
    if (incomingCall) {
      socketRef.current?.emit("call-rejected", {
        to: incomingCall.from,
        reason: "declined",
      });
    }
    closeCall({ logMessage: "Declined incoming call", playSound: true });
  }, [closeCall, incomingCall]);

  const endCall = useCallback(() => {
    soundEngine.unlock();
    const peerId = callPeerRef.current || partnerIdRef.current;
    const wasCalling = callStateRef.current === "calling";
    const wasConnected = callStateRef.current === "connected";
    const dur = callDurationRef.current;

    if (peerId) {
      socketRef.current?.emit(wasCalling ? "call-rejected" : "call-end", {
        to: peerId,
        reason: wasCalling ? "cancelled" : "ended",
      });
    }

    closeCall({
      logMessage: wasConnected
        ? `Call ended · ${formatDurationShort(dur)}`
        : wasCalling
        ? "Call cancelled"
        : "Call ended",
      playSound: true,
    });
  }, [closeCall]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;

    const nextEnabled = !audioTracks[0].enabled;
    audioTracks.forEach((t) => {
      t.enabled = nextEnabled;
    });
    setIsMuted(!nextEnabled);
    soundEngine.playToggle(nextEnabled);
    emitMediaState(
      callPeerRef.current,
      nextEnabled,
      stream.getVideoTracks().some((t) => t.enabled)
    );
  }, [emitMediaState]);

  const requestVideoSwitch = useCallback(() => {
    soundEngine.unlock();
    const peerId = callPeerRef.current || partnerIdRef.current;
    if (!peerId || callStateRef.current !== "connected") return;
    if (switchPending) return;

    setSwitchPending(true);
    socketRef.current?.emit("video-switch-request", { to: peerId });
    soundEngine.playToggle(true);
    pushToast("info", "Video request sent", "Waiting for partner to accept...");

    // Auto-clear pending state after 15s if partner doesn't respond
    setTimeout(() => {
      setSwitchPending(false);
    }, 15000);
  }, [pushToast, switchPending]);

  const toggleCamera = useCallback(async () => {
    soundEngine.unlock();
    const stream = localStreamRef.current;
    if (!stream) return;

    const videoTracks = stream.getVideoTracks().filter((t) => t.readyState === "live");
    if (videoTracks.length > 0) {
      const nextEnabled = !videoTracks[0].enabled;
      videoTracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      setIsCameraOn(nextEnabled);
      setLocalStream(new MediaStream(stream.getTracks()));
      soundEngine.playToggle(nextEnabled);
      emitMediaState(
        callPeerRef.current,
        stream.getAudioTracks().some((t) => t.enabled),
        nextEnabled
      );
    } else {
      // Currently voice-only -> ask partner to switch to video!
      requestVideoSwitch();
    }
  }, [emitMediaState, requestVideoSwitch]);

  const respondVideoSwitch = useCallback(
    async (accepted: boolean) => {
      soundEngine.unlock();
      const target = switchRequest?.from || callPeerRef.current || partnerIdRef.current;
      setSwitchRequest(null);
      if (!target) return;

      if (!accepted) {
        socketRef.current?.emit("video-switch-response", {
          to: target,
          accepted: false,
        });
        return;
      }

      // Add acceptor's camera first (if available) BEFORE sending accepted signal
      const track = await ensureLocalVideoTrack();
      if (track) {
        emitMediaState(
          target,
          localStreamRef.current?.getAudioTracks().some((t) => t.enabled) ?? true,
          true
        );
      }
      setIsVideoCall(true);
      socketRef.current?.emit("video-switch-response", {
        to: target,
        accepted: true,
      });
      appendSystemMessage("Switched to video call");
    },
    [appendSystemMessage, emitMediaState, ensureLocalVideoTrack, switchRequest]
  );

  const flipCamera = useCallback(async () => {
    const pc = pcRef.current;
    const stream = localStreamRef.current;
    if (!pc || !stream) return;

    const nextMode = facingModeRef.current === "user" ? "environment" : "user";
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextMode },
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      facingModeRef.current = nextMode;
      const oldTracks = stream.getVideoTracks();
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      oldTracks.forEach((t) => {
        stream.removeTrack(t);
        t.stop();
      });
      stream.addTrack(newTrack);
      setLocalStream(new MediaStream(stream.getTracks()));
      soundEngine.playToggle(true);
    } catch (err) {
      pushToast("error", "Cannot flip camera", getFriendlyMediaError(err, true));
    }
  }, [pushToast]);

  return {
    connected,
    onlineCount,
    isSearching,
    searchSeconds,
    soundEnabled,
    toggleSound,
    userState,
    setUserState,
    messages,
    friends,
    partnerTyping,
    toasts,
    dismissToast,
    pushToast,
    sendMessage,
    sendTyping,
    findPartner,
    cancelSearch,
    addFriend,
    skipPartner,
    leaveChat,
    /* Call state & actions */
    callState,
    incomingCall,
    isVideoCall,
    isMuted,
    isCameraOn,
    localStream,
    remoteStream,
    remoteHasVideo,
    remoteMediaState,
    callDuration,
    callError,
    hasMultipleCameras,
    isCallMinimized,
    setIsCallMinimized,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    flipCamera,
    /* Video switch actions */
    switchRequest,
    switchPending,
    requestVideoSwitch,
    respondVideoSwitch,
  };
}
