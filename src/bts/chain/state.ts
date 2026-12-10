/**
 * Tiny shared-state closure helpers, used by AccountLogin.
 *
 * Ported from bitsharesjs `lib/chain/src/state.js`.
 * Modernized: ES module named exports, no external dependencies.
 */

// @lat: [[bts-chain#Object model helpers]]
function get(state: any) {
  return function (key: any) {
    return state[key] || "";
  };
}

// @lat: [[bts-chain#Object model helpers]]
function set(state: any) {
  return function (this: any, key: any, value: any) {
    state[key] = value;
    return this;
  };
}

export { get, set };
