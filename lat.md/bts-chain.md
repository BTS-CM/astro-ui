# BTS Chain

The chain-interaction layer: a local object cache subscribed to chain updates, transaction assembly and signing, brain-key login, object-id math and the protocol enums shared across the app.

This is the code path between the raw WebSocket ([[bts-ws]]) and both the serializer ([[bts-serializer]]) and the UI data layer ([[data-layer]]).

## ChainStore

[[src/bts/chain/ChainStore.js]] is a singleton cache of blockchain objects kept fresh by a chain subscription, with promise-based fetch helpers on top.

- `init` reads dynamic global properties (2.1.0), checks head time freshness, and registers `set_subscribe_callback` (retrying up to 5 times).
- `onUpdate` receives subscribed object deltas, prunes cancelled limit orders, closed call orders and expired proposals, emits events, and notifies subscribers debounced by `dispatchFrequency`.
- `getObject`/`fetchObject` resolve from cache, fetch on miss and auto-subscribe account objects; `getAccount`/`fetchFullAccount` hydrate an account with balances, orders, HTLCs, proposals, votes and vesting balances.
- `_updateObject` deep-merges account objects, replaces others, maintains every secondary index (by name, by vote id, assets, witnesses, committee members, ...) and computes 2.1.0 participation from the recent-slot bit field.
- `FetchChainObjects`/`FetchChain` wrap the cache in promises that re-resolve as updates arrive, with optional timeouts.

The `chain_store` singleton is exported through [[src/bts/chain/index.js]].

## AccountLogin

[[src/bts/chain/AccountLogin.js]] implements brain-key login: it derives owner/active/memo keys from `name + role + password`, checks them against on-chain authorities, remembers which roles matched, and adds those keys as signers on a transaction.

Derived key pairs are cached per role for the process lifetime, so changing accounts in a long session reuses earlier derivations. It depends on [[bts-chain#Object model helpers]]' `state` accessors.

## TransactionBuilder

[[src/bts/chain/TransactionBuilder.js]] is the transaction workhorse used by every page that broadcasts.

- `add_type_operation` converts a plain operation object through the serializer and appends it.
- `update_head_block`, `set_expire_seconds` and `set_required_fees` fill expiration, reference block and fees (including fee-pool handling and proposal variants).
- `finalize` serializes operations into `tr_buffer`; `id` hashes it.
- `sign` signs `chain_id || tr_buffer` with registered signers, and `broadcast` sends the signed transaction via `broadcast_transaction_with_callback`.
- `propose` wraps pending operations into a `proposal_create` operation.

## TransactionHelper

[[src/bts/chain/TransactionHelper.js]] collects small transaction utilities: unique nonces, JSON conversion of signed transactions, expiration helpers, and zero-default operation templates generated from serializer types.

## Object model helpers

Small building blocks shared by the chain, serializer and UI layers.

- [[src/bts/chain/ObjectId.js]] - the `space.type.instance` id type with 64-bit wire conversion (BigInt based).
- [[src/bts/chain/NumberUtils.js]] - decimal to implied-decimal string conversion for serialization.
- [[src/bts/chain/ChainTypes.js]] - static protocol enums: object spaces/types, implementation types, and the 78 operation ids that must stay index-aligned with [[bts-serializer#Operations]].
- [[src/bts/chain/ChainValidation.js]] - account-name, symbol and object-id validation shared by chain and serializer code.
- [[src/bts/chain/EmitterInstance.js]] - one shared EventEmitter for cache events.
- [[src/bts/chain/state.js]] - tiny closure-based `get`/`set` accessors used by AccountLogin.

## Chain store readiness

[[src/bts/chain/chainStoreReady.ts]] coordinates connection and cache lifecycles across pages.

`acquireChainStore(chain, node)` rejects testnets, initializes (or reuses) a shared ChainStore keyed by chain+node, retains the shared `Apis` connection, and returns a release function. [[stores#Node and connection stores]]' connection status invalidates the cache on close/error.

## Shared helpers

[[src/bts/common.ts]] holds small amount/formatting helpers reused across the bts layer: `humanReadableFloat`, `blockchainFloat`, `trimPrice`, `getTimeSince`, `isInvertedMarket`, `debounce`, `copyToClipboard` and `closeWSS`. Most are mirrored in [[lib#Formatting and chain helpers]].
