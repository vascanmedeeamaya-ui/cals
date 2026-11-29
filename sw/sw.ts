/// <reference lib="webworker" />
// Karoki service worker. Bundled into public/sw.js by scripts/build-sw.mjs.
//
// Uses Serwist's recommended Next.js caching rules, with a few rules of our own
// placed first so they win:
//   • Supabase (login + my data): never cached by the service worker.
//   • AI and Shortcut ingest routes: never cached.
// When a page can't load offline and isn't cached, /offline is shown instead.
import { defaultCache } from "@serwist/turbopack/worker";
import { NetworkOnly, Serwist } from "serwist";

declare const __KAROKI_BUILD_ID__: string;

const serwist = new Serwist({
  precacheEntries: [{ url: "/offline", revision: __KAROKI_BUILD_ID__ }],
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  disableDevLogs: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.hostname.endsWith(".supabase.co") || url.hostname.endsWith(".supabase.in"),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && (url.pathname.startsWith("/api/ai/") || url.pathname.startsWith("/api/ingest/")),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

export {};
