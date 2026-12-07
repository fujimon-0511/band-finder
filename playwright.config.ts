// E2E テスト（自動で動くブラウザでサイトを操作するテスト）の設定です。
// 先に `npm run build` で本番用ビルドを作ってから `npm run test:e2e` を実行します。
// 公開中のサイトを確かめるときは BASE_URL を指定します（例: BASE_URL=https://band-finder-phi.vercel.app npm run test:e2e）。

import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
const BASE_URL = process.env.BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 2 : 3,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL ?? `http://localhost:${PORT}`,
    locale: "ja-JP",
    trace: "retain-on-failure",
    launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
  },
  projects: [
    { name: "PC", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile.spec.ts/ },
    { name: "スマホ", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
