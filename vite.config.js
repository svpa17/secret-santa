import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import os from "node:os";

const PORT = 5173;

/**
 * Finds this PC's addresses on the local network (e.g. http://192.168.1.20:5173)
 * so the organizer page can build links that work on other devices,
 * even when the organizer opened the site as "localhost".
 * Virtual adapters (VirtualBox, WSL, Hyper-V, VPNs...) are sorted last.
 */
function lanUrls() {
  const virtual = /(vethernet|virtualbox|vmware|hyper-v|wsl|docker|tailscale|zerotier|vpn|bluetooth)/i;
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      let score = 0;
      if (virtual.test(name)) score += 4;
      if (a.address.startsWith("192.168.56.")) score += 4; // VirtualBox host-only default
      if (!/^(wi-?fi|wlan|wireless|ethernet|eth|en)/i.test(name)) score += 1;
      found.push({ url: `http://${a.address}:${PORT}`, score });
    }
  }
  return found.sort((x, y) => x.score - y.score).map((f) => f.url);
}

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build works at "/" locally and at "/<repo>/" on GitHub Pages.
  base: "./",
  define: {
    // On CI (GitHub Actions) there's no home network to advertise.
    __LAN_URLS__: JSON.stringify(process.env.CI ? [] : lanUrls()),
  },
  // host: true = listen on all network interfaces, so other devices can connect
  server: { host: true, port: PORT, strictPort: true },
  preview: { host: true, port: PORT, strictPort: true },
});
