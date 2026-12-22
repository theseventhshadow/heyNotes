import { MongoClient } from 'mongodb';

let cached = globalThis.__heyNotesMongo;

if (!cached) {
  cached = globalThis.__heyNotesMongo = {
    client: null,
    promise: null,
    indexesReady: false,
  };
}

function sanitizeUsername(value) {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return cleaned.length >= 3 ? cleaned : 'usuario';
}

async function migrateLegacyUsers(db) {
  const users = db.collection('users');

  try {
    await users.dropIndex('email_1');
  } catch (error) {
    if (error.codeName !== 'IndexNotFound') throw error;
  }

  const legacy = await users.find({ usernameLower: { $exists: false } }).toArray();
  if (!legacy.length) return;

  const taken = new Set();
  const existing = await users
    .find({ usernameLower: { $exists: true } }, { projection: { usernameLower: 1 } })
    .toArray();
  existing.forEach((user) => taken.add(user.usernameLower));

  for (const user of legacy) {
    const base = sanitizeUsername(user.name || (user.email ? user.email.split('@')[0] : 'usuario'));
    let username = base;
    let suffix = 2;
    while (taken.has(username.toLowerCase())) {
      username = `${base}-${suffix}`;
      suffix += 1;
    }
    taken.add(username.toLowerCase());

    await users.updateOne(
      { _id: user._id },
      {
        $set: { username, usernameLower: username.toLowerCase() },
        $unset: { name: '', email: '' },
      },
    );
  }
}

export async function getDb() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI no está configurada.');
  }

  if (!cached.promise) {
    cached.client = new MongoClient(process.env.MONGODB_URI);
    cached.promise = cached.client.connect();
  }

  const client = await cached.promise;
  const db = client.db(process.env.MONGODB_DB || 'heynotes');

  if (!cached.indexesReady) {
    await migrateLegacyUsers(db);
    await Promise.all([
      db.collection('users').createIndex({ usernameLower: 1 }, { unique: true }),
      db.collection('sessions').createIndex({ tokenHash: 1 }),
      db.collection('sessions').createIndex({ userId: 1, createdAt: -1 }),
      db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection('notes').createIndex({ userId: 1, updatedAt: -1 }),
    ]);
    cached.indexesReady = true;
  }

  return db;
}
