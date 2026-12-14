import { formatDuration } from '../shared/analytics';
import type { NudgeTier, TabTrackingStatus } from '../shared/types';

export interface OverlayCallbacks {
  onCloseTab: (siteId: string) => void;
  onSnooze: (siteId: string, minutes: number, intent: string) => void;
  onDismissSoftNudge: () => void;
  onOpenDashboard: () => void;
}

const HOST_ID = 'doomscroll-guardian-shadow-host';

const SHADOW_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #F7F5F0;
    -webkit-font-smoothing: antialiased;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .dg-pill {
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 2147483645;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 14px;
    border-radius: 999px;
    background: rgba(17, 29, 24, 0.94);
    border: 1px solid rgba(247, 245, 240, 0.14);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
    color: #F7F5F0;
    font-size: 12.5px;
    line-height: 1.3;
    transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease;
    max-width: 340px;
  }

  .dg-pill--warn {
    border-color: rgba(229, 154, 43, 0.55);
  }

  .dg-pill-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    background: #34D399;
  }

  .dg-pill--warn .dg-pill-dot {
    background: #E59A2B;
  }

  .dg-pill-text {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .dg-pill-site {
    font-weight: 600;
  }

  .dg-pill-muted {
    color: #B7C4BC;
  }

  .dg-icon-btn {
    appearance: none;
    background: transparent;
    border: none;
    color: #B7C4BC;
    cursor: pointer;
    padding: 2px 4px;
    font-size: 14px;
    line-height: 1;
    border-radius: 4px;
  }

  .dg-icon-btn:hover {
    color: #F7F5F0;
    background: rgba(255, 255, 255, 0.08);
  }

  .dg-toast {
    position: fixed;
    right: 18px;
    bottom: 66px;
    z-index: 2147483646;
    width: 348px;
    max-width: calc(100vw - 36px);
    padding: 16px 18px;
    border-radius: 14px;
    background: #13201A;
    border: 1px solid rgba(229, 154, 43, 0.45);
    box-shadow: 0 18px 42px rgba(0, 0, 0, 0.36);
    color: #F7F5F0;
    animation: dg-rise 260ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .dg-toast-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }

  .dg-toast-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: #F7F5F0;
    margin: 0;
  }

  .dg-toast-body {
    margin: 0 0 12px 0;
    font-size: 13px;
    line-height: 1.48;
    color: #CBD6CF;
    font-variant-numeric: tabular-nums;
  }

  .dg-toast-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .dg-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(12, 20, 17, 0.78);
    backdrop-filter: blur(8px);
    animation: dg-fade 240ms ease-out;
  }

  .dg-modal {
    width: 100%;
    max-width: 456px;
    padding: 28px;
    border-radius: 18px;
    background: #14221C;
    border: 1px solid rgba(247, 245, 240, 0.14);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
    color: #F7F5F0;
    animation: dg-rise 280ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .dg-modal-header {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 14px;
  }

  .dg-modal-badge {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: rgba(229, 154, 43, 0.16);
    border: 1px solid rgba(229, 154, 43, 0.35);
    color: #F5B952;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .dg-modal-badge--escalated {
    background: rgba(200, 75, 49, 0.18);
    border-color: rgba(200, 75, 49, 0.42);
    color: #F07B63;
  }

  .dg-modal h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.25;
    color: #F7F5F0;
  }

  .dg-modal p {
    margin: 8px 0 0 0;
    font-size: 14px;
    line-height: 1.52;
    color: #CBD6CF;
  }

  .dg-stats-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 18px 0;
    padding: 12px;
    border-radius: 12px;
    background: rgba(247, 245, 240, 0.05);
    border: 1px solid rgba(247, 245, 240, 0.08);
    font-variant-numeric: tabular-nums;
  }

  .dg-stat-label {
    font-size: 11px;
    color: #9FB1A7;
    margin-bottom: 3px;
  }

  .dg-stat-val {
    font-size: 15px;
    font-weight: 600;
    color: #F7F5F0;
  }

  .dg-btn {
    appearance: none;
    border: none;
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, transform 120ms ease, opacity 140ms ease;
    font-family: inherit;
  }

  .dg-btn:active {
    transform: translateY(1px);
  }

  .dg-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .dg-btn-primary {
    background: #F7F5F0;
    color: #14221C;
    width: 100%;
    padding: 12px 16px;
    font-size: 14px;
  }

  .dg-btn-primary:hover:not(:disabled) {
    background: #EAE5D9;
  }

  .dg-btn-secondary {
    background: rgba(247, 245, 240, 0.1);
    color: #F7F5F0;
  }

  .dg-btn-secondary:hover:not(:disabled) {
    background: rgba(247, 245, 240, 0.16);
  }

  .dg-btn-ghost {
    background: transparent;
    color: #B7C4BC;
    border: 1px solid rgba(247, 245, 240, 0.14);
  }

  .dg-btn-ghost:hover:not(:disabled) {
    color: #F7F5F0;
    border-color: rgba(247, 245, 240, 0.28);
  }

  .dg-intents {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid rgba(247, 245, 240, 0.1);
  }

  .dg-intents-label {
    font-size: 12px;
    color: #9FB1A7;
    margin-bottom: 8px;
  }

  .dg-chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  .dg-chip {
    appearance: none;
    background: rgba(247, 245, 240, 0.06);
    border: 1px solid rgba(247, 245, 240, 0.14);
    color: #CBD6CF;
    border-radius: 999px;
    padding: 5px 11px;
    font-size: 12px;
    cursor: pointer;
    font-family: inherit;
  }

  .dg-chip[data-active="true"] {
    background: rgba(229, 154, 43, 0.2);
    border-color: #E59A2B;
    color: #F7F5F0;
  }

  .dg-breather-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 12px;
    background: rgba(52, 211, 153, 0.09);
    border: 1px solid rgba(52, 211, 153, 0.28);
    margin-bottom: 14px;
    font-size: 13px;
    color: #D9F2E6;
  }

  .dg-breath-ring {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid #34D399;
    animation: dg-breathe 4s ease-in-out infinite;
    flex-shrink: 0;
  }

  @keyframes dg-breathe {
    0%, 100% { transform: scale(0.85); opacity: 0.7; }
    50% { transform: scale(1.15); opacity: 1; }
  }

  @keyframes dg-rise {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  @keyframes dg-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;

function shieldSvg(size = 18): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="11" r="2.2"/></svg>`;
}

export class NudgeOverlayManager {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private pillContainer: HTMLDivElement | null = null;
  private toastContainer: HTMLDivElement | null = null;
  private modalContainer: HTMLDivElement | null = null;

  private pillDismissed = false;
  private softNudgeDismissed = false;
  private selectedIntent = 'Taking a short break';
  private breatherRemaining = 0;
  private breatherInterval: number | null = null;
  private lastRenderedModalTier: NudgeTier | null = null;
  private callbacks: OverlayCallbacks;

  constructor(callbacks: OverlayCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureShadow(): ShadowRoot {
    if (this.shadow && this.host?.isConnected) return this.shadow;
    const existing = document.getElementById(HOST_ID) as HTMLDivElement | null;
    if (existing && existing.shadowRoot) {
      this.host = existing;
      this.shadow = existing.shadowRoot;
      return this.shadow;
    }

    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = SHADOW_STYLES;
    shadow.appendChild(style);

    this.pillContainer = document.createElement('div');
    this.toastContainer = document.createElement('div');
    this.modalContainer = document.createElement('div');
    shadow.append(this.pillContainer, this.toastContainer, this.modalContainer);

    (document.body ?? document.documentElement).appendChild(host);
    this.host = host;
    this.shadow = shadow;
    return shadow;
  }

  resetForNavigation(): void {
    this.pillDismissed = false;
    this.softNudgeDismissed = false;
    this.lastRenderedModalTier = null;
    this.stopBreather();
    this.clearUI();
  }

  destroy(): void {
    this.stopBreather();
    this.applyPageGrayscale(false);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
  }

  private clearUI(): void {
    if (this.pillContainer) this.pillContainer.innerHTML = '';
    if (this.toastContainer) this.toastContainer.innerHTML = '';
    if (this.modalContainer) this.modalContainer.innerHTML = '';
    this.applyPageGrayscale(false);
  }

  private applyPageGrayscale(enable: boolean): void {
    if (enable) {
      document.documentElement.style.filter = 'grayscale(0.65)';
      document.documentElement.style.transition = 'filter 400ms ease';
    } else if (document.documentElement.style.filter.includes('grayscale')) {
      document.documentElement.style.filter = '';
    }
  }

  private stopBreather(): void {
    if (this.breatherInterval !== null) {
      window.clearInterval(this.breatherInterval);
      this.breatherInterval = null;
    }
    this.breatherRemaining = 0;
  }

  render(status: TabTrackingStatus, showAwarenessPill: boolean): void {
    if (!status.matched || status.paused || !status.site) {
      this.clearUI();
      return;
    }

    this.ensureShadow();
    const site = status.site;
    const dailyLimitSec = site.dailyLimitMinutes * 60;
    const nearLimit = status.todaySeconds >= dailyLimitSec * 0.65;

    // 1. Awareness Pill — actively informs user when tracked site is opened
    if (this.pillContainer) {
      if (showAwarenessPill && !this.pillDismissed && status.nudgeTier !== 'pause_overlay' && status.nudgeTier !== 'escalated') {
        this.pillContainer.innerHTML = `
          <div class="dg-pill ${nearLimit ? 'dg-pill--warn' : ''}" role="status" aria-live="polite">
            <span class="dg-pill-dot"></span>
            <div class="dg-pill-text">
              <span class="dg-pill-site">${this.escape(site.displayName)} tracked</span>
              <span class="dg-pill-muted">· ${formatDuration(status.todaySeconds)} / ${site.dailyLimitMinutes}m</span>
            </div>
            <button class="dg-icon-btn" data-action="dashboard" title="Open Doomscroll Guardian">⚙</button>
            <button class="dg-icon-btn" data-action="hide-pill" title="Hide pill on this tab">×</button>
          </div>
        `;
        this.pillContainer.querySelector('[data-action="hide-pill"]')?.addEventListener('click', () => {
          this.pillDismissed = true;
          if (this.pillContainer) this.pillContainer.innerHTML = '';
        });
        this.pillContainer.querySelector('[data-action="dashboard"]')?.addEventListener('click', () => {
          this.callbacks.onOpenDashboard();
        });
      } else {
        this.pillContainer.innerHTML = '';
      }
    }

    // 2. Soft Nudge Toast (Tier 1)
    if (this.toastContainer) {
      if (status.nudgeTier === 'soft_nudge' && !this.softNudgeDismissed) {
        const screensScrolled = Math.max(1, Math.round(status.todayScrollPixels / 900));
        this.toastContainer.innerHTML = `
          <div class="dg-toast" role="alert">
            <div class="dg-toast-head">
              <h3 class="dg-toast-title">${shieldSvg(16)} Gentle check-in on ${this.escape(site.displayName)}</h3>
              <button class="dg-icon-btn" data-action="dismiss-toast" aria-label="Dismiss">×</button>
            </div>
            <p class="dg-toast-body">
              You've spent <strong>${formatDuration(status.todaySeconds)}</strong> here today (~${screensScrolled} screens scrolled). Still finding what you came for?
            </p>
            <div class="dg-toast-actions">
              <button class="dg-btn dg-btn-secondary" data-action="close-tab">Close tab &amp; refocus</button>
              <button class="dg-btn dg-btn-ghost" data-action="dismiss-toast">I'm intentional</button>
            </div>
          </div>
        `;
        this.toastContainer.querySelector('[data-action="close-tab"]')?.addEventListener('click', () => {
          this.callbacks.onCloseTab(site.id);
        });
        this.toastContainer.querySelectorAll('[data-action="dismiss-toast"]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.softNudgeDismissed = true;
            this.callbacks.onDismissSoftNudge();
            if (this.toastContainer) this.toastContainer.innerHTML = '';
          });
        });
      } else {
        this.toastContainer.innerHTML = '';
      }
    }

    // 3. Mindful Pause Modal (Tier 2 & Tier 3)
    const isModalTier =
      status.nudgeTier === 'pause_overlay' || status.nudgeTier === 'escalated';

    this.applyPageGrayscale(status.nudgeTier === 'escalated');

    if (this.modalContainer) {
      if (isModalTier) {
        // Avoid re-rendering modal DOM every 5s heartbeat if already visible at same tier
        if (this.lastRenderedModalTier === status.nudgeTier && this.modalContainer.innerHTML !== '') {
          return;
        }
        this.lastRenderedModalTier = status.nudgeTier;
        const isEscalated = status.nudgeTier === 'escalated';
        if (isEscalated && this.breatherRemaining === 0 && this.breatherInterval === null) {
          this.startBreatherCountdown(15, status);
          return;
        }
        this.renderModalContent(status, isEscalated);
      } else {
        this.lastRenderedModalTier = null;
        this.stopBreather();
        this.modalContainer.innerHTML = '';
      }
    }
  }

  private startBreatherCountdown(seconds: number, status: TabTrackingStatus): void {
    this.stopBreather();
    this.breatherRemaining = seconds;
    this.renderModalContent(status, status.nudgeTier === 'escalated');

    this.breatherInterval = window.setInterval(() => {
      this.breatherRemaining -= 1;
      if (this.breatherRemaining <= 0) {
        this.stopBreather();
      }
      this.renderModalContent(status, status.nudgeTier === 'escalated');
    }, 1000);
  }

  private renderModalContent(status: TabTrackingStatus, isEscalated: boolean): void {
    if (!this.modalContainer || !status.site) return;
    const site = status.site;
    const screensScrolled = Math.max(1, Math.round(status.todayScrollPixels / 900));
    const intents = ['Taking a short break', 'Research / learning', 'Finishing one thing'];
    const breatherActive = this.breatherRemaining > 0;

    this.modalContainer.innerHTML = `
      <div class="dg-backdrop" role="dialog" aria-modal="true" aria-label="Doomscroll Guardian Pause">
        <div class="dg-modal">
          <div class="dg-modal-header">
            <div class="dg-modal-badge ${isEscalated ? 'dg-modal-badge--escalated' : ''}">
              ${shieldSvg(20)}
            </div>
            <div>
              <h2>${isEscalated ? `Take a real breath from ${this.escape(site.displayName)}` : `Time to surface from ${this.escape(site.displayName)}?`}</h2>
              <p>
                ${
                  isEscalated
                    ? `You've snoozed ${status.snoozeCountToday} times today. A short pause helps reset attention.`
                    : `You reached your mindful ${site.sessionNudgeMinutes}m session or ${site.dailyLimitMinutes}m daily intention.`
                }
              </p>
            </div>
          </div>

          <div class="dg-stats-row">
            <div>
              <div class="dg-stat-label">Today here</div>
              <div class="dg-stat-val">${formatDuration(status.todaySeconds)}</div>
            </div>
            <div>
              <div class="dg-stat-label">This session</div>
              <div class="dg-stat-val">${formatDuration(status.sessionSeconds)}</div>
            </div>
            <div>
              <div class="dg-stat-label">Scroll distance</div>
              <div class="dg-stat-val">~${screensScrolled} screens</div>
            </div>
          </div>

          ${
            breatherActive
              ? `
            <div class="dg-breather-box">
              <div class="dg-breath-ring"></div>
              <span>Inhale slowly, exhale slowly… snooze unlocks in <strong>${this.breatherRemaining}s</strong></span>
            </div>
          `
              : ''
          }

          <button class="dg-btn dg-btn-primary" data-action="close-tab">
            Close tab &amp; return to work
          </button>

          <div class="dg-intents">
            <div class="dg-intents-label">Need more time? Pick your intention to snooze 5 minutes:</div>
            <div class="dg-chip-row">
              ${intents
                .map(
                  (intent) =>
                    `<button class="dg-chip" data-intent="${this.escape(intent)}" data-active="${
                      this.selectedIntent === intent
                    }">${this.escape(intent)}</button>`
                )
                .join('')}
            </div>
            <div style="display:flex; gap:8px;">
              <button class="dg-btn dg-btn-secondary" style="flex:1;" data-action="snooze-5" ${
                breatherActive ? 'disabled' : ''
              }>
                Snooze 5 mins
              </button>
              ${
                !breatherActive
                  ? `<button class="dg-btn dg-btn-ghost" data-action="breather">20s breather</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalContainer.querySelector('[data-action="close-tab"]')?.addEventListener('click', () => {
      this.callbacks.onCloseTab(site.id);
    });

    this.modalContainer.querySelector('[data-action="breather"]')?.addEventListener('click', () => {
      this.startBreatherCountdown(20, status);
    });

    this.modalContainer.querySelectorAll('.dg-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const intent = chip.getAttribute('data-intent');
        if (intent) {
          this.selectedIntent = intent;
          this.renderModalContent(status, isEscalated);
        }
      });
    });

    this.modalContainer.querySelector('[data-action="snooze-5"]')?.addEventListener('click', () => {
      if (this.breatherRemaining > 0) return;
      this.callbacks.onSnooze(site.id, 5, this.selectedIntent);
    });
  }

  private escape(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
