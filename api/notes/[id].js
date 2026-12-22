import { ObjectId } from 'mongodb';
import { getDb } from '../_lib/db.js';
import { getAuthenticatedUser } from '../_lib/auth.js';
import { sendError, sendMethodNotAllowed, sendServerError } from '../_lib/http.js';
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
    if (!user) return sendError(res, 401, 'Necesitas iniciar sesión.');

    const noteId = req.query.id;
    if (!ObjectId.isValid(noteId)) return sendError(res, 400, 'Identificador de nota inválido.');

    const db = await getDb();
    const filter = { _id: new ObjectId(noteId), userId: new ObjectId(user.id) };

    if (req.method === 'PUT') {
      const {
        title,
        content = '',
        tags = '',
        favorite = false,
        color = 'default',
        encryptionVersion,
      } = req.body || {};
      if (encryptionVersion !== 1 || typeof title !== 'string' || typeof content !== 'string') {
        return sendError(res, 400, 'La nota debe enviarse cifrada.');
      }
      if (!title) return sendError(res, 400, 'El título es obligatorio.');
      if (!isValidEncryptedNote({ title, content, tags })) {
        return sendError(res, 400, 'La nota supera el tamaño máximo permitido.');
      }
      if (!isValidNoteColor(color) || typeof favorite !== 'boolean') {
        return sendError(res, 400, 'Los metadatos de la nota no son válidos.');
      }

      const updatedAt = new Date();
      const result = await db
        .collection('notes')
        .findOneAndUpdate(
          filter,
          { $set: { title, content, tags, favorite, color, encryptionVersion: 1, updatedAt } },
          { returnDocument: 'after' },
        );
      if (!result) return sendError(res, 404, 'Nota no encontrada.');
      return res.status(200).json({ note: serializeNote(result) });
    }

    if (req.method === 'PATCH') {
      const { action } = req.body || {};
      if (action !== 'restore') return sendError(res, 400, 'Acción no válida.');

      const result = await db
        .collection('notes')
        .findOneAndUpdate(
          filter,
          { $set: { deletedAt: null, updatedAt: new Date() } },
          { returnDocument: 'after' },
        );
      if (!result) return sendError(res, 404, 'Nota no encontrada.');
      return res.status(200).json({ note: serializeNote(result) });
    }

    if (req.method === 'DELETE') {
      const permanent = req.query?.permanent === 'true' || req.query?.permanent === '1';
      if (permanent) {
        const result = await db.collection('notes').deleteOne(filter);
        if (!result.deletedCount) return sendError(res, 404, 'Nota no encontrada.');
        return res.status(204).end();
      }

      const now = new Date();
      const result = await db
        .collection('notes')
        .findOneAndUpdate(
          filter,
          { $set: { deletedAt: now, updatedAt: now } },
          { returnDocument: 'after' },
        );
      if (!result) return sendError(res, 404, 'Nota no encontrada.');
      return res.status(204).end();
    }

    return sendMethodNotAllowed(res, 'PUT, PATCH, DELETE');
  } catch (error) {
    return sendServerError(res, error, 'No se pudo procesar la nota.');
  }
}
