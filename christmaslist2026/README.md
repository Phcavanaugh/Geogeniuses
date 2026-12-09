# Christmas List 2026 (geogeniuses.win/christmaslist2026)

Pick your name, see who you're shopping for, build your own wish list, and check things off when you buy them.
Nobody sees what's been bought from their own list. "Everyone" lets aunts, uncles and grandparents shop any list.

## Setup (about 5 minutes)
1. Make a new Google Sheet named **Christmas List 2026**.
2. Extensions → Apps Script. Delete what's there and paste in `Code.gs` (use the copy Claude sent, which has the pairings filled in). Save.
3. Choose **setup** in the dropdown and press **Run**. Allow permissions. This creates the **People** tab (name, group, who they give to) and the **Items** tab.
4. Deploy → New deployment → Web app. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
5. Paste it into `config.js` (`window.XMAS_API = "..."`) and commit.

## Good to know
- Pairings live only in the Sheet's People tab, never in this public page. Edit them there anytime.
- Removed items stay visible to whoever already bought them, so no one loses track of a gift.
- Only the person who checked an item can uncheck it. Honor system, no logins.
