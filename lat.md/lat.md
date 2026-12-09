# Bitshares Astro UI

Desktop and web UI for the BitShares blockchain: Astro static site with React islands, wrapped in an Electron shell, speaking Graphene RPC over WebSocket.

This directory is the project knowledge graph. Start with [[architecture]] for the big picture, then follow the domain documents.

## Domain documents

Each document owns one domain of the codebase and links back into the source.

- [[architecture]] - rendering model, routing, data flow, chains, build and packaging.
- [[app-shell]] - Electron main process, preload bridge, menus, IPC surface, build scripts.
- [[bts-ws]] - WebSocket transport: shared API singleton, RPC socket, failover manager.
- [[bts-chain]] - chain state cache, transactions, account login, object ids, protocol enums.
- [[bts-ecc]] - elliptic-curve keys, signatures, hashing, AES, brain keys.
- [[bts-serializer]] - binary wire format for operations, transactions and custom plugin payloads.
- [[data-layer]] - nanoquery data fetchers, live subscriptions and React hooks over the chain.
- [[stores]] - persistent client state (nanostores + localStorage).
- [[ui-components]] - React components, layout, pages and the shadcn-style primitive set.
- [[lib]] - shared helpers: formatting, market math, airdrop algorithms, forum/trollbox, theming.
- [[i18n]] - locale registry, namespace loading and translation workflow.
- [[data-pipeline]] - build-time chain data fetch scripts and Astro content collections.

## Conventions

Source files tie back to these documents with `// @lat: [[section-id]]` comments placed directly above the function, component, hook or class they describe. Sections here link to code symbols with `[[path/to/file.ts#symbol]]`, so the graph is navigable in both directions.
