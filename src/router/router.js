import { clearElement } from '../utils/dom.js';

let activeRouter = null;

export function setActiveRouter(router) {
  activeRouter = router;
}

export function navigate(path, options) {
  if (!activeRouter) {
    window.location.assign(path);
    return;
  }
  activeRouter.navigate(path, options);
}

function compilePattern(pattern) {
  const paramNames = [];
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z0-9_]+)/g, (_, name) => {
      paramNames.push(name);
      return '([^/]+)';
    });
  return { regex: new RegExp(`^${escaped}$`), paramNames };
}

function matchEntry(table, path) {
  if (Object.prototype.hasOwnProperty.call(table, path)) {
    return { handler: table[path], params: {} };
  }

  for (const [pattern, handler] of Object.entries(table)) {
    if (!pattern.includes(':')) continue;
    const { regex, paramNames } = compilePattern(pattern);
    const match = path.match(regex);
    if (!match) continue;

    const params = {};
    paramNames.forEach((name, index) => {
      const raw = match[index + 1];
      try {
        params[name] = decodeURIComponent(raw);
      } catch {
        params[name] = raw;
      }
    });
    return { handler, params };
  }

  return null;
}

export class Router {
  constructor({ outlet, routes, guards = {}, notFound, onRender }) {
    this.outlet = outlet;
    this.routes = routes;
    this.guards = guards;
    this.notFound = notFound ?? routes['/404'];
    this.onRender = onRender;
  }

  init() {
    window.addEventListener('popstate', () => this.render());
    this.render();
  }

  navigate(path, { replace = false } = {}) {
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin) {
      window.location.assign(url.href);
      return;
    }

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
    this.render();
  }

  render(visited = new Set()) {
    const path = window.location.pathname;
    const guardMatch = matchEntry(this.guards, path);
    const redirect = guardMatch?.handler({ path, params: guardMatch.params });

    if (redirect && redirect !== path && !visited.has(redirect)) {
      visited.add(path);
      window.history.replaceState({}, '', redirect);
      this.render(visited);
      return;
    }

    const routeMatch = matchEntry(this.routes, path);
    const view = routeMatch?.handler ?? this.notFound;
    const params = routeMatch?.params ?? {};

    clearElement(this.outlet);
    this.outlet.append(view({ path, params }));
    this.onRender?.({ path, params });
  }
}
