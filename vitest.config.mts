import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    // e2e フォルダは Playwright で実行するので除外
    include: ["src/**/*.test.ts"],
  },
});
