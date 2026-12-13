// Public entry point for the operation beautifiers. Implementation lives in
// ./beautify/: shared types and helpers, one formatter per operation family,
// and the operation-id registry that dispatches to them.
export { default } from "./beautify/index.ts";
