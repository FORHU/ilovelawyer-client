import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { COOKIE_PATHS } from "./src/lib/api/config";
import { DEV_HOST_PATTERN } from "./src/lib/seo/dev-hosts";

// next build doesn't auto-load .env.staging (only recognizes standard names), so load it
// explicitly — it's the one file deploy-dev.yml writes NEXT_PUBLIC_* into from the `staging`
// secrets, as ilovelawyer-app does. Absent locally, where .env.local applies.
const stagingEnvPath = path.join(import.meta.dirname, ".env.staging");
if (fs.existsSync(stagingEnvPath)) {
  process.loadEnvFile(stagingEnvPath);
  const transferFile = path.join(import.meta.dirname, ".kr-transfer.staging.json");
  if (fs.existsSync(transferFile)) {
    const [version, disclosureKo, disclosureEn] = JSON.parse(fs.readFileSync(transferFile, "utf8"));
    process.env.NEXT_PUBLIC_KR_AI_TRANSFER_VERSION = version ?? "";
    process.env.NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_KO = disclosureKo ?? "";
    process.env.NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_EN = disclosureEn ?? "";
  }
}

// Read here, after the file above, rather than imported with COOKIE_PATHS: config.ts reads it as
// it's imported, and imports run before this file's own code, so its API_URL would miss the file.
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  // Hosts other than localhost that open the dev server: each site's own (uk-client / ph-client /
  // kr-client .ilovelawyer.localhost, which need no hosts-file entry; see lib/tenant/resolve-host.ts),
  // ilovelawyer.local, and the https *client-local.ilovelawyer.com hosts that Google sign-in accepts.
  // Without this Next blocks their /_next/hmr connection. Dev only; ignored in production.
  allowedDevOrigins: ["*.ilovelawyer.localhost", "ilovelawyer.local", "client-local.ilovelawyer.com", "*.ilovelawyer.com"],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
    // The (app) shell intentionally renders nothing until the persisted client
    // store has hydrated, so implicit instant-navigation validation would flag
    // every page under it as "dropped". Only validate segments that opt in.
    instantInsights: { validationLevel: "manual-warning" },
  },
  // The old onboarding flow lived under /auth; keep bookmarks and stale tabs working.
  async redirects() {
    return [
      { source: "/auth/:path*", destination: "/login", permanent: false },
      // The first case's story was its own page until it became New case's first-case state.
      { source: "/start/case/:id/:step(questions|evidence)", destination: "/cases/:id/:step", permanent: false },
      { source: "/start/case", destination: "/cases/new", permanent: false },
    ];
  },
  // On the hosted dev and staging hosts, every response (pages, images, files) tells search engines
  // not to index it. robots.txt still lets them fetch those pages, so they can read this and drop
  // any dev URL they found before (lib/seo/crawl.ts). Production hosts never match.
  async headers() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: DEV_HOST_PATTERN }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  // The auth calls that set or read the refresh cookie go through this origin, so the cookie is
  // the client's own (see COOKIE_PATHS). Every other API call goes to API_URL directly.
  async rewrites() {
    return COOKIE_PATHS.map((path) => ({ source: path, destination: `${API_URL}${path}` }));
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
