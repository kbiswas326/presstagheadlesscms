///backend/models/Tag.js | Mongoose model for managing tags, including fields for name, description, image, slug, meta title, and meta description.///
const { ObjectId } = require('mongodb');

class Tag {
  static async create(tagData, tenantId = null) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);
    
    if (!tagData.name) throw new Error("Name is required");

    const tag = {
      name: tagData.name,
      slug: tagData.slug || tagData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
      description: tagData.description || '',
      image: tagData.image || null,
      metaTitle: tagData.metaTitle || '',
      metaDescription: tagData.metaDescription || '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    const existing = await db.collection('tags').findOne({ slug: tag.slug });
    if (existing) throw new Error("Tag with this slug already exists");

    const result = await db.collection('tags').insertOne(tag);
    return { _id: result.insertedId, ...tag };
  }

  static async findAll(tenantId = null, options = {}) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);

    const withCounts = options?.withCounts !== false;

    if (!withCounts) {
      return await db.collection('tags').find({}).sort({ name: 1, slug: 1 }).toArray();
    }
    
    // Count posts per tag with one pass over posts. The old $lookup copied every
    // matching post into each tag and broke MongoDB's 16 MB limit on big sites.
    const [items, counts] = await Promise.all([
      db.collection('tags').find({}).toArray(),
      db.collection('posts').aggregate([
        { $match: { tags: { $exists: true, $ne: [] } } },
        { $project: { tags: 1 } },
        { $unwind: '$tags' },
        { $group: { _id: '$tags', n: { $sum: 1 } } },
      ]).toArray(),
    ]);

    // Some posts store the id as text, others as an ObjectId: add both together.
    const countById = new Map();
    for (const c of counts) {
      const key = String(c._id);
      countById.set(key, (countById.get(key) || 0) + c.n);
    }

    return items.map((item) => ({
      ...item,
      postCount: countById.get(String(item._id)) || 0,
    }));
  }

  static async findById(id, tenantId = null) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);
    return await db.collection('tags').findOne({ _id: new ObjectId(id) });
  }

  static async findBySlug(slug, tenantId = null) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);
    return await db.collection('tags').findOne({ slug });
  }

  static async update(id, updateData, tenantId = null) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);
    updateData.updatedAt = new Date();
    return await db.collection('tags').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );
  }

  static async delete(id, tenantId = null) {
    const { getDB } = require('../config/db');
    const db = getDB(tenantId);
    return await db.collection('tags').deleteOne({ _id: new ObjectId(id) });
  }
}

module.exports = Tag;
