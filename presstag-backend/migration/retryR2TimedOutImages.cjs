const fs = require("fs");
const path = require("path");

const INPUT = "C:\\Users\\kbisw\\Documents\\Downloads\\publive-migration-test\\r2-public-image-verification.json";
const OUTPUT = "C:\\Users\\kbisw\\Documents\\Downloads\\publive-migration-test\\r2-public-image-retry.json";

const CONCURRENCY = 5;
const TIMEOUT_MS = 30000;
const MAX_ATTEMPTS = 3;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function checkUrl(url) {
  let lastResult;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      let response = await fetch(url, {
        method: "HEAD",
        redirect: "follow",
        signal: controller.signal
      });

      if ([403, 405, 501].includes(response.status)) {
        response = await fetch(url, {
          method: "GET",
          headers: { Range: "bytes=0-0" },
          redirect: "follow",
          signal: controller.signal
        });
      }

      lastResult = {
        url,
        ok: response.ok,
        status: response.status,
        contentType: response.headers.get("content-type"),
        attempts: attempt
      };

      if (response.ok || response.status !== 429 && response.status < 500) {
        return lastResult;
      }
    } catch (error) {
      lastResult = {
        url,
        ok: false,
        status: null,
        error: error.name === "AbortError" ? "Timeout" : error.message,
        attempts: attempt
      };
    } finally {
      clearTimeout(timeout);
    }

    if (attempt < MAX_ATTEMPTS) await sleep(1500);
  }

  return lastResult;
}

async function main() {
  if (!fs.existsSync(INPUT)) {
    throw new Error("Original verification report not found: " + INPUT);
  }

  const original = JSON.parse(fs.readFileSync(INPUT, "utf8"));
  const failedUrls = original.failedUrls || [];

  console.log(`URLs to retry: ${failedUrls.length}`);

  const results = [];
  let next = 0;
  let completed = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= failedUrls.length) return;

      const result = await checkUrl(failedUrls[index].url);
      results.push(result);
      completed++;

      console.log(
        `[${completed}/${failedUrls.length}] ${result.status || result.error} - ${result.url}`
      );
    }
  }

  await Promise.all(
    Array.from({ length: CONCURRENCY }, () => worker())
  );

  const successful = results.filter(r => r.ok);
  const stillFailed = results.filter(r => !r.ok);

  const report = {
    checkedAt: new Date().toISOString(),
    originalFailedCount: failedUrls.length,
    retrySuccessful: successful.length,
    retryFailed: stillFailed.length,
    results
  };

  fs.writeFileSync(OUTPUT, JSON.stringify(report, null, 2));

  console.log("\n========== RETRY RESULTS ==========");
  console.log(`Retried: ${results.length}`);
  console.log(`Now successful: ${successful.length}`);
  console.log(`Still failing: ${stillFailed.length}`);
  console.log(`Report: ${OUTPUT}`);
}

main().catch(error => {
  console.error("Retry failed:", error.message);
  process.exitCode = 1;
});
