import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { API_PREFIX, API_PORT, DEV_WEB_ORIGIN, WEB_PORT } from "@tycoon/shared";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Vite bundles the shared TypeScript source. The api uses the built dist.
      "@tycoon/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  server: {
    host: "127.0.0.1",
    port: WEB_PORT,
    strictPort: true,
    // The same idea as the api headers (SECURITY_BUGS_REPORT.md M5).
    // No CSP here: Vite and Tailwind inject styles at run time in development.
    headers: {
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
    proxy: {
      [API_PREFIX]: {
        target: DEV_WEB_ORIGIN.replace(String(WEB_PORT), String(API_PORT)),
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: WEB_PORT,
    headers: {
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  },
});
