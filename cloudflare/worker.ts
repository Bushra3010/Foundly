// Cloudflare Worker entry for foundly.co.in:
// - the OpenNext-built Next.js handler,
// - /demos/<project>/... forwarded to the static demo Workers (see cloudflare/split-demos.mjs),
// - the daily cron jobs that vercel.json used to run.
import nextHandler from "../.open-next/worker.js";
import demoRoutes from "../.open-next/demo-routes.json";

type Fetcher = { fetch(req: Request): Promise<Response> };
type Ctx = { waitUntil(p: Promise<unknown>): void };
type Env = { CRON_SECRET?: string } & Record<string, unknown>;

// Keep in step with "triggers.crons" in wrangler.jsonc.
const CRON_ROUTES: Record<string, string> = {
  "0 2 * * *": "/api/cron/monitoring",
  "30 1 * * *": "/api/cron/daily",
};

const routes = demoRoutes as Record<string, string>;

const worker = {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const m = /^\/demos\/([^/]+)/.exec(url.pathname);
    if (m) {
      const binding = routes[decodeURIComponent(m[1])];
      const target = binding ? (env[binding] as Fetcher | undefined) : undefined;
      if (!target) return new Response("Not found", { status: 404 });
      return target.fetch(req);
    }
    return nextHandler.fetch(req, env, ctx);
  },

  // Each Cron Trigger calls its route on this Worker, with the CRON_SECRET bearer token the routes check.
  async scheduled(event: { cron: string }, env: Env, ctx: Ctx) {
    const path = CRON_ROUTES[event.cron];
    if (!path) return;
    const req = new Request(`https://foundly.co.in${path}`, {
      headers: { authorization: `Bearer ${env.CRON_SECRET ?? ""}` },
    });
    const res: Response = await nextHandler.fetch(req, env, ctx);
    console.log(`cron ${event.cron} ${path} -> ${res.status} ${await res.text()}`);
    if (!res.ok) throw new Error(`cron ${path} failed with ${res.status}`);
  },
};

export default worker;

// Durable Objects OpenNext may need, re-exported so wrangler can find them.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "../.open-next/worker.js";
