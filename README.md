# My Day – Personal Productivity PWA

To-do, habits, goals, water, income & expenses, savings, loans (EMI + interest) and renewal reminders
(car/bike insurance, LIC, PUC, road tax, bills...). Works 100% offline.
All data is stored on the phone (IndexedDB). No server, no login.

## Files
index.html · styles.css · app.js (screens & actions) · core.js (EMI, dates, due-soon logic) · db.js (storage) · sw.js (offline + background alerts) · manifest.json · icons/

## Test on your PC
    npx serve .        (or: python -m http.server 8080)
Open http://localhost:8080 → DevTools → Application → Service Workers → tick "Offline" → reload.

## Host free on GitHub Pages
1. Create a repo (e.g. my-day) and upload these files to the root.
2. Settings → Pages → Source: "Deploy from a branch" → main / root → Save.
3. Open https://YOUR-USERNAME.github.io/my-day/

## Install on phone
- Android (Chrome): open link → ⋮ menu → Install app / Add to Home screen (or Settings ⚙️ → Install app)
- iPhone (Safari): Share → Add to Home Screen

## Updating the app
1. Change the code (e.g. ask Claude Code: "add a mood tracker tab").
2. In sw.js, bump CACHE_VERSION (myday-v1 → myday-v2). Without this, phones keep the old version.
3. Upload/push. The phone updates next time the app is opened online.

## Backup
Settings ⚙️ → Export backup (.json). Do this weekly. Uninstalling the app or clearing browser data deletes everything.

## Reminders & alerts — how they work
- Due-soon reminders and EMIs always show at the top of Home.
- 📅 Calendar button: downloads an .ics file → open it → added to your phone calendar
  with alarms (N days before + on the day, 9 AM), repeating yearly/monthly. MOST RELIABLE.
- Settings → Enable alerts: daily background notification (Android Chrome, installed app).
  The browser decides exact timing. Not reliable on iPhone — use the calendar button there.

## Income & expenses (Money → In / Out)
- Add expense / income with category, date, payment mode (UPI / Cash / Card / Bank) and note.
- Month view: income, expenses, balance, "where the money went" breakdown, optional monthly budget (Settings).
- Paying a loan EMI/interest or renewing an insurance reminder can auto-add the expense (🔗 auto).
- Export any month as CSV → opens in Excel / Google Sheets.

## Loans
- EMI auto-calculated (reducing balance). For an existing loan, enter the first EMI date
  and "EMIs already paid" — balance and next EMI date are worked out automatically.
- "Paid EMI" logs one EMI; "Part payment" reduces principal directly.
- Type "I lent to someone" tracks money others owe you.
- Repayment modes: Monthly EMI · Monthly interest only (hand / gold loan, rate per month or per year) · Flexible.
- All monthly EMI & interest dues appear in Plan → Reminders and on Home, with 📅 calendar export.
