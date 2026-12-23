import { createElement } from './dom.js';

function isSafeUrl(url) {
  try {
    const parsed = new URL(url, 'https://heynotes.invalid');
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

const INLINE_PATTERN =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^)\s]+\))/g;

function appendInline(parent, text) {
  let lastIndex = 0;
  INLINE_PATTERN.lastIndex = 0;

  for (let match = INLINE_PATTERN.exec(text); match; match = INLINE_PATTERN.exec(text)) {
    if (match.index > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const token = match[0];

    if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      const el = createElement('strong');
      appendInline(el, token.slice(2, -2));
      parent.append(el);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      const el = createElement('del');
      appendInline(el, token.slice(2, -2));
      parent.append(el);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parent.append(createElement('code', {}, token.slice(1, -1)));
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      const el = createElement('em');
      appendInline(el, token.slice(1, -1));
      parent.append(el);
    } else if (token.startsWith('[')) {
      const sep = token.indexOf('](');
      const label = token.slice(1, sep);
      const href = token.slice(sep + 2, -1);
      if (isSafeUrl(href)) {
        const link = createElement('a', {
          href,
          target: '_blank',
          rel: 'noopener noreferrer',
        });
        appendInline(link, label);
        parent.append(link);
      } else {
        parent.append(document.createTextNode(token));
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
}

export function toggleMarkdownCheckbox(text, lineIndex, checked) {
  const lines = String(text || '').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return String(text || '');
  lines[lineIndex] = lines[lineIndex].replace(
    /^(\s*[-*]\s+)\[[ xX]\]/,
    `$1[${checked ? 'x' : ' '}]`,
  );
  return lines.join('\n');
}

export function stripMarkdown(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*[-*]\s+\[[xX]\]\s*/gm, '☑ ')
    .replace(/^\s*[-*]\s+\[ \]\s*/gm, '☐ ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1')
    .replace(/(\*\*|__|~~|`)([^`\n]+?)\1/g, '$2')
    .replace(/(\*\*|__|~~|\*|_|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function renderMarkdown(text, { onToggleCheckbox } = {}) {
  const container = createElement('div', { className: 'note-preview-content' });
  const lines = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n');

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trimStart().startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      container.append(createElement('pre', {}, createElement('code', {}, codeLines.join('\n'))));
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const tag = `h${heading[1].length}`;
      const el = createElement(tag);
      appendInline(el, heading[2]);
      container.append(el);
      i += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = createElement('blockquote');
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        const p = createElement('p');
        appendInline(p, lines[i].replace(/^>\s?/, ''));
        quote.append(p);
        i += 1;
      }
      container.append(quote);
      continue;
    }

    if (/^\s*[-*]\s+\[[ xX]\]\s*/.test(line)) {
      const list = createElement('ul', { className: 'md-task-list' });
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s*/.test(lines[i])) {
        const lineIndex = i;
        const match = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
        const checked = match[1].toLowerCase() === 'x';
        const checkbox = createElement('input', {
          type: 'checkbox',
          className: 'md-task-checkbox',
          ...(checked ? { checked: 'true' } : {}),
        });
        checkbox.addEventListener('change', () => {
          onToggleCheckbox?.(lineIndex, checkbox.checked);
        });
        const label = createElement('label', { className: 'md-task-item' }, checkbox);
        const span = createElement('span', { className: checked ? 'md-task-done' : '' });
        appendInline(span, match[2]);
        label.append(span);
        list.append(createElement('li', {}, label));
        i += 1;
      }
      container.append(list);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const list = createElement('ul');
      while (
        i < lines.length &&
        /^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*[-*]\s+\[[ xX]\]/.test(lines[i])
      ) {
        const li = createElement('li');
        appendInline(li, lines[i].replace(/^\s*[-*]\s+/, ''));
        list.append(li);
        i += 1;
      }
      container.append(list);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const list = createElement('ol');
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const li = createElement('li');
        appendInline(li, lines[i].replace(/^\s*\d+\.\s+/, ''));
        list.append(li);
        i += 1;
      }
      container.append(list);
      continue;
    }

    const paragraph = createElement('p');
    let first = true;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s+|>\s?|```|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i])
    ) {
      if (!first) paragraph.append(createElement('br'));
      appendInline(paragraph, lines[i]);
      first = false;
      i += 1;
    }
    container.append(paragraph);
  }

  return container;
}
