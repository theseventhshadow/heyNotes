import { decryptText, encryptText } from './cryptoService.js';
import { request } from './httpClient.js';
import { storage } from '../utils/storage.js';

const CACHE_KEY = 'offline-notes';
const QUEUE_KEY = 'offline-queue';

function isOfflineError(error) {
  return Boolean(error?.isNetworkError);
}

function readCache() {
  const cached = storage.get(CACHE_KEY, []);
  return Array.isArray(cached) ? cached : [];
}

function writeCache(notes) {
  storage.set(CACHE_KEY, notes);
}

function readQueue() {
  const queue = storage.get(QUEUE_KEY, []);
  return Array.isArray(queue) ? queue : [];
}

function writeQueue(queue) {
  storage.set(QUEUE_KEY, queue);
}

function enqueue(op) {
  const queue = readQueue();
  queue.push(op);
  writeQueue(queue);
}

function plainNote(note) {
  return {
    ...note,
    title: note.title,
    content: note.content || '',
    tags: Array.isArray(note.tags) ? note.tags : [],
    favorite: Boolean(note.favorite),
    color: note.color || 'default',
  };
}

async function encryptNote(note) {
  return {
    title: await encryptText(note.title),
    content: await encryptText(note.content || ''),
    tags: await encryptText(JSON.stringify(note.tags || [])),
    favorite: Boolean(note.favorite),
    color: note.color || 'default',
    encryptionVersion: 1,
  };
}

async function decryptNote(note) {
  let tags = [];
  if (note.tags) {
    try {
      const parsed = JSON.parse(await decryptText(note.tags));
      if (Array.isArray(parsed)) {
        tags = parsed.filter((tag) => typeof tag === 'string');
      }
    } catch {
      tags = [];
    }
  }
  return {
    ...note,
    title: await decryptText(note.title),
    content: await decryptText(note.content),
    tags,
    favorite: Boolean(note.favorite),
    color: note.color || 'default',
  };
}

async function decryptList(encryptedNotes) {
  const results = await Promise.allSettled(
    encryptedNotes.map((note) =>
      note.encryptionVersion === 1 ? decryptNote(note) : migrateLegacyNote(note),
    ),
  );
  return results.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    const note = encryptedNotes[index];
    if (note.encryptionVersion !== 1) {
      return plainNote({ ...note, title: note.title || '', content: note.content || '' });
    }
    console.error('No se pudo descifrar una nota.', result.reason);
    return { ...note, title: 'Nota no disponible', content: '', tags: [], decryptionFailed: true };
  });
}

async function migrateLegacyNote(note) {
  const encrypted = await encryptNote(note);
  const data = await request(`/api/notes/${note.id}`, {
    method: 'PUT',
    body: JSON.stringify(encrypted),
  });
  return plainNote({ ...data.note, title: note.title, content: note.content || '' });
}

function upsertEncryptedCache(note) {
  const cached = readCache().filter((item) => item.id !== note.id);
  cached.unshift(note);
  writeCache(cached);
}

function removeFromEncryptedCache(id) {
  writeCache(readCache().filter((item) => item.id !== id));
}

async function fetchNotes(includeTrash = false) {
  try {
    const data = await request(`/api/notes${includeTrash ? '?trash=1' : ''}`);
    if (!includeTrash) {
      writeCache(data.notes);
    }
    return await decryptList(data.notes);
  } catch (error) {
    if (!includeTrash && isOfflineError(error)) {
      const cached = readCache();
      const notes = await decryptList(cached);
      return { notes, offline: true };
    }
    throw error;
  }
}

export const notesService = {
  getPendingCount() {
    return readQueue().length;
  },

  clearOfflineCache() {
    storage.remove(CACHE_KEY);
    storage.remove(QUEUE_KEY);
  },

  async syncPending() {
    let queue = readQueue();
    if (queue.length === 0) return { synced: 0, remaining: 0 };

    const idMap = new Map();
    const remaining = [];
    let synced = 0;

    for (let i = 0; i < queue.length; i += 1) {
      const op = queue[i];
      const targetId = op.id ? idMap.get(op.id) || op.id : null;

      try {
        if (op.type === 'create') {
          const data = await request('/api/notes', {
            method: 'POST',
            body: JSON.stringify(op.payload),
          });
          idMap.set(op.tempId, data.note.id);
          removeFromEncryptedCache(op.tempId);
          upsertEncryptedCache(data.note);
          synced += 1;
        } else if (op.type === 'update') {
          const data = await request(`/api/notes/${targetId}`, {
            method: 'PUT',
            body: JSON.stringify(op.payload),
          });
          upsertEncryptedCache(data.note);
          synced += 1;
        } else if (op.type === 'delete') {
          await request(`/api/notes/${targetId}`, { method: 'DELETE' });
          removeFromEncryptedCache(targetId);
          synced += 1;
        }
      } catch (error) {
        if (isOfflineError(error)) {
          remaining.push(...queue.slice(i));
          break;
        }
        // Error de validación / 404: descartamos la operación inválida para no bloquear la cola.
      }
    }

    writeQueue(remaining);
    return { synced, remaining: remaining.length };
  },

  async getAll() {
    const result = await fetchNotes(false);
    return Array.isArray(result) ? result : result.notes;
  },

  async getAllWithStatus() {
    const result = await fetchNotes(false);
    if (Array.isArray(result)) {
      return { notes: result, offline: false, pending: readQueue().length };
    }
    return { ...result, pending: readQueue().length };
  },

  getTrash() {
    return fetchNotes(true);
  },

  async create(note) {
    const encrypted = await encryptNote(note);
    try {
      const data = await request('/api/notes', {
        method: 'POST',
        body: JSON.stringify(encrypted),
      });
      upsertEncryptedCache(data.note);
      return plainNote({ ...data.note, ...note });
    } catch (error) {
      if (!isOfflineError(error)) throw error;
      const now = new Date().toISOString();
      const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const localEncrypted = {
        id: tempId,
        ...encrypted,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      upsertEncryptedCache(localEncrypted);
      enqueue({ type: 'create', tempId, payload: encrypted });
      return plainNote({ ...localEncrypted, ...note, pendingSync: true });
    }
  },

  async update(id, changes) {
    const encrypted = await encryptNote(changes);
    try {
      const data = await request(`/api/notes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(encrypted),
      });
      upsertEncryptedCache(data.note);
      return plainNote({ ...data.note, ...changes });
    } catch (error) {
      if (!isOfflineError(error)) throw error;
      const now = new Date().toISOString();
      const existing = readCache().find((item) => item.id === id);
      const localEncrypted = {
        ...(existing || { id, createdAt: now, deletedAt: null }),
        ...encrypted,
        updatedAt: now,
      };
      upsertEncryptedCache(localEncrypted);
      enqueue({ type: 'update', id, payload: encrypted });
      return plainNote({ ...localEncrypted, ...changes, pendingSync: true });
    }
  },

  async delete(id) {
    try {
      await request(`/api/notes/${id}`, { method: 'DELETE' });
      removeFromEncryptedCache(id);
    } catch (error) {
      if (!isOfflineError(error)) throw error;
      removeFromEncryptedCache(id);
      if (String(id).startsWith('local-')) {
        const filtered = readQueue().filter((op) => op.tempId !== id && op.id !== id);
        writeQueue(filtered);
      } else {
        enqueue({ type: 'delete', id });
      }
    }
  },

  async restore(id) {
    const data = await request(`/api/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'restore' }),
    });
    upsertEncryptedCache(data.note);
    return decryptNote(data.note);
  },

  async purge(id) {
    await request(`/api/notes/${id}?permanent=true`, { method: 'DELETE' });
    removeFromEncryptedCache(id);
  },
};
