import test from 'node:test';
import assert from 'node:assert/strict';
import { Router, navigate, setActiveRouter } from '../src/router/router.js';

function createFakeElement() {
  return {
    children: [],
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
  };
}

function createFakeWindow(initialUrl = 'https://heynotes.test/') {
  const url = new URL(initialUrl);
  const historyCalls = [];
  const listeners = new Map();
  let assignedUrl = null;

  const updateLocation = (nextUrl) => {
    const parsed = new URL(nextUrl, url.origin);
    url.pathname = parsed.pathname;
    url.search = parsed.search;
    url.hash = parsed.hash;
  };

  return {
    historyCalls,
    get assignedUrl() {
      return assignedUrl;
    },
    location: {
      get origin() {
        return url.origin;
      },
      get pathname() {
        return url.pathname;
      },
      get search() {
        return url.search;
      },
      get hash() {
        return url.hash;
      },
      assign(target) {
        assignedUrl = target;
      },
    },
    history: {
      pushState(_state, _title, nextUrl) {
        historyCalls.push({ method: 'pushState', url: nextUrl });
        updateLocation(nextUrl);
      },
      replaceState(_state, _title, nextUrl) {
        historyCalls.push({ method: 'replaceState', url: nextUrl });
        updateLocation(nextUrl);
      },
    },
    addEventListener(event, handler) {
      const list = listeners.get(event) || [];
      list.push(handler);
      listeners.set(event, list);
    },
    dispatch(event) {
      (listeners.get(event) || []).forEach((handler) => handler());
    },
  };
}

function installDomGlobals(t, initialUrl) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const fakeWindow = createFakeWindow(initialUrl);

  globalThis.window = fakeWindow;
  globalThis.document = {
    createTextNode: (text) => String(text),
  };

  t.after(() => {
    setActiveRouter(null);
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  });

  return fakeWindow;
}

test('Router renderiza rutas, notFound y llama onRender', (t) => {
  const fakeWindow = installDomGlobals(t, 'https://heynotes.test/notes');
  const outlet = createFakeElement();
  const renderedPaths = [];

  const router = new Router({
    outlet,
    routes: {
      '/': () => 'home',
      '/notes': () => 'notes',
    },
    notFound: () => '404',
    onRender: ({ path }) => renderedPaths.push(path),
  });

  router.init();
  assert.deepEqual(outlet.children, ['notes']);
  assert.deepEqual(renderedPaths, ['/notes']);

  fakeWindow.history.pushState({}, '', '/desconocida');
  fakeWindow.dispatch('popstate');
  assert.deepEqual(outlet.children, ['404']);
  assert.deepEqual(renderedPaths, ['/notes', '/desconocida']);
});

test('Router preserva query y hash al navegar y soporta replace', (t) => {
  const fakeWindow = installDomGlobals(t, 'https://heynotes.test/');
  const outlet = createFakeElement();
  const router = new Router({
    outlet,
    routes: {
      '/': () => 'home',
      '/notes': () => 'notes',
      '/profile': () => 'profile',
    },
  });

  router.navigate('/notes?tab=trash#top');
  assert.equal(fakeWindow.location.pathname, '/notes');
  assert.equal(fakeWindow.location.search, '?tab=trash');
  assert.equal(fakeWindow.location.hash, '#top');
  assert.equal(fakeWindow.historyCalls.at(-1).method, 'pushState');
  assert.equal(fakeWindow.historyCalls.at(-1).url, '/notes?tab=trash#top');
  assert.deepEqual(outlet.children, ['notes']);

  router.navigate('/profile?section=sessions', { replace: true });
  assert.equal(fakeWindow.historyCalls.at(-1).method, 'replaceState');
  assert.equal(fakeWindow.historyCalls.at(-1).url, '/profile?section=sessions');
  assert.deepEqual(outlet.children, ['profile']);
});

test('Router aplica guardas de ruta y evita bucles de redirección', (t) => {
  const fakeWindow = installDomGlobals(t, 'https://heynotes.test/notes');
  const outlet = createFakeElement();
  let loggedIn = false;

  const router = new Router({
    outlet,
    routes: {
      '/': () => 'home',
      '/notes': () => 'notes',
    },
    guards: {
      '/notes': () => (loggedIn ? null : '/'),
      '/': () => (loggedIn ? '/notes' : null),
    },
  });

  router.render();
  assert.equal(fakeWindow.location.pathname, '/');
  assert.deepEqual(outlet.children, ['home']);
  assert.equal(fakeWindow.historyCalls.at(-1).method, 'replaceState');

  loggedIn = true;
  router.render();
  assert.equal(fakeWindow.location.pathname, '/notes');
  assert.deepEqual(outlet.children, ['notes']);
});

test('Router delega URLs externas y navigate usa router activo', (t) => {
  const fakeWindow = installDomGlobals(t, 'https://heynotes.test/');
  const outlet = createFakeElement();
  const router = new Router({
    outlet,
    routes: {
      '/': () => 'home',
      '/notes': () => 'notes',
    },
  });

  setActiveRouter(router);
  navigate('/notes');
  assert.deepEqual(outlet.children, ['notes']);

  navigate('https://example.org/docs');
  assert.equal(fakeWindow.assignedUrl, 'https://example.org/docs');
});

test('Router soporta rutas dinámicas con params y guardas', (t) => {
  const fakeWindow = installDomGlobals(t, 'https://heynotes.test/notes/nota%2042');
  const outlet = createFakeElement();
  const calls = [];
  let loggedIn = true;

  const router = new Router({
    outlet,
    routes: {
      '/': () => 'home',
      '/notes/:id': ({ path, params }) => {
        calls.push({ path, params });
        return `note:${params.id}`;
      },
    },
    guards: {
      '/notes/:id': ({ params }) => (loggedIn && params.id ? null : '/'),
    },
    onRender: ({ path, params }) => calls.push({ rendered: path, params }),
  });

  router.init();
  assert.deepEqual(outlet.children, ['note:nota 42']);
  assert.deepEqual(calls[0], { path: '/notes/nota%2042', params: { id: 'nota 42' } });
  assert.deepEqual(calls[1], { rendered: '/notes/nota%2042', params: { id: 'nota 42' } });

  loggedIn = false;
  router.navigate('/notes/abc');
  assert.equal(fakeWindow.location.pathname, '/');
  assert.deepEqual(outlet.children, ['home']);
});

test('Router detiene bucles de redirección en guardas', (t) => {
  installDomGlobals(t, 'https://heynotes.test/a');
  const outlet = createFakeElement();

  const router = new Router({
    outlet,
    routes: {
      '/a': () => 'a',
      '/b': () => 'b',
    },
    guards: {
      '/a': () => '/b',
      '/b': () => '/a',
    },
  });

  router.render();
  assert.deepEqual(outlet.children, ['b']);
});
