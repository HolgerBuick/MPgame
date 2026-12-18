import { defineConfig } from "vite";

// In dev, the Vite server (5173) proxies API + WebSocket calls to the game server (3000).
export default defineConfig({
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  server: {
    host: true,
    proxy: {
      "/api": "http://localhost:3000",
      "/ws": { target: "ws://localhost:3000", ws: true },
    },
  },
  // Phaser in a file of its own: it rarely changes, so after an update browsers load only the small game part again
  // (files under /assets/ are cached for good, see server/src/index.ts)
  build: { chunkSizeWarningLimit: 2000, rollupOptions: { output: { manualChunks: { phaser: ["phaser"] } } } },
});
