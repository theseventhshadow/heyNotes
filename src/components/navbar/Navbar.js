import { createElement } from '../../utils/dom.js';
import { authService } from '../../services/authService.js';
import { navigate } from '../../router/router.js';
import { getState, setState } from '../../state/appState.js';

export function Navbar() {
  const currentUser = authService.getCurrentUser();
  const themeButton = createElement('button', { type: 'button', className: 'navbar__action' });
  const actions = [themeButton];

  function updateThemeButton(theme) {
    themeButton.textContent = theme === 'dark' ? 'Modo claro' : 'Modo oscuro';
    themeButton.setAttribute(
      'aria-label',
      `Cambiar a ${theme === 'dark' ? 'modo claro' : 'modo oscuro'}`,
    );
  }

  updateThemeButton(getState().theme);
  themeButton.addEventListener('click', async () => {
    const previousTheme = getState().theme;
    const nextTheme = getState().theme === 'dark' ? 'light' : 'dark';
    setState({ theme: nextTheme });
    document.documentElement.dataset.theme = nextTheme;
    updateThemeButton(nextTheme);

    if (!authService.getCurrentUser()) return;
    try {
      await authService.updateTheme(nextTheme);
    } catch {
      setState({ theme: previousTheme });
      document.documentElement.dataset.theme = previousTheme;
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

  return createElement(
    'nav',
    { className: 'navbar card', 'aria-label': 'Navegación principal' },
    createElement(
      'a',
      { href: currentUser ? '/notes' : '/', className: 'navbar__brand' },
      'heyNotes',
    ),
    createElement('div', { className: 'navbar__actions' }, ...actions),
  );
}
