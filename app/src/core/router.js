// Minimal router: exact paths and `:param` segments, matched by method.
// A route takes one or more handlers; all but the last are middleware
// with the signature (req, res, next).
export class Router {
  #routes = [];

  add(method, path, ...handlers) {
    const keys = [];
    const pattern = path
      .split('/')
      .map((part) => {
        if (part.startsWith(':')) {
          keys.push(part.slice(1));
          return '([^/]+)';
        }
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    this.#routes.push({ method, regex: new RegExp(`^${pattern}/?$`), keys, handlers });
    return this;
  }

  get(path, ...handlers) { return this.add('GET', path, ...handlers); }
  post(path, ...handlers) { return this.add('POST', path, ...handlers); }

  match(method, pathname) {
    let pathMatched = false;
    for (const route of this.#routes) {
      const m = route.regex.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (route.method !== method && !(method === 'HEAD' && route.method === 'GET')) continue;
      const params = {};
      try {
        route.keys.forEach((key, i) => { params[key] = decodeURIComponent(m[i + 1]); });
      } catch {
        return { handlers: null };
      }
      return { handlers: route.handlers, params };
    }
    return { handlers: null, methodNotAllowed: pathMatched };
  }
}

// Runs (req, res, next) middleware in order.
export async function runChain(handlers, req, res) {
  let index = -1;
  const next = async () => {
    index += 1;
    const handler = handlers[index];
    if (handler) await handler(req, res, next);
  };
  await next();
}
