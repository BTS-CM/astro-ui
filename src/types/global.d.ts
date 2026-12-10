// Ambient declarations for non-code imports.
// resolveJsonModule is intentionally disabled (see tsconfig.json): the data
// JSON files under src/data are multi-megabyte chain snapshots, and inferring
// literal types for them makes tsc very slow. They are typed as `any` here and
// should be narrowed at the point of use.

declare module "*.json" {
  const value: any;
  export default value;
}

// Bridge exposed by SidebarRoot so non-React handlers can toggle the sidebar.
interface Window {
  __toggleSidebar?: () => void;
}
