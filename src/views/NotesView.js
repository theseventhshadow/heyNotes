import { createElement } from '../utils/dom.js';
import { authService } from '../services/authService.js';
import { notesService } from '../services/notesService.js';
import { NoteCard } from '../components/notes/NoteCard.js';
import { isUnlocked } from '../services/cryptoService.js';
import {
  downloadFile,
  parseImportJson,
  serializeNotesJson,
  serializeNotesMarkdown,
} from '../utils/backup.js';
import { renderMarkdown, stripMarkdown, toggleMarkdownCheckbox } from '../utils/markdown.js';

const AUTOSAVE_DELAY_MS = 1200;
const NOTE_COLORS = [
  { value: 'default', label: 'Sin color' },
  { value: 'yellow', label: 'Amarillo' },
  { value: 'green', label: 'Verde' },
  { value: 'blue', label: 'Azul' },
  { value: 'pink', label: 'Rosa' },
  { value: 'purple', label: 'Morado' },
];

function createUnlockView() {
  const section = createElement('section', { className: 'unlock-view' });
  const form = createElement('form', { className: 'auth-form unlock-panel' });
  const status = createElement('p', {
    className: 'auth-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const password = createElement('input', {
    name: 'password',
    type: 'password',
    autocomplete: 'current-password',
    required: 'true',
  });
  const submitButton = createElement(
    'button',
    { type: 'submit', className: 'auth-submit' },
    'Desbloquear',
  );

  form.append(
    createElement('p', { className: 'eyebrow' }, 'Notas protegidas'),
    createElement('h1', {}, 'Desbloquea tus notas'),
    createElement(
      'p',
      { className: 'form-intro' },
      'Introduce tu contraseña para descifrarlas en este dispositivo.',
    ),
    createElement('label', { className: 'form-field' }, 'Contraseña', password),
    submitButton,
    status,
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.textContent = '';
    submitButton.disabled = true;
    submitButton.textContent = 'Desbloqueando…';
    try {
      await authService.unlockEncryption(password.value);
      section.replaceWith(NotesView());
    } catch (error) {
      status.textContent =
        error?.message || 'No se pudieron desbloquear las notas. Comprueba tu contraseña.';
      submitButton.disabled = false;
      submitButton.textContent = 'Desbloquear';
    }
  });

  section.append(form);
  return section;
}

export function NotesView({ params = {} } = {}) {
  if (!authService.getCurrentUser()) {
    return createElement(
      'section',
      { className: 'not-found-view' },
      createElement('h1', {}, 'Necesitas iniciar sesión'),
      createElement('p', {}, 'Entra a tu cuenta para consultar tus notas.'),
      createElement('a', { href: '/', className: 'button-link' }, 'Ir al inicio'),
    );
  }

  if (!isUnlocked()) return createUnlockView();

  const section = createElement('section', { className: 'notes-workspace' });
  let notes = [];
  let trash = [];
  let trashCountKnown = false;
  let selectedNote = null;
  let currentColor = 'default';
  let view = 'active';
  let loading = true;
  let busy = false;
  let dirty = false;
  let autosaveTimer = null;
  let sortMode = 'recent';
  let previewMode = false;
  let mobileEditing = Boolean(params.id);
  let confirmHandler = null;
  let lastDialogTrigger = null;
  const activeCardCache = new Map();
  const trashCardCache = new Map();

  // Sidebar / list panel
  const noteList = createElement('aside', {
    className: 'notes-list',
    'aria-label': 'Lista de notas',
  });
  const headerTitle = createElement('h1', {}, 'Mis notas');
  const newButton = createElement(
    'button',
    { type: 'button', className: 'new-note-button' },
    '+ Nueva',
  );
  const backToNotesButton = createElement(
    'button',
    { type: 'button', className: 'trash-back-button' },
    '← Volver a notas',
  );
  backToNotesButton.hidden = true;
  const searchInput = createElement('input', {
    className: 'notes-search-input',
    type: 'search',
    placeholder: 'Buscar notas…',
    'aria-label': 'Buscar notas',
  });
  const listCount = createElement('span', { className: 'notes-list__count' }, '');
  const sortSelect = createElement(
    'select',
    { className: 'notes-sort-select', 'aria-label': 'Ordenar notas' },
    createElement('option', { value: 'recent' }, 'Recientes'),
    createElement('option', { value: 'title' }, 'Título A–Z'),
    createElement('option', { value: 'favorite' }, 'Favoritas'),
  );
  const metaSortRow = createElement(
    'div',
    { className: 'notes-list__meta-row' },
    listCount,
    sortSelect,
  );
  const offlineBanner = createElement('p', {
    className: 'notes-offline-banner',
    role: 'status',
    'aria-live': 'polite',
  });
  offlineBanner.hidden = true;
  const listFeedback = createElement('p', {
    className: 'note-feedback notes-list__feedback',
    role: 'status',
    'aria-live': 'polite',
  });
  const cardsContainer = createElement('div', { className: 'notes-cards' });

  const trashToggleButton = createElement(
    'button',
    { type: 'button', className: 'trash-toggle-button' },
    'Papelera',
  );
  const exportJsonButton = createElement(
    'button',
    { type: 'button', className: 'backup-menu__item' },
    'Exportar JSON',
  );
  const exportMdButton = createElement(
    'button',
    { type: 'button', className: 'backup-menu__item' },
    'Exportar Markdown',
  );
  const importInput = createElement('input', {
    type: 'file',
    accept: '.json,application/json',
    className: 'is-hidden',
    'aria-label': 'Seleccionar archivo JSON para importar',
  });
  const importButton = createElement(
    'button',
    { type: 'button', className: 'backup-menu__item' },
    'Importar JSON',
  );
  const backupMenu = createElement(
    'details',
    { className: 'backup-menu' },
    createElement(
      'summary',
      { className: 'backup-menu__trigger', 'aria-label': 'Opciones de respaldo' },
      'Respaldo ⋯',
    ),
    createElement(
      'div',
      { className: 'backup-menu__panel' },
      exportJsonButton,
      exportMdButton,
      importButton,
    ),
  );
  const listFooter = createElement(
    'div',
    { className: 'notes-list__footer' },
    trashToggleButton,
    backupMenu,
    importInput,
  );
  const listHeader = createElement(
    'div',
    { className: 'notes-list__header' },
    headerTitle,
    createElement('div', { className: 'notes-list__actions' }, newButton, backToNotesButton),
  );
  noteList.append(
    listHeader,
    searchInput,
    metaSortRow,
    offlineBanner,
    listFeedback,
    cardsContainer,
    listFooter,
  );

  // Editor column
  const editorColumn = createElement('div', { className: 'note-editor-column' });
  const editor = createElement('section', { className: 'note-paper', 'data-color': 'default' });

  const mobileBackButton = createElement(
    'button',
    { type: 'button', className: 'editor-back-button' },
    '← Notas',
  );
  const statusDot = createElement('span', { className: 'note-status__dot', 'aria-hidden': 'true' });
  const statusText = createElement('span', { className: 'note-status__text' }, 'Lista');
  const statusIndicator = createElement(
    'div',
    {
      className: 'note-status note-status--idle',
      role: 'status',
      'aria-live': 'polite',
    },
    statusDot,
    statusText,
  );
  const favoriteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'note-favorite-button',
      'aria-pressed': 'false',
      'aria-label': 'Marcar como favorita',
      title: 'Marcar como favorita',
    },
    '☆',
  );

  const colorButtons = new Map();
  const colorPicker = createElement(
    'div',
    { className: 'note-color-picker', role: 'group', 'aria-label': 'Color de la nota' },
    ...NOTE_COLORS.map((color) => {
      const btn = createElement('button', {
        type: 'button',
        className: `color-swatch color-swatch--${color.value}`,
        'aria-label': color.label,
        'aria-pressed': color.value === 'default' ? 'true' : 'false',
        title: color.label,
      });
      btn.addEventListener('click', () => {
        if (currentColor === color.value) return;
        setNoteColor(color.value);
        markDirty();
      });
      colorButtons.set(color.value, btn);
      return btn;
    }),
  );

  const saveButton = createElement(
    'button',
    { type: 'button', className: 'save-note-button', title: 'Guardar nota (Ctrl+S)' },
    'Guardar',
  );
  const deleteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'delete-note-button',
      disabled: 'true',
      title: 'Mover a papelera',
      'aria-label': 'Mover a papelera',
    },
    'Papelera',
  );

  const editorTopbar = createElement(
    'div',
    { className: 'note-editor-topbar' },
    createElement(
      'div',
      { className: 'note-editor-topbar__left' },
      mobileBackButton,
      statusIndicator,
    ),
    createElement(
      'div',
      { className: 'note-editor-topbar__right' },
      favoriteButton,
      colorPicker,
      saveButton,
      deleteButton,
    ),
  );

  const titleInput = createElement('input', {
    className: 'note-title-input',
    type: 'text',
    placeholder: 'Título de la nota',
    'aria-label': 'Título de la nota',
  });
  const tagsInput = createElement('input', {
    className: 'note-tags-input',
    type: 'text',
    placeholder: 'Etiquetas separadas por coma (ej. trabajo, ideas)',
    'aria-label': 'Etiquetas',
  });
  const tagsRow = createElement(
    'div',
    { className: 'note-tags-row' },
    createElement('span', { className: 'note-tags-row__prefix', 'aria-hidden': 'true' }, '#'),
    tagsInput,
  );
  const contentInput = createElement('textarea', {
    className: 'note-content-input',
    placeholder: 'Empieza a escribir tus ideas… (admite Markdown básico)',
    'aria-label': 'Contenido de la nota',
  });
  const previewContainer = createElement('div', {
    className: 'note-preview is-hidden',
    'aria-label': 'Vista previa de la nota',
  });

  const boldButton = createElement(
    'button',
    { type: 'button', className: 'format-button', title: 'Negrita (**texto**)' },
    'B',
  );
  const italicButton = createElement(
    'button',
    {
      type: 'button',
      className: 'format-button format-button--italic',
      title: 'Cursiva (*texto*)',
    },
    'I',
  );
  const headingButton = createElement(
    'button',
    { type: 'button', className: 'format-button', title: 'Encabezado' },
    'H',
  );
  const listButton = createElement(
    'button',
    { type: 'button', className: 'format-button', title: 'Lista' },
    '• Lista',
  );
  const taskButton = createElement(
    'button',
    { type: 'button', className: 'format-button', title: 'Casilla de tarea' },
    '☑ Tarea',
  );
  const quoteButton = createElement(
    'button',
    { type: 'button', className: 'format-button', title: 'Cita' },
    '“ Cita',
  );
  const codeButton = createElement(
    'button',
    { type: 'button', className: 'format-button format-button--mono', title: 'Código en línea' },
    '<>',
  );
  const previewToggleButton = createElement(
    'button',
    { type: 'button', className: 'format-button format-button--toggle', 'aria-pressed': 'false' },
    'Vista previa',
  );
  const formatToolbar = createElement(
    'div',
    { className: 'note-format-toolbar', role: 'toolbar', 'aria-label': 'Formato de texto' },
    boldButton,
    italicButton,
    headingButton,
    listButton,
    taskButton,
    quoteButton,
    codeButton,
    previewToggleButton,
  );

  // Confirmation dialog
  const confirmDialog = createElement('dialog', {
    className: 'confirm-dialog',
    'aria-labelledby': 'confirm-dialog-title',
    'aria-describedby': 'confirm-dialog-message',
  });
  const confirmTitle = createElement('h2', { id: 'confirm-dialog-title' });
  const confirmMessage = createElement('p', { id: 'confirm-dialog-message' });
  const cancelDeleteButton = createElement(
    'button',
    { type: 'button', className: 'cancel-delete-button' },
    'Cancelar',
  );
  const confirmDeleteButton = createElement(
    'button',
    { type: 'button', className: 'confirm-delete-button' },
    'Sí, continuar',
  );

  function setNoteColor(color) {
    currentColor = NOTE_COLORS.some((c) => c.value === color) ? color : 'default';
    editor.dataset.color = currentColor;
    colorButtons.forEach((btn, value) => {
      btn.setAttribute('aria-pressed', String(value === currentColor));
    });
  }

  function setFeedback(message, state = 'idle') {
    statusText.textContent = message || 'Sin cambios';
    statusIndicator.className = `note-status note-status--${message ? state : 'idle'}`;
    listFeedback.textContent = view === 'trash' ? message : '';
  }

  function syncUrl(noteId) {
    const nextPath = noteId ? `/notes/${encodeURIComponent(noteId)}` : '/notes';
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(null, '', nextPath);
    }
  }

  function updateMobileState() {
    section.classList.toggle('notes-workspace--editing', mobileEditing && view === 'active');
  }

  function formatDate(value) {
    return new Date(value).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  }

  function updateTrashButtonLabel() {
    const countSuffix = trashCountKnown && trash.length > 0 ? ` (${trash.length})` : '';
    trashToggleButton.textContent = `Papelera${countSuffix}`;
  }

  function setSaving(isSaving, label) {
    busy = isSaving;
    saveButton.disabled = isSaving;
    newButton.disabled = isSaving;
    trashToggleButton.disabled = isSaving;
    backToNotesButton.disabled = isSaving;
    deleteButton.disabled = isSaving || !selectedNote;
    saveButton.textContent = isSaving
      ? label || 'Guardando…'
      : selectedNote
        ? 'Actualizar'
        : 'Guardar';
  }

  function readEditor() {
    return {
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      tags: tagsInput.value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      color: currentColor,
      favorite: favoriteButton.getAttribute('aria-pressed') === 'true',
    };
  }

  function sameValues(note, values) {
    return (
      note.title === values.title &&
      (note.content || '') === values.content &&
      note.color === values.color &&
      Boolean(note.favorite) === values.favorite &&
      JSON.stringify(note.tags || []) === JSON.stringify(values.tags)
    );
  }

  function fillEditor(note) {
    titleInput.value = note ? note.title : '';
    contentInput.value = note ? note.content : '';
    tagsInput.value = note ? (note.tags || []).join(', ') : '';
    setNoteColor(note ? note.color || 'default' : 'default');
    const isFav = Boolean(note?.favorite);
    favoriteButton.setAttribute('aria-pressed', String(isFav));
    favoriteButton.setAttribute(
      'aria-label',
      isFav ? 'Quitar de favoritas' : 'Marcar como favorita',
    );
    favoriteButton.title = isFav ? 'Quitar de favoritas' : 'Marcar como favorita';
    favoriteButton.textContent = isFav ? '★' : '☆';
    saveButton.textContent = note ? 'Actualizar' : 'Guardar';
    deleteButton.disabled = !note || busy;
    dirty = false;
    if (previewMode) renderPreview();
  }

  function updateOfflineBanner({ offline = false, pending = 0 } = {}) {
    if (!offline && pending === 0) {
      offlineBanner.hidden = true;
      offlineBanner.textContent = '';
      return;
    }
    offlineBanner.hidden = false;
    offlineBanner.textContent = offline
      ? `Sin conexión${pending ? ` (${pending} cambio${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'})` : ''}. Los cambios se sincronizarán al volver.`
      : `${pending} cambio${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'} de sincronizar.`;
  }

  function renderPreview() {
    previewContainer.replaceChildren(
      renderMarkdown(contentInput.value, {
        onToggleCheckbox: (lineIndex, checked) => {
          contentInput.value = toggleMarkdownCheckbox(contentInput.value, lineIndex, checked);
          markDirty();
          renderPreview();
        },
      }),
    );
  }

  function setPreviewMode(next) {
    previewMode = next;
    previewToggleButton.setAttribute('aria-pressed', String(previewMode));
    previewToggleButton.textContent = previewMode ? 'Editar' : 'Vista previa';
    contentInput.classList.toggle('is-hidden', previewMode);
    previewContainer.classList.toggle('is-hidden', !previewMode);
    if (previewMode) renderPreview();
  }

  function wrapSelection(prefix, suffix = prefix) {
    if (previewMode) setPreviewMode(false);
    const start = contentInput.selectionStart ?? contentInput.value.length;
    const end = contentInput.selectionEnd ?? start;
    const selected = contentInput.value.slice(start, end) || 'texto';
    contentInput.setRangeText(`${prefix}${selected}${suffix}`, start, end, 'select');
    contentInput.focus();
    markDirty();
  }

  function insertLinePrefix(prefix) {
    if (previewMode) setPreviewMode(false);
    const pos = contentInput.selectionStart ?? contentInput.value.length;
    const before = contentInput.value.slice(0, pos);
    const needsNewline = before.length > 0 && !before.endsWith('\n');
    const insertion = `${needsNewline ? '\n' : ''}${prefix}`;
    contentInput.setRangeText(insertion, pos, pos, 'end');
    contentInput.focus();
    markDirty();
  }

  function markDirty() {
    if (view !== 'active') return;
    dirty = true;
    setFeedback('Sin guardar', 'dirty');
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      if (dirty && !busy && view === 'active') saveNote({ auto: true });
    }, AUTOSAVE_DELAY_MS);
  }

  async function saveNote({ auto = false } = {}) {
    if (busy || view !== 'active') return false;
    clearTimeout(autosaveTimer);
    autosaveTimer = null;

    const values = readEditor();
    if (!values.title) {
      if (!auto) {
        setFeedback('Escribe un título para guardar', 'error');
        titleInput.focus();
      }
      return false;
    }
    if (selectedNote && sameValues(selectedNote, values)) {
      dirty = false;
      if (!auto) setFeedback('Sin cambios', 'saved');
      return true;
    }

    setSaving(true, 'Guardando…');
    setFeedback('Guardando…', 'saving');
    const wasNew = !selectedNote;
    try {
      if (selectedNote) {
        const updated = await notesService.update(selectedNote.id, values);
        selectedNote = { ...selectedNote, ...values, updatedAt: updated.updatedAt };
        const noteIndex = notes.findIndex((note) => note.id === selectedNote.id);
        if (noteIndex !== -1) notes[noteIndex] = selectedNote;
      } else {
        const created = await notesService.create(values);
        notes.unshift(created);
        selectedNote = created;
        syncUrl(created.id);
      }
      dirty = false;
      const stamp = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      setFeedback(
        auto ? `Guardado · ${stamp}` : wasNew ? `Nota creada · ${stamp}` : `Actualizada · ${stamp}`,
        'saved',
      );
      return true;
    } catch (error) {
      setFeedback(error?.message || 'No se pudo guardar la nota.', 'error');
      return false;
    } finally {
      setSaving(false);
      renderList();
    }
  }

  async function flushBeforeSwitch() {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (!dirty) return true;
    if (!readEditor().title) return true;
    return saveNote({ auto: true });
  }

  async function selectNote(note) {
    if (busy || view !== 'active') return;
    if (!(await flushBeforeSwitch())) return;
    selectedNote = notes.find((item) => item.id === note.id) || note;
    mobileEditing = true;
    fillEditor(selectedNote);
    syncUrl(selectedNote.id);
    setFeedback('');
    updateMobileState();
    renderList();
  }

  async function startNewNote({ keepFeedback = false, openMobile = true } = {}) {
    if (busy) return;
    if (!(await flushBeforeSwitch())) return;
    selectedNote = null;
    if (openMobile) mobileEditing = true;
    fillEditor(null);
    syncUrl(null);
    if (!keepFeedback) setFeedback('Nueva nota');
    updateMobileState();
    renderList();
    titleInput.focus();
  }

  function visibleActiveNotes() {
    const query = searchInput.value.trim().toLowerCase();
    const list = notes.filter((note) => {
      if (!query) return true;
      return (
        note.title.toLowerCase().includes(query) ||
        (note.content || '').toLowerCase().includes(query) ||
        (note.tags || []).some((tag) => tag.toLowerCase().includes(query))
      );
    });

    if (sortMode === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));
    } else if (sortMode === 'favorite') {
      list.sort(
        (a, b) =>
          Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
          new Date(b.updatedAt) - new Date(a.updatedAt),
      );
    } else {
      list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }
    return list;
  }

  function visibleTrashNotes() {
    const query = searchInput.value.trim().toLowerCase();
    return trash.filter((note) => {
      if (!query) return true;
      return (
        note.title.toLowerCase().includes(query) ||
        (note.content || '').toLowerCase().includes(query) ||
        (note.tags || []).some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }

  function renderTrashCard(note) {
    const card = createElement(
      'article',
      { className: `note-card note-card--${note.color || 'default'} note-card--trash` },
      createElement(
        'div',
        { className: 'note-card__title-row' },
        createElement('h3', {}, note.title),
        ...(note.favorite
          ? [
              createElement(
                'span',
                { className: 'note-card__favorite', 'aria-label': 'Favorita' },
                '★',
              ),
            ]
          : []),
      ),
      createElement(
        'p',
        { className: 'note-card__excerpt' },
        stripMarkdown(note.content) || 'Sin contenido',
      ),
      createElement(
        'small',
        { className: 'note-card__date' },
        `Eliminada: ${formatDate(note.deletedAt)}`,
      ),
    );
    if (note.tags?.length) {
      card.append(
        createElement(
          'div',
          { className: 'note-card__tags' },
          ...note.tags
            .slice(0, 3)
            .map((tag) => createElement('span', { className: 'note-tag' }, `#${tag}`)),
        ),
      );
    }

    const restoreButton = createElement(
      'button',
      { type: 'button', className: 'trash-restore-button' },
      'Restaurar',
    );
    const purgeButton = createElement(
      'button',
      { type: 'button', className: 'trash-purge-button' },
      'Eliminar',
    );
    restoreButton.addEventListener('click', async () => {
      restoreButton.disabled = true;
      restoreButton.textContent = 'Restaurando…';
      try {
        const restored = await notesService.restore(note.id);
        trash = trash.filter((item) => item.id !== note.id);
        notes.unshift(restored);
        updateTrashButtonLabel();
        setFeedback('Nota restaurada.', 'saved');
      } catch (error) {
        setFeedback(error?.message || 'No se pudo restaurar la nota.', 'error');
      }
      renderList();
    });
    purgeButton.addEventListener('click', () => {
      confirmTitle.textContent = '¿Eliminar definitivamente?';
      confirmMessage.textContent = 'Esta acción no se puede deshacer.';
      confirmDeleteButton.textContent = 'Sí, eliminar';
      confirmHandler = async () => {
        confirmDeleteButton.disabled = true;
        try {
          await notesService.purge(note.id);
          trash = trash.filter((item) => item.id !== note.id);
          updateTrashButtonLabel();
          setFeedback('Nota eliminada definitivamente.', 'saved');
        } catch (error) {
          setFeedback(error?.message || 'No se pudo eliminar la nota.', 'error');
        } finally {
          confirmDeleteButton.disabled = false;
          confirmDialog.close();
          renderList();
        }
      };
      openConfirmDialog(purgeButton);
    });

    card.append(
      createElement('div', { className: 'trash-card-actions' }, restoreButton, purgeButton),
    );
    return card;
  }

  function noteCardSignature(note, extra = '') {
    const tags = Array.isArray(note.tags) ? note.tags.join('\x1f') : String(note.tags || '');
    return [
      note.title,
      note.content || '',
      tags,
      Boolean(note.favorite),
      note.color || 'default',
      note.updatedAt || note.createdAt || '',
      note.deletedAt || '',
      extra,
    ].join('\0');
  }

  function reconcileCards(cache, items, getSignature, createNode) {
    const keepIds = new Set();
    const desiredNodes = items.map((item) => {
      keepIds.add(item.id);
      const signature = getSignature(item);
      const cached = cache.get(item.id);
      if (cached && cached.signature === signature) return cached.node;

      const node = createNode(item);
      cache.set(item.id, { signature, node });
      return node;
    });

    for (const id of cache.keys()) {
      if (!keepIds.has(id)) cache.delete(id);
    }

    let cursor = cardsContainer.firstChild;
    for (const node of desiredNodes) {
      if (cursor === node) {
        cursor = cursor.nextSibling;
      } else {
        cardsContainer.insertBefore(node, cursor);
      }
    }
    while (cursor) {
      const next = cursor.nextSibling;
      cursor.remove();
      cursor = next;
    }
  }

  function showListMessage(message) {
    const existing = cardsContainer.firstChild;
    if (
      cardsContainer.childNodes.length === 1 &&
      existing?.className === 'empty-notes' &&
      existing.textContent === message
    ) {
      return;
    }
    cardsContainer.replaceChildren(createElement('p', { className: 'empty-notes' }, message));
  }

  function renderList() {
    const isTrash = view === 'trash';
    section.classList.toggle('notes-workspace--trash', isTrash);
    headerTitle.textContent = isTrash ? 'Papelera' : 'Mis notas';
    newButton.hidden = isTrash;
    backToNotesButton.hidden = !isTrash;
    sortSelect.hidden = isTrash;
    listFooter.hidden = isTrash;
    listFeedback.hidden = !isTrash;
    editorColumn.classList.toggle('is-hidden', isTrash);
    updateTrashButtonLabel();
    updateMobileState();

    if (loading) {
      listCount.textContent = '';
      showListMessage(isTrash ? 'Cargando papelera…' : 'Cargando notas…');
      return;
    }

    if (isTrash) {
      activeCardCache.clear();
      const visibleTrash = visibleTrashNotes();
      listCount.textContent = `${visibleTrash.length} eliminada${visibleTrash.length === 1 ? '' : 's'}`;
      if (visibleTrash.length === 0) {
        trashCardCache.clear();
        showListMessage(
          searchInput.value.trim()
            ? 'No hay notas eliminadas que coincidan con la búsqueda.'
            : 'La papelera está vacía.',
        );
        return;
      }
      reconcileCards(trashCardCache, visibleTrash, noteCardSignature, renderTrashCard);
      return;
    }

    trashCardCache.clear();
    const visible = visibleActiveNotes();
    listCount.textContent = `${visible.length} nota${visible.length === 1 ? '' : 's'}`;
    if (visible.length === 0) {
      activeCardCache.clear();
      showListMessage(
        searchInput.value.trim()
          ? 'No hay notas que coincidan con la búsqueda.'
          : 'Tus notas aparecerán aquí.',
      );
      return;
    }
    reconcileCards(
      activeCardCache,
      visible,
      (note) => noteCardSignature(note, selectedNote?.id === note.id ? 'selected' : ''),
      (note) => NoteCard(note, { onSelect: selectNote, selected: selectedNote?.id === note.id }),
    );
  }

  function openConfirmDialog(trigger) {
    lastDialogTrigger = trigger || document.activeElement;
    confirmDialog.showModal();
    cancelDeleteButton.focus();
  }

  confirmDialog.addEventListener('close', () => {
    const trigger = lastDialogTrigger;
    lastDialogTrigger = null;
    if (trigger && document.body.contains(trigger)) {
      trigger.focus();
    }
  });

  async function enterTrashView() {
    if (busy || view === 'trash') return;
    if (!(await flushBeforeSwitch())) return;
    backupMenu.open = false;
    view = 'trash';
    selectedNote = null;
    mobileEditing = false;
    fillEditor(null);
    loading = true;
    setFeedback('');
    renderList();
    try {
      trash = await notesService.getTrash();
      trashCountKnown = true;
    } catch (error) {
      trash = [];
      setFeedback(error?.message || 'No se pudo cargar la papelera.', 'error');
    } finally {
      loading = false;
      renderList();
    }
  }

  function exitTrashView() {
    if (busy || view === 'active') return;
    view = 'active';
    setFeedback('');
    renderList();
  }

  // List events
  newButton.addEventListener('click', () => startNewNote());
  mobileBackButton.addEventListener('click', async () => {
    if (!(await flushBeforeSwitch())) return;
    mobileEditing = false;
    updateMobileState();
  });
  searchInput.addEventListener('input', () => renderList());
  cardsContainer.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const cards = Array.from(cardsContainer.querySelectorAll('button.note-card'));
    if (cards.length === 0) return;

    const currentIndex = cards.indexOf(document.activeElement);
    if (currentIndex === -1) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % cards.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + cards.length) % cards.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = cards.length - 1;
    cards[nextIndex].focus();
  });
  sortSelect.addEventListener('change', () => {
    sortMode = sortSelect.value;
    renderList();
  });
  trashToggleButton.addEventListener('click', enterTrashView);
  backToNotesButton.addEventListener('click', exitTrashView);

  // Format toolbar events
  boldButton.addEventListener('click', () => wrapSelection('**'));
  italicButton.addEventListener('click', () => wrapSelection('*'));
  headingButton.addEventListener('click', () => insertLinePrefix('## '));
  listButton.addEventListener('click', () => insertLinePrefix('- '));
  taskButton.addEventListener('click', () => insertLinePrefix('- [ ] '));
  quoteButton.addEventListener('click', () => insertLinePrefix('> '));
  codeButton.addEventListener('click', () => wrapSelection('`'));
  previewToggleButton.addEventListener('click', () => setPreviewMode(!previewMode));

  // Backup menu events
  exportJsonButton.addEventListener('click', () => {
    backupMenu.open = false;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `heynotes-backup-${stamp}.json`,
      serializeNotesJson(notes),
      'application/json;charset=utf-8',
    );
    setFeedback('Copia JSON exportada.', 'saved');
  });
  exportMdButton.addEventListener('click', () => {
    backupMenu.open = false;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `heynotes-backup-${stamp}.md`,
      serializeNotesMarkdown(notes),
      'text/markdown;charset=utf-8',
    );
    setFeedback('Notas exportadas en Markdown.', 'saved');
  });
  importButton.addEventListener('click', () => {
    if (busy) return;
    backupMenu.open = false;
    importInput.click();
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportJson(text);
      setSaving(true, 'Importando…');
      setFeedback('Importando…', 'saving');
      let count = 0;
      for (const item of imported) {
        const created = await notesService.create(item);
        notes.unshift(created);
        count += 1;
      }
      setFeedback(`Se importaron ${count} nota${count === 1 ? '' : 's'}.`, 'saved');
      renderList();
    } catch (error) {
      setFeedback(error?.message || 'No se pudo importar el archivo.', 'error');
    } finally {
      setSaving(false);
    }
  });

  // Editor events
  [titleInput, contentInput, tagsInput].forEach((input) =>
    input.addEventListener('input', markDirty),
  );
  editorColumn.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveNote();
    }
  });
  favoriteButton.addEventListener('click', () => {
    const next = favoriteButton.getAttribute('aria-pressed') !== 'true';
    favoriteButton.setAttribute('aria-pressed', String(next));
    favoriteButton.setAttribute(
      'aria-label',
      next ? 'Quitar de favoritas' : 'Marcar como favorita',
    );
    favoriteButton.title = next ? 'Quitar de favoritas' : 'Marcar como favorita';
    favoriteButton.textContent = next ? '★' : '☆';
    markDirty();
  });
  saveButton.addEventListener('click', () => saveNote());
  deleteButton.addEventListener('click', () => {
    if (!selectedNote || busy) return;
    confirmTitle.textContent = '¿Mover a la papelera?';
    confirmMessage.textContent = 'Podrás restaurarla más tarde desde la papelera.';
    confirmDeleteButton.textContent = 'Sí, mover a papelera';
    confirmHandler = async () => {
      if (!selectedNote || busy) return;
      confirmDeleteButton.disabled = true;
      try {
        await notesService.delete(selectedNote.id);
        const noteIndex = notes.findIndex((note) => note.id === selectedNote.id);
        if (noteIndex !== -1) notes.splice(noteIndex, 1);
        trashCountKnown = true;
        trash.unshift({ ...selectedNote, deletedAt: new Date().toISOString() });
        selectedNote = null;
        mobileEditing = false;
        fillEditor(null);
        syncUrl(null);
        setFeedback('Movida a la papelera.', 'saved');
      } catch (error) {
        setFeedback(error?.message || 'No se pudo mover la nota a la papelera.', 'error');
      } finally {
        confirmDeleteButton.disabled = false;
        confirmDialog.close();
        renderList();
      }
    };
    openConfirmDialog(deleteButton);
  });
  cancelDeleteButton.addEventListener('click', () => confirmDialog.close());
  confirmDeleteButton.addEventListener('click', async () => {
    if (confirmHandler) await confirmHandler();
  });

  // Close backup menu when clicking outside
  document.addEventListener('click', function handleOutsideClick(event) {
    if (!document.body.contains(section)) {
      document.removeEventListener('click', handleOutsideClick);
      return;
    }
    if (backupMenu.open && !backupMenu.contains(event.target)) {
      backupMenu.open = false;
    }
  });

  function handleBeforeUnload(event) {
    if (!document.body.contains(section)) {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      return;
    }
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  }
  window.addEventListener('beforeunload', handleBeforeUnload);

  async function handleOnline() {
    if (!document.body.contains(section)) {
      window.removeEventListener('online', handleOnline);
      return;
    }
    const { synced, remaining } = await notesService.syncPending();
    if (synced > 0) {
      try {
        const status = await notesService.getAllWithStatus();
        notes = status.notes;
        updateOfflineBanner(status);
        setFeedback(
          `Sincronizado${synced === 1 ? '' : 's'} ${synced} cambio${synced === 1 ? '' : 's'}.`,
          'saved',
        );
        renderList();
      } catch {
        updateOfflineBanner({ offline: false, pending: remaining });
      }
    } else {
      updateOfflineBanner({ offline: false, pending: remaining });
    }
  }
  window.addEventListener('online', handleOnline);

  // Initial load
  (async () => {
    try {
      if (navigator.onLine) {
        await notesService.syncPending();
      }
      const status = await notesService.getAllWithStatus();
      notes = status.notes;
      updateOfflineBanner(status);
      if (params.id) {
        const match = notes.find((note) => note.id === params.id);
        if (match) {
          selectedNote = match;
          mobileEditing = true;
          fillEditor(match);
        }
      }
      if (navigator.onLine) {
        notesService
          .getTrash()
          .then((items) => {
            trash = items;
            trashCountKnown = true;
            if (document.body.contains(section)) updateTrashButtonLabel();
          })
          .catch(() => {});
      }
    } catch (error) {
      notes = [];
      setFeedback(error?.message || 'No se pudieron cargar las notas.', 'error');
    } finally {
      loading = false;
      renderList();
    }
  })();

  editor.append(titleInput, tagsRow, formatToolbar, contentInput, previewContainer);
  confirmDialog.append(
    createElement('p', { className: 'eyebrow' }, 'Confirmar'),
    confirmTitle,
    confirmMessage,
    createElement('div', { className: 'dialog-actions' }, cancelDeleteButton, confirmDeleteButton),
  );
  editorColumn.append(editorTopbar, editor);
  section.append(noteList, editorColumn, confirmDialog);
  renderList();
  return section;
}
