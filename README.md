# Photography Portfolio

Static, photo-centric portfolio: [Astro 5](https://astro.build) + Tailwind CSS v4, with an
automated ingestion pipeline that extracts EXIF, generates AVIF/WebP variants, and uploads to
Cloudflare R2. Pages ship almost zero JavaScript; builds never touch image bytes.

```
Lightroom export → staging/<category>/*.jpg
  → npm run ingest        EXIF → variants (AVIF+WebP × 640/1080/1920/3840) → LQIP
                          → upload to R2 → src/content/photos/<id>.json
  → git push              → Cloudflare Pages build (seconds — static only) → edge
```

## Local development (no Cloudflare account needed)

```bash
npm install
npm run fixtures            # generate sample images with realistic EXIF (demo only)
npm run ingest -- --local   # process into public/images/ instead of R2
npm run dev                 # http://localhost:4321
```

`npm run build && npm run preview` serves the exact production build locally.

## Adding photos (the real workflow)

1. Export full-resolution JPEGs from Lightroom into `staging/<category>/`
   (categories: `aviation`, `landscape`, `cityscape`, `nature`)
2. `npm run ingest` (or `-- --local` before R2 is set up)
3. Polish the generated entries in `src/content/photos/*.json` — title, alt text,
   `featured: true`, location, tags. **Hand edits survive re-ingestion.**
4. Commit and push. Done — Cloudflare Pages rebuilds the site.

### Ingest flags

| Flag | Effect |
| --- | --- |
| `--local` | write variants to `public/images/` and use local URLs (no R2) |
| `--dry-run` | show what would be processed, touch nothing |
| `--force` | re-process files already in the manifest |
| `--featured` | mark the whole batch featured |
| `--location "RIAT, Fairford"` | set location for the batch |
| `--tags airshow,raf` | set tags for the batch |

Re-runs are idempotent (files tracked by content hash in `scripts/ingest/manifest.json`).

### Replacing a photo (re-edited export)

IDs contain the content hash, so a re-export is a *new* photo — plain `ingest` would leave
the old one behind. Instead, overwrite the export in `staging/<category>/` (same filename)
and run `npm run replace`: it ingests the new version, carries the old entry's title/alt/
location/tags/featured over, and deletes the old JSON, manifest entry and R2 variants.
`--dry-run` previews; renamed files are not detected — handle those manually.
GPS EXIF is never published: variants are stripped of all metadata, and GPS tags are never
written to content JSON.

## Print requests

Visitors can request free prints at `/prints/` (name, email, up to 3 photos with size and
matte/gloss finish). The form POSTs to a Cloudflare Pages Function
([functions/api/print-request.ts](functions/api/print-request.ts)) that validates and writes
each request into the **private** R2 bucket `print-requests` — no third-party services, no
email provider, no credentials in code (the Function uses an R2 binding named `REQUESTS`,
configured in the Pages dashboard).

Fulfillment workflow:

```bash
npm run requests                  # list pending requests (uses .env credentials)
# export the full-size photo from Lightroom (no watermark), then:
npm run printcopy -- export.jpg   # lossless metadata strip → print-out/, attach to reply
npm run requests -- --done <id>   # archive after sending  (--purge <id> deletes spam)
```

One-time setup: create the private bucket `print-requests` (no public access, no domain),
then Pages project → Settings → Bindings → R2 bucket: name `REQUESTS` → `print-requests`.
For the `npm run requests` CLI, create a second R2 API token (Object Read & Write) scoped to only
the `print-requests` bucket and put it in `.env` as `PRINT_REQUESTS_ACCESS_KEY_ID` /
`PRINT_REQUESTS_SECRET_ACCESS_KEY` (see `.env.example`) — the photo-upload token can't read that bucket.
Local testing needs `npx wrangler pages dev dist` (Astro's dev server doesn't run Functions).
See [docs/print-requests.md](docs/print-requests.md) for the full design and spam posture.

## Going live — one-time Cloudflare setup

1. **Cloudflare account** (free) → enable **R2** (requires a payment card on file; the free
   tier — 10 GB storage, zero egress — costs $0 and holds thousands of photos)
2. Create a bucket (e.g. `photography-portfolio`) → **Settings → Public access**:
   connect a **custom domain** (recommended) or enable the `r2.dev` URL (rate-limited, fine to start)
3. **Manage R2 API Tokens** → create a token with *Object Read & Write* → copy
   `cp .env.example .env` and fill in the credentials + `PUBLIC_IMAGE_BASE_URL`
4. Re-upload existing photos to R2: `npm run ingest -- --force` (originals still in `staging/`)
5. **Workers & Pages → Create → Pages → Connect to Git** → pick this repo
   Build command `npm run build`, output directory `dist`. Every push now deploys.
6. Update `site` in [astro.config.mjs](astro.config.mjs) and the `Sitemap:` line in
   [public/robots.txt](public/robots.txt) to your final domain.

## Removing the demo content

Delete `src/content/photos/*.json`, `scripts/ingest/manifest.json`, `staging/`, and
`public/images/`, then ingest your real photos. Also personalize
[src/site.config.ts](src/site.config.ts) and [src/pages/about.astro](src/pages/about.astro).

## Version notes

- Runs on **Node 26 / Astro 7 / exiftool-vendored 37** (upgraded 2026-08-27 from the old
  Node 20-pinned stack). `engines` requires Node ≥22.12; [.node-version](.node-version) pins
  the Cloudflare Pages build to Node 26 (bumped from 24 on 2026-12-09) — keep both in sync on future major bumps.
- Licensed AGPL-3.0 (see [LICENSE](LICENSE)); photographs are all rights reserved.

## How it stays fast

- Strict SSG — every page is static HTML; image work happens once at ingest, never at build
- `<picture>` AVIF → WebP with 640/1080/1920/3840 srcsets, explicit dimensions (zero CLS)
- ~400-byte blurred `data:` URI placeholders — blur-up with no decoding JavaScript
- Justified gallery rows in pure CSS (`flex-grow` ∝ aspect ratio) — no masonry library
- EXIF (title, camera, settings) appears as a pure-CSS hover overlay on each photo; clicking
  enlarges the photo (capped at 1000px on the long side) with the same caption. One small
  inlined script handles the blur-up fade and the viewer
- First 6 images `loading="eager" fetchpriority="high"`; the rest lazy-load
