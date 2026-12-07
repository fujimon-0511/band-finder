import Link from "next/link";

export function Header() {
  return (
    <header className="header">
      <div className="container header-inner">
        <Link href="/" className="logo">
          <span aria-hidden>🎸</span> バンドさがし
        </Link>
        <nav className="nav">
          <Link href="/search">検索</Link>
          <Link href="/ranking">ランキング</Link>
          <Link href="/quiz" className="nav-accent">
            おすすめ診断
          </Link>
        </nav>
      </div>
    </header>
  );
}
