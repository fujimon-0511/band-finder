// ランキングページ：人気・新世代・穴場・ベテラン・伝説のバンドを切り替えて表示します。

import type { Metadata } from "next";
import Link from "next/link";
import { BandCard } from "@/components/BandCard";
import { allBands } from "@/lib/data";
import { RANKINGS, findRanking } from "@/lib/rankings";

export const metadata: Metadata = { title: "ランキング・おすすめ" };

type Props = { searchParams: Promise<{ type?: string }> };

export default async function RankingPage({ searchParams }: Props) {
  const ranking = findRanking((await searchParams).type);
  const list = ranking.pick(allBands(), new Date()).slice(0, 48);
  return (
    <>
      <h1 className="page-title">ランキング・おすすめ</h1>
      <nav className="tabs" aria-label="ランキングの種類">
        {RANKINGS.map((r) => (
          <Link key={r.type} href={`/ranking?type=${r.type}`} className={`tab ${r.type === ranking.type ? "is-on" : ""}`}>
            {r.title}
          </Link>
        ))}
      </nav>
      <p className="help">{ranking.description}</p>
      {list.length === 0 ? (
        <p className="empty">該当するバンドがありません。</p>
      ) : (
        <div className="grid">
          {list.map((b, i) => (
            <BandCard key={b.id} band={b} rank={i + 1} />
          ))}
        </div>
      )}
    </>
  );
}
