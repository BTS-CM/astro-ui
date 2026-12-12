"use client";

import { Direction } from "radix-ui";
import * as React from "react";

// @lat: [[ui-components#UI primitives]]
function DirectionProvider({ dir, direction, children }: any) {
	return (
		<Direction.DirectionProvider dir={direction ?? dir}>{children}</Direction.DirectionProvider>
	);
}
const useDirection = Direction.useDirection;

export { DirectionProvider, useDirection };
