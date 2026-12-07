import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // バンド一覧データ（data/bands.json）を公開先のサーバーにも含める
  outputFileTracingIncludes: { "/**": ["./data/bands.json"] },
};

export default nextConfig;
