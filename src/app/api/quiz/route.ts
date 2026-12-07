// おすすめ診断の API です。
// ブラウザから回答を受け取り、バンド一覧データから点数順におすすめを返します。

import { NextResponse } from "next/server";
import { allBands } from "@/lib/data";
import { QUESTIONS, isComplete, recommend, type Answers } from "@/lib/quiz";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const answers = sanitize(body?.answers);
  if (!isComplete(answers)) {
    return NextResponse.json({ error: "すべての質問に答えてください。" }, { status: 400 });
  }
  return NextResponse.json({ results: recommend(allBands(), answers, 12) });
}

/** 想定外の値が送られてきても大丈夫なように、知っている質問・選択肢だけを残します */
function sanitize(raw: unknown): Answers {
  const out: Answers = {};
  if (!raw || typeof raw !== "object") return out;
  for (const q of QUESTIONS) {
    const v = (raw as Record<string, unknown>)[q.id];
    if (!Array.isArray(v)) continue;
    const ids = v.filter((x): x is string => typeof x === "string" && q.options.some((o) => o.id === x));
    out[q.id] = q.multi ? ids : ids.slice(0, 1);
  }
  return out;
}
