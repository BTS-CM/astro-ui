"use client"

import { AspectRatio as AspectRatioPrimitive } from "radix-ui"

// @lat: [[ui-components#UI primitives]]
function AspectRatio({
  ...props
}) {
  return <AspectRatioPrimitive.Root data-slot="aspect-ratio" {...props} />;
}

export { AspectRatio }
