import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/build/",
  publicDir: false,
  plugins: [react()],
  resolve: {
    alias: {
      "decode-named-character-reference": fileURLToPath(
        new URL(
          "./node_modules/decode-named-character-reference/index.js",
          import.meta.url,
        ),
      ),
    },
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    manifest: "manifest.json",
    outDir: "public/build",
    emptyOutDir: true,
    rollupOptions: { input: "src/main.tsx" },
  },
});
