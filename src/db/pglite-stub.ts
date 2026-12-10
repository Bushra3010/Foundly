// Stand-in for ./pglite.ts in production builds (see turbopack.resolveAlias in next.config.ts).
// Production always has DATABASE_URL; leaving the embedded database out keeps several MB of WASM
// out of the server bundle, which a Cloudflare Worker could not hold.

function unavailable(): never {
  throw new Error("The embedded database is not part of production builds. Set DATABASE_URL.");
}

export function migrationCount(): number {
  return 0;
}

export async function connectPglite(): Promise<never> {
  unavailable();
}

export async function migrate(): Promise<never> {
  unavailable();
}
