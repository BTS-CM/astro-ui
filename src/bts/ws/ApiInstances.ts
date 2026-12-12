import ChainWebSocket from "./ChainWebSocket";
import GrapheneApi from "./GrapheneApi";
import ChainConfig from "./ChainConfig";
import type {
  CryptoApi,
  DatabaseApi,
  HistoryApi,
  LazyApi,
  NetworkApi,
  OrdersApi,
} from "@/types/rpc";

export type { LazyApi };

// Faithful port of bitsharesjs-ws `src/ApiInstances.js`.
//
// The reference library is built around a single, long-lived, shared
// connection. This app, however, calls `Apis.instance(node, true, ...)`
// from ~40 different nanoeffect fetchers, many of them *concurrently*, and
// each one calls `currentAPI.close()` when it is done. The literal
// reference implementation cannot survive that usage pattern: every
// `instance(node, true)` would tear down the shared singleton socket and
// replace it with a brand new one, racing the in-flight `init_promise` and
// producing `websocket state error:0` (calls dispatched while the new
// socket was still CONNECTING) and cascading `-32601 Method not found`
// errors (calls dispatched against an abandoned/half-initialized socket).
//
// The two behavior-preserving deviations below make the singleton safe for
// the app's open-per-call pattern:
//
//  1. `connect()` is idempotent. If we are already connecting to or
//     connected with the same URL + api flags, it reuses the existing
//     `init_promise`/`ws_rpc` instead of opening a new socket. This keeps a
//     single shared connection for every concurrent caller.
//
//  2. `close()` is reference-counted. Each `instance()` call bumps a
//     counter; `close()` only actually tears the underlying socket down
//     once the last holder has released it (after a short idle grace period
//     so back-to-back callers reuse the same socket). A caller's
//     `currentAPI.close()` therefore never kills a sibling's in-flight
//     request. `reset()` / `destroy()` perform a hard teardown.

var autoReconnect = false; // by default don't use reconnecting-websocket

/** API flags accepted by `instance()`/`reset()`. */
export interface OptionalApis {
  enableCrypto?: boolean;
  enableOrders?: boolean;
  /** Accepted for compatibility with callers; not inspected by apiFlags. */
  enableDatabase?: boolean;
  [key: string]: unknown;
}

/** Receives connection lifecycle updates ("open", "closed", "reconnect", ...). */
export type RpcStatusCallback = (status: string) => void;
/**
 * Invoked once when the underlying socket closes, without arguments. The
 * `never[]` rest parameter keeps error-aware handlers `(error: Error) => ...`
 * assignable while making it clear that no argument is ever supplied.
 */
export type CloseCallback = (...args: never[]) => void;

/**
 * The database/network/... API handle. Calls are dispatched lazily once the
 * shared connection is initialized. The RPC payload is dynamic JSON, so
 * `exec` defaults to `any` at this boundary; callers that know the shape pass
 * a type argument (see ChainStore).
 */
/** Handle for the optional `custom_operations` plugin API. */
export interface CustomOperationsApi {
  exec<T = unknown>(method: string, args: unknown[]): Promise<T>;
  isAvailable(): Promise<boolean>;
}

var Apis: ReturnType<typeof newApis> | null = null;
var statusCb: RpcStatusCallback | null = null;

// @lat: [[bts-ws#ApiInstances]]
export const setRpcConnectionStatusCallback = (callback: RpcStatusCallback | null) => {
  statusCb = callback;
  if (Apis) Apis.setRpcConnectionStatusCallback(callback);
};

// @lat: [[bts-ws#ApiInstances]]
export const setAutoReconnect = (auto: boolean) => {
  autoReconnect = auto;
};

// @lat: [[bts-ws#ApiInstances]]
export const reset = (
  cs: string = "ws://localhost:8090",
  connect: boolean,
  connectTimeout: number = 4000,
  optionalApis: OptionalApis,
  closeCb: CloseCallback | null
) => {
  return destroy().then(() => {
    Apis = newApis(cs, !!connect, connectTimeout, optionalApis, closeCb);
    Apis.setRpcConnectionStatusCallback(statusCb);
    if (connect) Apis.connect(cs, connectTimeout, optionalApis, closeCb);
    return Apis;
  });
};

// @lat: [[bts-ws#ApiInstances]]
export const instance = (
  cs: string = "ws://localhost:8090",
  connect: boolean = false,
  connectTimeout: number = 4000,
  optionalApis: OptionalApis = { enableCrypto: false, enableOrders: false },
  closeCb: CloseCallback | null = null
) => {
  if (!Apis) {
    Apis = newApis(cs, !!connect, connectTimeout, optionalApis, closeCb);
    Apis.setRpcConnectionStatusCallback(statusCb);
  }

  if (connect) {
    Apis.connect(cs, connectTimeout, optionalApis, closeCb);
  }

  // Track this caller as a holder of the shared connection.
  Apis.retain();

  if (closeCb) Apis.closeCb = closeCb;
  return Apis;
};

// @lat: [[bts-ws#ApiInstances]]
export const chainId = () => {
  return instance().chain_id;
};

// @lat: [[bts-ws#ApiInstances]]
// Refcounted release. Mirrors the reference `Apis.close()` from the caller's
// point of view (it releases *this* caller's* connection), but does not
// tear the shared socket down while other holders still need it.
export const close = async () => {
  if (Apis) {
    Apis.release();
  }
};

// @lat: [[bts-ws#ApiInstances]]
// Force a hard teardown of the underlying socket and clear the singleton.
// Used by `reset()` and for explicit full shutdown.
export const destroy = async () => {
  if (Apis) {
    Apis.cancelScheduledClose();
    await Apis.hardClose();
    Apis = null;
  }
};

// @lat: [[bts-ws#ApiInstances]]
const get = (name: string): LazyApi =>
  new Proxy([] as unknown[], {
    get: (_, method) => (...args: unknown[]) =>
      (Apis as typeof Apis & Record<string, LazyApi>)[name]!.exec(
        method as string,
        [...args]
      ),
  }) as LazyApi & unknown[];

export const db = get("_db");
export const network = get("_net");
export const history = get("_hist");
export const crypto = get("_crypt");
export const orders = get("_orders");

// @lat: [[bts-ws#ApiInstances]]
const newApis = (
  cs: string,
  shouldConnect: boolean,
  connectTimeout: number,
  optionalApis: OptionalApis,
  closeCb: CloseCallback | null
) => {
  const state = {
    url: cs,
    ws_rpc: null as ChainWebSocket | null,
    statusCb: null as RpcStatusCallback | null,
    init_promise: null as Promise<unknown> | null,
    chain_id: null as string | null,
    _db: null as GrapheneApi | null,
    _net: null as GrapheneApi | null,
    _hist: null as GrapheneApi | null,
    _crypt: null as GrapheneApi | null,
    _orders: null as GrapheneApi | null,
    // Best-effort handle for the optional `custom_operations` plugin API
    // (trollbox storage). Null when the node does not offer it — never
    // rejects the shared init promise.
    _custom_ops: null as GrapheneApi | null,
    _custom_ops_available: false as boolean,
    _custom_ops_init: null as Promise<boolean> | null,
    closeCb: closeCb,
    refs: 0,
    destroyed: false,
    _idleTimer: null as ReturnType<typeof setTimeout> | null,
    _optionalApis: optionalApis,
  };

  const apiFlags = (o: OptionalApis = {}) => ({
    enableCrypto: !!o.enableCrypto,
    enableOrders: !!o.enableOrders,
  });

  // Best-effort handshake for the optional `custom_operations` plugin API
  // (trollbox storage reads). Resolves in all cases: on success
  // `state._custom_ops` holds the API and `_custom_ops_available` is true;
  // on nodes without the plugin both stay falsy and callers get a clear
  // "not available on this node" error from custom_operations_api().
  const initCustomOps = (): Promise<boolean> | null => {
    state._custom_ops = null;
    state._custom_ops_available = false;
    if (!state.ws_rpc || state.destroyed) {
      state._custom_ops_init = Promise.resolve(false);
      return state._custom_ops_init;
    }
    const api = new GrapheneApi(state.ws_rpc, "custom_operations");
    state._custom_ops_init = api
      .init()
      .then(() => {
        if (!state.ws_rpc || state.destroyed) return false;
        state._custom_ops = api;
        state._custom_ops_available = true;
        return true;
      })
      .catch(() => {
        state._custom_ops = null;
        state._custom_ops_available = false;
        return false;
      });
    return state._custom_ops_init;
  };

  const doConnect = (
    connectUrl?: string | null,
    connTimeout: number = 4000,
    opts: OptionalApis = { enableCrypto: false, enableOrders: false },
    cb: CloseCallback | null = null
  ): Promise<unknown> | null => {
    state._optionalApis = opts;

    // A no-arg `.connect()` (or any call without a URL) should reuse the
    // already-configured `state.url` rather than open a `ChainWebSocket(undefined)`.
    if (connectUrl == null) connectUrl = state.url;

    // Idempotent: reuse the existing socket/init when connecting to the
    // same URL with the same optional apis. This is the core fix for the
    // "websocket state error:0" / "-32601 Method not found" races.
    const f = apiFlags(opts);
    const cur = apiFlags(state._optionalApis);
    if (
      state.ws_rpc &&
      state.url === connectUrl &&
      state.init_promise &&
      !state.destroyed &&
      f.enableCrypto === cur.enableCrypto &&
      f.enableOrders === cur.enableOrders
    ) {
      return state.init_promise;
    }

    state.url = connectUrl;
    let rpc_user = "",
      rpc_password = "";
    if (
      typeof (globalThis as { window?: WindowLike }).window !== "undefined" &&
      (globalThis as { window?: WindowLike }).window!.location &&
      (globalThis as { window?: WindowLike }).window!.location!.protocol ===
        "https:" &&
      connectUrl.indexOf("wss://") < 0
    ) {
      throw new Error("Secure domains require wss connection");
    }

    if (state.ws_rpc) {
      state.ws_rpc.statusCb = null;
      state.ws_rpc.keepAliveCb = null;
      state.ws_rpc.on_close = null;
      state.ws_rpc.on_reconnect = null;
      // Best-effort: drop the prior socket (e.g. switching nodes).
      try {
        state.ws_rpc.close();
      } catch (e) {
        /* ignore */
      }
      state.ws_rpc = null;
    }

    state.destroyed = false;

    state.ws_rpc = new ChainWebSocket(
      connectUrl,
      state.statusCb,
      connTimeout,
      autoReconnect,
      (closed: boolean) => {
        if (state._db && !closed) {
          state._db.exec("get_objects", [["2.1.0"]]).catch(() => {});
        }
      }
    );

    state.init_promise = state.ws_rpc
      .login(rpc_user, rpc_password)
      .then(() => {
        // The connection may have been closed/replaced while login was in
        // flight. Bail out rather than touching a null ws_rpc.
        if (!state.ws_rpc || state.destroyed) return;

        state._db = new GrapheneApi(state.ws_rpc, "database");
        state._net = new GrapheneApi(state.ws_rpc, "network_broadcast");
        state._hist = new GrapheneApi(state.ws_rpc, "history");
        if (opts.enableOrders)
          state._orders = new GrapheneApi(state.ws_rpc, "orders");
        if (opts.enableCrypto)
          state._crypt = new GrapheneApi(state.ws_rpc, "crypto");

        var db_promise = state._db.init().then(() => {
          return state._db!.exec("get_chain_id", []).then((_chain_id) => {
            state.chain_id = _chain_id as string;
            return ChainConfig.setChainId(_chain_id as string);
          });
        });

        state.ws_rpc.on_reconnect = () => {
          if (!state.ws_rpc || state.destroyed) return;
          state.ws_rpc.login("", "").then(() => {
            state._db!.init().then(() => {
              if (state.statusCb) state.statusCb("reconnect");
            });
            state._net!.init();
            state._hist!.init();
            if (opts.enableOrders) state._orders!.init();
            if (opts.enableCrypto) state._crypt!.init();
            initCustomOps();
          });
        };
        state.ws_rpc.on_close = () => {
          // Natural socket close: mark destroyed so the next connect opens
          // a fresh socket, and notify the close callback.
          state.destroyed = true;
          if (state.closeCb) {
            const c = state.closeCb;
            state.closeCb = null;
            c();
          }
        };

        let initPromises: Promise<unknown>[] = [
          db_promise,
          state._net.init(),
          state._hist.init(),
        ];

        if (opts.enableOrders) initPromises.push(state._orders!.init());
        if (opts.enableCrypto) initPromises.push(state._crypt!.init());
        // Best-effort: most public nodes do not run the custom_operations
        // plugin. A rejection here must never break the shared connection,
        // so this promise is kept separate from initPromises.
        initCustomOps();
        return Promise.all(initPromises);
      })
      .catch((err: unknown) => {
        console.error(
          connectUrl,
          "Failed to initialize with error",
          err && (err as { message?: string }).message
        );
        return Promise.resolve().then(() => {
          throw err;
        });
      });

    return state.init_promise;
  };

  const hardClose = async () => {
    state.destroyed = true;
    if (
      state.ws_rpc &&
      state.ws_rpc.ws &&
      state.ws_rpc.ws.readyState === 1
    ) {
      await state.ws_rpc.close();
    }
    state.ws_rpc = null;
    state.init_promise = null;
    state._db = null;
    state._net = null;
    state._hist = null;
    state._crypt = null;
    state._orders = null;
    state._custom_ops = null;
    state._custom_ops_available = false;
    state._custom_ops_init = null;
    state.refs = 0;
    state._idleTimer = null;
  };

  // When the last holder releases the connection we don't tear the socket
  // down immediately. Instead we wait a short grace period: if another
  // caller grabs the connection in the meantime (the normal case, since the
  // nanoeffects run back-to-back) the existing socket is reused and no
  // reconnect is needed. If the connection stays idle, it is closed so we
  // don't leak sockets. A natural `on_close` from the node sets
  // `state.destroyed` so the next `connect()` opens a fresh socket.
  const IDLE_CLOSE_MS = 5000;
  const scheduleClose = () => {
    if (state._idleTimer) return;
    state._idleTimer = setTimeout(() => {
      state._idleTimer = null;
      if (state.refs <= 0) {
        hardClose();
      }
    }, IDLE_CLOSE_MS);
  };
  const cancelScheduledClose = () => {
    if (state._idleTimer) {
      clearTimeout(state._idleTimer);
      state._idleTimer = null;
    }
  };

  // Lazy getter that waits for init_promise before invoking `.exec`, so
  // callers that don't await init_promise themselves stay race-free.
  type ApiKey = "_db" | "_net" | "_hist" | "_crypt" | "_orders";
  const lazyApi = <Api>(key: ApiKey): Api =>
    new Proxy({}, {
      get: (_, prop) => {
        if (prop === "exec") {
          return <T,>(method: string, args: unknown[]): Promise<T> =>
            (state.init_promise || Promise.resolve()).then(() => {
              const api = state[key];
              if (!api) {
                throw new Error(`${key} API not available`);
              }
              return api.exec<T>(method, args);
            });
        }
        return (...a: unknown[]) => {
          const api = state[key];
          if (api && typeof api[prop as keyof GrapheneApi] === "function") {
            return (api[prop as keyof GrapheneApi] as (...args: unknown[]) => unknown)(
              ...a
            );
          }
          return api ? api[prop as keyof GrapheneApi] : undefined;
        };
      },
    }) as Api;

  return {
    retain: () => {
      // Grabbing the connection cancels any pending idle teardown.
      cancelScheduledClose();
      state.refs += 1;
      return state.refs;
    },
    release: () => {
      state.refs = Math.max(0, state.refs - 1);
      // Once the last holder lets go, schedule a graceful idle close so we
      // don't keep a socket open forever, but allow immediate reuse.
      if (state.refs <= 0) scheduleClose();
      return state.refs;
    },
    cancelScheduledClose,
    // NOTE: `close` here is the refcounted release. The hard teardown is
    // `hardClose` (used by destroy()/reset()). Callers invoke
    // `currentAPI.close()`, which must NOT kill siblings' sockets.
    close: function () {
      return this.release();
    },
    hardClose,
    connect: doConnect,
    db_api: () => lazyApi<DatabaseApi>("_db"),
    network_api: () => lazyApi<NetworkApi>("_net"),
    history_api: () => lazyApi<HistoryApi>("_hist"),
    crypto_api: () => lazyApi<CryptoApi>("_crypt"),
    orders_api: () => lazyApi<OrdersApi>("_orders"),
    // Optional trollbox storage API. Like lazyApi, this waits for the
    // shared init_promise FIRST — otherwise exec() could run before the
    // login roundtrip has even created the best-effort handshake promise,
    // falsely reporting "not available on this node" on every fresh
    // connection. Genuine init failures propagate as connection errors.
    custom_operations_api: (): CustomOperationsApi => ({
      exec: <T,>(method: string, args: unknown[]): Promise<T> =>
        (state.init_promise || Promise.resolve())
          .then(() => state._custom_ops_init || Promise.resolve(false))
          .then(() => {
            if (!state._custom_ops) {
              throw new Error(
                `custom_operations API not available on this node (${state.url})`
              );
            }
            return state._custom_ops.exec<T>(method, args);
          }),
      // Resolves true when the connected node runs the plugin.
      isAvailable: (): Promise<boolean> =>
        (state.init_promise || Promise.resolve())
          .then(() => state._custom_ops_init || Promise.resolve(false))
          .then(() => state._custom_ops_available),
    }),
    setRpcConnectionStatusCallback: (callback: RpcStatusCallback | null) =>
      (state.statusCb = callback),
    get chain_id() {
      return state.chain_id;
    },
    get init_promise() {
      return state.init_promise;
    },
    get closeCb() {
      return state.closeCb;
    },
    set closeCb(cb: CloseCallback | null) {
      state.closeCb = cb;
    },
  };
};

/** Minimal `window` shape needed for the secure-origin check. */
interface WindowLike {
  location?: { protocol?: string };
}

/** The shared API handle returned by `instance()`. */
export type BtsApi = ReturnType<typeof instance>;

const ApisExport = {
  instance,
  setRpcConnectionStatusCallback,
  setAutoReconnect,
  reset,
  chainId,
  close,
  destroy,
  db,
  network,
  history,
  crypto,
  orders,
};

export default ApisExport;
