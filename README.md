# 🎅 Secret Santa

A small React + Vite website for running a Secret Santa draw with any number of players (3 or more).

**Live site:** https://svpa17.github.io/secret-santa/. It works from anywhere, on Wi‑Fi or mobile data. Every push to `main` redeploys it automatically through GitHub Actions.

You can also run it on your PC, and anyone on the **same Wi‑Fi / network** can open it using your PC's IP address (see below).

## Run it (one time setup, then one command)
You need [Node.js](https://nodejs.org) installed.

```powershell
npm install
```

```powershell
npm start
```

This builds the site and serves it. You'll see something like:

```
➜  Local:   http://localhost:5173/
➜  Network: http://192.168.100.61:5173/
```

- **You** (the organizer) open `http://localhost:5173` on your PC.
- **Everyone else** opens the `Network` address on their phone or laptop. They need to be on the same Wi‑Fi.
- Stop the server with `Ctrl + C`. Keep it running until everyone has opened their link.

For development with live reload, use `npm run dev` instead.

## Using it
1. Type everyone's name (and an event name if you like), then click **Draw names**.
2. Each player gets a personal link that already uses your PC's network address. If the PC has several network adapters, pick the right one from the dropdown at the top.
3. Copy or Share each link to **only that person**. They open it, tap reveal, and see who they're gifting to.

The draw isn't saved. If you reload the organizer page, draw again and send the new links.

## If other devices can't connect
Windows Firewall blocks incoming connections by default:
1. The first time you run `npm start`, Windows may ask whether **Node.js** may communicate on networks. Click **Allow**.
2. If your network is set to **Public**, switch it to **Private**: Settings → Network & internet → Wi‑Fi (or Ethernet) → your network → *Network profile type* → **Private**. Only do this on a network you trust, like home Wi‑Fi.
3. Check that the other device is on the same Wi‑Fi (not mobile data or a guest network).

## Reaching people outside your network
The Network address only works inside your home or office network. For friends elsewhere, either deploy the `dist` folder (after `npm run build`) to a free host like Netlify Drop or GitHub Pages, or use a tunnel such as `cloudflared tunnel --url http://localhost:5173`. Either way, open the organizer page at the public address so the links use it.

## Privacy, honestly
- The assignment is stored inside each link, after the `#`, which browsers never send to the server.
- It's **encoded, not encrypted**. Each player only sees their own match. As the organizer you *could* decode the links to see who has whom, so the honour system applies to you 😉.

## Tests
```powershell
npm test
```

## Project layout
- `src/lib/santa.js`: draw algorithm, link encoding and name validation (no React)
- `src/components/Organizer.jsx`: organizer page
- `src/components/Reveal.jsx`: player reveal page
- `src/App.jsx`: picks which page to show from the URL
- `vite.config.js`: serves on all network interfaces (port 5173) and finds your PC's network IPs
- `tests/santa.test.mjs`: tests
