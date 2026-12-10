// OpenNext adapter config for Cloudflare Workers. See https://opennext.js.org/cloudflare
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";

export default defineCloudflareConfig({
  // Rendered pages and revalidatePath() results are kept in Workers KV (binding NEXT_INC_CACHE_KV).
  incrementalCache: kvIncrementalCache,
});
