// 検索ページ：URL の条件でバンドを検索し、結果を一覧表示します。
// キーワード検索のときは、データベースにないアーティストを Deezer の検索結果で補います。

import type { Metadata } from "next";
import Link from "next/link";
import { BandGrid, ExternalArtistCard } from "@/components/BandCard";
import { SearchForm } from "@/components/SearchForm";
import { searchBands } from "@/lib/bands";
import { allBands, findBandByDeezer } from "@/lib/data";
import { MEMBER_OPTIONS, STATUS_LABELS, genreLabel, prefLabel } from "@/lib/labels";
import { onlyJapanese, searchDeezerArtists } from "@/lib/music";
import { PER_PAGE, hasAnyCondition, parseSearchParams, toQuery, toQueryString, type RawParams, type SearchForm as Form } from "@/lib/search-params";

export const metadata: Metadata = { title: "バンドを検索" };

type Props = { searchParams: Promise<RawParams> };

export default async function SearchPage({ searchParams }: Props) {
  const form = parseSearchParams(await searchParams);
  const searched = hasAnyCondition(form);
  const results = searched ? searchBands(allBands(), toQuery(form)) : [];
  const pageItems = results.slice((form.page - 1) * PER_PAGE, form.page * PER_PAGE);
  const hasNext = results.length > form.page * PER_PAGE;

  // キーワードだけで検索したときは、配信サービス（Deezer）でも探す
  const onlyKeyword = form.q && !form.genres.length && !form.status && !form.fromY && !form.toY && !form.pref && !form.members;
  const external =
    onlyKeyword && form.page === 1
      ? (await onlyJapanese((await searchDeezerArtists(form.q, 12)).filter((a) => !findBandByDeezer(a.id)))).slice(0, 6)
      : [];

  return (
    <>
      <h1 className="page-title">バンドを検索</h1>
      {/* key を付けて、URL が変わったらフォームを初期化し直す */}
      <SearchForm key={toQueryString(form)} initial={form} />

      {!searched && <p className="empty">バンド名を入れるか、ジャンル・年代・出身地などを選んで検索してください。</p>}
      {searched && (
        <section>
          <p className="result-summary">
            {summary(form)} … <strong>{results.length.toLocaleString()}</strong> 組
          </p>
          <BandGrid bands={pageItems} />
          <Pagination form={form} hasNext={hasNext} />
        </section>
      )}

      {external.length > 0 && (
        <section>
          <h2 className="section-title">配信サービスで見つかったアーティスト</h2>
          <p className="help">
            データベースに未登録のインディーズなどを、音楽配信サービス Deezer の検索結果から表示しています（日本以外のアーティストが混ざることがあります）。
          </p>
          <div className="grid">
            {external.map((a) => (
              <ExternalArtistCard key={a.id} id={a.id} name={a.name} img={a.picture_medium} fans={a.nb_fan} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function summary(f: Form): string {
  const parts: string[] = [];
  if (f.q) parts.push(`「${f.q}」`);
  if (f.genres.length) parts.push(f.genres.map(genreLabel).join("×"));
  if (f.status) parts.push(STATUS_LABELS[f.status]);
  if (f.pref) parts.push(`${prefLabel(f.pref)}出身`);
  if (f.members) parts.push(MEMBER_OPTIONS.find((m) => m.value === f.members)?.label ?? "");
  if (f.fromY || f.toY) parts.push(`${f.fromY ? `${f.fromY}年` : ""}〜${f.toY ? `${f.toY}年` : ""}結成`);
  return parts.join(" ・ ") || "検索結果";
}

function Pagination({ form, hasNext }: { form: Form; hasNext: boolean }) {
  if (form.page === 1 && !hasNext) return null;
  return (
    <nav className="pagination" aria-label="ページ移動">
      {form.page > 1 ? (
        <Link className="btn" href={`/search?${toQueryString({ ...form, page: form.page - 1 })}`}>← 前へ</Link>
      ) : (
        <span />
      )}
      <span>{form.page} ページ目</span>
      {hasNext ? (
        <Link className="btn" href={`/search?${toQueryString({ ...form, page: form.page + 1 })}`}>次へ →</Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
