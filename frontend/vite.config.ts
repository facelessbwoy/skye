import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev proxy: frontend never talks to harness internals — only relative HTTP+SSE URLs.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      "/sessions": { target: "http://localhost:8787", changeOrigin: true },
      "/health": { target: "http://localhost:8787", changeOrigin: true },
      "/settings": { target: "http://localhost:8787", changeOrigin: true },
      "/providers": { target: "http://localhost:8787", changeOrigin: true },
      "/models": { target: "http://localhost:8787", changeOrigin: true },
    },
  },
});
