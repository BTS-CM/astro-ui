import { useEffect } from "react";

// @lat: [[ui-components#Asset creation forms]]
/**
 * Custom hook that enforces permission -> flag cascade logic.
 * When a permission is disabled, its corresponding flag is forced off.
 *
 * @param {Array} cascades - Array of { perm, setPerm, flag, setFlag, isDisableBit? }
 *   - perm: current permission boolean value
 *   - setPerm: setter for permission
 *   - flag: current flag boolean value
 *   - setFlag: setter for flag
 *   - isDisableBit: if true, the cascade is inverted (permission ON -> flag OFF)
 * @param {Array} mutualExclusions - Array of { flagA, setFlagB } pairs
 *   When flagA is true, setFlagB(false). Applied bidirectionally by passing both directions.
 */
export function usePermissionFlagCascade(cascades: any[] = [], mutualExclusions: any[] = []) {
  // Standard cascades: if permission off, force flag off
  useEffect(() => {
    for (const { perm, setFlag, isDisableBit } of cascades as any[]) {
      if (isDisableBit) {
        // Disable-bit: if permission is ON, force flag OFF
        if (perm) setFlag(false);
      } else {
        // Enable-bit: if permission is OFF, force flag OFF
        if (!perm) setFlag(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, (cascades as any[]).map((c: any) => c.perm));

  // Mutual exclusions: when flagA turns on, turn flagB off
  useEffect(() => {
    for (const { flagA, setFlagB } of mutualExclusions as any[]) {
      if (flagA) setFlagB(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, (mutualExclusions as any[]).map((m: any) => m.flagA));
}
