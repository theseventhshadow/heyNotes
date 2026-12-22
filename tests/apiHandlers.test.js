import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { sendError, sendMethodNotAllowed, sendServerError } from '../api/_lib/http.js';
import { enforceSameOrigin, isSameOrigin } from '../api/_lib/security.js';

function createFakeRes() {
  const headers = new Map();
  let statusCode = 200;
  let body = undefined;
  let ended = false;

  return {
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
    headers,
    setHeader(key, value) {
      headers.set(key.toLowerCase(), value);
    },
    getHeader(key) {
      return headers.get(key.toLowerCase());
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      ended = true;
      return this;
    },
    end() {
      ended = true;
      return this;
    },
  };
}

function matchesFilter(doc, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const value = doc[key];
    if (expected instanceof ObjectId) {
      return value instanceof ObjectId && value.equals(expected);
    }
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('$ne' in expected) return value !== expected.$ne;
      if ('$gt' in expected) return value > expected.$gt;
      if ('$in' in expected) {
        return expected.$in.some((item) =>
          item instanceof ObjectId
            ? value instanceof ObjectId && value.equals(item)
            : value === item,
        );
      }
    }
    return value === expected;
  });
}

function createFakeDb() {
  const collections = new Map();

  const getDocs = (name) => {
    if (!collections.has(name)) collections.set(name, []);
    return collections.get(name);
  };

  return {
    collections,
    collection(name) {
      const docs = getDocs(name);
      return {
        find(filter = {}) {
          let results = docs.filter((doc) => matchesFilter(doc, filter));
          return {
            sort(spec) {
              const [[field, dir]] = Object.entries(spec);
              results = [...results].sort((a, b) => {
                const av = a[field] instanceof Date ? a[field].getTime() : a[field];
                const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
                return dir >= 0 ? av - bv : bv - av;
              });
              return this;
            },
            async toArray() {
              return results;
            },
          };
        },
        async findOne(filter) {
          return docs.find((doc) => matchesFilter(doc, filter)) || null;
        },
        async insertOne(doc) {
          const _id = doc._id || new ObjectId();
          docs.push({ ...doc, _id });
          return { insertedId: _id };
        },
        async findOneAndUpdate(filter, update, options = {}) {
          const idx = docs.findIndex((doc) => matchesFilter(doc, filter));
          if (idx === -1) return null;
          const next = { ...docs[idx], ...(update.$set || {}) };
          docs[idx] = next;
          return options.returnDocument === 'after' ? next : docs[idx];
        },
        async deleteOne(filter) {
          const idx = docs.findIndex((doc) => matchesFilter(doc, filter));
          if (idx === -1) return { deletedCount: 0 };
          docs.splice(idx, 1);
          return { deletedCount: 1 };
        },
        async deleteMany(filter) {
          const before = docs.length;
          const kept = docs.filter((doc) => !matchesFilter(doc, filter));
          docs.length = 0;
          docs.push(...kept);
          return { deletedCount: before - docs.length };
        },
      };
    },
  };
}

function sha256(token) {
  return createHash('sha256').update(token).digest('hex');
}

function seedAuthenticatedUser(db, token = 'session-token-1') {
  const userId = new ObjectId();
  const currentSessionId = new ObjectId();
  const otherSessionId = new ObjectId();
  const future = new Date(Date.now() + 60 * 60 * 1000);

  db.collection('users').insertOne({
    _id: userId,
    username: 'ana',
    usernameLower: 'ana',
    theme: 'light',
    encryptionSalt: 'a'.repeat(22),
    encryptedDataKey: `${'b'.repeat(16)}.${'c'.repeat(64)}`,
  });
  db.collection('sessions').insertOne({
    _id: currentSessionId,
    tokenHash: sha256(token),
    userId,
    createdAt: new Date('2026-01-02T00:00:00Z'),
    expiresAt: future,
  });
  db.collection('sessions').insertOne({
    _id: otherSessionId,
    tokenHash: sha256('other-token'),
    userId,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    expiresAt: future,
  });

  return { userId, currentSessionId, otherSessionId, cookie: `heynotes_session=${token}` };
}

process.env.MONGODB_URI = 'mongodb://fake.local';
process.env.MONGODB_DB = 'heynotes_test';
const fakeDb = createFakeDb();
globalThis.__heyNotesMongo = {
  client: { db: () => fakeDb },
  promise: Promise.resolve({ db: () => fakeDb }),
  indexesReady: true,
};

const { default: meHandler } = await import('../api/auth/me.js');
const { default: logoutHandler } = await import('../api/auth/logout.js');
const { default: profileHandler } = await import('../api/auth/profile.js');
const { default: sessionsHandler } = await import('../api/auth/sessions.js');
const { default: notesIndexHandler } = await import('../api/notes/index.js');
const { default: noteByIdHandler } = await import('../api/notes/[id].js');

function resetDb() {
  fakeDb.collections.clear();
}

test('helpers http y security responden de forma consistente', () => {
  const res = createFakeRes();
  sendError(res, 400, 'Dato inválido', { 'X-Test': '1' });
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: 'Dato inválido' });
  assert.equal(res.getHeader('x-test'), '1');

  const methodRes = createFakeRes();
  sendMethodNotAllowed(methodRes, 'GET, POST');
  assert.equal(methodRes.statusCode, 405);
  assert.equal(methodRes.getHeader('allow'), 'GET, POST');

  const originalError = console.error;
  console.error = () => {};
  try {
    const errRes = createFakeRes();
    sendServerError(errRes, new Error('detalle interno'), 'Error genérico');
    assert.equal(errRes.statusCode, 500);
    assert.deepEqual(errRes.body, { error: 'Error genérico' });
  } finally {
    console.error = originalError;
  }

  assert.equal(isSameOrigin({ headers: { origin: 'https://app.test', host: 'app.test' } }), true);
  assert.equal(isSameOrigin({ headers: { origin: 'https://evil.test', host: 'app.test' } }), false);

  const csrfRes = createFakeRes();
  const allowed = enforceSameOrigin(
    { method: 'POST', headers: { origin: 'https://evil.test', host: 'app.test' } },
    csrfRes,
  );
  assert.equal(allowed, false);
  assert.equal(csrfRes.statusCode, 403);
});

test('api/auth/me valida método y sesión activa', async () => {
  resetDb();
  const methodRes = createFakeRes();
  await meHandler({ method: 'POST', headers: {} }, methodRes);
  assert.equal(methodRes.statusCode, 405);

  const unauthRes = createFakeRes();
  await meHandler({ method: 'GET', headers: {} }, unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  const { cookie } = seedAuthenticatedUser(fakeDb);
  const okRes = createFakeRes();
  await meHandler({ method: 'GET', headers: { cookie } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.user.username, 'ana');
});

test('api/auth/logout destruye la sesión y limpia la cookie', async () => {
  resetDb();
  const { cookie } = seedAuthenticatedUser(fakeDb);
  const res = createFakeRes();
  await logoutHandler(
    { method: 'POST', headers: { cookie, origin: 'https://app.test', host: 'app.test' } },
    res,
  );
  assert.equal(res.statusCode, 204);
  assert.match(res.getHeader('set-cookie'), /Max-Age=0/);
  assert.equal(fakeDb.collections.get('sessions').length, 1);
});

test('api/auth/sessions lista y revoca sesiones correctamente', async () => {
  resetDb();
  const { cookie, currentSessionId, otherSessionId } = seedAuthenticatedUser(fakeDb);

  const listRes = createFakeRes();
  await sessionsHandler({ method: 'GET', headers: { cookie } }, listRes);
  assert.equal(listRes.statusCode, 200);
  assert.equal(listRes.body.sessions.length, 2);
  assert.equal(listRes.body.sessions[0].current, true);

  const selfRes = createFakeRes();
  await sessionsHandler(
    {
      method: 'DELETE',
      headers: { cookie, origin: 'https://app.test', host: 'app.test' },
      query: { id: currentSessionId.toString() },
    },
    selfRes,
  );
  assert.equal(selfRes.statusCode, 400);

  const otherRes = createFakeRes();
  await sessionsHandler(
    {
      method: 'DELETE',
      headers: { cookie, origin: 'https://app.test', host: 'app.test' },
      query: { id: otherSessionId.toString() },
    },
    otherRes,
  );
  assert.equal(otherRes.statusCode, 200);
  assert.deepEqual(otherRes.body, { revoked: 1 });
  assert.equal(fakeDb.collections.get('sessions').length, 1);
});

test('api/notes/index y [id] cubren CRUD, validaciones y papelera', async () => {
  resetDb();
  const { cookie } = seedAuthenticatedUser(fakeDb);
  const headers = { cookie, origin: 'https://app.test', host: 'app.test' };

  const unauthRes = createFakeRes();
  await notesIndexHandler({ method: 'GET', headers: {} }, unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  const invalidCreateRes = createFakeRes();
  await notesIndexHandler(
    { method: 'POST', headers, body: { title: 'plain', content: 'text' } },
    invalidCreateRes,
  );
  assert.equal(invalidCreateRes.statusCode, 400);

  const createRes = createFakeRes();
  await notesIndexHandler(
    {
      method: 'POST',
      headers,
      body: {
        title: 'iv1.titulo',
        content: 'iv2.contenido',
        tags: 'iv3.tags',
        favorite: true,
        color: 'yellow',
        encryptionVersion: 1,
      },
    },
    createRes,
  );
  assert.equal(createRes.statusCode, 201);
  const noteId = createRes.body.note.id;
  assert.equal(createRes.body.note.favorite, true);
  assert.equal(createRes.body.note.color, 'yellow');

  const listRes = createFakeRes();
  await notesIndexHandler({ method: 'GET', headers, query: {} }, listRes);
  assert.equal(listRes.statusCode, 200);
  assert.equal(listRes.body.notes.length, 1);

  const updateRes = createFakeRes();
  await noteByIdHandler(
    {
      method: 'PUT',
      headers,
      query: { id: noteId },
      body: {
        title: 'iv1.editado',
        content: 'iv2.editado',
        tags: '',
        favorite: false,
        color: 'blue',
        encryptionVersion: 1,
      },
    },
    updateRes,
  );
  assert.equal(updateRes.statusCode, 200);
  assert.equal(updateRes.body.note.title, 'iv1.editado');

  const softDeleteRes = createFakeRes();
  await noteByIdHandler({ method: 'DELETE', headers, query: { id: noteId } }, softDeleteRes);
  assert.equal(softDeleteRes.statusCode, 204);

  const trashRes = createFakeRes();
  await notesIndexHandler({ method: 'GET', headers, query: { trash: '1' } }, trashRes);
  assert.equal(trashRes.statusCode, 200);
  assert.equal(trashRes.body.notes.length, 1);

  const restoreRes = createFakeRes();
  await noteByIdHandler(
    { method: 'PATCH', headers, query: { id: noteId }, body: { action: 'restore' } },
    restoreRes,
  );
  assert.equal(restoreRes.statusCode, 200);
  assert.equal(restoreRes.body.note.deletedAt, null);

  const purgeRes = createFakeRes();
  await noteByIdHandler(
    { method: 'DELETE', headers, query: { id: noteId, permanent: '1' } },
    purgeRes,
  );
  assert.equal(purgeRes.statusCode, 204);

  const missingRes = createFakeRes();
  await noteByIdHandler({ method: 'DELETE', headers, query: { id: noteId } }, missingRes);
  assert.equal(missingRes.statusCode, 404);

  const badIdRes = createFakeRes();
  await noteByIdHandler({ method: 'DELETE', headers, query: { id: 'no-es-objectid' } }, badIdRes);
  assert.equal(badIdRes.statusCode, 400);
});

test('api/auth/profile acepta tema system y elimina cuenta con contraseña válida', async () => {
  resetDb();
  const { userId, cookie } = seedAuthenticatedUser(fakeDb);
  const passwordHash = await bcrypt.hash('ClaveSegura123', 4);
  await fakeDb.collection('users').findOneAndUpdate({ _id: userId }, { $set: { passwordHash } });
  await fakeDb.collection('notes').insertOne({
    userId,
    title: 'iv.t',
    content: 'iv.c',
    encryptionVersion: 1,
    deletedAt: null,
  });

  const headers = { cookie, origin: 'https://app.test', host: 'app.test' };

  const themeRes = createFakeRes();
  await profileHandler(
    { method: 'PATCH', headers, body: { action: 'theme', theme: 'system' } },
    themeRes,
  );
  assert.equal(themeRes.statusCode, 200);
  assert.equal(themeRes.body.user.theme, 'system');

  const wrongPassRes = createFakeRes();
  await profileHandler(
    { method: 'DELETE', headers, body: { currentPassword: 'incorrecta' } },
    wrongPassRes,
  );
  assert.equal(wrongPassRes.statusCode, 401);
  assert.equal(fakeDb.collections.get('users').length, 1);

  const deleteRes = createFakeRes();
  await profileHandler(
    { method: 'DELETE', headers, body: { currentPassword: 'ClaveSegura123' } },
    deleteRes,
  );
  assert.equal(deleteRes.statusCode, 204);
  assert.match(deleteRes.getHeader('set-cookie'), /Max-Age=0/);
  assert.equal(fakeDb.collections.get('users').length, 0);
  assert.equal(fakeDb.collections.get('notes').length, 0);
  assert.equal(fakeDb.collections.get('sessions').length, 0);
});
