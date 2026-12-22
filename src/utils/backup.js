const VALID_COLORS = new Set(['default', 'yellow', 'green', 'blue', 'pink', 'purple']);

export function serializeNotesJson(notes) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: notes.map((note) => ({
      title: String(note.title || ''),
      content: String(note.content || ''),
      tags: Array.isArray(note.tags) ? note.tags.filter((tag) => typeof tag === 'string') : [],
      favorite: Boolean(note.favorite),
      color: VALID_COLORS.has(note.color) ? note.color : 'default',
      createdAt: note.createdAt || null,
      updatedAt: note.updatedAt || null,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function serializeNotesMarkdown(notes) {
  return notes
    .map((note) => {
      const header = [`# ${note.title || 'Sin título'}`];
      const meta = [];
      if (note.favorite) meta.push('Favorita');
      if (note.color && note.color !== 'default') meta.push(`Color: ${note.color}`);
      if (Array.isArray(note.tags) && note.tags.length > 0) {
        meta.push(`Etiquetas: ${note.tags.map((tag) => `#${tag}`).join(', ')}`);
      }
      if (meta.length > 0) header.push(`_${meta.join(' · ')}_`);
      return `${header.join('\n')}\n\n${note.content || ''}`;
    })
    .join('\n\n---\n\n');
}

export function parseImportJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }

  const list = Array.isArray(parsed) ? parsed : parsed?.notes;
  if (!Array.isArray(list)) {
    throw new Error('El archivo no contiene una lista de notas válida.');
  }

  const notes = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) continue;
    notes.push({
      title,
      content: typeof item.content === 'string' ? item.content : '',
      tags: Array.isArray(item.tags)
        ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim())
        : [],
      favorite: Boolean(item.favorite),
      color: VALID_COLORS.has(item.color) ? item.color : 'default',
    });
  }

  if (notes.length === 0) {
    throw new Error('No se encontraron notas importables en el archivo.');
  }
  return notes;
}

export function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
