/**
 * Tiny shared-state closure helpers, used by AccountLogin.
 *
 * Ported from bitsharesjs `lib/chain/src/state.js`.
 * Modernized: ES module named exports, no external dependencies.
 */

/** Reads a key from the bag; the caller asserts the expected type. */
function get(state: Record<string, unknown>) {
  return function <T = unknown>(key: string): T {
    return (state[key] || "") as T;
  };
}

/** Writes a key into the bag and returns the receiver for chaining. */
function set(state: Record<string, unknown>) {
  return function <T>(this: T, key: string, value: unknown): T {
    state[key] = value;
    return this;
  };
}

export { get, set };
