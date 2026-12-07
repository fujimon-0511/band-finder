// 結合テスト：実際のデータファイル・API・外部サービス連携の処理を組み合わせて確認します。
// （外部サービスへの通信は、決まった応答を返す「にせもの」に置き換えています）

import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/quiz/route";
import { isActive, searchBands, similarBands } from "@/lib/bands";
import { allBands, findBand, findBandByDeezer, loadData } from "@/lib/data";
import { GENRE_KEYS, MEMBER_OPTIONS, isPrefecture } from "@/lib/labels";
import { getTopSongs, onlyJapanese, type DeezerArtist } from "@/lib/music";
import { QUESTIONS } from "@/lib/quiz";
import { RANKINGS } from "@/lib/rankings";
import { parseSearchParams, toQuery } from "@/lib/search-params";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("データファイル（data/bands.json）", () => {
  const bands = allBands();

  it("十分な数のバンドが入っていて、更新日がある", () => {
    expect(bands.length).toBeGreaterThan(1000);
    expect(loadData().updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("すべてのバンドの項目が正しい形をしている", () => {
    const ids = new Set<string>();
    for (const b of bands) {
      expect(b.id).toMatch(UUID);
      expect(ids.has(b.id)).toBe(false);
      ids.add(b.id);
      expect(b.name.length).toBeGreaterThan(0);
      for (const g of b.genres) expect(GENRE_KEYS).toContain(g);
      if (b.pref !== null) expect(isPrefecture(b.pref)).toBe(true);
      if (b.begin !== null) expect(b.begin).toBeGreaterThan(1900);
      if (b.end !== null && b.end !== 0 && b.begin) expect(b.end).toBeGreaterThanOrEqual(b.begin);
      if (b.members !== null) expect(b.members).toBeGreaterThan(0);
      expect([null, "male", "female", "mixed"]).toContain(b.vocal);
    }
  });

  it("ID・Deezer の ID からバンドを引ける", () => {
    const withDz = bands.find((b) => b.dz)!;
    expect(findBand(bands[0].id)).toBe(bands[0]);
    expect(findBandByDeezer(withDz.dz!)?.dz).toBe(withDz.dz);
    expect(findBand("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("海外の同名アーティスト（Muse・Florida・The Who・Justice・Teto・Dido・Ghost・KISS・Slash・BIGBANG）と取り違えていない", () => {
    const foreign = new Set([705, 64333, 817, 6404, 114472782, 143, 8506054, 67, 10336, 65209]);
    expect(bands.filter((b) => b.dz && foreign.has(b.dz)).map((b) => b.name)).toEqual([]);
  });

  it("ジャンル・出身地・メンバー数・結成年の情報が一定数ある（絞り込みが機能する）", () => {
    const count = (f: (b: (typeof bands)[number]) => unknown) => bands.filter(f).length;
    expect(count((b) => b.genres.length)).toBeGreaterThan(500);
    expect(count((b) => b.pref)).toBeGreaterThan(100);
    expect(count((b) => b.members)).toBeGreaterThan(100);
    expect(count((b) => b.begin)).toBeGreaterThan(500);
    expect(count((b) => b.fans)).toBeGreaterThan(500);
  });
});

describe("URL の条件 → 実データの検索", () => {
  const bands = allBands();

  it("有名バンドを名前で検索すると先頭に出る", () => {
    for (const name of ["ASIAN KUNG-FU GENERATION", "サカナクション", "BUMP OF CHICKEN"]) {
      const hit = bands.find((b) => b.name === name);
      if (!hit) continue; // データにない場合はスキップ
      const r = searchBands(bands, toQuery(parseSearchParams({ q: name })));
      expect(r[0].name).toBe(name);
    }
  });

  it("複数の条件を組み合わせても、結果はすべて条件を満たす", () => {
    const form = parseSearchParams({ genres: "guitarrock", status: "active", fromY: "1990", toY: "2009", members: "3" });
    const r = searchBands(bands, toQuery(form));
    const m = MEMBER_OPTIONS.find((o) => o.value === "3")!;
    for (const b of r) {
      expect(b.genres).toContain("guitarrock");
      expect(isActive(b)).toBe(true);
      expect(b.begin).toBeGreaterThanOrEqual(1990);
      expect(b.begin).toBeLessThanOrEqual(2009);
      expect(b.members).toBeGreaterThanOrEqual(m.min);
      expect(b.members).toBeLessThanOrEqual(m.max);
    }
  });

  it("出身地で絞り込める（東京都のバンドがいる）", () => {
    const r = searchBands(bands, toQuery(parseSearchParams({ pref: "tokyo" })));
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((b) => b.pref === "tokyo")).toBe(true);
  });

  it("どのランキングも結果があり、似ているバンドも計算できる", () => {
    for (const r of RANKINGS) expect(r.pick(bands, new Date()).length, r.title).toBeGreaterThan(0);
    const target = bands.find((b) => b.genres.length >= 2)!;
    expect(similarBands(bands, target).length).toBeGreaterThan(0);
  });
});

describe("おすすめ診断 API（/api/quiz）", () => {
  const call = (answers: unknown) =>
    POST(new Request("http://localhost/api/quiz", { method: "POST", body: JSON.stringify({ answers }) }));
  const full = { mood: ["speed"], genre: ["guitarrock"], era: ["00s"], vocal: ["any"], fame: ["any"], live: ["active"] };

  it("すべて答えると、活動中のおすすめを最大12組返す", async () => {
    const res = await call(full);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.results.length).toBeGreaterThan(0);
    expect(json.results.length).toBeLessThanOrEqual(12);
    for (const r of json.results) {
      expect(r.band.end).toBeNull();
      expect(r.match).toBeGreaterThan(0);
      expect(r.match).toBeLessThanOrEqual(100);
    }
  });

  it("答えが足りない・不正な値なら 400 を返す", async () => {
    expect((await call({ mood: ["speed"] })).status).toBe(400);
    expect((await call({ ...full, vocal: ["hacker"] })).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/quiz", { method: "POST", body: "壊れたデータ" }))).status).toBe(400);
  });

  it("質問の選択肢すべての組み合わせ（各問の先頭・末尾）でエラーにならない", async () => {
    for (const pick of [0, -1]) {
      const a = Object.fromEntries(QUESTIONS.map((q) => [q.id, [q.options.at(pick)!.id]]));
      expect((await call(a)).status).toBe(200);
    }
  });
});

describe("代表曲の取得（iTunes・Deezer との連携）", () => {
  afterEach(() => vi.unstubAllGlobals());

  const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
  const itTrack = (trackName: string) => ({
    wrapperType: "track",
    kind: "song",
    trackName,
    collectionName: "アルバム",
    artworkUrl100: "https://example.com/100x100.jpg",
    previewUrl: `https://audio.example.com/${trackName}.m4a`,
    trackViewUrl: "https://music.apple.com/x",
  });

  it("名前が一致する iTunes のアーティストを選び、Deezer の人気順で5曲返す", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("itunes.apple.com/search"))
        return json({ results: [{ artistId: 9, artistName: "別のバンド" }, { artistId: 1, artistName: "テストバンド" }] });
      if (url.includes("itunes.apple.com/lookup"))
        return json({ results: [{ wrapperType: "artist" }, ...["新曲", "代表曲A", "代表曲B", "曲C", "曲D", "曲E"].map(itTrack)] });
      if (url.includes("api.deezer.com/artist/5/top"))
        return json({ data: [{ title: "代表曲B" }, { title: "代表曲A (Live)" }] });
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const r = await getTopSongs(["テストバンド"], 5);
    expect(r.songs.map((s) => s.title)).toEqual(["代表曲B", "代表曲A", "新曲", "曲C", "曲D"]);
    expect(r.songs.every((s) => s.preview?.startsWith("https://audio.example.com/"))).toBe(true);
    expect(r.songs[0].artwork).toContain("200x200");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("lookup?id=1&"))).toBe(true);
  });

  it("iTunes にないときは Deezer の曲と試聴を使う", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("itunes.apple.com")) return json({ results: [] });
      if (url.includes("api.deezer.com/artist/7/top"))
        return json({ data: [{ title: "インディーズ曲", preview: "https://cdn.deezer.example/p.mp3", link: "https://deezer.com/t/1" }] });
      return json({});
    });
    const r = await getTopSongs(["マイナーバンド"], 7);
    expect(r.songs).toHaveLength(1);
    expect(r.songs[0]).toMatchObject({ title: "インディーズ曲", pageLabel: "Deezer" });
  });

  it("iTunes の曲が Deezer の人気曲と1曲も一致しないときは、別人とみなして Deezer の曲を使う", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("itunes.apple.com/search")) return json({ results: [{ artistId: 1, artistName: "GHOST" }] });
      if (url.includes("itunes.apple.com/lookup")) return json({ results: ["Mary On A Cross", "Square Hammer"].map(itTrack) });
      if (url.includes("api.deezer.com/artist/3/top"))
        return json({ data: [{ title: "鎮魂歌", preview: "https://cdn.deezer.example/a.mp3", link: "https://deezer.com/t/2" }] });
      return json({});
    });
    const r = await getTopSongs(["GHOST"], 3);
    expect(r.songs.map((s) => s.title)).toEqual(["鎮魂歌"]);
  });

  it("Deezer で確認できず、iTunes に同じ名前が複数いて日本語の曲もないときは、別人の曲を出さない", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("itunes.apple.com/search"))
        return json({ results: [{ artistId: 1, artistName: "Ghost" }, { artistId: 2, artistName: "GHOST" }] });
      if (url.includes("itunes.apple.com/lookup"))
        return json({ results: [{ ...itTrack("Mary On A Cross"), collectionName: "Seven Inches of Satanic Panic" }] });
      return json({});
    });
    expect((await getTopSongs(["GHOST"], null)).songs).toEqual([]);
  });

  it("配信サービスの検索結果からは、人気曲の ISRC が日本（JP）のアーティストだけを残す", async () => {
    // アーティスト1: 日本（JP が過半数） / 2: 海外（日本語のアルバム名でも ISRC は US） / 3: 日本盤が1曲だけ（過半数でない） / 4: 曲なし
    const isrc: Record<string, string> = { 11: "JPKS00300301", 12: "JPKS00701241", 21: "USPR39330175", 31: "JPB601801839", 32: "KRA402600062", 33: "KRA402600052" };
    vi.stubGlobal("fetch", async (url: string) => {
      const top = url.match(/artist\/(\d)\/top/);
      if (top) {
        const ids = { "1": [11, 12], "2": [21], "3": [31, 32, 33], "4": [] }[top[1]]!;
        return json({ data: ids.map((id) => ({ id })) });
      }
      const track = url.match(/track\/(\d+)/);
      if (track) return json({ isrc: isrc[track[1]] });
      return json({});
    });
    const list = [
      { id: 1, name: "ASIAN KUNG-FU GENERATION" },
      { id: 2, name: "キッス" },
      { id: 3, name: "BIGBANG" },
      { id: 4, name: "曲のないアーティスト" },
    ] as DeezerArtist[];
    expect((await onlyJapanese(list)).map((a) => a.id)).toEqual([1]);
  });

  it("外部サービスが落ちていてもエラーにならず、曲なしで返す", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("network down");
    });
    const r = await getTopSongs(["テストバンド"], 5);
    expect(r).toEqual({ songs: [], appleUrl: null });
  });
});
