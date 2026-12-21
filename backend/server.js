require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const app = express();
const http = require("http").createServer(app);
const { Server } = require("socket.io");

const io = new Server(http, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  pingInterval: 15000,
  pingTimeout: 20000,
});

const User = require("./models/User");

/* ================= STATIC & HEALTH ================= */
const distDir = path.join(__dirname, "../frontend/dist");
const distIndex = path.join(distDir, "index.html");

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    online: users.size,
    dbConnected,
    uptime: Math.floor(process.uptime()),
  });
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}

app.get("/", (req, res) => {
  if (fs.existsSync(distIndex)) {
    return res.sendFile(distIndex);
  }
  res.send("Random-Chatterbot Backend is running smoothly!");
});

/* ================= IN-MEMORY STATE ================= */
const users = new Map(); // socket.id => user
const queue = [];
const friends = new Map(); // code => Set<code: string>
const codeToSocket = new Map(); // code => socket.id
let dbConnected = false;

/* ================= DATABASE ================= */
if (process.env.MONGO_URI) {
  mongoose
    .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
    .then(() => {
      dbConnected = true;
      console.log("📦 Connected to MongoDB");
    })
    .catch((err) => {
      dbConnected = false;
      console.warn("⚠️ MongoDB unavailable, continuing in-memory:", err.message);
    });

  mongoose.connection.on("disconnected", () => {
    dbConnected = false;
  });
  mongoose.connection.on("connected", () => {
    dbConnected = true;
  });
} else {
  console.warn("⚠️ MONGO_URI not set, running with in-memory friends storage.");
}

/* ================= HELPERS ================= */
function sanitizeName(name) {
  if (typeof name !== "string") return "Stranger";
  const cleaned = name.trim().slice(0, 32);
  return cleaned || "Stranger";
}

function sanitizeCode(code) {
  if (typeof code !== "string") return "";
  return code.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
}

function getFriendsArray(code) {
  if (!code) return [];
  if (!friends.has(code)) friends.set(code, new Set());
  return Array.from(friends.get(code));
}

function broadcastOnlineCount() {
  io.emit("online-count", users.size);
}

function removeFromQueue(user) {
  const i = queue.indexOf(user);
  if (i !== -1) queue.splice(i, 1);
}

function clearCallState(user) {
  if (!user) return;
  user.inCall = false;
  user.callPeer = null;
}

function endCallBetween(user, reason = "ended") {
  if (!user) return;
  const peerId = user.callPeer;
  clearCallState(user);

  if (peerId) {
    const peer = users.get(peerId);
    if (peer) {
      if (peer.callPeer === user.socketId) {
        clearCallState(peer);
      }
      peer.socket.emit("call-end", { from: user.socketId, reason });
    }
  }
}

function match(a, b) {
  removeFromQueue(a);
  removeFromQueue(b);

  a.partner = b.socketId;
  b.partner = a.socketId;
  a.lastPartnerId = b.socketId;
  b.lastPartnerId = a.socketId;

  a.socket.emit("partner-found", {
    partnerId: b.socketId,
    name: b.name || "Stranger",
    code: b.code,
    gender: b.gender || "",
  });

  b.socket.emit("partner-found", {
    partnerId: a.socketId,
    name: a.name || "Stranger",
    code: a.code,
    gender: a.gender || "",
  });
}

function disconnectPartner(user, reason = "left") {
  if (!user) return null;
  if (user.inCall || user.callPeer) {
    endCallBetween(user, "partner-left");
  }

  const partnerId = user.partner;
  if (partnerId) {
    const other = users.get(partnerId);
    user.partner = null;
    if (other && other.partner === user.socketId) {
      other.partner = null;
      clearCallState(other);
      other.socket.emit("partner-disconnected", { reason });
    }
    return partnerId;
  }
  return null;
}

function tryRandomMatch(user, avoidSocketId = null) {
  removeFromQueue(user);

  // Prefer someone different from the partner just skipped
  let waiting = queue.find(
    (u) =>
      u.socketId !== user.socketId &&
      !u.partner &&
      users.has(u.socketId) &&
      (!avoidSocketId || u.socketId !== avoidSocketId)
  );

  // If no one else is waiting, allow re-matching only if user didn't just skip them
  if (!waiting && !avoidSocketId) {
    waiting = queue.find(
      (u) => u.socketId !== user.socketId && !u.partner && users.has(u.socketId)
    );
  }

  if (waiting) {
    match(user, waiting);
    return true;
  }

  queue.push(user);
  user.socket.emit("searching");
  return false;
}

/* ================= SOCKET ================= */
io.on("connection", (socket) => {
  const user = {
    socketId: socket.id,
    socket,
    code: null,
    name: "Stranger",
    gender: "",
    partner: null,
    lastPartnerId: null,
    inCall: false,
    callPeer: null,
  };

  users.set(socket.id, user);
  broadcastOnlineCount();

  /* ---------- SET CODE ---------- */
  socket.on("set-code", async (rawCode) => {
    const code = sanitizeCode(rawCode);
    if (!code) return;

    // Clean up previous mapping if this socket changed codes
    if (user.code && user.code !== code && codeToSocket.get(user.code) === socket.id) {
      codeToSocket.delete(user.code);
    }

    user.code = code;
    codeToSocket.set(code, socket.id);

    if (!friends.has(code)) {
      friends.set(code, new Set());
    }

    if (dbConnected) {
      try {
        const dbUser = await User.findOneAndUpdate(
          { code },
          {
            $setOnInsert: {
              code,
              name: user.name,
              gender: user.gender,
              friends: [],
            },
          },
          { new: true, upsert: true }
        );

        if (dbUser && Array.isArray(dbUser.friends)) {
          const set = friends.get(code);
          dbUser.friends.forEach((f) => set.add(f));
        }
      } catch (err) {
        console.warn("Failed to load user from DB:", err.message);
      }
    }

    socket.emit("your-code", code);
    socket.emit("friends-list", getFriendsArray(code));
  });

  /* ---------- SET NAME / PROFILE ---------- */
  socket.on("set-name", (name) => {
    user.name = sanitizeName(name);
    if (user.partner) {
      const other = users.get(user.partner);
      other?.socket.emit("partner-updated", { name: user.name, gender: user.gender });
    }
    if (dbConnected && user.code) {
      User.updateOne({ code: user.code }, { $set: { name: user.name } }).catch(() => {});
    }
  });

  socket.on("set-profile", ({ name, gender } = {}) => {
    if (name !== undefined) user.name = sanitizeName(name);
    if (typeof gender === "string") user.gender = gender.slice(0, 16);

    if (user.partner) {
      const other = users.get(user.partner);
      other?.socket.emit("partner-updated", { name: user.name, gender: user.gender });
    }
    if (dbConnected && user.code) {
      User.updateOne(
        { code: user.code },
        { $set: { name: user.name, gender: user.gender } }
      ).catch(() => {});
    }
  });

  /* ---------- FIND PARTNER ---------- */
  socket.on("find-partner", ({ searchCode } = {}) => {
    const cleanedCode = sanitizeCode(searchCode);

    // If user already had a partner or was waiting, reset cleanly
    if (user.partner) {
      disconnectPartner(user, "switched");
    }
    removeFromQueue(user);

    // Friend code based connect
    if (cleanedCode) {
      if (cleanedCode === user.code) {
        socket.emit("invalid-code", { message: "That's your own access code!" });
        return;
      }

      const targetSocketId = codeToSocket.get(cleanedCode);
      const target = targetSocketId ? users.get(targetSocketId) : null;

      if (!target) {
        socket.emit("friend-offline", { code: cleanedCode });
        return;
      }

      if (target.partner) {
        socket.emit("friend-busy", { code: cleanedCode });
        return;
      }

      match(user, target);
      return;
    }

    // Random match
    tryRandomMatch(user);
  });

  /* ---------- CANCEL SEARCH ---------- */
  socket.on("cancel-search", () => {
    removeFromQueue(user);
    socket.emit("search-cancelled");
  });

  /* ---------- CHAT ---------- */
  socket.on("send-message", (text) => {
    if (!user.partner || typeof text !== "string") return;
    const cleaned = text.trim().slice(0, 2000);
    if (!cleaned) return;

    const partner = users.get(user.partner);
    if (!partner) {
      user.partner = null;
      socket.emit("partner-disconnected", { reason: "offline" });
      return;
    }

    partner.socket.emit("receive-message", {
      from: user.name || "Stranger",
      text: cleaned,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
  });

  socket.on("typing", (status) => {
    if (!user.partner) return;
    const partner = users.get(user.partner);
    partner?.socket.emit("typing", { status: Boolean(status) });
  });

  /* ---------- FRIEND ADD (SINGLE CLEAN HANDLER) ---------- */
  socket.on("add-friend", async () => {
    if (!user.partner || !user.code) return;

    const partner = users.get(user.partner);
    if (!partner || !partner.code) return;

    const meCode = user.code;
    const otherCode = partner.code;
    if (meCode === otherCode) return;

    if (!friends.has(meCode)) friends.set(meCode, new Set());
    if (!friends.has(otherCode)) friends.set(otherCode, new Set());

    const alreadyFriends = friends.get(meCode).has(otherCode);
    friends.get(meCode).add(otherCode);
    friends.get(otherCode).add(meCode);

    if (dbConnected) {
      try {
        await Promise.all([
          User.updateOne(
            { code: meCode },
            { $addToSet: { friends: otherCode } },
            { upsert: true }
          ),
          User.updateOne(
            { code: otherCode },
            { $addToSet: { friends: meCode } },
            { upsert: true }
          ),
        ]);
      } catch (err) {
        console.warn("Failed to persist friend:", err.message);
      }
    }

    if (!alreadyFriends) {
      socket.emit("friend-added", otherCode);
      partner.socket.emit("friend-added", meCode);
    }
    socket.emit("friends-list", getFriendsArray(meCode));
    partner.socket.emit("friends-list", getFriendsArray(otherCode));
  });

  /* ---------- SKIP / LEAVE ---------- */
  socket.on("skip-partner", () => {
    const previousPartnerId = disconnectPartner(user, "skipped");
    tryRandomMatch(user, previousPartnerId);
  });

  socket.on("leave-chat", () => {
    disconnectPartner(user, "left");
    removeFromQueue(user);
    socket.emit("left-chat");
  });

  /* ---------- WEBRTC SIGNALING ---------- */
  socket.on("call-offer", ({ to, offer, video, name } = {}) => {
    if (!to || !offer) return;
    const target = users.get(to);

    if (!target) {
      socket.emit("call-failed", { reason: "Partner is no longer online." });
      return;
    }

    if (target.callPeer && target.callPeer !== socket.id) {
      socket.emit("call-busy", { from: to });
      return;
    }

    user.callPeer = to;
    user.inCall = false;
    target.callPeer = socket.id;
    target.inCall = false;

    target.socket.emit("call-offer", {
      from: socket.id,
      name: sanitizeName(name || user.name),
      offer,
      video: Boolean(video),
    });
  });

  socket.on("call-answer", ({ to, answer } = {}) => {
    if (!to || !answer) return;
    const target = users.get(to);
    if (!target) {
      clearCallState(user);
      socket.emit("call-failed", { reason: "Caller disconnected." });
      return;
    }

    user.inCall = true;
    user.callPeer = to;
    target.inCall = true;
    target.callPeer = socket.id;

    target.socket.emit("call-answer", {
      from: socket.id,
      answer,
    });
  });

  socket.on("ice-candidate", ({ to, candidate } = {}) => {
    if (!to || !candidate) return;
    const target = users.get(to);
    target?.socket.emit("ice-candidate", {
      from: socket.id,
      candidate,
    });
  });

  socket.on("call-rejected", ({ to, reason } = {}) => {
    const peerId = to || user.callPeer;
    clearCallState(user);
    if (peerId) {
      const target = users.get(peerId);
      if (target) {
        if (target.callPeer === socket.id) clearCallState(target);
        target.socket.emit("call-rejected", {
          from: socket.id,
          reason: reason || "declined",
        });
      }
    }
  });

  socket.on("call-end", ({ to, reason } = {}) => {
    const peerId = to || user.callPeer;
    clearCallState(user);
    if (peerId) {
      const target = users.get(peerId);
      if (target) {
        if (target.callPeer === socket.id) clearCallState(target);
        target.socket.emit("call-end", {
          from: socket.id,
          reason: reason || "ended",
        });
      }
    }
  });

  socket.on("call-busy", ({ to } = {}) => {
    if (!to) return;
    users.get(to)?.socket.emit("call-busy", { from: socket.id });
  });

  /* ---------- IN-CALL VIDEO SWITCH & RENEGOTIATION ---------- */
  socket.on("video-switch-request", ({ to } = {}) => {
    if (!to) return;
    const target = users.get(to);
    if (!target) {
      socket.emit("video-switch-response", {
        from: to,
        accepted: false,
        reason: "Partner is offline.",
      });
      return;
    }
    target.socket.emit("video-switch-request", {
      from: socket.id,
      name: user.name || "Partner",
    });
  });

  socket.on("video-switch-response", ({ to, accepted, reason } = {}) => {
    if (!to) return;
    const target = users.get(to);
    target?.socket.emit("video-switch-response", {
      from: socket.id,
      accepted: Boolean(accepted),
      reason: reason || "",
    });
  });

  socket.on("renegotiate-offer", ({ to, offer } = {}) => {
    if (!to || !offer) return;
    const target = users.get(to);
    target?.socket.emit("renegotiate-offer", {
      from: socket.id,
      offer,
    });
  });

  socket.on("renegotiate-answer", ({ to, answer } = {}) => {
    if (!to || !answer) return;
    const target = users.get(to);
    target?.socket.emit("renegotiate-answer", {
      from: socket.id,
      answer,
    });
  });

  socket.on("media-state", ({ to, audioEnabled, videoEnabled } = {}) => {
    if (!to) return;
    const target = users.get(to);
    target?.socket.emit("media-state", {
      from: socket.id,
      audioEnabled: Boolean(audioEnabled),
      videoEnabled: Boolean(videoEnabled),
    });
  });

  /* ---------- DISCONNECT ---------- */
  socket.on("disconnect", () => {
    disconnectPartner(user, "disconnected");
    removeFromQueue(user);
    users.delete(socket.id);
    if (user.code && codeToSocket.get(user.code) === socket.id) {
      codeToSocket.delete(user.code);
    }
    broadcastOnlineCount();
  });
});

/* ================= SPA FALLBACK ================= */
app.get("*", (req, res) => {
  if (fs.existsSync(distIndex)) {
    return res.sendFile(distIndex);
  }
  res.status(404).json({ error: "Not found" });
});

/* ================= START SERVER ================= */
const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
