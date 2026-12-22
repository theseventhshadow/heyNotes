import { createElement } from '../utils/dom.js';
import { authService } from '../services/authService.js';
import { notesService } from '../services/notesService.js';
import { NoteCard } from '../components/notes/NoteCard.js';
import { isUnlocked } from '../services/cryptoService.js';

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
  let selectedNote = null;
  let view = 'active';
  let loading = true;
  let busy = false;
  let dirty = false;
  let autosaveTimer = null;
  let sortMode = 'recent';
  let confirmHandler = null;
  let lastDialogTrigger = null;
  const activeCardCache = new Map();
  const trashCardCache = new Map();

  // List panel
  const noteList = createElement('div', { className: 'notes-list' });
  const headerEyebrow = createElement('p', { className: 'eyebrow' }, 'Archivo');
  const headerTitle = createElement('h1', {}, 'Mis notas');
  const newButton = createElement(
    'button',
    { type: 'button', className: 'new-note-button' },
    '+ Nueva nota',
  );
  const trashToggleButton = createElement(
    'button',
    { type: 'button', className: 'trash-toggle-button' },
    'Papelera',
  );
  const searchInput = createElement('input', {
    className: 'notes-search-input',
    type: 'search',
    placeholder: 'Buscar notas…',
    'aria-label': 'Buscar notas',
  });
  const sortSelect = createElement(
    'select',
    { className: 'notes-sort-select', 'aria-label': 'Ordenar notas' },
    createElement('option', { value: 'recent' }, 'Más recientes'),
    createElement('option', { value: 'title' }, 'Título (A-Z)'),
    createElement('option', { value: 'favorite' }, 'Favoritas primero'),
  );
  const listFeedback = createElement('p', {
    className: 'note-feedback notes-list__feedback',
    role: 'status',
    'aria-live': 'polite',
  });
  const controlsRow = createElement(
    'div',
    { className: 'notes-list__controls' },
    searchInput,
    sortSelect,
  );
  const cardsContainer = createElement('div', { className: 'notes-cards' });
  const listHeader = createElement(
    'div',
    { className: 'notes-list__header' },
    createElement('div', {}, headerEyebrow, headerTitle),
    createElement('div', { className: 'notes-list__actions' }, newButton, trashToggleButton),
  );
  noteList.append(listHeader, controlsRow, listFeedback, cardsContainer);

  // Editor
  const editorColumn = createElement('div', { className: 'note-editor-column' });
  const editor = createElement('section', { className: 'note-paper' });
  const titleInput = createElement('input', {
    className: 'note-title-input',
    type: 'text',
    placeholder: 'Título de la nota',
    'aria-label': 'Título de la nota',
  });
  const contentInput = createElement('textarea', {
    className: 'note-content-input',
    placeholder: 'Escribe aquí tus ideas...',
    'aria-label': 'Contenido de la nota',
    rows: '14',
  });
  const tagsInput = createElement('input', {
    className: 'note-tags-input',
    type: 'text',
    placeholder: 'Etiquetas separadas por coma (ej. trabajo, ideas)',
    'aria-label': 'Etiquetas',
  });
  const colorSelect = createElement(
    'select',
    { className: 'note-color-select', 'aria-label': 'Color de la nota' },
    ...NOTE_COLORS.map((color) => createElement('option', { value: color.value }, color.label)),
  );
  const favoriteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'note-favorite-button',
      'aria-pressed': 'false',
    },
    '☆ Marcar favorito',
  );
  const saveButton = createElement(
    'button',
    { type: 'button', className: 'save-note-button' },
    'Guardar nota',
  );
  const deleteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'delete-note-button',
      disabled: 'true',
    },
    'Mover a papelera',
  );
  const feedback = createElement('span', {
    className: 'note-feedback',
    role: 'status',
    'aria-live': 'polite',
  });
  const confirmDialog = createElement('dialog', {
    className: 'confirm-dialog',
    'aria-labelledby': 'confirm-dialog-title',
    'aria-describedby': 'confirm-dialog-message',
  });
  const confirmTitle = createElement('h2', { id: 'confirm-dialog-title' });
  const confirmMessage = createElement('p', { id: 'confirm-dialog-message' });
  const cancelDeleteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'cancel-delete-button',
    },
    'Cancelar',
  );
  const confirmDeleteButton = createElement(
    'button',
    {
      type: 'button',
      className: 'confirm-delete-button',
    },
    'Sí, continuar',
  );

  function setFeedback(message) {
    feedback.textContent = message;
    listFeedback.textContent = view === 'trash' ? message : '';
  }

  function formatDate(value) {
    return new Date(value).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  }

  function setSaving(isSaving, label) {
    busy = isSaving;
    saveButton.disabled = isSaving;
    newButton.disabled = isSaving;
    trashToggleButton.disabled = isSaving;
    deleteButton.disabled = isSaving || !selectedNote;
    saveButton.textContent = isSaving
      ? label || 'Guardando…'
      : selectedNote
        ? 'Actualizar nota'
        : 'Guardar nota';
  }

  function readEditor() {
    return {
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      tags: tagsInput.value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      color: colorSelect.value,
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
    colorSelect.value = note ? note.color || 'default' : 'default';
    favoriteButton.setAttribute('aria-pressed', String(Boolean(note?.favorite)));
    favoriteButton.textContent = note?.favorite ? '★ Favorito' : '☆ Marcar favorito';
    saveButton.textContent = note ? 'Actualizar nota' : 'Guardar nota';
    deleteButton.disabled = !note || busy;
    dirty = false;
  }

  function markDirty() {
    if (view !== 'active') return;
    dirty = true;
    setFeedback('Cambios sin guardar');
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
        setFeedback('Escribe un título para guardar la nota.');
        titleInput.focus();
      }
      return false;
    }
    if (selectedNote && sameValues(selectedNote, values)) {
      dirty = false;
      if (!auto) setFeedback('No hay cambios para guardar.');
      return true;
    }

    setSaving(true, 'Guardando…');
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
      }
      dirty = false;
      setFeedback(
        auto ? 'Guardado automáticamente.' : wasNew ? 'Nota guardada.' : 'Nota actualizada.',
      );
      return true;
    } catch (error) {
      setFeedback(error?.message || 'No se pudo guardar la nota.');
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
    fillEditor(selectedNote);
    setFeedback('');
    renderList();
  }

  async function startNewNote({ keepFeedback = false } = {}) {
    if (busy) return;
    if (!(await flushBeforeSwitch())) return;
    selectedNote = null;
    fillEditor(null);
    if (!keepFeedback) setFeedback('');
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
      'div',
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
      createElement('p', {}, note.content || 'Sin contenido'),
      createElement('small', {}, `Eliminada: ${formatDate(note.deletedAt)}`),
    );
    if (note.tags?.length) {
      card.append(
        createElement(
          'div',
          { className: 'note-card__tags' },
          ...note.tags
            .slice(0, 4)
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
      'Eliminar definitivamente',
    );
    restoreButton.addEventListener('click', async () => {
      restoreButton.disabled = true;
      restoreButton.textContent = 'Restaurando…';
      try {
        const restored = await notesService.restore(note.id);
        trash = trash.filter((item) => item.id !== note.id);
        notes.unshift(restored);
        setFeedback('Nota restaurada.');
      } catch (error) {
        setFeedback(error?.message || 'No se pudo restaurar la nota.');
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
          setFeedback('Nota eliminada definitivamente.');
        } catch (error) {
          setFeedback(error?.message || 'No se pudo eliminar la nota.');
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
    headerTitle.textContent = isTrash ? 'Papelera' : 'Mis notas';
    headerEyebrow.textContent = isTrash ? 'Elementos eliminados' : 'Archivo';
    trashToggleButton.textContent = isTrash ? 'Volver a notas' : 'Papelera';
    newButton.hidden = isTrash;
    sortSelect.hidden = isTrash;
    listFeedback.hidden = !isTrash;
    editorColumn.classList.toggle('is-hidden', isTrash);

    if (loading) {
      showListMessage(isTrash ? 'Cargando papelera…' : 'Cargando notas…');
      return;
    }

    if (isTrash) {
      activeCardCache.clear();
      const visibleTrash = visibleTrashNotes();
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

  // List events
  newButton.addEventListener('click', () => startNewNote());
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
  trashToggleButton.addEventListener('click', async () => {
    if (busy) return;
    if (view === 'active') {
      if (!(await flushBeforeSwitch())) return;
      view = 'trash';
      selectedNote = null;
      fillEditor(null);
      loading = true;
      setFeedback('');
      renderList();
      try {
        trash = await notesService.getTrash();
      } catch (error) {
        trash = [];
        setFeedback(error?.message || 'No se pudo cargar la papelera.');
      } finally {
        loading = false;
        renderList();
      }
    } else {
      view = 'active';
      setFeedback('');
      renderList();
    }
  });

  // Editor events
  [titleInput, contentInput, tagsInput].forEach((input) =>
    input.addEventListener('input', markDirty),
  );
  colorSelect.addEventListener('change', markDirty);
  favoriteButton.addEventListener('click', () => {
    const next = favoriteButton.getAttribute('aria-pressed') !== 'true';
    favoriteButton.setAttribute('aria-pressed', String(next));
    favoriteButton.textContent = next ? '★ Favorito' : '☆ Marcar favorito';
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
        selectedNote = null;
        fillEditor(null);
        setFeedback('Nota movida a la papelera.');
      } catch (error) {
        setFeedback(error?.message || 'No se pudo mover la nota a la papelera.');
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

  // Initial load
  (async () => {
    try {
      notes = await notesService.getAll();
      if (params.id) {
        const match = notes.find((note) => note.id === params.id);
        if (match) {
          selectedNote = match;
          fillEditor(match);
        }
      }
    } catch (error) {
      notes = [];
      setFeedback(error?.message || 'No se pudieron cargar las notas.');
    } finally {
      loading = false;
      renderList();
    }
  })();

  const editorToolbar = createElement(
    'div',
    { className: 'note-editor-toolbar' },
    createElement('span', {}, 'Acciones de la nota'),
    createElement('div', { className: 'paper-actions' }, saveButton, deleteButton),
  );
  const metaRow = createElement(
    'div',
    { className: 'note-meta' },
    favoriteButton,
    colorSelect,
    tagsInput,
  );

  editor.append(
    createElement(
      'div',
      { className: 'paper-topline' },
      createElement('span', {}, 'heyNotes / cuaderno'),
      feedback,
    ),
    metaRow,
    titleInput,
    contentInput,
  );
  confirmDialog.append(
    createElement('p', { className: 'eyebrow' }, 'Confirmar'),
    confirmTitle,
    confirmMessage,
    createElement('div', { className: 'dialog-actions' }, cancelDeleteButton, confirmDeleteButton),
  );
  editorColumn.append(editorToolbar, editor);
  section.append(noteList, editorColumn, confirmDialog);
  renderList();
  return section;
}
