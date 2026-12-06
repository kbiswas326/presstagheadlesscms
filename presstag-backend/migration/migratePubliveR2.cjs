require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

const DATA_DIR = "C:/Users/kbisw/Downloads/publive-migration-test";
const DRY_RUN_FILE = path.join(DATA_DIR, "sportzpoint-publive-dry-run.json");
const LOG_FILE = path.join(
    DATA_DIR,
    `sportzpoint-publive-migration-log-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
);

const PUBLIC_BASE_URL = "https://images.sportzpoint.com/";
const EXECUTE = process.argv.includes("--execute");

function countOccurrences(source, search) {
    return source.split(search).length - 1;
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not loaded. Check the local .env file.");
    }

    if (!fs.existsSync(DRY_RUN_FILE)) {
        throw new Error("Dry-run report not found.");
    }

    const dryRun = JSON.parse(fs.readFileSync(DRY_RUN_FILE, "utf8"));

    if (
        dryRun.database !== "sportzpoint" ||
        dryRun.collection !== "posts" ||
        dryRun.conflictOccurrences !== 0 ||
        dryRun.conflicts.length !== 0 ||
        dryRun.plannedOccurrences !== 27458
    ) {
        throw new Error("Dry-run report failed safety validation.");
    }

    const grouped = new Map();
    let totalPlannedOccurrences = 0;

    for (const item of dryRun.changes) {
        if (!["content", "featuredImage.url"].includes(item.fieldPath)) {
            throw new Error(`Unexpected field: ${item.fieldPath}`);
        }

        if (!item.replacementUrl.startsWith(PUBLIC_BASE_URL)) {
            throw new Error(`Invalid replacement URL: ${item.replacementUrl}`);
        }

        if (!item.occurrences || item.occurrences < 1) {
            throw new Error("Invalid occurrence count in dry-run report.");
        }

        const key = `${item.postId}|${item.fieldPath}|${item.originalUrl}`;

        if (!grouped.has(item.postId)) {
            grouped.set(item.postId, new Map());
        }

        const postItems = grouped.get(item.postId);

        if (postItems.has(key)) {
            throw new Error(`Duplicate replacement entry: ${key}`);
        }

        postItems.set(key, item);
        totalPlannedOccurrences += item.occurrences;
    }

    if (totalPlannedOccurrences !== 27458) {
        throw new Error("Replacement occurrence total does not equal 27,458.");
    }

    const client = new MongoClient(process.env.MONGO_URI, {
        tls: true,
        family: 4,
        tlsAllowInvalidCertificates: true
    });

    const log = {
        startedAt: new Date().toISOString(),
        mode: EXECUTE ? "EXECUTION" : "PREFLIGHT ONLY",
        database: "sportzpoint",
        collection: "posts",
        plannedPosts: grouped.size,
        plannedOccurrences: totalPlannedOccurrences,
        preflightPassed: false,
        successfulUpdates: 0,
        failedUpdates: 0,
        conflicts: [],
        updates: []
    };

    try {
        await client.connect();

        const collection = client.db("sportzpoint").collection("posts");

        console.log("Connected to sportzpoint.posts.");
        console.log(`Posts to inspect: ${grouped.size}`);
        console.log(`URL occurrences planned: ${totalPlannedOccurrences}`);
        console.log("\nStarting preflight verification...\n");

        const prepared = [];

        for (const [postId, itemsMap] of grouped) {
            if (!ObjectId.isValid(postId)) {
                log.conflicts.push({
                    postId,
                    reason: "Invalid ObjectId"
                });
                continue;
            }

            const post = await collection.findOne({
                _id: new ObjectId(postId)
            });

            if (!post) {
                log.conflicts.push({
                    postId,
                    reason: "Post not found"
                });
                continue;
            }

            const originalFields = {};
            const updatedFields = {};
            let postConflict = false;

            for (const item of itemsMap.values()) {
                const field = item.fieldPath;

                let originalValue;

                if (field === "content") {
                    originalValue = post.content;
                } else {
                    originalValue = post.featuredImage?.url;
                }

                if (typeof originalValue !== "string") {
                    log.conflicts.push({
                        postId,
                        field,
                        reason: "Field missing or not a string"
                    });
                    postConflict = true;
                    continue;
                }

                if (!Object.prototype.hasOwnProperty.call(originalFields, field)) {
                    originalFields[field] = originalValue;
                    updatedFields[field] = originalValue;
                }

                const actualCount = countOccurrences(
                    originalFields[field],
                    item.originalUrl
                );

                if (actualCount !== item.occurrences) {
                    log.conflicts.push({
                        postId,
                        field,
                        originalUrl: item.originalUrl,
                        expectedOccurrences: item.occurrences,
                        actualOccurrences: actualCount,
                        reason: "Original URL occurrence count changed"
                    });
                    postConflict = true;
                    continue;
                }

                updatedFields[field] = updatedFields[field]
                    .split(item.originalUrl)
                    .join(item.replacementUrl);
            }

            if (!postConflict) {
                prepared.push({
                    postId,
                    objectId: new ObjectId(postId),
                    title: post.title || "",
                    originalFields,
                    updatedFields
                });
            }
        }

        if (log.conflicts.length > 0) {
            throw new Error(
                `${log.conflicts.length} preflight conflicts. No database writes performed.`
            );
        }

        log.preflightPassed = true;
        console.log("Preflight passed.");
        console.log(`Verified posts: ${prepared.length}`);
        console.log("Conflicts: 0");

        if (!EXECUTE) {
            log.finishedAt = new Date().toISOString();
            log.result = "PREFLIGHT PASSED - NO DATABASE WRITES";

            fs.writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));

            console.log("\nPREFLIGHT ONLY. No documents were modified.");
            console.log(`Report saved to: ${LOG_FILE}`);
            return;
        }

        console.log("\nExecution mode enabled. Starting updates...\n");

        for (const item of prepared) {
            const filter = { _id: item.objectId };
            const set = {};

            for (const [field, originalValue] of Object.entries(item.originalFields)) {
                filter[field] = originalValue;
                set[field] = item.updatedFields[field];
            }

            try {
                const result = await collection.updateOne(
                    filter,
                    { $set: set }
                );

                if (result.matchedCount !== 1) {
                    throw new Error("Post changed before update; optimistic check failed.");
                }

                const updatedPost = await collection.findOne({
                    _id: item.objectId
                });

                for (const [field, expectedValue] of Object.entries(item.updatedFields)) {
                    const actualValue = field === "content"
                        ? updatedPost?.content
                        : updatedPost?.featuredImage?.url;

                    if (actualValue !== expectedValue) {
                        throw new Error(`Post-update verification failed for ${field}.`);
                    }
                }

                log.successfulUpdates++;

                log.updates.push({
                    postId: item.postId,
                    title: item.title,
                    fieldsUpdated: Object.keys(item.updatedFields),
                    status: "verified"
                });

            } catch (error) {
                log.failedUpdates++;

                log.updates.push({
                    postId: item.postId,
                    title: item.title,
                    status: "failed",
                    error: error.message
                });
            }

            fs.writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));

            if (
                (log.successfulUpdates + log.failedUpdates) % 100 === 0
            ) {
                console.log(
                    `Processed ${log.successfulUpdates + log.failedUpdates}/${prepared.length}`
                );
            }
        }

        log.finishedAt = new Date().toISOString();
        log.result = log.failedUpdates === 0
            ? "ALL UPDATES VERIFIED"
            : "COMPLETED WITH FAILURES";

        fs.writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));

        console.log("\n========== MIGRATION EXECUTION COMPLETE ==========");
        console.log(`Successful updates: ${log.successfulUpdates}`);
        console.log(`Failed updates: ${log.failedUpdates}`);
        console.log(`Execution log: ${LOG_FILE}`);

    } finally {
        await client.close();
        console.log("MongoDB connection closed.");
    }
}

main().catch(error => {
    console.error("\nMIGRATION STOPPED:");
    console.error(error.message);
    process.exitCode = 1;
});
