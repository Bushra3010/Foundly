// Runs after `opennextjs-cloudflare build`. The free Workers plan allows 20,000 static files per
// Worker, and public/demos alone has more than that. So the demo sites are split across static-only
// Workers (foundly-demos-1, foundly-demos-2, ...), each under the limit, and the main Worker forwards
// /demos/<project>/... to the right one (see cloudflare/worker.ts). URLs stay the same.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "public", "demos");
const OUT = path.join(ROOT, ".open-next");
const GROUPS = 2; // Keep in step with the DEMOS_n service bindings in wrangler.jsonc.
const DEMO_ZONE = "foundly.co.in";
const DEMO_HOST = "foundly.co.in"; // www and workers.dev still reach demos via the main Worker.
const MAX_FILES = 19_000; // Headroom under Cloudflare's 20,000.

function countFiles(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(path.join(dir, e.name)) : 1;
  }
  return n;
}

// Copy with APFS clones where available (fast, no extra disk), plain copy otherwise.
function copyDir(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  try {
    execFileSync("cp", ["-cR", from, to]);
  } catch {
    cpSync(from, to, { recursive: true });
  }
}

const projects = readdirSync(SRC)
  .filter((p) => statSync(path.join(SRC, p)).isDirectory())
  .map((p) => ({ name: p, files: countFiles(path.join(SRC, p)) }))
  .sort((a, b) => b.files - a.files || a.name.localeCompare(b.name));

// Largest first, each into the emptiest group.
const groups = Array.from({ length: GROUPS }, (_, i) => ({ binding: `DEMOS_${i + 1}`, worker: `foundly-demos-${i + 1}`, files: 0, projects: [] }));
for (const p of projects) {
  const g = groups.reduce((a, b) => (b.files < a.files ? b : a));
  g.projects.push(p.name);
  g.files += p.files;
}
for (const g of groups) {
  if (g.files > MAX_FILES) throw new Error(`${g.worker} would hold ${g.files} files; raise GROUPS in cloudflare/split-demos.mjs and add a DEMOS_n binding.`);
}

const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Robots-Tag: noindex, nofollow
  X-Frame-Options: SAMEORIGIN
`;

const routes = {};
for (const g of groups) {
  const dir = path.join(OUT, g.worker);
  rmSync(dir, { recursive: true, force: true });
  for (const p of g.projects) {
    copyDir(path.join(SRC, p), path.join(dir, "assets", "demos", p));
    routes[p] = g.binding;
  }
  writeFileSync(path.join(dir, "assets", "_headers"), headers);
  writeFileSync(
    path.join(dir, "wrangler.json"),
    JSON.stringify(
      {
        name: g.worker,
        compatibility_date: "2026-12-01",
        assets: { directory: "./assets", html_handling: "auto-trailing-slash", not_found_handling: "none" },
        workers_dev: false,
        // Serve each demo straight from this assets-only Worker. Static asset requests are free and
        // don't count toward the Workers daily request limit, whereas going through the main
        // Worker's /demos forwarding costs one billed request per file (crawlers fetch thousands).
        // Routes run in front of the main Worker's custom domain; its forwarding stays as a fallback.
        routes: g.projects.flatMap((p) => [
          { pattern: `${DEMO_HOST}/demos/${p}`, zone_name: DEMO_ZONE },
          { pattern: `${DEMO_HOST}/demos/${p}/*`, zone_name: DEMO_ZONE },
        ]),
      },
      null,
      2,
    ),
  );
  console.log(`${g.worker}: ${g.projects.length} demos, ${g.files} files`);
}

// The main Worker's assets keep everything but the demos.
const mainAssets = path.join(OUT, "assets");
if (!existsSync(mainAssets)) throw new Error("Run `opennextjs-cloudflare build` first.");
// The demos now live in the demo Workers; drop them from the main Worker's build output.
rmSync(path.join(mainAssets, "demos"), { recursive: true, force: true });
writeFileSync(path.join(OUT, "demo-routes.json"), JSON.stringify(routes, null, 2));
console.log(`main Worker: ${countFiles(mainAssets)} static files`);
