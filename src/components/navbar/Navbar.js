import { createElement } from '../../utils/dom.js';
import { authService } from '../../services/authService.js';
import { navigate } from '../../router/router.js';
import { getState, setState } from '../../state/appState.js';
import {
  canInstallApp,
  onInstallAvailabilityChange,
  promptInstallApp,
} from '../../utils/installPrompt.js';
import { applyTheme } from '../../utils/theme.js';

const THEME_CYCLE = ['light', 'dark', 'system'];
const THEME_LABELS = {
  light: 'Tema: Claro',
  dark: 'Tema: Oscuro',
  system: 'Tema: Auto',
};

export function Navbar() {
  const currentUser = authService.getCurrentUser();
  const themeButton = createElement('button', { type: 'button', className: 'navbar__action' });
  const installButton = createElement(
    'button',
    {
      type: 'button',
      className: 'navbar__action navbar__action--install',
      'aria-label': 'Instalar heyNotes como aplicación',
    },
    'Instalar app',
  );
  installButton.hidden = !canInstallApp();
  installButton.addEventListener('click', () => {
    promptInstallApp();
  });
  const actions = [installButton, themeButton];

  function updateThemeButton(theme) {
    const nextIndex = (THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length;
    const nextTheme = THEME_CYCLE[nextIndex];
    themeButton.textContent = THEME_LABELS[theme] || THEME_LABELS.system;
    themeButton.setAttribute(
      'aria-label',
      `Cambiar tema (siguiente: ${THEME_LABELS[nextTheme].replace('Tema: ', '')})`,
    );
  }

  updateThemeButton(getState().theme);
  themeButton.addEventListener('click', async () => {
    const previousTheme = getState().theme;
    const nextIndex = (THEME_CYCLE.indexOf(previousTheme) + 1) % THEME_CYCLE.length;
    const nextTheme = THEME_CYCLE[nextIndex];
    setState({ theme: nextTheme });
    applyTheme(nextTheme);
    updateThemeButton(nextTheme);

    if (!authService.getCurrentUser()) return;
    try {
      await authService.updateTheme(nextTheme);
    } catch {
      setState({ theme: previousTheme });
      applyTheme(previousTheme);
      updateThemeButton(previousTheme);
    }
  });

  if (currentUser) {
    const profileLink = createElement(
      'a',
      {
        href: '/profile',
        className: 'navbar__action',
      },
      'Perfil',
    );
    const logoutButton = createElement(
      'button',
      { type: 'button', className: 'navbar__action navbar__action--danger' },
      'Cerrar sesión',
    );

    logoutButton.addEventListener('click', async () => {
      logoutButton.disabled = true;
      try {
        await authService.logout();
      } finally {
        navigate('/', { replace: true });
      }
    });

    actions.push(profileLink, logoutButton);
  }

  const nav = createElement(
    'nav',
    { className: 'navbar card', 'aria-label': 'Navegación principal' },
    createElement(
      'a',
      { href: currentUser ? '/notes' : '/', className: 'navbar__brand' },
      'heyNotes',
    ),
    createElement('div', { className: 'navbar__actions' }, ...actions),
  );
  const unsubscribeInstall = onInstallAvailabilityChange((available) => {
    if (!document.body.contains(nav)) {
      unsubscribeInstall();
      return;
    }
    installButton.hidden = !available;
  });
  return nav;
}
