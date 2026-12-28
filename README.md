# med-calendar-app

A simple medication tracker for iPhone, built with React Native and Expo.

Built so far:
- A month calendar as the main screen. Each scheduled dose counts by itself at its time (assumed logging); she taps a day only to change it.
- Pills left each night, including half capsules, and the day the supply runs out.
- Spanish and English.
- Data lives on the phone (`Documents/med-data.json`).

Planned, not built yet:
- A settings screen for her real medicines (the app shows made-up example medicines for now).
- Reminders at dose time, using the phone's own notifications, working offline.
- A "Save a copy" file backup, and an optional cloud backup encrypted on the phone before upload.

Built as an unsigned `.ipa` on GitHub Actions, to be installed with a free Apple ID (Sideloadly or SideStore). Installing on a real iPhone has not been tested yet.

Commands: `npm ci`, `npm test`, `npm run typecheck`.

This repository contains code only. It holds no personal or medical information.
