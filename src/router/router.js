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

  render() {
    const path = window.location.pathname;
    const guard = this.guards[path];
    const redirect = guard?.();

    if (redirect && redirect !== path) {
      window.history.replaceState({}, '', redirect);
      this.render();
      return;
    }

    const view = this.routes[path] ?? this.notFound;
    clearElement(this.outlet);
    this.outlet.append(view());
    this.onRender?.({ path });
  }
}
