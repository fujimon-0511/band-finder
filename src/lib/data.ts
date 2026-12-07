// バンド一覧データ（data/bands.json）を読み込む処理です（サーバー側専用）。
// データは scripts/build-data.mjs で MusicBrainz・Deezer から作っています。

import fs from "node:fs";
import path from "node:path";
import type { Band } from "./bands";

type DataFile = { updatedAt: string; bands: Band[] };

let cache: DataFile | null = null;

/** データファイルを読み込みます（2回目以降はメモリ上のものを使います） */
export function loadData(): DataFile {
  if (!cache) {
    const file = path.join(process.cwd(), "data", "bands.json");
    cache = JSON.parse(fs.readFileSync(file, "utf8")) as DataFile;
  }
  return cache;
}

export const allBands = () => loadData().bands;

let byId: Map<string, Band> | null = null;
let byDeezer: Map<number, Band> | null = null;

export function findBand(id: string): Band | undefined {
  byId ??= new Map(allBands().map((b) => [b.id, b]));
  return byId.get(id);
}

export function findBandByDeezer(dz: number): Band | undefined {
  byDeezer ??= new Map(allBands().flatMap((b) => (b.dz ? [[b.dz, b] as const] : [])));
  return byDeezer.get(dz);
}
