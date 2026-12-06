require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

const DATA_DIR = "C:/Users/kbisw/Downloads/publive-migration-test";
const AUDIT_FILE = path.join(DATA_DIR, "sportzpoint-publive-full-audit.json");
const MAPPING_FILE = path.join(DATA_DIR, "mapping.json");
const OUTPUT_FILE = path.join(DATA_DIR, "sportzpoint-publive-dry-run.json");

const PUBLIC_BASE_URL = "https://images.sportzpoint.com/";

async function main() {
    const audit = JSON.parse(fs.readFileSync(AUDIT_FILE, "utf8"));
    const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, "utf8"));

    const mappedUrls = new Map(
        mapping.map(item => [item.originalUrl, PUBLIC_BASE_URL + item.newFilename])
    );

    const expected = new Map();

    for (const item of audit.occurrences) {
        if (item.status !== "mapped") continue;

        const key = `${item.postId}|${item.fieldPath}|${item.originalUrl}`;

        if (!expected.has(key)) {
            expected.set(key, {
                postId: item.postId,
                title: item.title,
                slug: item.slug,
                fieldPath: item.fieldPath,
                originalUrl: item.originalUrl,
                replacementUrl: mappedUrls.get(item.originalUrl),
                expectedOccurrences: 0
            });
        }

        expected.get(key).expectedOccurrences++;
    }

    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not loaded. Check the local .env file.");
    }

    const client = new MongoClient(process.env.MONGO_URI, {
        tls: true,
        family: 4,
        tlsAllowInvalidCertificates: true
    });

    const report = {
        generatedAt: new Date().toISOString(),
        mode: "DRY RUN - NO DATABASE WRITES",
        database: "sportzpoint",
        collection: "posts",
        publicBaseUrl: PUBLIC_BASE_URL,
        auditOccurrences: audit.mappedOccurrences,
        plannedOccurrences: 0,
        verifiedOccurrences: 0,
        conflictOccurrences: 0,
        plannedPosts: 0,
        plannedFields: 0,
        changes: [],
        conflicts: []
    };

    try {
        await client.connect();

        const collection = client.db("sportzpoint").collection("posts");

        const grouped = new Map();

        for (const item of expected.values()) {
            if (!grouped.has(item.postId)) {
                grouped.set(item.postId, []);
            }
            grouped.get(item.postId).push(item);
        }

        console.log(`Posts to inspect: ${grouped.size}`);
        console.log(`Mapped URL replacement groups: ${expected.size}`);
        console.log("Starting read-only dry run...\n");

        for (const [postId, items] of grouped) {
            if (!ObjectId.isValid(postId)) {
                report.conflicts.push({
                    postId,
                    reason: "Invalid MongoDB ObjectId"
                });
                continue;
            }

            const post = await collection.findOne(
                { _id: new ObjectId(postId) }
            );

            if (!post) {
                report.conflicts.push({
                    postId,
                    reason: "Post not found"
                });
                continue;
            }

            const fieldChanges = new Map();

            for (const item of items) {
                let currentValue;

                if (item.fieldPath === "featuredImage.url") {
                    currentValue = post.featuredImage?.url;
                } else if (item.fieldPath === "content") {
                    currentValue = post.content;
                } else {
                    report.conflicts.push({
                        postId,
                        title: post.title || "",
                        fieldPath: item.fieldPath,
                        originalUrl: item.originalUrl,
                        reason: "Unexpected field path"
                    });
                    report.conflictOccurrences += item.expectedOccurrences;
                    continue;
                }

                if (typeof currentValue !== "string") {
                    report.conflicts.push({
                        postId,
                        title: post.title || "",
                        fieldPath: item.fieldPath,
                        originalUrl: item.originalUrl,
                        reason: "Field is missing or is not a string"
                    });
                    report.conflictOccurrences += item.expectedOccurrences;
                    continue;
                }

                const actualOccurrences =
                    currentValue.split(item.originalUrl).length - 1;

                if (actualOccurrences !== item.expectedOccurrences) {
                    report.conflicts.push({
                        postId,
                        title: post.title || "",
                        fieldPath: item.fieldPath,
                        originalUrl: item.originalUrl,
                        expectedOccurrences: item.expectedOccurrences,
                        actualOccurrences,
                        reason: "Current database value differs from audit"
                    });
                    report.conflictOccurrences += item.expectedOccurrences;
                    continue;
                }

                if (!fieldChanges.has(item.fieldPath)) {
                    fieldChanges.set(item.fieldPath, currentValue);
                }

                const simulatedValue = fieldChanges.get(item.fieldPath);

                fieldChanges.set(
                    item.fieldPath,
                    simulatedValue.split(item.originalUrl).join(item.replacementUrl)
                );

                report.verifiedOccurrences += item.expectedOccurrences;
                report.plannedOccurrences += item.expectedOccurrences;

                report.changes.push({
                    postId,
                    title: post.title || "",
                    slug: post.slug || "",
                    fieldPath: item.fieldPath,
                    originalUrl: item.originalUrl,
                    replacementUrl: item.replacementUrl,
                    occurrences: item.expectedOccurrences
                });
            }

            if (fieldChanges.size > 0) {
                report.plannedPosts++;
                report.plannedFields += fieldChanges.size;
            }
        }

        report.changes.sort((a, b) =>
            a.postId.localeCompare(b.postId) ||
            a.fieldPath.localeCompare(b.fieldPath)
        );

        fs.writeFileSync(
            OUTPUT_FILE,
            JSON.stringify(report, null, 2),
            "utf8"
        );

        console.log("\n========== DRY RUN COMPLETE ==========");
        console.log(`Posts planned: ${report.plannedPosts}`);
        console.log(`Fields planned: ${report.plannedFields}`);
        console.log(`Occurrences verified: ${report.verifiedOccurrences}`);
        console.log(`Occurrences planned: ${report.plannedOccurrences}`);
        console.log(`Conflict occurrences: ${report.conflictOccurrences}`);
        console.log(`Conflict records: ${report.conflicts.length}`);
        console.log(`Report saved to: ${OUTPUT_FILE}`);
        console.log("\nNO DATABASE DOCUMENTS WERE MODIFIED.");

    } finally {
        await client.close();
        console.log("MongoDB connection closed.");
    }
}

main().catch(error => {
    console.error("\nDRY RUN FAILED:");
    console.error(error);
    process.exitCode = 1;
});
