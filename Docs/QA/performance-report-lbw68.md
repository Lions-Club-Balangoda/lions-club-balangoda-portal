# Landing Page Performance Report (`LBW-68` / `NFR-01`)

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Jira Issue:** `LBW-68` (EPIC 9 – Quality Assurance, Accessibility, and Performance)  
**Requirement:** `NFR-01` — Landing page loads in under **2.5 s** on 4G  
**Reviewer:** M.S.F.I. Zeenath | **Author:** M.P Asmad Sahee (Branch: `Zahi`)  
**Measured:** December 25, 2026 (`2026-12-25T13:27:13.192Z`)

---

## 1. Summary & Optimisations Applied

| Area | Optimisation Applied | File |
|---|---|---|
| HTTP Compression | Enabled explicit `compress: true` (gzip) on server responses | [`next.config.ts`](../../next.config.ts) |
| Header Hygiene | Disabled `X-Powered-By` (`poweredByHeader: false`) | [`next.config.ts`](../../next.config.ts) |
| Image Optimisation | Configured `images.formats: ['image/avif', 'image/webp']` and allowed `res.cloudinary.com` / `images.unsplash.com` remote patterns | [`next.config.ts`](../../next.config.ts) |
| Asset Caching | Added `Cache-Control: public, max-age=31536000, immutable` on `/_next/static/*` and `public, max-age=86400, stale-while-revalidate=604800` on static image/SVG assets | [`next.config.ts`](../../next.config.ts) |
| Font Rendering | Added `display: 'swap'` on `Geist` and `Geist_Mono` to eliminate FOIT on slow 4G connections | [`src/app/layout.tsx`](../../src/app/layout.tsx) |
| Lazy Loading | Verified `loading="lazy"` on `MemberCard`, `ProjectCard`, and `ProjectGallery` images | `src/components/**` |
| Dependency Footprint | Runtime dependencies kept ultra-lean: only 4 packages (`next`, `react`, `react-dom`, `bcryptjs`) | [`package.json`](../../package.json) |

---

## 2. Local Baseline Measurement (Simulated 4G Transfer Model)

- **Target:** `http://127.0.0.1:3006/` (warm Next.js 16.4.5 server after initial compilation)
- **Method:** 3 consecutive HTTP requests with `Accept-Encoding: gzip, br` measuring TTFB, total response time, raw/gzipped payload, and Lighthouse Mobile Slow 4G transfer estimate (`1.6 Mbps` downlink / `150 ms` RTT).
- **Note on Dev Mode:** Production `next build` on `Dev` (`b5422ca`) is currently blocked by `useParams()` outside `<Suspense>` in `src/app/admin/news/[id]/page.tsx` (fixed on teammate branch `origin/Mohamed_Nafris` commit `8dbae41`). Measurements below are from the warm dev server; production static bundle will be smaller and cached.

| Metric | Measured Value | Target (`NFR-01`) |
|---|---:|---:|
| Run 1 — TTFB / Total | `174 ms` / `183 ms` (HTTP `200`) | — |
| Run 2 — TTFB / Total | `131 ms` / `137 ms` (HTTP `200`) | — |
| Run 3 — TTFB / Total | `122 ms` / `141 ms` (HTTP `200`) | — |
| `Content-Encoding` | `gzip` | Enabled |
| `X-Powered-By` | `null` (removed) | Removed |
| HTML Raw Size | `111,985` bytes (`109.4 KB`) | — |
| HTML Gzipped Size | `20,609` bytes (`20.1 KB`) | **81.6% savings** |
| Simulated 4G HTML Transfer (1.6 Mbps / 150 ms RTT) | **`248 ms`** | **< 2.5 s** (leaves ~2.25 s headroom) |

---

## 3. Production Lighthouse Follow-Up & Remediation Plan

Once `8dbae41` (`LBW-55` build fix) is merged to `Dev` and the app is deployed to HTTPS hosting (`LBW-72` / `LBW-73`), record the final **Lighthouse Mobile (Simulated 4G)** run:

```bash
npx lighthouse https://<production-domain> --preset=perf --throttling-method=simulate --output=json --output-path=Docs/QA/evidence/lbw-68-lighthouse.json
```

| Lighthouse Metric | Pre-Prod Target | Live Production Result |
|---|---|---|
| Performance Score | >= 90 | *Pending `LBW-72` / `LBW-73`* |
| First Contentful Paint (FCP) | < 1.8 s | *Pending* |
| Largest Contentful Paint (LCP) | < 2.5 s | *Pending* |
| Cumulative Layout Shift (CLS) | < 0.1 | *Pending* |
| Total Blocking Time (TBT) | < 200 ms | *Pending* |

### Additional Future Optimisations (If Live LCP > 2.5 s)
1. Replace remaining raw `<img>` tags in `src/app/projects/[slug]/page.tsx` with `next/image` (`priority` on cover image).
2. Remove unused starter SVGs in `public/` (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) once confirmed unneeded.
3. Verify CDN caching headers (Vercel Edge / Cloudflare) on live production.
