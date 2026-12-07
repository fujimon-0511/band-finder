// 外部サイトへのリンク（YouTube・ライブ情報・チケットサイト）を作る処理です。
// チケットサイトは外部から情報を取り出す仕組みが公開されていないため、各サイトの検索ページへ案内します。

import type { Band } from "./bands";

export type LinkItem = { label: string; url: string; note: string };

const enc = encodeURIComponent;

/** 曲を YouTube で探すリンク */
export function youtubeSongLink(band: string, song: string): string {
  return `https://www.youtube.com/results?search_query=${enc(`${band} ${song}`)}`;
}

/** バンドの公式情報（公式サイト・SNS） */
export function officialLinks(band: Pick<Band, "urls">): LinkItem[] {
  const u = band.urls ?? {};
  const out: LinkItem[] = [];
  if (u.official) out.push({ label: "公式サイト", url: u.official, note: "ライブ・ツアー情報が一番確実です" });
  if (u.x) out.push({ label: "X（旧Twitter）", url: u.x, note: "最新の出演情報・告知" });
  if (u.instagram) out.push({ label: "Instagram", url: u.instagram, note: "ライブ写真・告知" });
  if (u.youtube) out.push({ label: "YouTube チャンネル", url: u.youtube, note: "MV・ライブ映像" });
  return out;
}

/** チケットサイトなどでライブを探すリンク */
export function liveSearchLinks(name: string): LinkItem[] {
  return [
    { label: "チケットぴあ", url: `https://t.pia.jp/pia/search_all.do?kw=${enc(name)}`, note: "公演・チケットを検索" },
    { label: "イープラス", url: `https://eplus.jp/sf/search?keyword=${enc(name)}`, note: "公演・チケットを検索" },
    { label: "ローチケ", url: `https://l-tike.com/search/?keyword=${enc(name)}`, note: "公演・チケットを検索" },
    {
      label: "Google でライブ情報を検索",
      url: `https://www.google.com/search?q=${enc(`${name} ライブ スケジュール`)}`,
      note: "公式サイトがわからないときに",
    },
  ];
}

/** YouTube でバンドを探すリンク */
export function youtubeBandLink(name: string): string {
  return `https://www.youtube.com/results?search_query=${enc(name)}`;
}
