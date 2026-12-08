import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { seoPrerender } from "./seo/plugin";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    seoPrerender(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
