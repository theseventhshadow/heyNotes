import { createElement } from '../../utils/dom.js';

function formatLastModified(note) {
  return new Date(note.updatedAt || note.createdAt).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function NoteCard(note, { onSelect, selected = false } = {}) {
  const color = note.color || 'default';
  const titleRow = createElement(
    'div',
    { className: 'note-card__title-row' },
    createElement('h3', {}, note.title),
    ...(note.favorite
      ? [createElement('span', { className: 'note-card__favorite', 'aria-label': 'Favorita' }, '★')]
      : []),
  );
  const children = [titleRow, createElement('p', {}, note.content || 'Sin contenido')];

  if (note.tags?.length) {
    children.push(
      createElement(
        'div',
        { className: 'note-card__tags' },
        ...note.tags
          .slice(0, 4)
          .map((tag) => createElement('span', { className: 'note-tag' }, `#${tag}`)),
      ),
    );
  }

  children.push(createElement('small', {}, `Última modificación: ${formatLastModified(note)}`));

  return createElement(
    'button',
    {
      type: 'button',
      className: `note-card note-card--${color}${selected ? ' note-card--selected' : ''}`,
      'aria-pressed': String(Boolean(selected)),
      onClick: () => onSelect?.(note),
    },
    ...children,
  );
}
