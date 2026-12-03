import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build works at "/" locally and at "/<repo>/" on GitHub Pages.
  base: "./",
  // host: true = also reachable from other devices on your network when running locally.
  server: { host: true, port: 5173, strictPort: true },
  preview: { host: true, port: 5173, strictPort: true },
});
