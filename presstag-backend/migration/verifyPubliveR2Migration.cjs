require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const DATA_DIR = "C:/Users/kbisw/Downloads/publive-migration-test";
const MAPPING_FILE = path.join(DATA_DIR, "mapping.json");
const ERRORS_FILE = path.join(DATA_DIR, "errors.json");
const OUTPUT_FILE = path.join(DATA_DIR, "sportzpoint-publive-post-migration-verification.json");

const OLD_REGEX = /https?:\/\/img-cdn\.(?:the)?publive\.(?:com|online)[^\s"'<>]+/gi;
const NEW_REGEX = /https?:\/\/images\.sportzpoint\.com\/[^\s"'<>]+/gi;

function isSpecialObject(value) {
    return value instanceof Date ||
        Buffer.isBuffer(value) ||
        Boolean(value && value._bsontype);
}

function scan(value, fieldPath, results) {
    if (typeof value === "string") {
        for (const url of value.match(OLD_REGEX) || []) {
            results.old.push({ fieldPath, url });
        }

        for (const url of value.match(NEW_REGEX) || []) {
            results.new.push({ fieldPath, url });
        }

        return;
    }

    if (!value || typeof value !== "object" || isSpecialObject(value)) return;

    if (Array.isArray(value)) {
        value.forEach((item, index) =>
            scan(item, `${fieldPath}[${index}]`, results)
        );
        return;
    }

    for (const [key, nested] of Object.entries(value)) {
        scan(nested, fieldPath ? `${fieldPath}.${key}` : key, results);
    }
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not loaded.");
    }

    const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, "utf8"));
    const errors = JSON.parse(fs.readFileSync(ERRORS_FILE, "utf8"));

    const mappedUrls = new Set(mapping.map(item => item.originalUrl));
    const unavailableUrls = new Set(errors.map(item => item.originalUrl));

    const client = new MongoClient(process.env.MONGO_URI, {
        tls: true,
        family: 4,
        tlsAllowInvalidCertificates: true
    });

    const report = {
        generatedAt: new Date().toISOString(),
        database: "sportzpoint",
        collection: "posts",
        postsScanned: 0,
        postsWithOldPubliveUrls: 0,
        postsWithNewSportzPointUrls: 0,
        oldPubliveOccurrences: 0,
        remainingMappedOccurrences: 0,
        remainingUnavailableOccurrences: 0,
        remainingUnmatchedOccurrences: 0,
        newSportzPointUrlOccurrences: 0,
        uniqueNewSportzPointUrls: [],
        remainingOldUrlDetails: [],
        tenantIdDistribution: {}
    };

    try {
        await client.connect();

        const collection = client.db("sportzpoint").collection("posts");

        console.log("Connected to sportzpoint.posts.");
        console.log("Starting independent read-only verification...\n");

        for await (const post of collection.find({})) {
            report.postsScanned++;

            const tenant = post.tenantId === undefined
                ? "(missing)"
                : String(post.tenantId);

            report.tenantIdDistribution[tenant] =
                (report.tenantIdDistribution[tenant] || 0) + 1;

            const results = { old: [], new: [] };
            scan(post, "", results);

            if (results.old.length) {
                report.postsWithOldPubliveUrls++;
            }

            if (results.new.length) {
                report.postsWithNewSportzPointUrls++;
            }

            for (const item of results.old) {
                report.oldPubliveOccurrences++;

                let status;

                if (mappedUrls.has(item.url)) {
                    status = "mapped";
                    report.remainingMappedOccurrences++;
                } else if (unavailableUrls.has(item.url)) {
                    status = "unavailable";
                    report.remainingUnavailableOccurrences++;
                } else {
                    status = "unmatched";
                    report.remainingUnmatchedOccurrences++;
                }

                report.remainingOldUrlDetails.push({
                    postId: String(post._id),
                    title: post.title || "",
                    fieldPath: item.fieldPath,
                    originalUrl: item.url,
                    status
                });
            }

            report.newSportzPointUrlOccurrences += results.new.length;

            for (const item of results.new) {
                report.uniqueNewSportzPointUrls.push(item.url);
            }

            if (report.postsScanned % 1000 === 0) {
                console.log(`Scanned ${report.postsScanned} posts...`);
            }
        }

        report.uniqueNewSportzPointUrls = [
            ...new Set(report.uniqueNewSportzPointUrls)
        ];

        fs.writeFileSync(
            OUTPUT_FILE,
            JSON.stringify(report, null, 2),
            "utf8"
        );

        console.log("\n========== POST-MIGRATION VERIFICATION ==========");
        console.log(`Posts scanned: ${report.postsScanned}`);
        console.log(`Posts with old Publive URLs: ${report.postsWithOldPubliveUrls}`);
        console.log(`Remaining mapped occurrences: ${report.remainingMappedOccurrences}`);
        console.log(`Remaining unavailable occurrences: ${report.remainingUnavailableOccurrences}`);
        console.log(`Remaining unmatched occurrences: ${report.remainingUnmatchedOccurrences}`);
        console.log(`Total remaining old Publive occurrences: ${report.oldPubliveOccurrences}`);
        console.log(`Posts with new image URLs: ${report.postsWithNewSportzPointUrls}`);
        console.log(`New image URL occurrences: ${report.newSportzPointUrlOccurrences}`);
        console.log(`Unique new image URLs: ${report.uniqueNewSportzPointUrls.length}`);
        console.log("\nTenant distribution:");
        console.log(JSON.stringify(report.tenantIdDistribution, null, 2));
        console.log(`\nReport saved to: ${OUTPUT_FILE}`);

    } finally {
        await client.close();
        console.log("MongoDB connection closed.");
    }
}

main().catch(error => {
    console.error("\nVERIFICATION FAILED:");
    console.error(error);
    process.exitCode = 1;
});
