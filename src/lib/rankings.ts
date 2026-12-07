// ランキング・おすすめの種類と、その並べ方です。

import { fameRank, isActive, type Band } from "./bands";

export type Ranking = {
  type: string;
  title: string;
  description: string;
  pick: (bands: Band[], now: Date) => Band[];
};

const byFans = (a: Band, b: Band) => (b.fans ?? 0) - (a.fans ?? 0);

export const RANKINGS: Ranking[] = [
  {
    type: "popular",
    title: "人気バンド",
    description: "音楽配信サービス Deezer のファン数が多い順です。",
    pick: (bands) => bands.filter((b) => b.fans).sort(byFans),
  },
  {
    type: "rookie",
    title: "注目の新世代バンド",
    description: "結成から5年以内（結成年がわかるもの）で、ファン数が多い順です。",
    pick: (bands, now) => bands.filter((b) => b.begin && b.begin >= now.getFullYear() - 5 && isActive(b) && b.fans).sort(byFans),
  },
  {
    type: "hidden",
    title: "知る人ぞ知る（穴場）",
    description: "ファン数が全体の中くらい〜少なめで、ジャンル情報が充実している活動中のバンドです。",
    pick: (bands) => {
      const fame = fameRank(bands);
      return bands
        .filter((b) => isActive(b) && b.genres.length >= 2 && fame(b) > 0.35 && fame(b) < 0.75)
        .sort(byFans);
    },
  },
  {
    type: "veteran",
    title: "活動中のベテラン",
    description: "1999年以前に結成し、今も活動しているバンドです。",
    pick: (bands) => bands.filter((b) => b.begin && b.begin <= 1999 && isActive(b) && b.fans).sort(byFans),
  },
  {
    type: "legend",
    title: "解散した伝説のバンド",
    description: "すでに解散したバンドを、ファン数が多い順に並べています。",
    pick: (bands) => bands.filter((b) => !isActive(b) && b.fans).sort(byFans),
  },
];

export function findRanking(type: string | undefined): Ranking {
  return RANKINGS.find((r) => r.type === type) ?? RANKINGS[0];
}
