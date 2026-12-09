# BTS Serializer

The binary wire format of the BitShares protocol: field schemas for every operation and transaction, the type registry that encodes them, and the byte buffer they are written into.

Everything broadcast to the chain passes through here ([[bts-chain#TransactionBuilder]]), and custom plugin payloads for the trollbox and forum are packed here too.

## ByteBuffer

[[src/bts/serializer/ByteBuffer.js]] is a minimal Buffer-backed replacement for the `bytebuffer` npm package.

It handles little-endian reads/writes for 8/16/32/64-bit integers (64-bit via BigInt), LEB128 varint32/varint64, append/flip/copy and hex/binary export. It auto-grows and is the only byte sink the serializer uses.

## Serializer core

[[src/bts/serializer/serializer.js]] builds a field-by-field codec from a schema object.

`fromByteBuffer`/`appendByteBuffer` read and write in declared key order, while `fromObject`/`toObject` convert between plain objects and converted values. Errors are wrapped with field context through [[src/bts/serializer/error_with_cause.js]].

## Validation

[[src/bts/serializer/SerializerValidation.js]] supplies the checks used by every type: required/empty checks, array and object-id validation, 64-bit overflow protection (BigInt), protocol vs implementation vs relative object types resolved against [[bts-chain#Object model helpers]]' ChainTypes, and string/number coercions.

## Types registry

[[src/bts/serializer/types.js]] defines the composable wire types implemented by the serializer.

It covers scalars (`uint8`, `uint16`, `uint32`, `varint32`, `int64`, `uint64`), `string`, `bytes`, `bool`, `void`, `time_point_sec`, collections (`array`, `set`, `fixed_array`, `map`, `optional`, `extension`, `static_variant`), ids (`protocol_id_type`, `object_id_type`, `vote_id`), `public_key` and `address`. Each type implements `fromByteBuffer`, `appendByteBuffer`, `fromObject`, `toObject` and optionally `compare`/`nosort` used for deterministic collection ordering.

## Operations

[[src/bts/serializer/operations.js]] is the generated protocol catalogue.

It defines fee parameter types, all 78 operation schemas (`transfer` through `limit_order_update`) with their supporting structures (authority, account options, asset options, price feed, chain parameters, vesting initializers, restrictions, stealth outputs, ...), and the transaction envelopes `transaction`, `signed_transaction`, `processed_transaction`, `signed_block` and `op_wrapper`. The `operation` static variant is filled at the bottom of the file with `operation.st_operations`; its index order must match [[src/bts/chain/ChainTypes.js]]'s operation ids.

## Custom plugin operations

[[src/bts/serializer/customOperations.js]] encodes the `custom_operations` plugin payloads used by the trollbox and forum.

It provides an account storage map static variant plus pack/unpack helpers for message keys and JSON message bodies (`buildTrollboxData`, `buildForumTopicData`, `buildForumReplyData`) and their tolerant decoders (`decodeTrollboxValue`, `decodeForumValue`). It enforces size caps (storage keys, message bytes against the chain's max transaction size) and normalizes legacy payload versions.

## Support modules

Smaller helpers that complete the serializer package.

- [[src/bts/serializer/FastParser.js]] - fast read/write helpers for fixed-size data, public keys, ripemd160 hashes and `time_point_sec`.
- [[src/bts/serializer/convert.js]] - wraps a type with `fromHex`/`toHex`/`fromBuffer`/`toBuffer`/binary conveniences.
- [[src/bts/serializer/precision.js]] - converts between human decimal amounts and fixed-point chain integers using an asset's precision.
- [[src/bts/serializer/template.js]] - developer helper that prints zero-default and copy-paste forms of an operation.
- [[src/bts/serializer/index.js]] - package barrel re-exporting the serializer, types, validation, precision and helpers.
