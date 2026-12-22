import { createElement } from '../utils/dom.js';
import { authService } from '../services/authService.js';
import { navigate } from '../router/router.js';
import { getState, setState } from '../state/appState.js';
import { applyTheme } from '../utils/theme.js';

function createField(label, properties) {
  return createElement(
    'label',
    { className: 'profile-form__field' },
    label,
    createElement('input', properties),
  );
}

export function ProfileView() {
  const currentUser = authService.getCurrentUser();
  if (!currentUser) {
    return createElement(
      'section',
      { className: 'not-found-view' },
      createElement('h1', {}, 'Necesitas iniciar sesión'),
      createElement('p', {}, 'Entra a tu cuenta para editar tu perfil.'),
      createElement('a', { href: '/', className: 'button-link' }, 'Ir al inicio'),
    );
  }

  const section = createElement('section', { className: 'profile-view' });
  const detailsForm = createElement('form', { className: 'profile-form' });
  const detailsStatus = createElement('p', {
    className: 'profile-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const passwordForm = createElement('form', { className: 'profile-form' });
  const passwordStatus = createElement('p', {
    className: 'profile-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const themeForm = createElement('form', { className: 'profile-form' });
  const themeStatus = createElement('p', {
    className: 'profile-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const sessionsPanel = createElement('div', {
    className: 'profile-panel card profile-panel--wide',
  });
  const sessionsInfo = createElement(
    'p',
    { className: 'profile-form__intro' },
    'Comprobando sesiones activas…',
  );
  const sessionsList = createElement('ul', { className: 'sessions-list' });
  const sessionsStatus = createElement('p', {
    className: 'profile-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const revokeButton = createElement(
    'button',
    { type: 'button', className: 'profile-form__submit', disabled: 'true' },
    'Cerrar sesión en otros dispositivos',
  );

  detailsForm.append(
    createElement('p', { className: 'eyebrow' }, 'Datos de acceso'),
    createElement('h2', {}, 'Tu usuario'),
    createElement(
      'p',
      { className: 'profile-form__intro' },
      'Confirma tu contraseña actual para guardar estos cambios.',
    ),
    createField('Nombre de usuario', {
      name: 'username',
      type: 'text',
      autocomplete: 'username',
      required: 'true',
      minlength: '3',
      maxlength: '30',
      value: currentUser.username,
    }),
    createField('Contraseña actual', {
      name: 'currentPassword',
      type: 'password',
      autocomplete: 'current-password',
      required: 'true',
    }),
    createElement(
      'button',
      { type: 'submit', className: 'profile-form__submit' },
      'Guardar usuario',
    ),
    detailsStatus,
  );

  passwordForm.append(
    createElement('p', { className: 'eyebrow' }, 'Seguridad'),
    createElement('h2', {}, 'Cambiar contraseña'),
    createElement(
      'p',
      { className: 'profile-form__intro' },
      'Necesitarás tu contraseña actual y confirmar la nueva.',
    ),
    createField('Contraseña actual', {
      name: 'currentPassword',
      type: 'password',
      autocomplete: 'current-password',
      required: 'true',
    }),
    createField('Nueva contraseña', {
      name: 'newPassword',
      type: 'password',
      autocomplete: 'new-password',
      minlength: '8',
      required: 'true',
    }),
    createField('Repite la nueva contraseña', {
      name: 'confirmPassword',
      type: 'password',
      autocomplete: 'new-password',
      minlength: '8',
      required: 'true',
    }),
    createElement(
      'button',
      { type: 'submit', className: 'profile-form__submit' },
      'Actualizar contraseña',
    ),
    passwordStatus,
  );

  const themeSelect = createElement(
    'select',
    { name: 'theme', className: 'profile-form__select' },
    createElement('option', { value: 'light' }, 'Modo claro'),
    createElement('option', { value: 'dark' }, 'Modo oscuro'),
    createElement('option', { value: 'system' }, 'Automático (según sistema)'),
  );
  themeSelect.value = currentUser.theme || getState().theme;
  themeForm.append(
    createElement('p', { className: 'eyebrow' }, 'Preferencias'),
    createElement('h2', {}, 'Apariencia'),
    createElement(
      'p',
      { className: 'profile-form__intro' },
      'Esta preferencia se guardará en tu cuenta y estará disponible en tus dispositivos.',
    ),
    createElement('label', { className: 'profile-form__field' }, 'Tema', themeSelect),
    createElement(
      'button',
      { type: 'submit', className: 'profile-form__submit' },
      'Guardar apariencia',
    ),
    themeStatus,
  );

  sessionsPanel.append(
    createElement('p', { className: 'eyebrow' }, 'Sesiones'),
    createElement('h2', {}, 'Dispositivos conectados'),
    sessionsInfo,
    sessionsList,
    revokeButton,
    sessionsStatus,
  );

  function formatSessionDate(value) {
    return new Date(value).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  }

  async function refreshSessions() {
    try {
      const sessions = await authService.getSessions();
      const others = Math.max(0, sessions.length - 1);
      sessionsInfo.textContent =
        others === 0
          ? 'Solo tienes esta sesión activa.'
          : `Tienes ${sessions.length} sesiones activas (${others} en otros dispositivos).`;
      revokeButton.disabled = others === 0;

      sessionsList.replaceChildren();
      sessions.forEach((session) => {
        const item = createElement('li', { className: 'sessions-list__item' });
        const details = createElement(
          'div',
          { className: 'sessions-list__details' },
          createElement(
            'strong',
            {},
            session.current ? 'Esta sesión' : 'Sesión en otro dispositivo',
          ),
          createElement(
            'span',
            {},
            `Iniciada: ${formatSessionDate(session.createdAt)} · Expira: ${formatSessionDate(session.expiresAt)}`,
          ),
        );
        item.append(details);

        if (session.current) {
          item.append(createElement('span', { className: 'sessions-list__badge' }, 'Actual'));
        } else {
          const closeButton = createElement(
            'button',
            {
              type: 'button',
              className: 'sessions-list__close',
            },
            'Cerrar sesión',
          );
          closeButton.addEventListener('click', async () => {
            closeButton.disabled = true;
            closeButton.textContent = 'Cerrando…';
            sessionsStatus.textContent = '';
            try {
              await authService.revokeSession(session.id);
              sessionsStatus.className = 'profile-status profile-status--success';
              sessionsStatus.textContent = 'Sesión cerrada.';
            } catch (error) {
              sessionsStatus.className = 'profile-status';
              sessionsStatus.textContent = error.message;
            }
            await refreshSessions();
          });
          item.append(closeButton);
        }

        sessionsList.append(item);
      });
    } catch (error) {
      sessionsInfo.textContent = error.message || 'No se pudieron cargar las sesiones.';
    }
  }

  revokeButton.addEventListener('click', async () => {
    sessionsStatus.textContent = '';
    revokeButton.disabled = true;
    revokeButton.textContent = 'Cerrando sesiones…';
    try {
      const revoked = await authService.revokeOtherSessions();
      sessionsStatus.className = 'profile-status profile-status--success';
      sessionsStatus.textContent =
        revoked > 0
          ? `Se cerraron ${revoked} sesiones en otros dispositivos.`
          : 'No había otras sesiones activas.';
    } catch (error) {
      sessionsStatus.className = 'profile-status';
      sessionsStatus.textContent = error.message;
    } finally {
      revokeButton.textContent = 'Cerrar sesión en otros dispositivos';
      await refreshSessions();
    }
  });

  detailsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    detailsStatus.textContent = '';
    const values = Object.fromEntries(new FormData(detailsForm).entries());

    try {
      const user = await authService.updateProfile(values);
      detailsForm.elements.currentPassword.value = '';
      detailsStatus.className = 'profile-status profile-status--success';
      detailsStatus.textContent = 'Usuario actualizado.';
      section.querySelector('.profile-view__heading h1').textContent = `Perfil de ${user.username}`;
    } catch (error) {
      detailsStatus.className = 'profile-status';
      detailsStatus.textContent = error.message;
    }
  });

  passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    passwordStatus.textContent = '';
    const values = Object.fromEntries(new FormData(passwordForm).entries());

    try {
      await authService.changePassword(values);
      passwordForm.reset();
      passwordStatus.className = 'profile-status profile-status--success';
      passwordStatus.textContent = 'Contraseña actualizada.';
    } catch (error) {
      passwordStatus.className = 'profile-status';
      passwordStatus.textContent = error.message;
    }
  });

  themeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    themeStatus.textContent = '';

    try {
      const theme = themeSelect.value;
      await authService.updateTheme(theme);
      setState({ theme });
      applyTheme(theme);
      themeStatus.className = 'profile-status profile-status--success';
      themeStatus.textContent = 'Apariencia guardada.';
    } catch (error) {
      themeStatus.className = 'profile-status';
      themeStatus.textContent = error.message;
    }
  });

  const dangerPanel = createElement('div', {
    className: 'profile-panel card profile-panel--wide profile-panel--danger',
  });
  const deleteAccountButton = createElement(
    'button',
    { type: 'button', className: 'danger-button' },
    'Eliminar mi cuenta',
  );
  const deleteDialog = createElement('dialog', {
    className: 'confirm-dialog',
    'aria-labelledby': 'delete-account-title',
    'aria-describedby': 'delete-account-message',
  });
  const deleteDialogForm = createElement('form', { className: 'profile-form' });
  const deletePasswordInput = createElement('input', {
    name: 'currentPassword',
    type: 'password',
    autocomplete: 'current-password',
    required: 'true',
  });
  const deleteStatus = createElement('p', {
    className: 'profile-status',
    role: 'status',
    'aria-live': 'polite',
  });
  const cancelDeleteAccountButton = createElement(
    'button',
    { type: 'button', className: 'cancel-delete-button' },
    'Cancelar',
  );
  const confirmDeleteAccountButton = createElement(
    'button',
    { type: 'submit', className: 'confirm-delete-button' },
    'Eliminar definitivamente',
  );

  deleteDialogForm.append(
    createElement('p', { className: 'eyebrow' }, 'Zona de peligro'),
    createElement('h2', { id: 'delete-account-title' }, '¿Eliminar tu cuenta?'),
    createElement(
      'p',
      { id: 'delete-account-message', className: 'profile-form__intro' },
      'Se borrarán tu cuenta, tus sesiones y todas tus notas cifradas de forma permanente.',
    ),
    createElement(
      'label',
      { className: 'profile-form__field' },
      'Contraseña actual',
      deletePasswordInput,
    ),
    deleteStatus,
    createElement(
      'div',
      { className: 'dialog-actions' },
      cancelDeleteAccountButton,
      confirmDeleteAccountButton,
    ),
  );
  deleteDialog.append(deleteDialogForm);

  deleteAccountButton.addEventListener('click', () => {
    deleteStatus.textContent = '';
    deletePasswordInput.value = '';
    deleteDialog.showModal();
    cancelDeleteAccountButton.focus();
  });
  cancelDeleteAccountButton.addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('close', () => {
    if (document.body.contains(deleteAccountButton)) deleteAccountButton.focus();
  });
  deleteDialogForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    deleteStatus.textContent = '';
    confirmDeleteAccountButton.disabled = true;
    confirmDeleteAccountButton.textContent = 'Eliminando…';
    try {
      await authService.deleteAccount(deletePasswordInput.value);
      deleteDialog.close();
      navigate('/', { replace: true });
    } catch (error) {
      deleteStatus.textContent = error.message;
      confirmDeleteAccountButton.disabled = false;
      confirmDeleteAccountButton.textContent = 'Eliminar definitivamente';
    }
  });

  dangerPanel.append(
    createElement('p', { className: 'eyebrow' }, 'Zona de peligro'),
    createElement('h2', {}, 'Eliminar cuenta'),
    createElement(
      'p',
      { className: 'profile-form__intro' },
      'Esta acción elimina tu usuario, sesiones activas y todas tus notas sin posibilidad de recuperación.',
    ),
    deleteAccountButton,
  );

  section.append(
    createElement(
      'div',
      { className: 'profile-view__heading' },
      createElement(
        'div',
        {},
        createElement('p', { className: 'eyebrow' }, 'Cuenta'),
        createElement('h1', {}, `Perfil de ${currentUser.username}`),
        createElement('p', {}, 'Mantén tus datos al día y protege el acceso a tus notas.'),
      ),
      createElement('a', { href: '/notes', className: 'button-link' }, 'Volver a mis notas'),
    ),
    createElement(
      'div',
      { className: 'profile-grid' },
      createElement('div', { className: 'profile-panel card' }, detailsForm),
      createElement('div', { className: 'profile-panel card' }, passwordForm),
      createElement('div', { className: 'profile-panel card profile-panel--wide' }, themeForm),
      sessionsPanel,
      dangerPanel,
    ),
    deleteDialog,
  );
  refreshSessions();
  return section;
}
