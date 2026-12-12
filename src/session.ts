import { api, serverOrigin, type Session } from './api';
export const sessionKey = 'remote-code-session';
type Store = { getItemAsync(key: string): Promise<string | null>; deleteItemAsync(key: string): Promise<void> };
// Only an explicit authentication rejection invalidates a well-formed saved session.
export async function restoreSession(store: Store, verify = (value: Session) => api<{user: Session['user']}>(value.server, '/me', undefined, value.token)): Promise<Session | null> {
  let saved: string | null;
  try { saved = await store.getItemAsync(sessionKey); } catch { return null; }
  if (!saved) return null;
  let value: Session;
  try {
    value = JSON.parse(saved);
    if (!value || typeof value.server !== 'string' || typeof value.token !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(value.token)
      || typeof value.user?.id !== 'string' || !value.user.id || typeof value.user?.email !== 'string' || !value.user.email) throw new Error('Invalid session');
    value = { ...value, server: serverOrigin(value.server) };
  } catch { await store.deleteItemAsync(sessionKey).catch(() => {}); return null; }
  try { const result = await verify(value); return {...value, user: result.user}; }
  catch (error) {
    if ((error as {status?: number})?.status === 401) { await store.deleteItemAsync(sessionKey).catch(() => {}); return null; }
    return value;
  }
}

// Signing out succeeds when the credential is either erased here or rejected by the server.
// Both can fail (locked storage while offline), and then the owner must know it is still usable.
export async function endSession(store: Pick<Store, 'deleteItemAsync'>, value: Session,
  revoke = (session: Session) => api(session.server, '/auth/logout', {}, session.token)) {
  try { await store.deleteItemAsync(sessionKey); }
  catch {
    try { await revoke(value); return; }
    catch { throw new Error('Could not sign out. Unlock your phone, check your connection and try again.'); }
  }
  // The saved credential is gone, so a slow network must not keep the owner waiting.
  void revoke(value).catch(() => {});
}
