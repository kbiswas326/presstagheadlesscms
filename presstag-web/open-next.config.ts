// OpenNext settings for the website Worker.
// Backend answers fetched with `next: { revalidate }` are stored in R2, so a page
// that is not in the edge cache yet can still be built without waiting on the
// backend. The regional cache keeps hot entries close to the visitor.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

export default defineCloudflareConfig({
	incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "short-lived" }),
	queue: memoryQueue,
});
