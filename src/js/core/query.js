/**
 * Parse/serialize query string di dalam hash route (D-004).
 * Key yang muncul berulang (?status=A&status=B) menjadi array.
 */

export function parseQuery(search = '') {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const result = {};
  for (const [key, value] of params) {
    if (key in result) {
      result[key] = Array.isArray(result[key]) ? [...result[key], value] : [result[key], value];
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function stringifyQuery(query = {}) {
  const params = new URLSearchParams();
  Object.keys(query)
    .sort()
    .forEach((key) => {
      const value = query[key];
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) value.filter((v) => v !== '' && v != null).forEach((v) => params.append(key, String(v)));
      else params.append(key, String(value));
    });
  const str = params.toString();
  return str ? `?${str}` : '';
}

/** "#/logistik/inventaris/detail?id=EQP-001" → { path, query } */
export function parseHash(hash = '') {
  const raw = hash.replace(/^#/, '');
  const [pathPart, ...rest] = raw.split('?');
  let path = pathPart || '/';
  if (!path.startsWith('/')) path = `/${path}`;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return { path, query: parseQuery(rest.join('?')) };
}

export function buildHash(path, query = {}) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `#${normalized}${stringifyQuery(query)}`;
}
