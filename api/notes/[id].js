import { ObjectId } from 'mongodb';
import { getDb } from '../_lib/db.js';
import { getAuthenticatedUser } from '../_lib/auth.js';
import { enforceSameOrigin } from '../_lib/security.js';
import { isValidEncryptedNote, isValidNoteColor } from '../_lib/validation.js';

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

    const noteId = req.query.id;
    if (!ObjectId.isValid(noteId)) return res.status(400).json({ error: 'Identificador de nota inválido.' });

    const db = await getDb();
    const filter = { _id: new ObjectId(noteId), userId: new ObjectId(user.id) };

    if (req.method === 'PUT') {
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

      const updatedAt = new Date();
      const result = await db.collection('notes').findOneAndUpdate(
        filter,
        { $set: { title, content, tags, favorite, color, encryptionVersion: 1, updatedAt } },
        { returnDocument: 'after' },
      );
      if (!result) return res.status(404).json({ error: 'Nota no encontrada.' });
      return res.status(200).json({ note: serializeNote(result) });
    }

    if (req.method === 'PATCH') {
      const { action } = req.body || {};
      if (action !== 'restore') return res.status(400).json({ error: 'Acción no válida.' });

      const result = await db.collection('notes').findOneAndUpdate(
        filter,
        { $set: { deletedAt: null, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
      if (!result) return res.status(404).json({ error: 'Nota no encontrada.' });
      return res.status(200).json({ note: serializeNote(result) });
    }

    if (req.method === 'DELETE') {
      const permanent = req.query?.permanent === 'true' || req.query?.permanent === '1';
      if (permanent) {
        const result = await db.collection('notes').deleteOne(filter);
        if (!result.deletedCount) return res.status(404).json({ error: 'Nota no encontrada.' });
        return res.status(204).end();
      }

      const now = new Date();
      const result = await db.collection('notes').findOneAndUpdate(
        filter,
        { $set: { deletedAt: now, updatedAt: now } },
        { returnDocument: 'after' },
      );
      if (!result) return res.status(404).json({ error: 'Nota no encontrada.' });
      return res.status(204).end();
    }

    res.setHeader('Allow', 'PUT, PATCH, DELETE');
    return res.status(405).json({ error: 'Método no permitido.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo procesar la nota.' });
  }
}
