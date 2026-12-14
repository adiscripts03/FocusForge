# Doomscroll Guardian

An intelligent distraction guardian browser extension (Manifest V3) for **students and remote workers**. Instead of hard-blocking sites like YouTube or Reddit, Doomscroll Guardian actively notifies you when a tracked site is opened, detects passive continuous scrolling, and introduces gentle mindful interventions.

## Core Capabilities

- **Flexible Site & URL Tracking**: Add site names (`youtube`, `reddit`, `hn`) or specific URLs/paths (`youtube.com/shorts`, `x.com/explore`) via onboarding, popup, or dashboard.
- **Active Awareness**: Live toolbar badge timer + optional non-intrusive floating reminder pill when a tracked site opens.
- **Scroll-Aware Mindful Nudges**:
  - **Soft Check-In Toast**: Appears during fast continuous scroll bursts or at ≥65% of your limit.
  - **Mindful Pause Overlay**: Calm Shadow DOM modal offering *Close tab & return to work*, a 20s breather, or an intent-tagged 5-minute snooze.
  - **Gentle Escalation**: Adds a mandatory breather and subtle grayscale tint after repeated snoozes in a day.
- **Weekly Distraction Report**: Auto-summarizes 7-day usage, honored nudges, estimated time reclaimed, and peak scroll windows into a downloadable/copyable PNG card (with optional site-name privacy masking).
- **Focus Analytics (Pro Preview)**: 24-hour circadian distraction heatmap and CSV export.

## Local Development

```bash
npm install
npm test
npm run build
```

Load the built extension in Chrome/Chromium:
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the generated `dist/` folder.
