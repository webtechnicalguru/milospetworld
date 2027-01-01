<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Local verification notes

- For database-backed local verification, use `.env.prod` and copy it to `.env.local` before `npm run dev`; for production-output verification, build and run `npm start` with `.env.prod` sourced.
- Test the storefront host as `http://shop.localhost:3000` (or pass `Host: shop.milospetworld.com` to curl). Plain `localhost` is treated as the editorial apex and `/store` URLs redirect to the production shop host.
- Product-page browser checks should use `waitUntil: "domcontentloaded"` rather than `networkidle`; analytics/ads can keep network activity alive.
