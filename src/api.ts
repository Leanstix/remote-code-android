export type Session = { server: string; token: string; user: { id: string; email: string } };
export function serverOrigin(value: string) {
  const url = new URL(value.trim());
  const development = __DEV__ && ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(development && url.protocol === 'http:')) throw new Error('Use an HTTPS server URL');
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Enter the server origin without a path');
  return url.origin;
}
export async function api<T>(server: string, path: string, body?: object, token?: string): Promise<T> {
  const response = await fetch(server + '/v1' + path, { method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const result = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw Object.assign(new Error(result?.message ?? 'Connection failed'), { status: response.status });
  return result;
}
