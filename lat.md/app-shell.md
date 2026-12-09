# App Shell

The Electron desktop shell around the Astro UI: main process, preload bridge, application menu and the webpack build that produces them.

The shell has two responsibilities: serve the statically built site to a sandboxed renderer, and expose the small set of privileged operations the renderer cannot do itself (Node crypto, TCP pings, faucet calls, block polling, deep links).

## Electron main process

[[src/background.js]] is the Electron entry point: it creates the BrowserWindow, registers the `file:` protocol, owns the tray icon, and registers every IPC handler.

### Window and tray lifecycle

Window creation follows the same script on every platform, with small OS-specific differences at startup.

- `createWindow` builds a sandboxed `BrowserWindow` (context isolation on, node integration off, `src/preload.js` as preload), loads `file://index.html`, maximizes it and denies `window.open`.
- A tray icon with a Show App / Quit context menu is created, and clicking it restores and focuses the window.
- `Alt+Left` is registered as a global back shortcut and unregistered on quit.
- On Windows/Linux the app takes a single-instance lock; macOS uses the usual `window-all-closed` and `activate` handlers.

### File protocol handler

The `file:` scheme is registered as privileged (standard, secure, fetch-capable) and handled manually so `file://index.html` can serve the whole `astroDist` tree with correct MIME types.

- Requests are URL-decoded, anchored to `astroDist` (development: app path; packaged: resources path), and guarded against path traversal and `~` segments.
- Missing exact paths fall back to `index.html` for directory URLs and `.html` for extensionless routes, matching Astro's `build.format: 'file'` output.
- Pagefind and `_astro` asset requests that arrive nested under a polluted host path are re-anchored as a miss-only fallback, and `.pagefind` wasm files are served as `application/wasm`.
- The handler is duplicated in the win32/linux and macOS branches; both copies behave identically.

### IPC surface

The renderer reaches these handlers through the preload bridge ([[src/preload.js]]); they are grouped by capability.

- **Live blocks** - `requestBlocks` / `stopBlocks` run a polling loop (4.2 s per block) that pushes `blockResponse` events; this exists only for the testnet because mainnet uses a renderer-side subscription ([[data-layer#Live subscriptions]]).
- **Keys and accounts** - `genKey` returns a random WIF; `generatePasswordKeys` derives owner/active/memo public keys from name+role+password with the correct chain prefix; `genAccount` builds either a lifetime-member account object or a faucet registration payload, optionally overriding the referrer with the top monthly donator.
- **Blind accounts** - brain-key suggestion, key derivation from brain key or WIF, and AES encrypt/decrypt all run here because [[bts-ecc]] needs Node `Buffer`; see [[stores#Blind accounts]] for the renderer side.
- **Transactions** - `calculateOperationFees`, `generateDeepLink`, `generateTotpDeepLink` and `generateQRContents` build unsigned transactions against a node and return fees, Beet deep-link payloads or QR contents ([[lib#Deep links]], [[lib#QR codes]]).
- **Network** - `ping` measures TCP latency to a node URL with a 5 s timeout; `openURL` opens only allowlisted domains externally; `faucetRegistration` posts new-account requests to the xbts faucet.
- **Localized chrome** - `setWindowTitle`, `setTrayTooltip`, `setNotificationTitle` and `setMenuLabels` update OS-level UI strings pushed from the renderer once i18n has loaded ([[i18n#Window and OS chrome]]); `notify` shows a desktop notification.

## Preload bridge

[[src/preload.js]] exposes exactly one global, `window.electron`, via `contextBridge`.

Each method is a thin `ipcRenderer.send`/`invoke` wrapper around the handlers above, so the renderer never sees Node or Electron objects. The bridge is the contract between the two processes; keep it in sync with the main-process handlers.

## Application menu

[[src/lib/applicationMenu.js]] builds the View menu (Send to tray, Reload, Dev tools), with labels that default to English but are replaced by localized strings pushed from the renderer through the `setMenuLabels` channel.

## Build and dev scripts

The Electron bundles are built with webpack from the project root.

- [[build/webpack.main.config.js]] bundles `src/background.js` to `app/background.js` targeting `electron-main`, externalizing node modules (except `@babel/runtime`).
- [[build/webpack.preload.config.js]] bundles `src/preload.js` to `app/preload.js` targeting `electron-preload`.
- [[build/start.js]] runs both compilers in watch mode and spawns Electron once both first builds succeed; closing Electron stops the watchers.
- npm scripts wire this together: `start` (dev Electron), `compile` (production webpack), `dist:*` (electron-builder installers), `build:astro` and `dev` (Astro).

## Astro configuration

[[astro.config.mjs]] configures the web build: React and Starlight integrations, `outDir: ./astroDist`, `publicDir: ./src/data`, `build.format: 'file'`, and Tailwind through Vite.

The Starlight sidebar mirrors the documentation tree under `src/content/docs`.
