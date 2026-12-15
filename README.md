# FocusForge

An intelligent focus companion browser extension (Manifest V3) for **students and remote workers**. Instead of hard-blocking websites like YouTube or Reddit, FocusForge combines **Intent Mode (Active Work Sessions)** with gentle scroll-aware interventions to keep you aligned with what you planned to accomplish.

## Core Capabilities

- **Intent Mode (Active Work Sessions)**: Declare your task intention, expected websites, session duration, and intervention mode (`Gentle`, `Balanced`, or `Strict`). FocusForge locally evaluates page context to gently bring you back when browsing drifts off-task—without blocking helpful resources like Stack Overflow or documentation.
- **Flexible Site & URL Tracking**: Add site names (`youtube`, `reddit`, `hn`) or specific URLs/paths (`youtube.com/shorts`, `x.com/explore`) via onboarding, popup, or dashboard.
- **Scroll-Aware Mindful Nudges**:
  - **Active Awareness Pill**: Shows live session budget on tracked sites.
  - **Soft Check-In Toast & Mindful Pause Overlay**: Offers *Close tab & return to work*, a 20s breather, or an intent-tagged snooze.
- **End-of-Session Focus Reports & Weekly Receipt**: Transparent Focus Score estimate, on-task vs. off-task breakdown, and downloadable weekly PNG summary card (with privacy masking).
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
