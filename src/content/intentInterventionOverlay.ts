import { formatDuration } from '../shared/analytics';
import type { FocusInterventionPayload } from '../shared/types';

export interface IntentInterventionCallbacks {
  onRecoverToWork: () => void;
  onGrace5Min: (domain: string) => void;
  onMarkRelevant: (domain: string, url: string, pageTitle: string) => void;
  onChangeIntention: (newIntention: string) => void;
  onDismiss: () => void;
}

const HOST_ID = 'doomscroll-guardian-intent-host';

const INTERVENTION_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #F7F5F0;
    -webkit-font-smoothing: antialiased;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .dg-intent-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(13, 24, 19, 0.82);
    backdrop-filter: blur(8px);
    animation: dg-fade 220ms ease-out;
  }

  .dg-intent-floating {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483647;
    width: 416px;
    max-width: calc(100vw - 32px);
    animation: dg-rise 260ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .dg-intent-card {
    width: 100%;
    max-width: 472px;
    padding: 24px;
    border-radius: 18px;
    background: #14221C;
    border: 1px solid rgba(229, 154, 43, 0.45);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.48);
    color: #F7F5F0;
  }

  .dg-intent-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }

  .dg-intent-head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .dg-intent-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: rgba(229, 154, 43, 0.16);
    border: 1px solid rgba(229, 154, 43, 0.36);
    color: #F5B952;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .dg-intent-title {
    margin: 0;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.25;
    color: #F7F5F0;
  }

  .dg-intent-sub {
    margin: 4px 0 0 0;
    font-size: 12.5px;
    color: #B7C4BC;
    font-variant-numeric: tabular-nums;
  }

  .dg-close-x {
    appearance: none;
    background: transparent;
    border: none;
    color: #9FB1A7;
    cursor: pointer;
    font-size: 18px;
    line-height: 1;
    padding: 4px 6px;
    border-radius: 6px;
  }

  .dg-close-x:hover {
    color: #F7F5F0;
    background: rgba(255, 255, 255, 0.08);
  }

  .dg-box {
    padding: 12px 14px;
    border-radius: 12px;
    background: rgba(247, 245, 240, 0.06);
    border: 1px solid rgba(247, 245, 240, 0.1);
    margin-bottom: 12px;
  }

  .dg-box-label {
    font-size: 11px;
    color: #9FB1A7;
    margin-bottom: 4px;
  }

  .dg-box-text {
    font-size: 13.5px;
    font-weight: 500;
    line-height: 1.42;
    color: #F7F5F0;
    margin: 0;
  }

  .dg-reason {
    font-size: 12.5px;
    line-height: 1.45;
    color: #CBD6CF;
    margin: 0 0 16px 0;
  }

  .dg-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .dg-btn {
    appearance: none;
    border: none;
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    text-align: center;
    transition: background-color 140ms ease, transform 100ms ease;
  }

  .dg-btn:active {
    transform: translateY(1px);
  }

  .dg-btn-primary {
    background: #F7F5F0;
    color: #14221C;
    padding: 11px 16px;
    font-size: 13.5px;
  }

  .dg-btn-primary:hover {
    background: #EAE5D9;
  }

  .dg-btn-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .dg-btn-secondary {
    background: rgba(247, 245, 240, 0.1);
    color: #F7F5F0;
  }

  .dg-btn-secondary:hover {
    background: rgba(247, 245, 240, 0.16);
  }

  .dg-btn-ghost {
    background: transparent;
    color: #CBD6CF;
    border: 1px solid rgba(247, 245, 240, 0.16);
  }

  .dg-btn-ghost:hover {
    color: #F7F5F0;
    border-color: rgba(247, 245, 240, 0.3);
  }

  .dg-edit-wrap {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid rgba(247, 245, 240, 0.1);
    display: flex;
    gap: 8px;
  }

  .dg-input {
    flex: 1;
    min-width: 0;
    border-radius: 8px;
    border: 1px solid rgba(247, 245, 240, 0.22);
    background: rgba(12, 20, 17, 0.8);
    color: #F7F5F0;
    padding: 8px 10px;
    font-size: 12.5px;
    font-family: inherit;
  }

  @keyframes dg-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }

  @keyframes dg-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;

export class IntentInterventionOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private container: HTMLDivElement | null = null;
  private editingIntention = false;
  private currentPayload: FocusInterventionPayload | null = null;
  private callbacks: IntentInterventionCallbacks;

  constructor(callbacks: IntentInterventionCallbacks) {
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
    style.textContent = INTERVENTION_STYLES;
    this.container = document.createElement('div');
    shadow.append(style, this.container);

    (document.body ?? document.documentElement).appendChild(host);
    this.host = host;
    this.shadow = shadow;
    return shadow;
  }

  clear(): void {
    this.currentPayload = null;
    this.editingIntention = false;
    if (this.container) this.container.innerHTML = '';
  }

  show(payload: FocusInterventionPayload): void {
    this.ensureShadow();
    this.currentPayload = payload;
    this.render();
  }

  private render(): void {
    if (!this.container || !this.currentPayload) return;
    const p = this.currentPayload;

    const cardHtml = `
      <div class="dg-intent-card" role="dialog" aria-modal="${p.strictBlockActive ? 'true' : 'false'}" aria-label="Intent Mode Check-in">
        <div class="dg-intent-top">
          <div class="dg-intent-head">
            <div class="dg-intent-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </div>
            <div>
              <h2 class="dg-intent-title">Hey, remember why you came here?</h2>
              <p class="dg-intent-sub">${this.escape(p.currentDomain)} · ${formatDuration(p.suspiciousSeconds)} off-task</p>
            </div>
          </div>
          ${
            !p.strictBlockActive
              ? `<button class="dg-close-x" data-action="dismiss" aria-label="Dismiss warning">×</button>`
              : ''
          }
        </div>

        <div class="dg-box">
          <div class="dg-box-label">Your stated intention</div>
          <p class="dg-box-text">“${this.escape(p.intention)}”</p>
        </div>

        <p class="dg-reason">
          <strong>Current page:</strong> ${this.escape(p.pageTitle)}<br/>
          <strong>Why this paused you:</strong> ${this.escape(p.explanation)}
        </p>

        <div class="dg-actions">
          <button class="dg-btn dg-btn-primary" data-action="recover">
            ${p.canSwitchToRelevantTab ? 'Take me back to work' : 'Return to session workspace'}
          </button>

          <div class="dg-btn-row">
            <button class="dg-btn dg-btn-secondary" data-action="grace5">
              Give me 5 more minutes
            </button>
            <button class="dg-btn dg-btn-secondary" data-action="relevant">
              This is actually relevant
            </button>
          </div>

          <button class="dg-btn dg-btn-ghost" data-action="toggle-edit">
            Change my intention
          </button>
        </div>

        ${
          this.editingIntention
            ? `
          <form class="dg-edit-wrap" data-form="edit-intention">
            <input class="dg-input" type="text" name="intention" value="${this.escape(p.intention)}" placeholder="Update your current focus goal…" />
            <button class="dg-btn dg-btn-secondary" type="submit">Update</button>
          </form>
        `
            : ''
        }
      </div>
    `;

    this.container.innerHTML = p.strictBlockActive
      ? `<div class="dg-intent-backdrop">${cardHtml}</div>`
      : `<div class="dg-intent-floating">${cardHtml}</div>`;

    this.container.querySelector('[data-action="recover"]')?.addEventListener('click', () => {
      this.clear();
      this.callbacks.onRecoverToWork();
    });

    this.container.querySelector('[data-action="grace5"]')?.addEventListener('click', () => {
      this.clear();
      this.callbacks.onGrace5Min(p.currentDomain);
    });

    this.container.querySelector('[data-action="relevant"]')?.addEventListener('click', () => {
      this.clear();
      this.callbacks.onMarkRelevant(p.currentDomain, p.currentUrl, p.pageTitle);
    });

    this.container.querySelector('[data-action="dismiss"]')?.addEventListener('click', () => {
      this.clear();
      this.callbacks.onDismiss();
    });

    this.container.querySelector('[data-action="toggle-edit"]')?.addEventListener('click', () => {
      this.editingIntention = !this.editingIntention;
      this.render();
    });

    this.container.querySelector('[data-form="edit-intention"]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.container?.querySelector('input[name="intention"]') as HTMLInputElement | null;
      const val = input?.value.trim() ?? '';
      if (val.length >= 3) {
        this.clear();
        this.callbacks.onChangeIntention(val);
      }
    });
  }

  private escape(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
