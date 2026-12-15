import { readFileSync, existsSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  define: {
    "import.meta.env.VITE_LINK_DIGESTS": JSON.stringify(
      process.env.VITE_LINK_DIGESTS ||
        (existsSync(".private/digests")
          ? readFileSync(".private/digests", "utf8").trim()
          : ""),
    ),
  },
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key}",
        "**/.git/**",
        "**/.private/**",
        "**/.runtime/**",
        "**/*.log",
      ],
    },
  },
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 750 },
});
