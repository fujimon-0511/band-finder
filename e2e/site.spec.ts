// E2E テスト：実際のブラウザでサイトを操作して、利用者の流れどおりに動くか確認します。
// 代表曲・試聴は iTunes・Deezer に実際に問い合わせます。

import { expect, test } from "@playwright/test";

test.describe("トップページ", () => {
  test("見出し・検索フォーム・ジャンル・おすすめが表示される", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("バンドさがし");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("次に推すバンド");
    await expect(page.getByRole("searchbox", { name: "バンド名" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ギターロック" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "人気バンド" })).toBeVisible();
    // おすすめのカードが表示されている
    expect(await page.locator("a.card").count()).toBeGreaterThanOrEqual(6);
  });

  test("ヘッダーから各ページに移動できる", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation").getByRole("link", { name: "ランキング" }).click();
    await expect(page).toHaveURL(/\/ranking/);
    await page.getByRole("navigation").getByRole("link", { name: "おすすめ診断" }).click();
    await expect(page).toHaveURL(/\/quiz/);
    await page.getByRole("navigation").getByRole("link", { name: "検索" }).click();
    await expect(page).toHaveURL(/\/search/);
  });
});

test.describe("検索 → バンドページ", () => {
  test("バンド名で検索して詳細ページを開くと、代表曲・試聴・ライブ情報・似ているバンドが表示される", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox", { name: "バンド名" }).fill("ASIAN KUNG-FU GENERATION");
    await page.getByRole("button", { name: "検索する" }).click();
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(page.locator(".result-summary")).toContainText("組");

    const first = page.locator("a.card").first();
    await expect(first).toContainText("ASIAN KUNG-FU GENERATION");
    await first.click();
    await expect(page).toHaveURL(/\/band\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("ASIAN KUNG-FU GENERATION");

    // 基本情報
    await expect(page.locator(".facts")).toContainText("活動状況");
    await expect(page.locator(".facts")).toContainText("結成");

    // 代表曲（最大5曲・試聴ボタン・YouTube リンク）
    const songs = page.locator(".song");
    await expect(songs.first()).toBeVisible();
    expect(await songs.count()).toBeLessThanOrEqual(5);
    const yt = songs.first().getByRole("link", { name: "YouTubeで聴く ↗" });
    await expect(yt).toHaveAttribute("href", /^https:\/\/www\.youtube\.com\/results\?search_query=/);
    await expect(yt).toHaveAttribute("target", "_blank");

    // 試聴ボタンを押すと再生中になり、もう一度押すと止まる
    const play = songs.first().getByRole("button", { name: /30秒試聴/ });
    await play.click();
    await expect(songs.first().getByRole("button", { name: "■ 停止" })).toBeVisible();
    await expect(songs.first()).toHaveClass(/is-playing/);
    await songs.first().getByRole("button", { name: "■ 停止" }).click();
    await expect(songs.first().getByRole("button", { name: /30秒試聴/ })).toBeVisible();

    // ライブ情報（チケットサイトへのリンク）
    for (const name of ["チケットぴあ ↗", "イープラス ↗", "ローチケ ↗"]) {
      await expect(page.getByRole("link", { name })).toHaveAttribute("href", /ASIAN/);
    }

    // 似ているバンド
    await expect(page.getByRole("heading", { name: /このバンドが好きな人へのおすすめ/ })).toBeVisible();
    expect(await page.locator("section a.card").count()).toBeGreaterThan(0);
  });

  test("2曲目を再生すると1曲目は自動で止まる", async ({ page }) => {
    await page.goto("/search?q=%E3%82%B5%E3%82%AB%E3%83%8A%E3%82%AF%E3%82%B7%E3%83%A7%E3%83%B3");
    await page.locator("a.card").first().click();
    const songs = page.locator(".song");
    await expect(songs.nth(1)).toBeVisible();
    await songs.nth(0).getByRole("button", { name: /30秒試聴/ }).click();
    await expect(songs.nth(0)).toHaveClass(/is-playing/);
    await songs.nth(1).getByRole("button", { name: /30秒試聴/ }).click();
    await expect(songs.nth(1)).toHaveClass(/is-playing/);
    await expect(songs.nth(0)).not.toHaveClass(/is-playing/);
  });

  test("絞り込み（出身地・メンバー構成・活動状況）が URL と結果に反映される", async ({ page }) => {
    await page.goto("/search");
    await page.getByRole("button", { name: /絞り込む/ }).click();
    await page.getByLabel("出身地").selectOption("tokyo");
    await page.getByLabel("メンバー構成").selectOption("3");
    await page.getByLabel("活動状況").selectOption("active");
    await page.getByRole("button", { name: "この条件で検索" }).click();

    await expect(page).toHaveURL(/pref=tokyo/);
    await expect(page).toHaveURL(/members=3/);
    await expect(page.locator(".result-summary")).toContainText("東京都出身");
    await expect(page.locator(".result-summary")).toContainText("3ピース");
    const cards = page.locator("a.card");
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(n, 6); i++) {
      await expect(cards.nth(i)).toContainText("東京都");
      await expect(cards.nth(i)).toContainText("活動中");
    }
  });

  test("ジャンル＋年代で検索し、ページ送りができる", async ({ page }) => {
    await page.goto("/search?genres=guitarrock&fromY=1990&toY=2009");
    await expect(page.locator(".result-summary")).toContainText("ギターロック");
    await expect(page.locator(".result-summary")).toContainText("1990年〜2009年結成");
    await page.getByRole("link", { name: "次へ →" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("2 ページ目")).toBeVisible();
  });

  test("見つからないときはメッセージを表示する", async ({ page }) => {
    await page.goto("/search?genres=visual,reggae,jazz,folk&members=6&pref=okinawa");
    await expect(page.getByText("該当するバンドが見つかりませんでした")).toBeVisible();
  });
});

test.describe("ランキング", () => {
  test("タブを切り替えると種類が変わる", async ({ page }) => {
    await page.goto("/ranking");
    await expect(page.locator(".card-rank").first()).toHaveText("1");
    await page.getByRole("link", { name: "解散した伝説のバンド" }).click();
    await expect(page).toHaveURL(/type=legend/);
    await expect(page.locator("a.card").first()).toContainText("解散");
  });
});

test.describe("おすすめ診断", () => {
  test("6つの質問に答えるとマッチ度つきのおすすめが表示される", async ({ page }) => {
    await page.goto("/quiz");
    // 1. 雰囲気（複数選択）
    await page.getByRole("button", { name: /疾走感のあるギターロック/ }).click();
    await page.getByRole("button", { name: /エモくて泣ける/ }).click();
    await page.getByRole("button", { name: "次へ →" }).click();
    // 2. ジャンル（複数選択）
    await page.getByRole("button", { name: /ギターロック/ }).click();
    await page.getByRole("button", { name: "次へ →" }).click();
    // 3. 年代（複数選択）
    await page.getByRole("button", { name: /2000年代/ }).click();
    await page.getByRole("button", { name: "次へ →" }).click();
    // 4〜6（1つ選ぶと次へ進む）
    await page.getByRole("button", { name: /どちらでも/ }).click();
    await page.getByRole("button", { name: /ほどよく知られたバンド/ }).click();
    await page.getByRole("button", { name: /今ライブに行けるバンドがいい/ }).click();

    await expect(page.getByRole("heading", { name: "あなたへのおすすめバンド" })).toBeVisible();
    const cards = page.locator("a.card");
    await expect(cards.first()).toContainText("マッチ度");
    await expect(cards.first()).toContainText("活動中");
    await page.getByRole("button", { name: "もう一度診断する" }).click();
    await expect(page.getByText("質問 1 / 6")).toBeVisible();
  });

  test("「前の質問」で戻れる", async ({ page }) => {
    await page.goto("/quiz");
    await page.getByRole("button", { name: /激しく盛り上がりたい/ }).click();
    await page.getByRole("button", { name: "次へ →" }).click();
    await expect(page.getByText("質問 2 / 6")).toBeVisible();
    await page.getByRole("button", { name: "← 前の質問" }).click();
    await expect(page.getByText("質問 1 / 6")).toBeVisible();
    await expect(page.getByRole("button", { name: /激しく盛り上がりたい/ })).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("エラー時", () => {
  test("存在しないバンドは「ページが見つかりませんでした」", async ({ page }) => {
    const res = await page.goto("/band/not-a-band");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("ページが見つかりませんでした")).toBeVisible();
  });
});
