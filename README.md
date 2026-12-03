# 🎅 Secret Santa — live room

A Kahoot-style Secret Santa: the organizer opens a room with a join code, everyone joins on their phone with their name, and when the organizer presses **Start shuffling**, each player's screen shows only their own match.

**Live site:** https://svpa17.github.io/secret-santa/
**Organizer screen:** https://svpa17.github.io/secret-santa/#/host

Built with React + Vite, hosted on GitHub Pages, and uses a Firebase Realtime Database to sync the room live. Every push to `main` redeploys automatically through GitHub Actions.

## How to play
1. **Organizer:** open `…/#/host`, type a join code (anything you like), add your own name if you're playing too, and click **Open room**.
2. **Players:** open the live site, enter the join code and their name, and wait on the "You're in!" screen. The organizer sees names appear live and can remove someone with ✕.
3. **Organizer:** once everyone is in (at least 3 players), click **🎲 Start shuffling**.
4. Every player's screen changes on its own to a 🎲 dice with player names. They roll it, and it lands on *their* match.
5. The organizer screen shows how many players have rolled. **Once everyone has rolled, the room erases itself after 20 seconds**: names, join code and all matches are deleted from the database. Each phone keeps its own result locally ("Your last Secret Santa").
6. Before that, **New round** reshuffles the same players, and **End room** deletes everything right away.

Only one room exists at a time. If a room never finishes (someone never rolls) and the organizer loses their device, it can be replaced 24 hours after it was opened. A player who closes the page and reopens it on the same phone is still the same player.

## Security
Everyone signs in anonymously (no account needed). The database rules in [`database.rules.json`](database.rules.json) make sure that:
- joining only works with the correct join code, and only before the shuffle;
- only the organizer can see the code, remove players, shuffle, or end the room;
- each player can read **only their own match**. Nobody can list all matches, not even the organizer's screen;
- each player can count themselves as "revealed" only once, and only for themselves;
- anyone may erase the room, but only after every player has revealed.

The organizer's browser does the shuffle, so a technically skilled organizer *could* peek, so the honour system still applies 😉.

If you change `database.rules.json`, paste it into Firebase console → Realtime Database → Rules → Publish.

## Run it locally
```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5173 (players) and http://localhost:5173/#/host (organizer). Add `?fresh` before the `#` (e.g. `http://localhost:5173/?fresh#/host`) to get a separate throwaway identity per tab, which is handy for testing several players in one browser.

## Tests
```powershell
npm test
```

```powershell
node scripts/smoke-test.mjs
```

`npm test` checks the shuffle and name rules offline. `scripts/smoke-test.mjs` simulates a host and players against the **real** database and checks that every cheating attempt is blocked. It refuses to run while a room is open, and it ends its own test room.

## Project layout
- `src/components/Host.jsx`: organizer screen (open room, live player list, shuffle)
- `src/components/Player.jsx`: player screen (join, wait, reveal)
- `src/components/Shared.jsx`: reveal card and player chips
- `src/lib/firebase.js`: Firebase connection, live data hook, and room actions
- `src/lib/santa.js`: shuffle and name rules (no Firebase)
- `src/firebase-config.js`: Firebase project config (public by design)
- `database.rules.json`: database security rules
