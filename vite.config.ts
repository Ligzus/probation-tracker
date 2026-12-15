import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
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
