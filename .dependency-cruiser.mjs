/**
 * dependency-cruiser configuration.
 *
 * Enforces the app's layering and flags unresolvable imports and runtime
 * dependencies on devDependencies. Type-only imports are ignored
 * (`tsPreCompilationDeps: false`) because they have no runtime effect; set it
 * to true for a stricter type-level cycle check.
 *
 * Run with: npm run depcruise
 */
/** @type {import("dependency-cruiser").IConfiguration} */
export default {
	forbidden: [
		{
			name: "no-circular",
			severity: "error",
			comment: "Circular dependencies make modules hard to reason about.",
			from: {},
			to: { circular: true },
		},
		{
			name: "not-to-unresolvable",
			severity: "error",
			comment: "Import points at a module that cannot be resolved.",
			from: {},
			to: { couldNotResolve: true, pathNot: "^astro:" },
		},
		{
			name: "no-dev-deps",
			severity: "error",
			comment: "Runtime code must not depend on devDependencies.",
			from: { path: "^src" },
			to: { dependencyTypes: ["npm-dev"], pathNot: "node_modules/electron/" },
		},
		{
			name: "types-are-leaves",
			severity: "error",
			comment: "src/types must not import runtime modules.",
			from: { path: "^src/types/" },
			to: { path: "^src/", pathNot: "^src/types/" },
		},
		{
			name: "bts-does-not-depend-on-ui",
			severity: "error",
			comment:
				"The chain layer stays independent of UI layers (lib may depend on bts, not the other way around).",
			from: { path: "^src/bts/" },
			// Accepted exceptions (documented, not UI code):
			//  - customOperations imports pure content validators from lib
			//    (attachment/forum shape checks); moving them below bts would be a
			//    large refactor across many consumers;
			//  - chainStoreReady subscribes to the connection-status atom for cache
			//    invalidation - a state store, not a UI layer.
			to: {
				path: "^src/(components|hooks|stores|pages|lib)/",
				pathNot: ["^src/lib/(forumPost|trollboxAttach)\\.ts$", "^src/stores/connection\\.ts$"],
			},
		},
		{
			name: "lib-does-not-depend-on-ui",
			severity: "error",
			comment: "Library helpers must not depend on components or pages.",
			from: { path: "^src/lib/" },
			to: { path: "^src/(components|pages)/" },
		},
		{
			name: "components-do-not-depend-on-pages",
			severity: "error",
			comment: "Pages are entry points; components must not import them.",
			from: { path: "^src/components/" },
			to: { path: "^src/pages/" },
		},
	],
	options: {
		doNotFollow: { path: "node_modules" },
		exclude: {
			path: "(^bitshares-core-develop/|^_REFERENCE_OLD_CODE/|^app/|^astroDist/|^dist/|^build/|^public/)",
		},
		tsConfig: { fileName: "tsconfig.json" },
		tsPreCompilationDeps: false,
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["import", "require", "node", "default"],
		},
		reporterOptions: {
			text: { highlightFocused: true },
		},
	},
};
