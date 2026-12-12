/**
 * Server snapshot for `useSyncExternalStore`.
 *
 * During SSR/hydration React may call the server snapshot, but this app is
 * client-only (`client:only="react"`), so the value is never observed. The
 * runtime value stays `true` exactly as before; the cast only satisfies the
 * store's value type. Centralizing it keeps the unsoundness in one place.
 */
export function getServerSnapshot<T>(): T {
  return true as T;
}
