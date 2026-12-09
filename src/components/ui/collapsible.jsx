"use client"

import { Collapsible as CollapsiblePrimitive } from "radix-ui"

// @lat: [[ui-components#UI primitives]]
function Collapsible({
  ...props
}) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

// @lat: [[ui-components#UI primitives]]
function CollapsibleTrigger({
  ...props
}) {
  return (<CollapsiblePrimitive.CollapsibleTrigger data-slot="collapsible-trigger" {...props} />);
}

// @lat: [[ui-components#UI primitives]]
function CollapsibleContent({
  ...props
}) {
  return (<CollapsiblePrimitive.CollapsibleContent data-slot="collapsible-content" {...props} />);
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
