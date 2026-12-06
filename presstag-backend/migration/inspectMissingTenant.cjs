require("dotenv").config();
const { MongoClient } = require("mongodb");

async function main() {
  const client = new MongoClient(process.env.MONGO_URI);

  try {
    await client.connect();
    const db = client.db("sportzpoint");
    const posts = db.collection("posts");

    const cursor = posts.find(
      { tenantId: { $exists: false } },
      {
        projection: {
          title: 1,
          slug: 1,
          status: 1,
          featuredImage: 1,
          createdAt: 1,
          updatedAt: 1
        }
      }
    );

    let count = 0;
    const samples = [];

    for await (const post of cursor) {
      count++;

      if (samples.length < 15) {
        samples.push({
          id: String(post._id),
          title: post.title,
          slug: post.slug,
          status: post.status,
          featuredImage: post.featuredImage,
          createdAt: post.createdAt
        });
      }
    }

    console.log("Posts without tenantId:", count);
    console.log("First 15 records:");
    console.log(JSON.stringify(samples, null, 2));
  } finally {
    await client.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
