/**
 * Account login / key derivation helper, ported from bitsharesjs
 * `lib/chain/src/AccountLogin.js`.
 *
 * Modernized: ES module imports, uses local `key` from `../ecc/key.js`
 * (which re-exports the KeyUtils functionality) and local `PrivateKey`.
 */

import PrivateKey from "../ecc/PrivateKey.ts";
import { key } from "../ecc/key.ts";

import { get, set } from "./state";

var _keyCachePriv: Record<string, PrivateKey> = {};
var _keyCachePub: Record<string, string> = {};

type StoredRoleKeys = { priv: PrivateKey; pub: string };

// @lat: [[bts-chain#AccountLogin]]
class AccountLogin {
  get: <T = unknown>(key: string) => T;
  set: (key: string, value: unknown) => unknown;
  subs: Record<string, unknown>;

  constructor() {
    let state: Record<string, unknown> = {
      loggedIn: false,
      roles: ["active", "owner", "memo"],
    };
    this.get = get(state);
    this.set = set(state);

    this.subs = {};
  }

  addSubscription(cb: unknown): void {
    this.subs[cb as string] = cb;
  }

  setRoles(roles: string[]): void {
    this.set("roles", roles);
  }

  generateKeys(
    accountName: string,
    password: string,
    roles?: string[],
    prefix?: string
  ): { privKeys: Record<string, PrivateKey>; pubKeys: Record<string, string> } {
    var start = new Date().getTime();
    if (!accountName || !password) {
      throw new Error("Account name or password required");
    }
    if (password.length < 12) {
      throw new Error("Password must have at least 12 characters");
    }

    let privKeys: Record<string, PrivateKey> = {};
    let pubKeys: Record<string, string> = {};

    (roles || this.get<string[]>("roles")).forEach((role) => {
      let seed = accountName + role + password;
      let pkey = _keyCachePriv[seed]
        ? _keyCachePriv[seed]
        : PrivateKey.fromSeed(key.normalize_brainKey(seed));
      _keyCachePriv[seed] = pkey;

      privKeys[role] = pkey;
      pubKeys[role] = _keyCachePub[seed]
        ? _keyCachePub[seed]
        : pkey.toPublicKey().toString(prefix);

      _keyCachePub[seed] = pubKeys[role];
    });

    return { privKeys, pubKeys };
  }

  checkKeys({
    accountName,
    password,
    auths,
  }: {
    accountName: string;
    password: string;
    auths: Record<string, unknown[][]>;
  }): boolean {
    if (!accountName || !password || !auths) {
      throw new Error("checkKeys: Missing inputs");
    }
    let hasKey = false;

    for (let role in auths) {
      let { privKeys, pubKeys } = this.generateKeys(accountName, password, [
        role,
      ]);
      auths[role]!.forEach((k) => {
        if (k[0] === pubKeys[role]) {
          hasKey = true;
          this.set(role, { priv: privKeys[role], pub: pubKeys[role] });
        }
      });
    }

    if (hasKey) {
      this.set("name", accountName);
    }

    this.set("loggedIn", hasKey);

    return hasKey;
  }

  signTransaction(tr: {
    add_signer: (priv: PrivateKey, pub: string) => void;
  }): void {
    let hasKey = false;

    this.get<string[]>("roles").forEach((role) => {
      let myKey = this.get<StoredRoleKeys | undefined>(role);
      if (myKey) {
        hasKey = true;
        console.log("adding signer:", myKey.pub);
        tr.add_signer(myKey.priv, myKey.pub);
      }
    });

    if (!hasKey) {
      throw new Error(
        "You do not have any private keys to sign this transaction"
      );
    }
  }
}

let accountLogin = new AccountLogin();

export default accountLogin;
