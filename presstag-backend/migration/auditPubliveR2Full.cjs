require("dotenv").config();

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
let mongoClient;

const DATA_DIR = "C:/Users/kbisw/Downloads/publive-migration-test";
const MAPPING_FILE = path.join(DATA_DIR, "mapping.json");
const ERRORS_FILE = path.join(DATA_DIR, "errors.json");
const OUTPUT_FILE = path.join(DATA_DIR, "sportzpoint-publive-full-audit.json");

const PUBLIC_BASE_URL = "https://images.sportzpoint.com/";

const URL_REGEX = /https?:\/\/img-cdn\.(?:the)?publive\.(?:com|online)[^\s"'<>]+/gi;

function isSpecialObject(value) {
    if (!value || typeof value !== "object") return false;
    if (value instanceof Date) return true;
    if (Buffer.isBuffer(value)) return true;
    if (value._bsontype) return true;
    return false;
}

function scanValue(value, fieldPath, results) {
    if (typeof value === "string") {
        const matches = value.match(URL_REGEX) || [];

        for (const originalUrl of matches) {
            results.push({
                fieldPath,
                originalUrl
            });
        }

        return;
    }

    if (!value || typeof value !== "object" || isSpecialObject(value)) {
        return;
    }

    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            scanValue(item, `${fieldPath}[${index}]`, results);
        });
        return;
    }

    for (const [key, nestedValue] of Object.entries(value)) {
        scanValue(
            nestedValue,
            fieldPath ? `${fieldPath}.${key}` : key,
            results
        );
    }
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

    const mappedUrls = new Map(
        mapping.map(item => [item.originalUrl, item.newFilename])
    );

    const unavailableUrls = new Set(
        errors.map(item => item.originalUrl)
    );

    console.log("Connecting to MongoDB...");

    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not loaded. Check the local .env file.");
    }

    mongoClient = new MongoClient(process.env.MONGO_URI, {
        tls: true,
        family: 4,
        tlsAllowInvalidCertificates: true
    });

    await mongoClient.connect();

    const db = mongoClient.db("sportzpoint");
    const collection = db.collection("posts");

    const totalPosts = await collection.countDocuments({});

    console.log(`Database: ${db.databaseName}`);
    console.log(`Collection: posts`);
    console.log(`Posts to scan: ${totalPosts}`);
    console.log(`Mapping records: ${mapping.length}`);
    console.log(`Unavailable source URLs: ${errors.length}`);
    console.log("Starting full-document read-only scan...\n");

    const report = {
        generatedAt: new Date().toISOString(),
        database: "sportzpoint",
        collection: "posts",
        publicBaseUrl: PUBLIC_BASE_URL,
        mappingRecords: mapping.length,
        unavailableSourceUrls: errors.length,
        totalPostsScanned: 0,
        postsWithPubliveUrls: 0,
        totalPubliveUrlOccurrences: 0,
        mappedOccurrences: 0,
        unavailableOccurrences: 0,
        unmatchedOccurrences: 0,
        mappedUniqueUrls: [],
        unavailableUniqueUrls: [],
        unmatchedUniqueUrls: [],
        tenantIdDistribution: {},
        occurrences: []
    };

    const mappedUnique = new Set();
    const unavailableUnique = new Set();
    const unmatchedUnique = new Set();

    const cursor = collection.find({});

    for await (const post of cursor) {
        report.totalPostsScanned++;

        const tenant = post.tenantId === undefined
            ? "(missing)"
            : String(post.tenantId);

        report.tenantIdDistribution[tenant] =
            (report.tenantIdDistribution[tenant] || 0) + 1;

        const found = [];
        scanValue(post, "", found);

        if (found.length === 0) continue;

        report.postsWithPubliveUrls++;

        for (const item of found) {
            const occurrence = {
                postId: String(post._id),
                title: post.title || "",
                slug: post.slug || "",
                tenantId: post.tenantId === undefined
                    ? null
                    : String(post.tenantId),
                fieldPath: item.fieldPath,
                originalUrl: item.originalUrl,
                status: "",
                replacementUrl: null
            };

            report.totalPubliveUrlOccurrences++;

            if (mappedUrls.has(item.originalUrl)) {
                const filename = mappedUrls.get(item.originalUrl);

                occurrence.status = "mapped";
                occurrence.replacementUrl = PUBLIC_BASE_URL + filename;

                report.mappedOccurrences++;
                mappedUnique.add(item.originalUrl);
            } else if (unavailableUrls.has(item.originalUrl)) {
                occurrence.status = "unavailable";

                report.unavailableOccurrences++;
                unavailableUnique.add(item.originalUrl);
            } else {
                occurrence.status = "unmatched";

                report.unmatchedOccurrences++;
                unmatchedUnique.add(item.originalUrl);
            }

            report.occurrences.push(occurrence);
        }

        if (report.totalPostsScanned % 1000 === 0) {
            console.log(`Scanned ${report.totalPostsScanned}/${totalPosts} posts...`);
        }
    }

    report.mappedUniqueUrls = [...mappedUnique];
    report.unavailableUniqueUrls = [...unavailableUnique];
    report.unmatchedUniqueUrls = [...unmatchedUnique];

    fs.writeFileSync(
        OUTPUT_FILE,
        JSON.stringify(report, null, 2),
        "utf8"
    );

    console.log("\n========== FULL AUDIT COMPLETE ==========");
    console.log(`Posts scanned: ${report.totalPostsScanned}`);
    console.log(`Posts containing Publive URLs: ${report.postsWithPubliveUrls}`);
    console.log(`Total URL occurrences: ${report.totalPubliveUrlOccurrences}`);
    console.log(`Mapped occurrences: ${report.mappedOccurrences}`);
    console.log(`Unavailable occurrences: ${report.unavailableOccurrences}`);
    console.log(`Unmatched occurrences: ${report.unmatchedOccurrences}`);
    console.log(`Unique mapped URLs: ${mappedUnique.size}`);
    console.log(`Unique unavailable URLs: ${unavailableUnique.size}`);
    console.log(`Unique unmatched URLs: ${unmatchedUnique.size}`);
    console.log("\nTenant ID distribution:");
    console.log(JSON.stringify(report.tenantIdDistribution, null, 2));
    console.log(`\nReport saved to:\n${OUTPUT_FILE}`);

    await mongoClient.close();
}

main().catch(async error => {
    console.error("\nFULL AUDIT FAILED:");
    console.error(error);
    process.exitCode = 1;

    if (mongoClient) {
        try {
            await mongoClient.close();
            console.log("MongoDB connection closed after audit failure.");
        } catch (closeError) {
            console.error("Could not close MongoDB connection:", closeError.message);
        }
    }
});



