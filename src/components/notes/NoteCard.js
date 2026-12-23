import { createElement } from '../../utils/dom.js';
import { stripMarkdown } from '../../utils/markdown.js';

const MAX_VISIBLE_TAGS = 2;

function formatFullDate(value) {
  return new Date(value).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatCompactDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000);
  const time = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  if (diffDays === 0) return `Hoy · ${time}`;
  if (diffDays === 1) return `Ayer · ${time}`;
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  }
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function NoteCard(note, { onSelect, selected = false } = {}) {
  const color = note.color || 'default';
  const rawDate = note.updatedAt || note.createdAt;
  const excerpt = stripMarkdown(note.content) || 'Sin contenido';

  const titleRow = createElement(
    'div',
    { className: 'note-card__title-row' },
    createElement('h3', {}, note.title),
    ...(note.favorite
      ? [createElement('span', { className: 'note-card__favorite', 'aria-label': 'Favorita' }, '★')]
      : []),
  );

  const metaChildren = [];
  if (note.tags?.length) {
    const visibleTags = note.tags.slice(0, MAX_VISIBLE_TAGS);
    const extraCount = note.tags.length - visibleTags.length;
    const tagNodes = visibleTags.map((tag) =>
      createElement('span', { className: 'note-tag' }, `#${tag}`),
    );
    if (extraCount > 0) {
      tagNodes.push(
        createElement(
          'span',
          {
            className: 'note-tag note-tag--more',
            title: note.tags
              .slice(MAX_VISIBLE_TAGS)
              .map((t) => `#${t}`)
              .join(', '),
          },
          `+${extraCount}`,
        ),
      );
    }
    metaChildren.push(createElement('div', { className: 'note-card__tags' }, ...tagNodes));
  }

  metaChildren.push(
    createElement(
      'small',
      {
        className: 'note-card__date',
        title: `Última modificación: ${formatFullDate(rawDate)}`,
      },
      formatCompactDate(rawDate),
    ),
  );

  return createElement(
    'button',
    {
      type: 'button',
      className: `note-card note-card--${color}${selected ? ' note-card--selected' : ''}`,
      'aria-pressed': String(Boolean(selected)),
      onClick: () => onSelect?.(note),
    },
    titleRow,
    createElement('p', { className: 'note-card__excerpt' }, excerpt),
    createElement('div', { className: 'note-card__footer' }, ...metaChildren),
  );
}
