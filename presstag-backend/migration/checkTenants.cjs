require("dotenv").config();
const { MongoClient } = require("mongodb");

async function main() {
  const client = new MongoClient(process.env.MONGO_URI);

  try {
    await client.connect();

    const db = client.db("sportzpoint");
    const posts = db.collection("posts");

    const tenants = await posts.distinct("tenantId");

    console.log("Tenant IDs and document counts:");

    for (const tenant of tenants) {
      console.log(
        `${tenant}: ${await posts.countDocuments({ tenantId: tenant })}`
      );
    }

    console.log(
      "Missing tenantId:",
      await posts.countDocuments({ tenantId: { $exists: false } })
    );
  } finally {
    await client.close();
  }
}

main().catch(error => {
  console.error("ERROR:", error);
  process.exit(1);
});
