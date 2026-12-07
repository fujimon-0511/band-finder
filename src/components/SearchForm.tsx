"use client";
// 検索フォーム（ブラウザ側で動く部品）。
// 「検索する」を押すと、条件を URL に入れて検索ページへ移動します。

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GENRE_LABELS, MEMBER_OPTIONS, PREFECTURES, SORT_OPTIONS, STATUS_LABELS } from "@/lib/labels";
import { EMPTY_FORM, decadeOptions, toQueryString, type SearchForm as Form } from "@/lib/search-params";

export function SearchForm({ initial }: { initial?: Form }) {
  const router = useRouter();
  const [form, setForm] = useState<Form>(initial ?? EMPTY_FORM);
  const [open, setOpen] = useState(
    Boolean(initial && (initial.genres.length || initial.status || initial.fromY || initial.toY || initial.pref || initial.members || initial.sort)),
  );
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const toggleGenre = (g: string) =>
    set("genres", form.genres.includes(g) ? form.genres.filter((x) => x !== g) : [...form.genres, g]);

  const decades = decadeOptions();
  const applyDecade = (v: string) => {
    const d = decades.find((o) => o.value === v);
    setForm((f) => ({ ...f, fromY: d ? String(d.from) : "", toY: d ? String(d.to) : "" }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/search?${toQueryString({ ...form, page: 1 })}`);
  };

  const onlyYear = (v: string) => v.replace(/\D/g, "").slice(0, 4);

  return (
    <form className="search-form" onSubmit={submit}>
      <div className="search-row">
        <input
          type="search"
          className="input input-lg"
          placeholder="バンド名で探す（例：サカナクション、ASIAN KUNG-FU GENERATION）"
          value={form.q}
          onChange={(e) => set("q", e.target.value)}
          aria-label="バンド名"
        />
        <button type="submit" className="btn btn-primary">
          検索する
        </button>
      </div>

      <button type="button" className="link-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "▲ 詳しい条件を閉じる" : "▼ ジャンル・年代・活動状況・出身地・メンバー構成で絞り込む"}
      </button>

      {open && (
        <div className="filters">
          <fieldset>
            <legend>ジャンル（複数選ぶと「すべてに当てはまる」バンドに絞り込みます）</legend>
            <div className="chips">
              {Object.entries(GENRE_LABELS).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={`chip chip-toggle ${form.genres.includes(value) ? "is-on" : ""}`}
                  aria-pressed={form.genres.includes(value)}
                  onClick={() => toggleGenre(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="filter-grid">
            <label>
              活動状況
              <select className="input" value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="">すべて</option>
                {Object.entries(STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              出身地
              <select className="input" value={form.pref} onChange={(e) => set("pref", e.target.value)}>
                <option value="">すべて</option>
                {PREFECTURES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              メンバー構成
              <select className="input" value={form.members} onChange={(e) => set("members", e.target.value)}>
                <option value="">すべて</option>
                {MEMBER_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              並び順
              <select className="input" value={form.sort} onChange={(e) => set("sort", e.target.value)}>
                <option value="">おまかせ</option>
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset>
            <legend>結成した年</legend>
            <label className="decade">
              年代からえらぶ
              <select
                className="input"
                value={decades.find((d) => String(d.from) === form.fromY && String(d.to) === form.toY)?.value ?? ""}
                onChange={(e) => applyDecade(e.target.value)}
              >
                <option value="">指定しない／下で細かく指定</option>
                {decades.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="date-range">
              <input className="input input-year" inputMode="numeric" placeholder="例：1995" value={form.fromY}
                onChange={(e) => set("fromY", onlyYear(e.target.value))} aria-label="いつから（年）" />
              <span className="date-sep">年 〜</span>
              <input className="input input-year" inputMode="numeric" placeholder="例：2005" value={form.toY}
                onChange={(e) => set("toY", onlyYear(e.target.value))} aria-label="いつまで（年）" />
              <span className="date-sep">年</span>
            </div>
          </fieldset>
          <p className="help">
            ※出身地・メンバー構成・結成年は、データベースに登録されているバンドだけが対象です（特にインディーズは未登録のことがあります）。
          </p>

          <div className="filter-actions">
            <button type="button" className="btn" onClick={() => setForm(EMPTY_FORM)}>
              条件をクリア
            </button>
            <button type="submit" className="btn btn-primary">
              この条件で検索
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
