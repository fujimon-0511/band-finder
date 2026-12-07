// 画面を作る前に、バンドページの URL の形をチェックします。
// 形がおかしい URL（/band/abc など）は、すぐに「404 ページが見つかりません」を返します。
// （読み込み中画面を先に送ると 404 を返せなくなるため、ここで先に弾きます）

import { NextResponse, type NextRequest } from "next/server";

const VALID_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|dz\d+)$/;

export function middleware(req: NextRequest) {
  const id = decodeURIComponent(req.nextUrl.pathname.slice("/band/".length));
  if (VALID_ID.test(id)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/__not-found", req.url), { status: 404 });
}

export const config = { matcher: "/band/:id+" };
