"use client";
// おすすめ診断の画面です。
// 1問ずつ答えていき、最後にサーバーの /api/quiz に送っておすすめを受け取ります。

import { useState } from "react";
import { BandCard } from "@/components/BandCard";
import { QUESTIONS, type Answers, type ScoredBand } from "@/lib/quiz";

export function Quiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [results, setResults] = useState<ScoredBand[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = QUESTIONS[step];
  const selected = q ? (answers[q.id] ?? []) : [];

  const choose = (optId: string) => {
    if (!q) return;
    if (q.multi) {
      // 「こだわらない」とほかの選択肢は同時に選べないようにする
      let next = selected.includes(optId) ? selected.filter((x) => x !== optId) : [...selected, optId];
      if (optId === "any" && next.includes("any")) next = ["any"];
      else next = next.filter((x) => x !== "any" || optId === "any");
      setAnswers({ ...answers, [q.id]: next });
    } else {
      const next = { ...answers, [q.id]: [optId] };
      setAnswers(next);
      goNext(next);
    }
  };

  const goNext = (a: Answers) => {
    if (step < QUESTIONS.length - 1) setStep(step + 1);
    else submit(a);
  };

  const submit = async (a: Answers) => {
    setStep(QUESTIONS.length);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: a }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "エラーが発生しました");
      setResults(json.results);
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラーが発生しました");
    } finally {
      setLoading(false);
    }
  };

  const restart = () => {
    setStep(0);
    setAnswers({});
    setResults(null);
    setError(null);
  };

  if (!q) {
    return (
      <section>
        {loading && <p className="loading">あなたにぴったりのバンドを探しています…</p>}
        {error && (
          <div className="error-box">
            <p>{error}</p>
            <button className="btn" onClick={() => submit(answers)}>もう一度試す</button>
          </div>
        )}
        {results && (
          <>
            <h2 className="section-title">あなたへのおすすめバンド</h2>
            <p className="help">
              「マッチ度」は回答とバンドのジャンル・結成年代・ボーカル・有名度を組み合わせた目安です。気になるバンドを開くと、代表曲を試聴できます。
            </p>
            {results.length === 0 ? (
              <p className="empty">条件に合うバンドが見つかりませんでした。条件をゆるめてもう一度試してみてください。</p>
            ) : (
              <div className="grid">
                {results.map((r, i) => (
                  <BandCard key={r.band.id} band={r.band} rank={i + 1} match={r.match} reasons={r.reasons} />
                ))}
              </div>
            )}
          </>
        )}
        {!loading && (
          <div className="quiz-actions">
            <button className="btn btn-primary" onClick={restart}>もう一度診断する</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="quiz">
      <div className="progress" aria-label={`質問 ${step + 1} / ${QUESTIONS.length}`}>
        <div className="progress-bar" style={{ width: `${(step / QUESTIONS.length) * 100}%` }} />
      </div>
      <p className="quiz-count">
        質問 {step + 1} / {QUESTIONS.length}
      </p>
      <h2 className="quiz-question">{q.text}</h2>
      {q.hint && <p className="help">{q.hint}</p>}
      <div className="quiz-options">
        {q.options.map((o) => (
          <button
            key={o.id}
            className={`quiz-option ${selected.includes(o.id) ? "is-on" : ""}`}
            aria-pressed={selected.includes(o.id)}
            onClick={() => choose(o.id)}
          >
            <span className="quiz-emoji" aria-hidden>{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>
      <div className="quiz-actions">
        <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
          ← 前の質問
        </button>
        {q.multi && (
          <button className="btn btn-primary" disabled={selected.length === 0} onClick={() => goNext(answers)}>
            次へ →
          </button>
        )}
      </div>
    </section>
  );
}
