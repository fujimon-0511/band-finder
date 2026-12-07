import type { Metadata } from "next";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "バンドさがし", template: "%s | バンドさがし" },
  description:
    "日本のバンドをメジャー・インディーズ問わず検索。ジャンル・年代・出身地・メンバー構成で探して、代表曲をその場で試聴できます。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>
        <Header />
        <main className="container main">{children}</main>
        <footer className="footer">
          <div className="container">
            <p>
              バンドデータ:{" "}
              <a href="https://musicbrainz.org/" target="_blank" rel="noopener noreferrer">MusicBrainz</a>
              {" ／ "}曲・試聴:{" "}
              <a href="https://www.apple.com/jp/apple-music/" target="_blank" rel="noopener noreferrer">iTunes / Apple Music</a>
              {" ／ "}人気・関連アーティスト:{" "}
              <a href="https://www.deezer.com/" target="_blank" rel="noopener noreferrer">Deezer</a>
            </p>
            <p>楽曲・画像の著作権は各権利者に帰属します。試聴は各配信サービス公式の30秒プレビューを利用しています。</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
