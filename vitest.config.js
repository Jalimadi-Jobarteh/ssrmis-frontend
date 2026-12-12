import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Fast tests: no backend or database needed.  Run with:  npm test
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:5173/" } },
    include: ["tests/unit/**/*.test.{js,jsx}"],
    setupFiles: ["./tests/setup.js"],
    css: false,
  },
});
