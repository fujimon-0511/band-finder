// 画面に出す日本語ラベルをまとめたファイルです。

/** ジャンル（データ作成スクリプト scripts/build-data.mjs の GENRE_RULES と対応） */
export const GENRE_LABELS: Record<string, string> = {
  guitarrock: "ギターロック",
  altrock: "オルタナ・インディーロック",
  punk: "パンク・メロコア",
  metal: "メタル・ラウド",
  emo: "エモ・ポストハードコア",
  visual: "ヴィジュアル系",
  pop: "ポップ",
  shoegaze: "シューゲイザー・ポストロック",
  electro: "エレクトロ・ダンス",
  hiphop: "ミクスチャー・ヒップホップ",
  jazz: "ジャズ・ファンク・ソウル",
  folk: "フォーク・アコースティック",
  reggae: "レゲエ・スカ",
};
export const GENRE_KEYS = Object.keys(GENRE_LABELS);
export const genreLabel = (g: string) => GENRE_LABELS[g] ?? g;

/** 都道府県（キーはデータファイルの pref） */
export const PREFECTURES: [string, string][] = [
  ["hokkaido", "北海道"], ["aomori", "青森県"], ["iwate", "岩手県"], ["miyagi", "宮城県"], ["akita", "秋田県"],
  ["yamagata", "山形県"], ["fukushima", "福島県"], ["ibaraki", "茨城県"], ["tochigi", "栃木県"], ["gunma", "群馬県"],
  ["saitama", "埼玉県"], ["chiba", "千葉県"], ["tokyo", "東京都"], ["kanagawa", "神奈川県"], ["niigata", "新潟県"],
  ["toyama", "富山県"], ["ishikawa", "石川県"], ["fukui", "福井県"], ["yamanashi", "山梨県"], ["nagano", "長野県"],
  ["gifu", "岐阜県"], ["shizuoka", "静岡県"], ["aichi", "愛知県"], ["mie", "三重県"], ["shiga", "滋賀県"],
  ["kyoto", "京都府"], ["osaka", "大阪府"], ["hyogo", "兵庫県"], ["nara", "奈良県"], ["wakayama", "和歌山県"],
  ["tottori", "鳥取県"], ["shimane", "島根県"], ["okayama", "岡山県"], ["hiroshima", "広島県"], ["yamaguchi", "山口県"],
  ["tokushima", "徳島県"], ["kagawa", "香川県"], ["ehime", "愛媛県"], ["kochi", "高知県"], ["fukuoka", "福岡県"],
  ["saga", "佐賀県"], ["nagasaki", "長崎県"], ["kumamoto", "熊本県"], ["oita", "大分県"], ["miyazaki", "宮崎県"],
  ["kagoshima", "鹿児島県"], ["okinawa", "沖縄県"],
];
const PREF_MAP = new Map(PREFECTURES);
export const prefLabel = (p: string | null | undefined) => (p ? PREF_MAP.get(p) ?? "不明" : "不明");
export const isPrefecture = (p: string) => PREF_MAP.has(p);

/** 活動状況 */
export const STATUS_LABELS: Record<string, string> = { active: "活動中", ended: "解散" };

/** メンバー構成（人数） */
export const MEMBER_OPTIONS: { value: string; label: string; min: number; max: number }[] = [
  { value: "2", label: "2人（デュオ）", min: 2, max: 2 },
  { value: "3", label: "3人（3ピース）", min: 3, max: 3 },
  { value: "4", label: "4人", min: 4, max: 4 },
  { value: "5", label: "5人", min: 5, max: 5 },
  { value: "6", label: "6人以上", min: 6, max: 99 },
];
export function memberLabel(n: number | null | undefined): string {
  if (!n) return "不明";
  if (n === 1) return "1人（ソロプロジェクト）";
  if (n === 2) return "2人（デュオ）";
  if (n === 3) return "3人（3ピース）";
  return `${n}人`;
}

export const VOCAL_LABELS: Record<string, string> = { male: "男性ボーカル", female: "女性ボーカル", mixed: "男女ボーカル" };
export const vocalLabel = (v: string | null | undefined) => (v ? VOCAL_LABELS[v] ?? "不明" : "不明");

/** 並び順 */
export const SORT_OPTIONS = [
  { value: "popular", label: "人気順（ファン数）" },
  { value: "new", label: "結成が新しい順" },
  { value: "old", label: "結成が古い順" },
];
