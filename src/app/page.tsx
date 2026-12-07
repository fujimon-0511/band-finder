// トップページ：検索ボックス、ジャンル一覧、おすすめ（人気・新世代・穴場）を表示します。

import Link from "next/link";
import { BandCard } from "@/components/BandCard";
import { SearchForm } from "@/components/SearchForm";
import { allBands, loadData } from "@/lib/data";
import { GENRE_LABELS } from "@/lib/labels";
import { findRanking } from "@/lib/rankings";

export const revalidate = 86400;

const HOME_SECTIONS = ["popular", "rookie", "hidden"].map(findRanking);

export default function Home() {
  const bands = allBands();
  const now = new Date();
  return (
    <>
      <section className="hero">
        <p className="hero-kicker">MAJOR / INDIES — ALL JAPANESE BANDS</p>
        <h1>次に推すバンド、ここで見つかる。</h1>
        <p>
          メジャー・インディーズ問わず、日本のバンド {bands.length.toLocaleString()} 組から検索。代表曲はその場で30秒試聴できます。
        </p>
        <SearchForm />
        <Link href="/quiz" className="quiz-banner">
          <span className="quiz-banner-icon" aria-hidden>🔮</span>
          <span>
            <strong>何を聴くか迷ったら「おすすめ診断」</strong>
            <br />
            6つの質問に答えるだけで、あなたに合うバンドを探します →
          </span>
        </Link>
      </section>

      <section>
        <h2 className="section-title">ジャンルから探す</h2>
        <div className="chips">
          {Object.entries(GENRE_LABELS).map(([v, l]) => (
            <Link key={v} href={`/search?genres=${v}`} className="chip chip-link">
              {l}
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="section-title">メンバー構成から探す</h2>
        <div className="chips">
          <Link href="/search?members=3" className="chip chip-link">3ピースバンド</Link>
          <Link href="/search?members=4" className="chip chip-link">4人組</Link>
          <Link href="/search?members=2" className="chip chip-link">2人組（デュオ）</Link>
          <Link href="/search?members=6" className="chip chip-link">大所帯（6人以上）</Link>
        </div>
      </section>

      {HOME_SECTIONS.map((s) => (
        <section key={s.type}>
          <div className="section-head">
            <h2 className="section-title">{s.title}</h2>
            <Link href={`/ranking?type=${s.type}`}>もっと見る →</Link>
          </div>
          <div className="grid">
            {s.pick(bands, now).slice(0, 6).map((b) => (
              <BandCard key={b.id} band={b} />
            ))}
          </div>
        </section>
      ))}

      <p className="help">データ更新日：{loadData().updatedAt}</p>
    </>
  );
}
