# BTS WebSocket

The in-repo port of the bitsharesjs-ws transport layer: a single shared Graphene RPC connection over WebSocket, the JSON-RPC socket beneath it, and a failover/latency manager.

These modules let the renderer talk to BitShares nodes without depending on the external bitsharesjs library, and they add reference counting so dozens of concurrent data fetchers can share one socket safely.

## ApiInstances

[[src/bts/ws/ApiInstances.ts]] owns the process-wide `Apis` singleton: `instance()` returns it, opens or reuses the connection, and every caller must eventually `close()`.

Two deliberate deviations from the reference library make the singleton safe for the app's open-per-call pattern (documented at length in the file header):

- **Idempotent connect** - `doConnect` reuses the existing socket and `init_promise` when the URL and optional API flags (crypto, orders) match, so concurrent callers never race a fresh socket.
- **Reference-counted close** - `instance()` increments a holder count; `close()` releases one holder and schedules a 5 s idle teardown only when the count reaches zero. `destroy()`/`reset()` force an immediate teardown.

`init` also logs in, initializes the database, network broadcast, history (and optionally orders/crypto) APIs, reads the chain id into [[bts-ws#ChainConfig]], wires reconnect/close callbacks, and performs a best-effort handshake for the optional `custom_operations` plugin used by trollbox and forum storage. Lazy proxies (`db_api()`, `network_api()`, ...) wait for `init_promise` before executing so callers never dispatch on a half-open socket.

## RPC method types

[[src/types/rpc.ts]] holds the typed RPC contracts: each node API interface declares the methods the app calls as ordered `exec` overloads, followed by a generic fallback for dynamic method names.

Overloads resolve in declaration order, so a literal call like `db_api().exec("get_ticker", [base, quote])` returns `MarketTicker`, while a dynamic method name (or an explicit type argument) falls back to the untyped JSON-RPC boundary. Result shapes themselves live in [[architecture#Chain domain types]].

## ChainWebSocket

[[src/bts/ws/ChainWebSocket.ts]] is the JSON-RPC socket: it frames requests as `{method: "call", params, id}`, matches responses back to pending promises by id, and dispatches subscription notices to registered callbacks.

- `call` rejects when the socket is not open, registers callbacks for subscription methods (`set_subscribe_callback`, `subscribe_to_market`, `broadcast_transaction_with_callback`, ...), and tracks unsubscribe requests.
- `onClose` rejects every in-flight call with "connection closed" instead of leaving promises hanging.
- A 5 s keepalive timer sends a ping through `keepAliveCb` and terminates the socket when no traffic arrives for twice the send window.

## GrapheneApi

[[src/bts/ws/GrapheneApi.ts]] wraps one named node API: `init()` looks up its numeric id, `exec(method, params)` forwards calls to the socket. Errors from `init` propagate on purpose so a restricted node surfaces as a real failure rather than an undefined chain id.

## ChainConfig

[[src/bts/ws/ChainConfig.ts]] holds network parameters shared by the ECC and serializer layers: address prefix, core asset, expiration windows, and the known BitShares/Test chain ids.

`setChainId` is called after connecting and switches the prefix (`BTS` or `TEST`) so key strings render for the right network.

## ConnectionManager

[[src/bts/ws/ConnectionManager.ts]] ports the reference failover manager.

It builds its URL list from [[src/config/chains.ts]], connects through the shared `Apis`, falls back to the next node on failure, and can rank all nodes by login latency (`checkConnections`). It is used where explicit failover behaviour is needed rather than a plain `Apis.instance` call.
