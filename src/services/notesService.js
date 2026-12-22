import { decryptText, encryptText } from './cryptoService.js';

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || 'No se pudo completar la solicitud.');
  return data;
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

async function migrateLegacyNote(note) {
  const encrypted = await encryptNote(note);
  const data = await request(`/api/notes/${note.id}`, {
    method: 'PUT',
    body: JSON.stringify(encrypted),
  });
  return plainNote({ ...data.note, title: note.title, content: note.content || '' });
}

async function fetchNotes(includeTrash = false) {
  const data = await request(`/api/notes${includeTrash ? '?trash=1' : ''}`);
  const results = await Promise.allSettled(data.notes.map((note) => (
    note.encryptionVersion === 1 ? decryptNote(note) : migrateLegacyNote(note)
  )));
  return results.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    const note = data.notes[index];
    if (note.encryptionVersion !== 1) {
      return plainNote({ ...note, title: note.title || '', content: note.content || '' });
    }
    console.error('No se pudo descifrar una nota.', result.reason);
    return { ...note, title: 'Nota no disponible', content: '', tags: [], decryptionFailed: true };
  });
}

export const notesService = {
  getAll() {
    return fetchNotes(false);
  },

  getTrash() {
    return fetchNotes(true);
  },

  async create(note) {
    const encrypted = await encryptNote(note);
    const data = await request('/api/notes', {
      method: 'POST',
      body: JSON.stringify(encrypted),
    });
    return plainNote({ ...data.note, ...note });
  },

  async update(id, changes) {
    const encrypted = await encryptNote(changes);
    const data = await request(`/api/notes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(encrypted),
    });
    return plainNote({ ...data.note, ...changes });
  },

  async delete(id) {
    await request(`/api/notes/${id}`, { method: 'DELETE' });
  },

  async restore(id) {
    const data = await request(`/api/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'restore' }),
    });
    return decryptNote(data.note);
  },

  async purge(id) {
    await request(`/api/notes/${id}?permanent=true`, { method: 'DELETE' });
  },
};
