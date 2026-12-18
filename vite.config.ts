import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Dev-only: serves /api/assistant locally with the same handler Vercel runs in
 * production. Put GROQ_API_KEY in a local `.env.local` (git-ignored) — it is
 * only read by this Node process and is never exposed to the browser bundle
 * (it has no VITE_ prefix). In production, set it in Vercel instead.
 */
function localApi(env: Record<string, string>): Plugin {
  return {
    name: 'parkwise-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/assistant', async (req, res) => {
        try {
          for (const k of ['GROQ_API_KEY', 'GROQ_MODEL']) if (env[k]) process.env[k] = env[k]
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const body = chunks.length ? Buffer.concat(chunks) : undefined
          const request = new Request(`http://localhost${req.originalUrl || '/api/assistant'}`, {
            method: req.method,
            headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          })
          const mod = await server.ssrLoadModule('/api/assistant.ts')
          const response: Response = await mod.default.fetch(request)
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          console.error('[local api]', e)
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'local_api_failed' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), localApi(loadEnv(mode, process.cwd(), ''))],
  build: { chunkSizeWarningLimit: 1000 },
}))
