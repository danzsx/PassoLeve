import { defineConfig } from "vite";
import "./scripts/assets.mjs";
export default defineConfig({
  server: {
    host: "127.0.0.1",
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/totalcontrole*.json",
        "**/passo-leve-*.json",
        "**/.verificacao/**",
        "**/supabase/**",
      ],
    },
  },
  preview: { host: "127.0.0.1" },
  build: { target: "es2022" },
});
