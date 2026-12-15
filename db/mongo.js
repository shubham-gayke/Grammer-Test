const { MongoClient } = require('mongodb');
const crypto = require('crypto');

const globalCache = globalThis;

/**
 * Hashes a plaintext password using scrypt and a random 16-byte salt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` string in constant time.
 */
function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Connects to MongoDB Atlas using MONGODB_URI and caches the connection promise
 * across serverless invocations and warm container reuses.
 */
async function connectDB() {
  if (globalCache._mongoDb) return globalCache._mongoDb;

  if (!globalCache._mongoConnectPromise) {
    globalCache._mongoConnectPromise = (async () => {
      const uri = process.env.MONGODB_URI;
      if (!uri) {
        throw new Error('MONGODB_URI environment variable is missing.');
      }

      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10
      });

      await client.connect();
      const db = client.db(process.env.MONGODB_DB || 'grammar_exam');

      const attemptsCol = db.collection('attempts');
      await attemptsCol.createIndex({ emailNormalized: 1 }, { unique: true });
      await attemptsCol.createIndex({ updatedAt: -1 });

      const cloudAttemptsCol = db.collection('cloud_attempts');
      await cloudAttemptsCol.createIndex({ emailNormalized: 1 }, { unique: true });
      await cloudAttemptsCol.createIndex({ updatedAt: -1 });

      const settingsCol = db.collection('exam_settings');
      await settingsCol.updateOne(
        { _id: 'config' },
        {
          $setOnInsert: {
            grammarExamLocked: true,
            grammarLockMessage: 'Exam End !',
            cloudExamLocked: false,
            cloudLockMessage: 'Exam End !',
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );

      const adminsCol = db.collection('admins');
      await adminsCol.createIndex({ username: 1 }, { unique: true });

      const seededUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
      const seededPassword = process.env.ADMIN_PASSWORD || 'Admin@2026';

      const existingAdmin = await adminsCol.findOne({ username: seededUsername });
      if (!existingAdmin) {
        await adminsCol.insertOne({
          username: seededUsername,
          displayName: 'Exam Administrator',
          passwordHash: hashPassword(seededPassword),
          role: 'admin',
          createdAt: new Date()
        });
        console.log(`[Seed] Default admin created -> username: "${seededUsername}"`);
      }

      globalCache._mongoClient = client;
      globalCache._mongoDb = db;
      return db;
    })().catch((err) => {
      globalCache._mongoConnectPromise = null;
      throw err;
    });
  }

  return globalCache._mongoConnectPromise;
}

function getDB() {
  if (!globalCache._mongoDb) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return globalCache._mongoDb;
}

module.exports = {
  connectDB,
  getDB,
  hashPassword,
  verifyPassword
};
