export type Session = { server: string; token: string; user: { id: string; email: string } };
export function serverOrigin(value: string) {
  const url = new URL(value.trim());
  const development = __DEV__ && ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(development && url.protocol === 'http:')) throw new Error('Use an HTTPS server URL');
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Enter the server origin without a path');
  return url.origin;
}
export async function api<T>(server: string, path: string, body?: object, token?: string, timeout = 20_000, method = body ? 'POST' : 'GET'): Promise<T> {
  // Hermes has no AbortSignal.timeout.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    let response: Response;
    try {
      response = await fetch(server + '/v1' + path, { method,
        headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined, signal: abort.signal });
    } catch (cause) { throw Object.assign(new Error('Could not reach the server. Check the address and your connection.'), { cause }); }
    if (response.status === 204) return undefined as T;
    const result = await response.json().catch(() => undefined);
    if (!response.ok) throw Object.assign(new Error(result?.message ?? `The server is unavailable (${response.status}). Try again.`), { status: response.status });
    if (!result) throw new Error('The server returned an unexpected response. Check the server address.');
    return result;
  } finally { clearTimeout(timer); }
}
