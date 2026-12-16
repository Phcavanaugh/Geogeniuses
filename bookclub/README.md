# Books, Bourbon & Beer scheduler (geogeniuses.win/bookclub)

The host picks the nights their house is open. Everyone marks each night Can do, If needed, or Can't.
The page shows who can make each night, flags the best one, and the host locks it in.

## Setup (about 5 minutes)
1. Make a new Google Sheet named **Books Bourbon Beer**.
2. Extensions → Apps Script. Delete what's there and paste in `apps-script/Code.gs`. Save.
3. Choose **setup** in the dropdown and press **Run**. Allow permissions. This creates the **Members**, **Meetings** and **Responses** tabs.
4. Deploy → New deployment → Web app. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
5. Paste it into `config.js` (`window.BOOKCLUB_API = "..."`) and commit.

Until step 5, the page runs in preview mode and saves only on the device you're using.

## Good to know
- Add or remove guys in the Members tab. Order there sets the column order on the page.
- Honor system, no logins. Anyone can open host tools to help the host.
- Cancelled meetings stay in the Meetings tab marked "cancelled"; they just stop showing on the page.
