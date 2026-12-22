import { getDb } from '../_lib/db.js';
import { getAuthenticatedUser } from '../_lib/auth.js';
import { enforceSameOrigin } from '../_lib/security.js';
import { isValidEncryptedNote, isValidNoteColor } from '../_lib/validation.js';
import { ObjectId } from 'mongodb';

function serializeNote(note) {
  return {
    id: note._id.toString(),
    title: note.title,
    content: note.content,
    tags: note.tags || '',
    favorite: Boolean(note.favorite),
    color: note.color || 'default',
    deletedAt: note.deletedAt || null,
    encryptionVersion: note.encryptionVersion || 0,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export default async function handler(req, res) {
  try {
    if (!enforceSameOrigin(req, res)) return;

    const user = await getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Necesitas iniciar sesión.' });

    const db = await getDb();
    const userId = new ObjectId(user.id);

    if (req.method === 'GET') {
      const includeTrash = req.query?.trash === '1' || req.query?.trash === 'true';
      const filter = includeTrash
        ? { userId, deletedAt: { $ne: null } }
        : { userId, deletedAt: null };
      const sort = includeTrash ? { deletedAt: -1 } : { updatedAt: -1 };
      const notes = await db.collection('notes').find(filter).sort(sort).toArray();
      return res.status(200).json({ notes: notes.map(serializeNote) });
    }

    if (req.method === 'POST') {
      const {
        title, content = '', tags = '', favorite = false, color = 'default', encryptionVersion,
      } = req.body || {};
      if (encryptionVersion !== 1 || typeof title !== 'string' || typeof content !== 'string') {
        return res.status(400).json({ error: 'La nota debe enviarse cifrada.' });
      }
      if (!title) return res.status(400).json({ error: 'El título es obligatorio.' });
      if (!isValidEncryptedNote({ title, content, tags })) {
        return res.status(400).json({ error: 'La nota supera el tamaño máximo permitido.' });
      }
      if (!isValidNoteColor(color) || typeof favorite !== 'boolean') {
        return res.status(400).json({ error: 'Los metadatos de la nota no son válidos.' });
      }

      const now = new Date();
      const note = {
        userId,
        title,
        content,
        tags,
        favorite,
        color,
        deletedAt: null,
        encryptionVersion: 1,
        createdAt: now,
        updatedAt: now,
      };
      const result = await db.collection('notes').insertOne(note);
      return res.status(201).json({ note: serializeNote({ ...note, _id: result.insertedId }) });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron cargar las notas.' });
  }
}
