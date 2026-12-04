// Fast Boss Text-to-Speech Queue Manager with Lip-Sync state callback

class BossTtsEngine {
  private queue: string[] = [];
  private isPlaying: boolean = false;
  private isMuted: boolean = false;
  private lastTtsTime: number = 0;
  private currentAudio: HTMLAudioElement | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;
  private cooldownTimer: NodeJS.Timeout | null = null;

  public setSpeakingListener(listener: (speaking: boolean) => void) {
    this.onSpeakingChange = listener;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopAll();
    }
  }

  public stopAll() {
    this.queue = [];
    if (this.cooldownTimer) {
      clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.setPlaying(false);
  }

  private setPlaying(playing: boolean) {
    this.isPlaying = playing;
    this.onSpeakingChange?.(playing);
  }

  public speak(text: string, priority = false) {
    if (this.isMuted || !text.trim()) return;

    const clean = text
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/[“”"]/g, '')
      .trim();
    if (!clean) return;

    if (priority) {
      // Priority lines (like knockout / 100-like storm / big gifts) take top slot
      this.queue = [clean, ...this.queue].slice(0, 2);
    } else {
      // Keep max 2 queued lines so rapid interactions don't pile up stale lines
      if (this.queue.length >= 2) {
        this.queue.shift();
      }
      this.queue.push(clean);
    }

    this.processQueue();
  }

  private processQueue() {
    if (this.isMuted || this.isPlaying || this.queue.length === 0) return;

    const now = Date.now();
    const elapsed = now - this.lastTtsTime;
    const minIntervalMs = 1200; // Reduced from 2800ms -> 1200ms for snappy delivery

    if (elapsed < minIntervalMs) {
      if (!this.cooldownTimer) {
        this.cooldownTimer = setTimeout(() => {
          this.cooldownTimer = null;
          this.processQueue();
        }, minIntervalMs - elapsed);
      }
      return;
    }

    const nextText = this.queue.shift();
    if (!nextText) return;

    this.lastTtsTime = Date.now();
    void this.playAudioTts(nextText);
  }

  private async playAudioTts(text: string) {
    if (this.isMuted) return;

    this.setPlaying(true);

    try {
      const url = `/api/tts?text=${encodeURIComponent(text)}`;
      const audio = new Audio(url);
      audio.playbackRate = 1.28; // Fast, comedic snappy boss voice (1.25 - 1.35 range)
      this.currentAudio = audio;

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('TTS timeout'));
        }, 7000);

        audio.onended = () => {
          clearTimeout(timeout);
          resolve();
        };
        audio.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('Audio element error'));
        };

        audio.play().catch((err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      this.currentAudio = null;
      this.setPlaying(false);
      this.lastTtsTime = Date.now();
      this.processQueue();
    } catch {
      this.currentAudio = null;
      // Fallback to browser Web Speech API if available
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && !this.isMuted) {
        try {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'vi-VN';
          utter.rate = 1.28;
          utter.pitch = 1.05;
          utter.onend = () => {
            this.setPlaying(false);
            this.lastTtsTime = Date.now();
            this.processQueue();
          };
          utter.onerror = () => {
            this.setPlaying(false);
            this.processQueue();
          };
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Ignore speechSynthesis failure
        }
      }

      // Brief simulated speaking pulse so lip-sync still reacts gracefully if audio is muted/blocked by browser policy
      setTimeout(() => {
        this.setPlaying(false);
        this.processQueue();
      }, 900);
    }
  }
}

export const bossTts = new BossTtsEngine();
