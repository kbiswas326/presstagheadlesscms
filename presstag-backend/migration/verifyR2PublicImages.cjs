require("dotenv").config();

const { MongoClient } = require("mongodb");
const fs = require("fs");
const path = require("path");

const OUTPUT = path.resolve(
  "..\\..\\..\\Downloads\\publive-migration-test\\r2-public-image-verification.json"
);

const DOMAIN = "https://images.sportzpoint.com/";
const CONCURRENCY = 15;
const TIMEOUT_MS = 20000;

function extractUrls(value, urls = new Set()) {
  if (typeof value === "string") {
    const regex = /https:\/\/images\.sportzpoint\.com\/[^\s"'<>\\]+/gi;
    for (const match of value.matchAll(regex)) {
      urls.add(match[0].replace(/[),.;\]}]+$/, ""));
    }
  } else if (Array.isArray(value)) {
    for (const item of value) extractUrls(item, urls);
  } else if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const item of Object.values(value)) extractUrls(item, urls);
  }
  return urls;
}

async function checkUrl(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    let response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal
    });

    // Some servers do not support HEAD. Retry with a small range request.
    if ([403, 405, 501].includes(response.status)) {
      response = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        redirect: "follow",
        signal: controller.signal
      });
    }

    return {
      url,
      ok: response.ok,
      status: response.status,
      contentType: response.headers.get("content-type"),
      finalUrl: response.url
    };
  } catch (error) {
    return {
      url,
      ok: false,
      status: null,
      error: error.name === "AbortError" ? "Timeout" : error.message
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Check your local .env file.");
  }

  const client = new MongoClient(process.env.MONGO_URI, {
    tls: true,
    family: 4,
    tlsAllowInvalidCertificates: true,
    serverSelectionTimeoutMS: 20000
  });

  try {
    await client.connect();

    const db = client.db("sportzpoint");
    const collection = db.collection("posts");

    const cursor = collection.find(
      {},
      { projection: { _id: 1, featuredImage: 1, content: 1 } }
    );

    const urls = new Set();
    let postsScanned = 0;

    console.log("Scanning MongoDB posts...");

    for await (const post of cursor) {
      postsScanned++;
      extractUrls(post.featuredImage, urls);
      extractUrls(post.content, urls);

      if (postsScanned % 2000 === 0) {
        console.log(`Posts scanned: ${postsScanned}`);
      }
    }

    const allUrls = [...urls];

    console.log("\nMongoDB scan complete.");
    console.log(`Posts scanned: ${postsScanned}`);
    console.log(`Unique public image URLs: ${allUrls.length}`);
    console.log("\nChecking public URLs...");

    const results = [];
    let nextIndex = 0;
    let completed = 0;

    async function worker() {
      while (true) {
        const index = nextIndex++;
        if (index >= allUrls.length) return;

        const result = await checkUrl(allUrls[index]);
        results.push(result);
        completed++;

        if (completed % 250 === 0 || completed === allUrls.length) {
          console.log(`Checked ${completed}/${allUrls.length}`);
        }
      }
    }

    await Promise.all(
      Array.from(
        { length: CONCURRENCY },
        () => worker()
      )
    );

    results.sort((a, b) => a.url.localeCompare(b.url));

    const successful = results.filter(r => r.ok);
    const failed = results.filter(r => !r.ok);

    const report = {
      checkedAt: new Date().toISOString(),
      database: "sportzpoint",
      collection: "posts",
      postsScanned,
      domain: DOMAIN,
      uniqueUrls: allUrls.length,
      successfulCount: successful.length,
      failedCount: failed.length,
      statusCounts: results.reduce((counts, item) => {
        const key = item.status === null ? "network-error" : String(item.status);
        counts[key] = (counts[key] || 0) + 1;
        return counts;
      }, {}),
      failedUrls: failed,
      results
    };

    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, JSON.stringify(report, null, 2));

    console.log("\n========== PUBLIC IMAGE VERIFICATION ==========");
    console.log(`Unique URLs checked: ${allUrls.length}`);
    console.log(`Successful: ${successful.length}`);
    console.log(`Failed: ${failed.length}`);
    console.log(`Report saved: ${OUTPUT}`);

    console.log("\nHTTP status distribution:");
    console.log(JSON.stringify(report.statusCounts, null, 2));

    console.log("\nFirst 20 failed URLs:");
    console.log(JSON.stringify(failed.slice(0, 20), null, 2));
  } finally {
    await client.close();
    console.log("\nMongoDB connection closed.");
  }
}

main().catch(error => {
  console.error("\nVerification failed:", error.message);
  process.exitCode = 1;
});
