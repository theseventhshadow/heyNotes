import { Navbar } from './components/navbar/Navbar.js';
import { Footer } from './components/footer/Footer.js';
import { Router, navigate, setActiveRouter } from './router/router.js';
import { authService } from './services/authService.js';
import { setUnauthorizedHandler } from './services/httpClient.js';
import { getState, setState } from './state/appState.js';
import { initInstallPrompt } from './utils/installPrompt.js';
import { applyTheme, watchSystemTheme } from './utils/theme.js';
import { HomeView } from './views/HomeView.js';
import { NotesView } from './views/NotesView.js';
import { NotFoundView } from './views/NotFoundView.js';
import { ProfileView } from './views/ProfileView.js';

async function bootstrap() {
  await authService.restoreSession();

  const navbarContainer = document.querySelector('#navbar-container');
  const footerContainer = document.querySelector('#footer-container');
  const routerOutlet = document.querySelector('#router-view');
  const app = document.querySelector('#app');
  const currentUser = authService.getCurrentUser();

  const initialTheme = currentUser?.theme || getState().theme || 'system';
  setState({ theme: initialTheme });
  applyTheme(initialTheme);
  watchSystemTheme(() => {
    if (getState().theme === 'system') applyTheme('system');
  });

  footerContainer.append(Footer());

  function renderNavbar() {
    navbarContainer.replaceChildren(Navbar());
    app.classList.toggle('landing-shell', !authService.getCurrentUser());
  }

  const router = new Router({
    outlet: routerOutlet,
    routes: {
      '/': HomeView,
      '/notes': NotesView,
      '/notes/:id': NotesView,
      '/profile': ProfileView,
      '/404': NotFoundView,
    },
    guards: {
      '/': () => (authService.getCurrentUser() ? '/notes' : null),
      '/notes': () => (authService.getCurrentUser() ? null : '/'),
      '/notes/:id': () => (authService.getCurrentUser() ? null : '/'),
      '/profile': () => (authService.getCurrentUser() ? null : '/'),
    },
    onRender: renderNavbar,
  });
  setActiveRouter(router);
  setUnauthorizedHandler(() => {
    authService.handleUnauthorized();
    navigate('/', { replace: true });
  });
  router.init();

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest('a');
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;
    if (link.origin !== window.location.origin) return;
    if (link.pathname.startsWith('/api/')) return;

    event.preventDefault();
    const nextUrl = `${link.pathname}${link.search}${link.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;
    navigate(nextUrl);
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

initInstallPrompt();
bootstrap();
