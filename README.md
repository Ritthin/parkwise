# PARKWISE — Smart Parking Experience (v1.3)

React 19 + Vite + TypeScript demo for finding, reserving and managing parking — now with a Groq-powered AI assistant served through a Vercel serverless function.

## Features

- Gold & black identity (warm bronze/ivory in light mode), new pin-P logo, animated circular-reveal theme switch
- 3D hero: a rotating multi-level parking garage with live-lit bays
- Floor plan drawn as real parking bays per level (painted lines, car silhouettes, EV/bike icons, maintenance hatching)
- Review card deck (drag or use arrows)
- Visible Customer / Admin switch; admin console with KPIs, slot status control and booking management
- Interactive floor plan (available / occupied / reserved / maintenance) with search, status, **type** and **level** filters and per-level availability bars
- **AI slot recommendation** (Groq) with an automatic offline fallback
- **AI chat assistant** grounded in live facility data, and an **AI operations briefing** on Analytics
- Reservations with vehicle/slot compatibility checks, **promo codes** (`WISE10`, `LONGSTAY15`), **extend +1 hr**, cancel and checkout
- **Receipts** for any booking (view + download), CSV export
- Live analytics KPIs (occupancy, average length, cancellation rate, revenue) plus charts
- Customer / admin workspaces, dark / light theme, `Ctrl/⌘ + K` menu search, notification centre
- Data persists in the browser (localStorage) and self-heals if the stored data is corrupted

## Run locally

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

The app works without any key — AI features fall back to built-in logic. To test the real AI locally, copy `.env.example` to `.env.local` and set `GROQ_API_KEY` (read only by the dev server, never bundled).

```bash
npm run build     # type-check + production build
npm run preview
```

## Deploy on Vercel (with Groq)

1. Push this folder to GitHub (the folder containing `package.json` must be the Vercel **Root Directory**).
2. In Vercel: **Add New → Project →** import the repo. Framework preset **Vite** is detected automatically (see `vercel.json`).
3. Before or after the first deploy: **Project → Settings → Environment Variables** → add
   - `GROQ_API_KEY` = your key from <https://console.groq.com/keys> (Production, Preview and Development)
   - optional `GROQ_MODEL` (default `llama-3.3-70b-versatile`)
4. **Redeploy** (env vars only apply to new deployments).
5. Open the app → **Settings → AI assistant → Check status** should read **Online**.

The key lives only on the server. The browser calls `/api/assistant`, which adds the key and forwards the request to Groq. Do **not** name the variable `VITE_GROQ_API_KEY` — `VITE_` variables are exposed to the browser.

### How the API works

`api/assistant.ts` — one Vercel Function with three modes: `chat`, `recommend`, `insights`. It validates and truncates input, treats app data as untrusted, verifies that a recommended slot really exists and is free, applies a per-instance rate limit, and never returns upstream error bodies.

## Demo notes

Reservations, prices, QR visuals and checkout are demonstrations only; no real payment, gate access or live parking hardware is connected.
