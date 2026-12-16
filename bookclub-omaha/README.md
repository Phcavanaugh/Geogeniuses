# Books, Bourbon & Beer, Omaha (geogeniuses.win/bookclub-omaha)

The Omaha chapter (Chewy's Hui). Same app as /bookclub, with its own Google Sheet.

The host picks the nights their house is open. Everyone marks each night Can do, If needed, or Can't.
The page flags the best night and the host locks it in. Before the meeting each guy enters a prescore, hidden until someone certifies them at the meeting.
Afterward someone enters everyone's final 0-100 score.
The library shows every meeting since I (June 2024) with the group's average score and any quotes.

## Setup (about 5 minutes)
1. Make a new Google Sheet named **BBB Omaha**.
2. Extensions > Apps Script. Delete what's there and paste in `apps-script/Code.gs`. Save.
3. Choose **setup** in the dropdown and press **Run**. Allow permissions. This creates the tabs and loads meetings I-XXV
   and every score (copied from the old "Chewy's Hui Book Club" sheet). Meeting XXV (Dec 29, 2026) goes in as locked in.
4. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
5. Paste it into `config.js` (`window.BOOKCLUB_API = "..."`) and commit.

Until step 5, the page runs in preview mode and saves only on the device you're using.

## Tabs
- **Members**: Chewy, Mark, Buey, Rob, Andy, Matt, in hosting order. The app suggests whoever follows the last host.
- **Emeritus**: Jon. Former members can see everything and be scored, but don't schedule or host.
- **History**: every meeting. The Quote column shows under the book in the library. Fix typos here anytime.
- **Scores**: final scores, one row per person per book.
- **Prescores**: scores going in. Each guy enters his own in the app; they stay hidden until someone taps Certify & reveal.
  The old sheet had none, so this starts empty. (To turn the feature off, set `PRESCORES = false` in index.html.)
- **Reveals**: which meetings have had their prescores certified.
- **Meetings / Responses**: written by the app for scheduling.

## Updating the script
After pasting a new `Code.gs`: run **setup** once, then Deploy > Manage deployments > pencil > Version: **New version** > Deploy.

Honor system, no logins. Anyone can open host tools to help the host.
