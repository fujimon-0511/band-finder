// E2E テスト（スマホ画面）：横にはみ出さず、主要な操作ができるか確認します。

import { expect, test } from "@playwright/test";

const noHorizontalScroll = async (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test("スマホでもトップ・バンドページが横にはみ出さない", async ({ page }) => {
  await page.goto("/");
  expect(await noHorizontalScroll(page)).toBe(true);
  await page.locator("a.card").first().click();
  await expect(page.locator(".song").first()).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
  await expect(page.locator(".song").first().getByRole("button", { name: /30秒試聴/ })).toBeVisible();
});

test("スマホでも検索できる", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "バンド名" }).fill("BUMP");
  await page.getByRole("button", { name: "検索する" }).click();
  await expect(page.locator("a.card").first()).toBeVisible();
});
