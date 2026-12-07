import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>ページが見つかりませんでした</h1>
      <p>
        <Link href="/">トップページへ戻る</Link>
      </p>
    </div>
  );
}
