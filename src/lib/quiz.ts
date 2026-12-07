// おすすめ診断の質問と、回答からおすすめバンドを選ぶ計算です。

import { fameRank, isActive, type Band } from "./bands";
import { genreLabel } from "./labels";

export type Option = { id: string; label: string; emoji: string };
export type Question = { id: string; text: string; hint?: string; multi?: boolean; options: Option[] };
export type Answers = Record<string, string[]>;

export const QUESTIONS: Question[] = [
  {
    id: "mood",
    text: "どんな雰囲気の曲が聴きたい？",
    hint: "いくつでも選べます",
    multi: true,
    options: [
      { id: "loud", label: "激しく盛り上がりたい", emoji: "🔥" },
      { id: "speed", label: "疾走感のあるギターロック", emoji: "🏃" },
      { id: "catchy", label: "キャッチーで明るい", emoji: "☀️" },
      { id: "emotional", label: "エモくて泣ける", emoji: "🥲" },
      { id: "dreamy", label: "浮遊感・じっくり浸りたい", emoji: "🌌" },
      { id: "dance", label: "おしゃれ・踊れる", emoji: "🕺" },
      { id: "warm", label: "あたたかい・アコースティック", emoji: "🍵" },
    ],
  },
  {
    id: "genre",
    text: "好きなジャンルは？",
    hint: "いくつでも選べます。わからなければ「こだわらない」でOK",
    multi: true,
    options: [
      { id: "guitarrock", label: "ギターロック", emoji: "🎸" },
      { id: "punk", label: "パンク・メロコア", emoji: "🤘" },
      { id: "metal", label: "メタル・ラウド", emoji: "⚡" },
      { id: "visual", label: "ヴィジュアル系", emoji: "🦇" },
      { id: "pop", label: "ポップ", emoji: "🍭" },
      { id: "altrock", label: "オルタナ・インディー", emoji: "🌀" },
      { id: "electro", label: "エレクトロ・ダンス", emoji: "🎛️" },
      { id: "jazz", label: "ジャズ・ファンク", emoji: "🎷" },
      { id: "any", label: "こだわらない", emoji: "🙆" },
    ],
  },
  {
    id: "era",
    text: "好きな年代のバンドは？",
    hint: "結成した年代で選びます。いくつでも選べます",
    multi: true,
    options: [
      { id: "old", label: "1980年代以前", emoji: "📼" },
      { id: "90s", label: "1990年代", emoji: "💿" },
      { id: "00s", label: "2000年代", emoji: "📀" },
      { id: "10s", label: "2010年代", emoji: "📱" },
      { id: "20s", label: "2020年代（最近）", emoji: "✨" },
      { id: "any", label: "こだわらない", emoji: "🙆" },
    ],
  },
  {
    id: "vocal",
    text: "ボーカルの好みは？",
    hint: "ボーカルの情報が登録されていないバンドもあるため、目安として使います",
    options: [
      { id: "male", label: "男性ボーカル", emoji: "🎤" },
      { id: "female", label: "女性ボーカル", emoji: "🎙️" },
      { id: "any", label: "どちらでも", emoji: "🙆" },
    ],
  },
  {
    id: "fame",
    text: "有名どころ？それとも穴場？",
    options: [
      { id: "major", label: "まずは王道・有名どころ", emoji: "👑" },
      { id: "middle", label: "ほどよく知られたバンド", emoji: "🎯" },
      { id: "hidden", label: "まだ知らない穴場を発掘したい", emoji: "💎" },
      { id: "any", label: "こだわらない", emoji: "🙆" },
    ],
  },
  {
    id: "live",
    text: "ライブにも行きたい？",
    options: [
      { id: "active", label: "今ライブに行けるバンドがいい", emoji: "🎫" },
      { id: "any", label: "解散したバンドもOK", emoji: "📻" },
    ],
  },
];

/** 雰囲気 → ジャンル */
const MOOD_GENRES: Record<string, string[]> = {
  loud: ["punk", "metal", "emo", "hiphop"],
  speed: ["guitarrock", "punk", "altrock"],
  catchy: ["pop", "guitarrock"],
  emotional: ["emo", "altrock", "guitarrock"],
  dreamy: ["shoegaze", "altrock", "electro"],
  dance: ["electro", "jazz", "hiphop"],
  warm: ["folk", "reggae", "pop"],
};

const ERA_RANGES: Record<string, [number, number]> = {
  old: [1900, 1989],
  "90s": [1990, 1999],
  "00s": [2000, 2009],
  "10s": [2010, 2019],
  "20s": [2020, 2100],
};

export function isComplete(a: Answers): boolean {
  return QUESTIONS.every((q) => (a[q.id] ?? []).length > 0);
}

export type ScoredBand = { band: Band; match: number; reasons: string[] };

/** 回答に合うバンドを、マッチ度（0〜100）の高い順に返します */
export function recommend(bands: Band[], a: Answers, limit = 12): ScoredBand[] {
  // 回答 → 好みのジャンル（重みつき）
  const want = new Map<string, number>();
  for (const m of a.mood ?? []) for (const g of MOOD_GENRES[m] ?? []) want.set(g, (want.get(g) ?? 0) + 1);
  for (const g of a.genre ?? []) if (g !== "any") want.set(g, (want.get(g) ?? 0) + 2);
  const wantTotal = [...want.values()].reduce((s, v) => s + v, 0);

  const eras = (a.era ?? []).filter((e) => e !== "any").map((e) => ERA_RANGES[e]);
  const vocal = a.vocal?.[0] ?? "any";
  const fameWish = a.fame?.[0] ?? "any";
  const liveOnly = a.live?.[0] === "active";
  const fame = fameRank(bands);

  const out: ScoredBand[] = [];
  for (const b of bands) {
    if (!b.genres.length || !b.fans) continue; // ジャンル・試聴情報がないものは除外
    if (liveOnly && !isActive(b)) continue;
    const reasons: string[] = [];

    // ジャンル（50点）
    let genre = 0;
    if (wantTotal > 0) {
      const hit = b.genres.reduce((s, g) => s + (want.get(g) ?? 0), 0);
      genre = Math.min(1, hit / Math.min(wantTotal, 4));
      for (const g of b.genres) if (want.has(g) && reasons.length < 2) reasons.push(genreLabel(g));
    } else {
      genre = 0.6;
    }
    if (genre === 0) continue;

    // 年代（20点）
    let era = 0.6;
    if (eras.length) {
      if (!b.begin) era = 0.3;
      else if (eras.some(([f, t]) => b.begin! >= f && b.begin! <= t)) {
        era = 1;
        reasons.push(`${Math.floor(b.begin / 10) * 10}年代結成`);
      } else era = 0;
    }

    // ボーカル（15点）
    let voc = 0.6;
    if (vocal !== "any") {
      if (!b.vocal) voc = 0.4;
      else if (b.vocal === vocal || b.vocal === "mixed") {
        voc = 1;
        reasons.push(vocal === "female" ? "女性ボーカル" : "男性ボーカル");
      } else voc = 0;
    }

    // 有名度（15点）
    const f = fame(b);
    let fm = 0.6;
    if (fameWish === "major") fm = f;
    else if (fameWish === "middle") fm = 1 - Math.abs(f - 0.6) * 2;
    else if (fameWish === "hidden") fm = f < 0.25 ? 0.5 : 1 - Math.abs(f - 0.45) * 2;
    fm = Math.max(0, Math.min(1, fm));

    const score = genre * 50 + era * 20 + voc * 15 + fm * 15;
    out.push({ band: b, match: Math.round(score), reasons: reasons.slice(0, 3) });
  }
  // 同点ならファン数が多い方を上に
  return out.sort((x, y) => y.match - x.match || (y.band.fans ?? 0) - (x.band.fans ?? 0)).slice(0, limit);
}
