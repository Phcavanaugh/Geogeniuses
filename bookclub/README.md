# Books, Bourbon & Beer (geogeniuses.win/bookclub)

The host picks the nights their house is open. Everyone marks each night Can do, If needed, or Can't.
The page flags the best night and the host locks it in. After the meeting everyone scores the book 0-100.
The library shows every meeting since I (Aug 2015) with the group's average score.

## Setup (about 5 minutes)
1. Make a new Google Sheet named **Books Bourbon Beer**.
2. Extensions > Apps Script. Delete what's there and paste in `apps-script/Code.gs`. Save.
3. Choose **setup** in the dropdown and press **Run**. Allow permissions. This creates the tabs and loads meetings I-CV
   and the scores from XXXV on (copied from the old "Books and Bourbon" sheet).
4. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
5. Paste it into `config.js` (`window.BOOKCLUB_API = "..."`) and commit.

Until step 5, the page runs in preview mode and saves only on the device you're using.

## Tabs
- **Members**: one name per row, in hosting order. The app suggests whoever follows the last host.
- **Emeritus**: former members. They can pick their name, see everything, enter prescores and be scored, but they don't schedule or host.
- **History**: every meeting. The app adds a row when a host locks in a date. Fix typos here anytime.
- **Scores**: final scores, one row per person per book.
- **Prescores**: scores going in, before the discussion. Seeded from LXIII on. Each guy enters his own in the app; for new meetings they stay hidden until someone taps Certify & reveal at the meeting.
- **Reveals**: which meetings have had their prescores certified.

At the meeting, anyone taps **Score this book** and enters everyone's prescore and final score on one sheet.

## Updating the script
After pasting a new `Code.gs`: run **setup** once, then Deploy > Manage deployments > pencil > Version: **New version** > Deploy. The URL stays the same.
- **Meetings / Responses**: written by the app for scheduling.

Honor system, no logins. Anyone can open host tools to help the host.
