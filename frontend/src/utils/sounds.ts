// Lightweight Web Audio API sound synthesizer — zero external assets, instant playback.
// Safely handles autoplay restrictions and respects user mute preference.

const SOUND_PREF_KEY = 'chatterbot_sound_enabled';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ringInterval: ReturnType<typeof setInterval> | null = null;
  private ringbackInterval: ReturnType<typeof setInterval> | null = null;
  private enabled = true;

  constructor() {
    try {
      const saved = localStorage.getItem(SOUND_PREF_KEY);
      if (saved !== null) this.enabled = saved === 'true';
    } catch {
      this.enabled = true;
    }
  }

  public isEnabled() {
    return this.enabled;
  }

  public setEnabled(value: boolean) {
    this.enabled = value;
    try {
      localStorage.setItem(SOUND_PREF_KEY, String(value));
    } catch {
      // ignore storage errors
    }
    if (!value) {
      this.stopAllLoops();
    }
  }

  public unlock() {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    frequency: number,
    duration: number,
    options: {
      type?: OscillatorType;
      volume?: number;
      delay?: number;
      slideTo?: number;
    } = {}
  ) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const { type = 'sine', volume = 0.08, delay = 0, slideTo } = options;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playMessageSent() {
    this.playTone(520, 0.075, { type: 'sine', volume: 0.05, slideTo: 660 });
  }

  public playMessageReceived() {
    this.playTone(620, 0.09, { type: 'triangle', volume: 0.06, slideTo: 780 });
    this.playTone(880, 0.1, { type: 'sine', volume: 0.04, delay: 0.05 });
  }

  public playPartnerMatched() {
    this.playTone(523.25, 0.16, { type: 'sine', volume: 0.07, delay: 0 }); // C5
    this.playTone(659.25, 0.16, { type: 'sine', volume: 0.07, delay: 0.09 }); // E5
    this.playTone(783.99, 0.24, { type: 'sine', volume: 0.08, delay: 0.18 }); // G5
  }

  public playCallConnected() {
    this.playTone(440, 0.12, { type: 'sine', volume: 0.08, delay: 0 });
    this.playTone(659.25, 0.22, { type: 'sine', volume: 0.08, delay: 0.09 });
  }

  public playCallEnded() {
    this.playTone(440, 0.14, { type: 'sine', volume: 0.07, delay: 0, slideTo: 330 });
    this.playTone(300, 0.22, { type: 'sine', volume: 0.06, delay: 0.12, slideTo: 210 });
  }

  public playSwitchRequest() {
    this.playTone(587.33, 0.12, { type: 'triangle', volume: 0.08, delay: 0 });
    this.playTone(880, 0.18, { type: 'sine', volume: 0.07, delay: 0.1 });
  }

  public playToggle(on: boolean) {
    this.playTone(on ? 540 : 380, 0.06, { type: 'sine', volume: 0.05 });
  }

  public playNotification() {
    this.playTone(698.46, 0.1, { type: 'sine', volume: 0.05 });
    this.playTone(880, 0.14, { type: 'sine', volume: 0.05, delay: 0.08 });
  }

  private ringBurst() {
    // Pleasant melodic incoming ring chime
    this.playTone(659.25, 0.22, { type: 'sine', volume: 0.09, delay: 0 }); // E5
    this.playTone(880, 0.22, { type: 'sine', volume: 0.08, delay: 0.18 }); // A5
    this.playTone(783.99, 0.28, { type: 'sine', volume: 0.07, delay: 0.38 }); // G5
  }

  public startIncomingRing() {
    this.stopAllLoops();
    if (!this.enabled) return;
    this.ringBurst();
    this.ringInterval = setInterval(() => {
      this.ringBurst();
    }, 2100);
  }

  private ringbackBurst() {
    // Gentle dual-tone outgoing ringback (like a modern phone)
    this.playTone(440, 0.75, { type: 'sine', volume: 0.045, delay: 0 });
    this.playTone(480, 0.75, { type: 'sine', volume: 0.045, delay: 0 });
  }

  public startOutgoingRingback() {
    this.stopAllLoops();
    if (!this.enabled) return;
    this.ringbackBurst();
    this.ringbackInterval = setInterval(() => {
      this.ringbackBurst();
    }, 2600);
  }

  public stopIncomingRing() {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
  }

  public stopOutgoingRingback() {
    if (this.ringbackInterval) {
      clearInterval(this.ringbackInterval);
      this.ringbackInterval = null;
    }
  }

  public stopAllLoops() {
    this.stopIncomingRing();
    this.stopOutgoingRingback();
  }
}

export const soundEngine = new SoundEngine();
