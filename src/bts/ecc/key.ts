import PrivateKey from "./PrivateKey.ts";
import PublicKey from "./PublicKey.ts";
import Address from "./address.ts";
import Aes from "./Aes.ts";
import { sha256, sha512 } from "./hash.ts";
import ChainConfig from "../ws/ChainConfig";
import { randomBytes } from "node:crypto";
import { Buffer } from "buffer";

// Adapted from bitsharesjs KeyUtils (lib/ecc/src/KeyUtils.js).
// Re-expressed without `secure-random` / `bitsharesjs-ws` / browser `window`
// entropy. Secure randomness uses Node's crypto.randomBytes (Electron main process).
// @lat: [[bts-ecc#Key utilities]]
const HASH_POWER_MILLS = 250;

/** The key-utils object itself, as seen from its `this`-bound methods. */
interface KeyUtilsContext {
  browserEntropy(): string;
  random32ByteBuffer(entropy?: string): Buffer;
  normalize_brainKey(brainKey: string): string;
}

var key = {
  /** Uses ~.25 second of hashing power to create a key/password checksum. */
  aes_checksum(password: string) {
    if (!(typeof password === "string")) {
      throw new Error("password string required");
    }
    var salt = randomBytes(4).toString("hex");
    var iterations = 0;
    let secret: string | Buffer = salt + password;
    // hash for ~.1 second
    var start_t = Date.now();
    while (Date.now() - start_t < HASH_POWER_MILLS) {
      secret = sha256(secret);
      iterations += 1;
    }

    var checksum = sha256(secret);
    var checksum_string = [
      iterations,
      (salt as { toString(encoding?: string): string }).toString("hex"),
      checksum.slice(0, 4).toString("hex"),
    ].join(",");

    return {
      aes_private: Aes.fromSeed(secret),
      checksum: checksum_string,
    };
  },

  /** Re-derive the secret from a password + checksum (throws "wrong password"). */
  aes_private(password: string, key_checksum: string) {
    var [iterationsStr, salt, checksum] = key_checksum.split(",");
    var iterations = Number(iterationsStr);
    let secret: string | Buffer = salt + password;
    for (
      var i = 0;
      0 < iterations ? i < iterations : i > iterations;
      0 < iterations ? i++ : i++
    ) {
      secret = sha256(secret);
    }
    var new_checksum = sha256(secret);
    if (!(new_checksum.slice(0, 4).toString("hex") === checksum)) {
      throw new Error("wrong password");
    }
    return Aes.fromSeed(secret);
  },

  /**
   * A weak random number generator can run out of entropy. This should ensure
   * even the worst random number implementation will be reasonably safe.
   * @param1 string entropy of at least 32 bytes
   */
  random32ByteBuffer(
    this: KeyUtilsContext,
    entropy: string = this.browserEntropy()
  ) {
    if (!(typeof entropy === "string")) {
      throw new Error("string required for entropy");
    }

    if (entropy.length < 32) {
      throw new Error("expecting at least 32 bytes of entropy");
    }

    var start_t = Date.now();

    let hashed: string | Buffer = entropy;
    while (Date.now() - start_t < HASH_POWER_MILLS) hashed = sha256(hashed);

    var hash_array: (string | Buffer)[] = [];
    hash_array.push(hashed);

    // Hashing for ~1 second may help if the computer is not low on entropy
    // (this method may be called back-to-back).
    hash_array.push(randomBytes(32).toString("hex"));

    return sha256(
      Buffer.concat(hash_array.map((h) => Buffer.from(h as string, "hex")))
    );
  },

  get_random_key(entropy?: string) {
    return PrivateKey.fromBuffer(this.random32ByteBuffer(entropy));
  },

  get_brainPrivateKey(brainKey: string, sequence = 0) {
    if (sequence < 0) {
      throw new Error("invalid sequence");
    }
    if (brainKey.trim() === "") {
      throw new Error("empty brain key");
    }
    brainKey = key.normalize_brainKey(brainKey);
    return PrivateKey.fromBuffer(sha256(sha512(brainKey + " " + sequence)));
  },

  // Turn invisible space like characters into a single space
  normalize_brainKey(brainKey: string) {
    if (!(typeof brainKey === "string")) {
      throw new Error("string required for brainKey");
    }

    brainKey = brainKey.trim();
    if (brainKey === "") {
      throw new Error("empty brain key");
    }
    return brainKey.split(/[\t\n\v\f\r ]+/).join(" ");
  },

  // Browser entropy (unused in Electron main process; kept for API parity).
  browserEntropy() {
    return new Date().toString() + " " + Math.random().toString();
  },

  /**
   * Generate a 16-word brain key from a word dictionary.
   *
   * @param {string} dictionary - comma-separated word list. The reference
   *   library requires exactly 49,744 words; the dictionary asset is NOT
   *   bundled here, so callers must supply it (e.g. a localized word list).
   * @param {string} [entropy] - optional entropy seed.
   * @return {string} normalized brain key (space-joined words).
   */
  suggest_brain_key(
    this: KeyUtilsContext,
    dictionary = ",",
    entropy: string = this.browserEntropy()
  ) {
    const randomBuffer = this.random32ByteBuffer(entropy);

    const word_count = 16;
    const dictionary_lines = dictionary.split(",");

    if (!(dictionary_lines.length === 49744)) {
      throw new Error(
        `expecting 49744 but got ${dictionary_lines.length} dictionary words`
      );
    }

    const brainkey: string[] = [];
    const end = word_count * 2;

    for (let i = 0; i < end; i += 2) {
      // randomBuffer has 256 bits / 16 bits per word == 16 words
      const num = (randomBuffer[i]! << 8) + randomBuffer[i + 1]!;

      // convert into a number between 0 and 1 (inclusive)
      const rndMultiplier = num / Math.pow(2, 16);
      const wordIndex = Math.round(dictionary_lines.length * rndMultiplier);

      brainkey.push(dictionary_lines[wordIndex]!);
    }
    return this.normalize_brainKey(brainkey.join(" "));
  },

  // @return array of 5 legacy addresses for a pubkey string parameter.
  addresses(
    pubkey: string,
    address_prefix: string = ChainConfig.address_prefix
  ) {
    const public_key = PublicKey.fromPublicKeyString(pubkey, address_prefix)!;
    // S L O W
    const address_string = [
      Address.fromPublic(public_key, false, 0).toString(address_prefix), // btc_uncompressed
      Address.fromPublic(public_key, true, 0).toString(address_prefix), // btc_compressed
      Address.fromPublic(public_key, false, 56).toString(address_prefix), // pts_uncompressed
      Address.fromPublic(public_key, true, 56).toString(address_prefix), // pts_compressed
      public_key.toAddressString(address_prefix), // bts_short, most recent format
    ];
    return address_string;
  },
};

export { key };
export default key;
