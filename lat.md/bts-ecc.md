# BTS ECC

Elliptic-curve cryptography for the BitShares protocol: secp256k1 keys, compact signatures, hashing, AES payloads and brain-key utilities.

Implemented on top of `@noble/curves` and `@noble/hashes` (no native binaries), but byte-compatible with the original bitsharesjs output so keys, WIFs, addresses and signatures interoperate with the chain. Everything here runs in environments with Node's `Buffer` - in Electron that means the main process behind IPC ([[app-shell#Electron main process#IPC surface]]), not the sandboxed renderer.

## Private keys

[[src/bts/ecc/PrivateKey.ts]] wraps a secp256k1 scalar with import/export and derivation:

- `fromWif`/`toWif` implement the Graphene WIF (version byte 0x80, double-sha256 checksum, base58).
- `fromSeed` hashes a string seed with sha256; `fromBuffer` validates a 32-byte hex buffer.
- `toPublicKey` derives and caches the matching [[bts-ecc#Public keys]] point.
- `get_shared_secret` performs ECDH for memo encryption.
- `child(offset)` deterministically derives a child key from the public key and an offset string.

## Public keys

[[src/bts/ecc/PublicKey.ts]] wraps a curve point with every string form the ecosystem uses.

It covers compressed/uncompressed buffers, `prefix + base58(pubkey + checksum)` public key strings, blockchain addresses, PTS-style addresses, and child derivation mirroring `PrivateKey.child`. `fromStringOrThrow` validates the chain prefix and checksum and is the standard parser for user-supplied keys.

## Signatures

Three layers cooperate to produce Graphene's 65-byte compact signatures:

- [[src/bts/ecc/ecdsa.ts]] - the signing/verification shim over @noble/curves (`sign`, `verify`, `verifyRaw`, `recoverPubKey`, `calcPubKeyRecoveryParam`) plus the constants `CURVE_N` and `curve`.
- [[src/bts/ecc/ecsignature.ts]] - the plain `(r, s)` pair with compact, DER and script encodings.
- [[src/bts/ecc/signature.ts]] - the chain-level `Signature`: header byte (recovery id + compression flag + 27), sign/verify helpers, and public-key recovery from a signed buffer.

## Hashing

[[src/bts/ecc/hash.ts]] is the single hash dependency of the ECC layer: `sha1`, `sha256`, `sha512`, `ripemd160` and `HmacSHA256`, each returning Buffers and optionally encoding the digest.

Bitcoin-style constructions elsewhere in this layer compose these.

## AES encryption

[[src/bts/ecc/Aes.ts]] provides AES-256-CBC with PKCS7 padding for memo and blind-account payloads.

It offers seed/sha512 constructors, raw buffer encrypt/decrypt, hex and text conveniences, and the checksummed ECDH variants used for memos. It is byte-compatible with the crypto-js output of the reference library while using Node's `crypto` internally.

## Addresses

[[src/bts/ecc/address.ts]] implements the short address type used by the serializer: ripemd160-of-sha512 public keys, version-byte PTS addresses, and base58 string forms with checksums. The prefix comes from [[bts-ws#ChainConfig]].

## Key utilities

[[src/bts/ecc/key.ts]] (`key`) is the high-level helpers module:

- `aes_checksum`/`aes_private` derive a password-based AES key with an iterated sha256 work factor and verify it later.
- `random32ByteBuffer`/`get_random_key` mix entropy with hashing for secure random keys.
- `get_brainPrivateKey`/`normalize_brainKey` derive keys from brain keys.
- `suggest_brain_key` maps random bytes onto the Graphene dictionary to produce a 16-word brain key.
- `addresses` builds the legacy multi-format address list.

## Type guards and barrel

[[src/bts/ecc/enforce_types.ts]] is the small runtime type guard used by the signature code, and [[src/bts/ecc/index.ts]] re-exports the whole layer (`PrivateKey`, `PublicKey`, `Address`, `Aes`, `Signature`, `ECSignature`, `key`) as the package entry point.
