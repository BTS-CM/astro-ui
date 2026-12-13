// Public entry point for the theme store. Implementation lives in
// ./customTheme/: types, built-in presets, accent resolvers and the
// persistent store with its actions. Kept as a file (with an explicit .ts
// import path used across the app) that re-exports the folder barrel.
export * from "./customTheme/index.ts";
