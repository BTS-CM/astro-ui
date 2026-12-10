import { useCallback } from "react";
import { debounce } from "@/lib/common.ts";

// @lat: [[ui-components#Asset creation forms]]
/**
 * Custom hook providing debounced input handlers for percentage and max commission fields.
 *
 * @returns {{ debouncedPercent: Function, debouncedMax: Function }}
 */
export function useDebouncedFormInputs({ commission, maxSupply }: any) {
  const debouncedMax = useCallback(
    debounce((input: any, setMaxCommissionFunction: any) => {
      let parsedInput = parseFloat(input);
      if (isNaN(parsedInput) || parsedInput <= 0 || commission <= 0) {
        setMaxCommissionFunction(0);
        return;
      }

      const maximum = maxSupply * (commission / 100);
      if (parsedInput > maximum) {
        setMaxCommissionFunction(maximum);
      }
    }, 500),
    [commission, maxSupply]
  );

  const debouncedPercent = useCallback(
    debounce((input: any, setCommissionFunction: any, maxPercentage = 100) => {
      let parsedInput = parseFloat(input);
      if (isNaN(parsedInput) || parsedInput <= 0) {
        setCommissionFunction(0);
        return;
      }

      const split = parsedInput.toString().split(".");
      if (split.length > 1) {
        const decimals = split[1].length;
        if (decimals > 2) {
          parsedInput = parseFloat(parsedInput.toFixed(2));
        }
      }

      if (parsedInput > maxPercentage) {
        setCommissionFunction(maxPercentage);
      } else if (parsedInput < 0.01) {
        setCommissionFunction(0.01);
      } else {
        setCommissionFunction(parsedInput);
      }
    }, 500),
    []
  );

  return { debouncedPercent, debouncedMax };
}
