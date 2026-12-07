// バンド1組分のカード（画像・名前・結成年・出身地・ジャンル）です。

import Link from "next/link";
import type { Band } from "@/lib/bands";
import { genreLabel, prefLabel } from "@/lib/labels";

type Props = {
  band: Band;
  rank?: number;
  match?: number;
  reasons?: string[];
};

export function BandCard({ band, rank, match, reasons }: Props) {
  const active = band.end === null;
  const chips = reasons?.length ? reasons : band.genres.slice(0, 3).map(genreLabel);
  return (
    <Link href={`/band/${band.id}`} className="card">
      <div className="card-cover">
        <BandImage name={band.name} src={band.img} />
        {rank !== undefined && <span className="card-rank">{rank}</span>}
        <span className={`badge ${active ? "badge-active" : "badge-ended"}`}>{active ? "活動中" : "解散"}</span>
      </div>
      <div className="card-body">
        <h3 className="card-title">{band.name}</h3>
        <p className="card-meta">
          {band.begin ? `${band.begin}年結成` : "結成年不明"} ・ {prefLabel(band.pref)}
        </p>
        {match !== undefined && <p className="card-match">マッチ度 {match}%</p>}
        {chips.length > 0 && (
          <ul className="chips chips-small">
            {chips.map((g) => (
              <li key={g} className="chip">
                {g}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Link>
  );
}

/** データベースにない（配信サービスだけにある）アーティストのカード */
export function ExternalArtistCard({ id, name, img, fans }: { id: number; name: string; img?: string | null; fans?: number }) {
  return (
    <Link href={`/band/dz${id}`} className="card">
      <div className="card-cover">
        <BandImage name={name} src={img ?? null} />
        <span className="badge badge-unknown">情報少なめ</span>
      </div>
      <div className="card-body">
        <h3 className="card-title">{name}</h3>
        <p className="card-meta">{fans ? `ファン ${fans.toLocaleString()}人（Deezer）` : "配信サービスで発見"}</p>
      </div>
    </Link>
  );
}

/** アーティスト画像。画像がないときは頭文字を表示します */
export function BandImage({ name, src, eager }: { name: string; src: string | null; eager?: boolean }) {
  // Deezer の「画像未登録」用の画像（URL の途中が空）は使わない
  if (src && !/\/artist\/\/|\/images\/artist\/\//.test(src)) {
    // 外部サイトの画像なので通常の img タグを使います
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${name} の画像`} loading={eager ? "eager" : "lazy"} />;
  }
  return (
    <div className="noimg" aria-hidden>
      {[...name][0] ?? "♪"}
    </div>
  );
}

export function BandGrid({ bands }: { bands: Band[] }) {
  if (bands.length === 0) return <p className="empty">該当するバンドが見つかりませんでした。条件を変えてみてください。</p>;
  return (
    <div className="grid">
      {bands.map((b) => (
        <BandCard key={b.id} band={b} />
      ))}
    </div>
  );
}
