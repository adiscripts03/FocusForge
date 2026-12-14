export interface ScrollSnapshot {
  deltaPixels: number;
  burstSeconds: number;
  isBursting: boolean;
}

export class ScrollMonitor {
  private lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
  private pendingPixels = 0;
  private lastScrollAt = 0;
  private burstStartAt = 0;
  private listening = false;

  private onScroll = () => {
    const currentY = window.scrollY;
    const diff = Math.abs(currentY - this.lastScrollY);
    this.lastScrollY = currentY;
    // Also account for wheel/inner scroll containers via small fallback if window.scrollY didn't move
    this.pendingPixels += diff > 0 ? diff : 0;

    const now = Date.now();
    if (this.lastScrollAt === 0 || now - this.lastScrollAt > 10_000) {
      this.burstStartAt = now;
    }
    this.lastScrollAt = now;
  };

  private onWheel = (e: WheelEvent) => {
    // Handles feeds inside overflow containers (e.g. X, Instagram, TikTok) where window.scrollY may stay 0
    const absDelta = Math.abs(e.deltaY);
    if (absDelta < 4) return;
    if (window.scrollY === this.lastScrollY) {
      this.pendingPixels += Math.min(absDelta, 240);
    }
    const now = Date.now();
    if (this.lastScrollAt === 0 || now - this.lastScrollAt > 10_000) {
      this.burstStartAt = now;
    }
    this.lastScrollAt = now;
  };

  start(): void {
    if (this.listening) return;
    this.listening = true;
    this.lastScrollY = window.scrollY;
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  stop(): void {
    if (!this.listening) return;
    this.listening = false;
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('wheel', this.onWheel);
  }

  consumeSnapshot(now = Date.now()): ScrollSnapshot {
    const deltaPixels = Math.round(this.pendingPixels);
    this.pendingPixels = 0;

    const isBursting = this.lastScrollAt > 0 && now - this.lastScrollAt <= 10_000;
    const burstSeconds =
      isBursting && this.burstStartAt > 0
        ? Math.max(1, Math.round((now - this.burstStartAt) / 1000))
        : 0;

    if (!isBursting) {
      this.burstStartAt = 0;
    }

    return { deltaPixels, burstSeconds, isBursting };
  }
}
