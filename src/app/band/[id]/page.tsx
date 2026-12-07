// バンドの詳細ページ：基本情報 ＋ 代表曲（30秒試聴・YouTube）＋ ライブ情報リンク ＋ 似ているバンド
// URL は /band/<MusicBrainz の ID>。データベースにないアーティストは /band/dz<Deezer の ID> で表示します。

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BandCard, BandImage, ExternalArtistCard } from "@/components/BandCard";
import { SongList } from "@/components/SongList";
import { isActive, similarBands, type Band } from "@/lib/bands";
import { allBands, findBand, findBandByDeezer } from "@/lib/data";
import { genreLabel, memberLabel, prefLabel, vocalLabel } from "@/lib/labels";
import { liveSearchLinks, officialLinks, youtubeBandLink } from "@/lib/links";
import { getDeezerArtist, getRelatedArtists, onlyJapanese, getTopSongs, type DeezerArtist } from "@/lib/music";

export const revalidate = 86400;

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** URL の id から、データベースのバンド or Deezer のアーティストを探します */
async function load(id: string): Promise<{ band: Band | null; deezer: DeezerArtist | null }> {
  if (UUID.test(id)) {
    const band = findBand(id);
    if (!band) notFound();
    return { band, deezer: null };
  }
  const m = /^dz(\d{1,12})$/.exec(id);
  if (!m) notFound();
  const dzId = Number(m[1]);
  const band = findBandByDeezer(dzId);
  if (band) return { band, deezer: null };
  const deezer = await getDeezerArtist(dzId);
  if (!deezer) notFound();
  return { band: null, deezer };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const { band, deezer } = await load((await params).id);
    return { title: band?.name ?? deezer?.name ?? "バンド詳細" };
  } catch {
    return { title: "バンド詳細" };
  }
}

export default async function BandPage({ params }: Props) {
  const { band, deezer: dzOnly } = await load((await params).id);
  const name = band?.name ?? dzOnly!.name;
  const names = band ? [band.name, band.sort, ...band.aliases].filter((x): x is string => Boolean(x)) : [name];

  // Deezer の情報
  // データ作成時に「日本のアーティスト」と確認できた Deezer だけを使う（名前で探し直すと海外の同名アーティストを拾うため）
  const deezer = dzOnly ?? (band?.dz ? await getDeezerArtist(band.dz) : null);
  const [{ songs, appleUrl }, related] = await Promise.all([
    getTopSongs(names, deezer?.id ?? null, 5),
    deezer ? getRelatedArtists(deezer.id) : Promise.resolve([]),
  ]);

  // 似ているバンド：Deezer の関連アーティストのうち、日本のバンドとして登録されているものを優先
  const relatedBands = related.flatMap((a) => {
    const b = findBandByDeezer(a.id);
    return b && b.id !== band?.id ? [b] : [];
  });
  // データベースにない関連アーティストは、海外アーティストを除いて表示する
  const relatedOthers = (await onlyJapanese(related.filter((a) => !findBandByDeezer(a.id)).slice(0, 10))).slice(0, 6);
  const fallbackSimilar =
    band && relatedBands.length < 6
      ? similarBands(allBands(), band, 12).filter((b) => !relatedBands.some((r) => r.id === b.id))
      : [];
  const similar = [...relatedBands, ...fallbackSimilar].slice(0, 12);

  const image = band?.img ?? deezer?.picture_big ?? deezer?.picture_medium ?? null;
  const official = band ? officialLinks(band) : [];
  const subNames = band ? [band.sort, ...band.aliases].filter((x) => x && x !== band.name).slice(0, 3) : [];

  return (
    <article className="detail">
      <div className="detail-top">
        <div className="detail-cover">
          <BandImage name={name} src={image} eager />
        </div>
        <div className="detail-info">
          <h1 className="detail-title">{name}</h1>
          {subNames.length > 0 && <p className="detail-sub">{subNames.join(" ／ ")}</p>}
          {band ? (
            <>
              <dl className="facts">
                <div>
                  <dt>活動状況</dt>
                  <dd>
                    <span className={`badge badge-inline ${isActive(band) ? "badge-active" : "badge-ended"}`}>
                      {isActive(band) ? "活動中" : "解散"}
                    </span>
                  </dd>
                </div>
                <div><dt>結成</dt><dd>{band.begin ? `${band.begin}年` : "不明"}</dd></div>
                {!isActive(band) && <div><dt>解散</dt><dd>{band.end ? `${band.end}年` : "不明"}</dd></div>}
                <div><dt>出身地</dt><dd>{prefLabel(band.pref)}</dd></div>
                <div><dt>メンバー構成</dt><dd>{memberLabel(band.members)}</dd></div>
                <div><dt>ボーカル</dt><dd>{vocalLabel(band.vocal)}</dd></div>
                <div><dt>ファン数（Deezer）</dt><dd>{deezer?.nb_fan ? `${deezer.nb_fan.toLocaleString()}人` : "不明"}</dd></div>
              </dl>
              <ul className="chips">
                {band.genres.map((g) => (
                  <li key={g}>
                    <Link className="chip chip-link" href={`/search?genres=${g}`}>{genreLabel(g)}</Link>
                  </li>
                ))}
                {band.tags
                  .filter((t) => t.length <= 24)
                  .slice(0, 6)
                  .map((t) => (
                    <li key={t} className="chip chip-muted">#{t}</li>
                  ))}
              </ul>
            </>
          ) : (
            <>
              <dl className="facts">
                <div><dt>ファン数（Deezer）</dt><dd>{dzOnly?.nb_fan ? `${dzOnly.nb_fan.toLocaleString()}人` : "不明"}</dd></div>
                <div><dt>アルバム数</dt><dd>{dzOnly?.nb_album ? `${dzOnly.nb_album}枚` : "不明"}</dd></div>
              </dl>
              <p className="help">
                このアーティストは音楽データベース（MusicBrainz）に未登録のため、結成年・出身地・メンバー構成などは「不明」です。
                配信サービス Deezer の情報をもとに表示しています。
              </p>
            </>
          )}
        </div>
      </div>

      <section className="panel">
        <h2>🎵 代表曲</h2>
        {songs.length > 0 ? (
          <>
            <p className="help">「▶ 30秒試聴」でこのページ内で試聴できます。フルで聴くなら「YouTubeで聴く」から。</p>
            <SongList band={name} songs={songs} />
            {appleUrl && (
              <p className="help">
                <a href={appleUrl} target="_blank" rel="noopener noreferrer">Apple Music でほかの曲も見る ↗</a>
              </p>
            )}
          </>
        ) : (
          <p className="help">
            配信サービスで曲が見つかりませんでした。{" "}
            <a href={youtubeBandLink(name)} target="_blank" rel="noopener noreferrer">YouTube で「{name}」を探す ↗</a>
          </p>
        )}
      </section>

      <section className="panel">
        <h2>🎫 ライブ情報</h2>
        <p className="help">ライブ・ツアーの日程は、公式サイト・SNS や各チケットサイトで確認できます。</p>
        {official.length > 0 && (
          <>
            <h3>公式サイト・SNS</h3>
            <ul className="store-links">
              {official.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="btn">{l.label} ↗</a>
                  <span className="help">{l.note}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <h3>チケットサイトで「{name}」のライブを探す</h3>
        <ul className="store-links">
          {liveSearchLinks(name).map((l) => (
            <li key={l.label}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="btn">{l.label} ↗</a>
              <span className="help">{l.note}</span>
            </li>
          ))}
        </ul>
        {band && band.end !== null && <p className="help">※このバンドは解散しています（再結成・復活ライブの情報が見つかることもあります）。</p>}
      </section>

      {similar.length > 0 && (
        <section>
          <h2 className="section-title">🤝 このバンドが好きな人へのおすすめ</h2>
          <div className="grid">
            {similar.map((b) => (
              <BandCard key={b.id} band={b} />
            ))}
          </div>
        </section>
      )}
      {relatedOthers.length > 0 && (
        <section>
          <h2 className="section-title">関連アーティスト（配信サービスより）</h2>
          <p className="help">ソロ歌手やデータベース未登録のアーティストも含みます。</p>
          <div className="grid">
            {relatedOthers.map((a) => (
              <ExternalArtistCard key={a.id} id={a.id} name={a.name} img={a.picture_medium} fans={a.nb_fan} />
            ))}
          </div>
        </section>
      )}

      <p className="help">
        {band && (
          <a href={`https://musicbrainz.org/artist/${band.id}`} target="_blank" rel="noopener noreferrer">
            MusicBrainz のページ（情報の追加・修正はこちら） ↗
          </a>
        )}
        {band && deezer?.link && " ／ "}
        {deezer?.link && (
          <a href={deezer.link} target="_blank" rel="noopener noreferrer">Deezer のページ ↗</a>
        )}
      </p>
    </article>
  );
}
