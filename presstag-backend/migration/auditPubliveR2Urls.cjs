const fs = require("fs");
const path = require("path");
const { connectDB, getDB } = require("../config/db");

const BASE_DIR = "C:\\Users\\kbisw\\Downloads\\publive-migration-test";
const MAPPING_FILE = path.join(BASE_DIR, "mapping.json");
const ERRORS_FILE = path.join(BASE_DIR, "errors.json");
const REPORT_FILE = path.join(BASE_DIR, "sportzpoint-publive-audit.json");

const CDN_PATTERN = /https?:\/\/img-cdn\.(?:the)?publive\.(?:com|online)[^\s"'<>]+/gi;

function collectUrls(value, fieldPath, results) {
  if (typeof value === "string") {
    const matches = value.match(CDN_PATTERN) || [];
    for (const url of matches) {
      results.push({ field: fieldPath, url });
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectUrls(item, `${fieldPath}[${index}]`, results)
    );
    return;
  }

  if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const [key, child] of Object.entries(value)) {
      collectUrls(child, fieldPath ? `${fieldPath}.${key}` : key, results);
    }
  }
}

function getErrorUrls(errors) {
  const urls = new Set();

  function visit(value) {
    if (!value) return;

    if (typeof value === "string") {
      if (/^https?:\/\//i.test(value)) urls.add(value);
      return;
    }

    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }

    if (typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (
          typeof child === "string" &&
          (key === "url" || key === "originalUrl")
        ) {
          urls.add(child);
        } else {
          visit(child);
        }
      }
    }
  }

  visit(errors);
  return urls;
}

async function main() {
  if (!fs.existsSync(MAPPING_FILE)) {
    throw new Error(`Mapping file not found: ${MAPPING_FILE}`);
  }

  if (!fs.existsSync(ERRORS_FILE)) {
    throw new Error(`Errors file not found: ${ERRORS_FILE}`);
  }

  const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, "utf8"));
  const errors = JSON.parse(fs.readFileSync(ERRORS_FILE, "utf8"));

  const mappingByUrl = new Map(
    mapping
      .filter(item => item.status === "downloaded")
      .map(item => [
        item.originalUrl,
        `https://images.sportzpoint.com/${item.newFilename}`
      ])
  );

  const unavailableUrls = getErrorUrls(errors);

  console.log("Connecting to MongoDB...");
  await connectDB();

  const db = getDB("sportzpoint");
  if (!db) throw new Error("Could not access the sportzpoint database.");

  console.log("Connected to SportzPoint database.");
  console.log("Scanning posts collection (read-only)...");

  const cursor = db.collection("posts").find(
    {},
    {
      projection: {
        title: 1,
        slug: 1,
        featuredImage: 1,
        content: 1,
        images: 1,
        stories: 1,
        liveUpdates: 1
      }
    }
  );

  const report = {
    generatedAt: new Date().toISOString(),
    database: "sportzpoint",
    collection: "posts",
    mappingRecords: mappingByUrl.size,
    unavailableSourceUrls: unavailableUrls.size,
    totalPostsScanned: 0,
    postsWithPubliveUrls: 0,
    totalPubliveUrlOccurrences: 0,
    mappedOccurrences: 0,
    unavailableOccurrences: 0,
    unmatchedOccurrences: 0,
    mappedUniqueUrls: [],
    unavailableUniqueUrls: [],
    unmatchedUniqueUrls: [],
    details: []
  };

  const mappedSet = new Set();
  const unavailableSet = new Set();
  const unmatchedSet = new Set();

  for await (const post of cursor) {
    report.totalPostsScanned++;

    const found = [];
    collectUrls(
      {
        featuredImage: post.featuredImage,
        content: post.content,
        images: post.images,
        stories: post.stories,
        liveUpdates: post.liveUpdates
      },
      "",
      found
    );

    if (found.length === 0) continue;

    report.postsWithPubliveUrls++;
    report.totalPubliveUrlOccurrences += found.length;

    const postDetails = {
      postId: String(post._id),
      title: post.title || "",
      slug: post.slug || "",
      occurrences: []
    };

    for (const item of found) {
      let classification;

      if (mappingByUrl.has(item.url)) {
        classification = "mapped";
        report.mappedOccurrences++;
        mappedSet.add(item.url);
      } else if (unavailableUrls.has(item.url)) {
        classification = "unavailable";
        report.unavailableOccurrences++;
        unavailableSet.add(item.url);
      } else {
        classification = "unmatched";
        report.unmatchedOccurrences++;
        unmatchedSet.add(item.url);
      }

      postDetails.occurrences.push({
        field: item.field,
        originalUrl: item.url,
        classification,
        replacementUrl: mappingByUrl.get(item.url) || null
      });
    }

    report.details.push(postDetails);
  }

  report.mappedUniqueUrls = [...mappedSet];
  report.unavailableUniqueUrls = [...unavailableSet];
  report.unmatchedUniqueUrls = [...unmatchedSet];

  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2), "utf8");

  console.log("\n========== AUDIT SUMMARY ==========");
  console.log(`Database: ${report.database}`);
  console.log(`Posts scanned: ${report.totalPostsScanned}`);
  console.log(`Posts containing Publive URLs: ${report.postsWithPubliveUrls}`);
  console.log(`Total URL occurrences: ${report.totalPubliveUrlOccurrences}`);
  console.log(`Mapped occurrences: ${report.mappedOccurrences}`);
  console.log(`Unavailable occurrences: ${report.unavailableOccurrences}`);
  console.log(`Unmatched occurrences: ${report.unmatchedOccurrences}`);
  console.log(`Unique mapped URLs: ${mappedSet.size}`);
  console.log(`Unique unavailable URLs: ${unavailableSet.size}`);
  console.log(`Unique unmatched URLs: ${unmatchedSet.size}`);
  console.log(`\nReport saved to: ${REPORT_FILE}`);
  console.log("\nNo database documents were modified.");

  process.exit(0);
}

main().catch(error => {
  console.error("AUDIT FAILED:", error);
  process.exit(1);
});
