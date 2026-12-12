import { BigNumber } from "bignumber.js";
import { blockchainFloat } from "@/lib/common.ts";

interface TradingPair {
  base: number;
  quote: number;
}

// @lat: [[lib#Market math]]
function limitByPrecision(value: number | string, p = 8): number {
  let valueString = value.toString();
  let splitString = valueString.split(".");
  if (
    splitString.length === 1 ||
    (splitString.length === 2 && splitString[1]!.length <= p)
  ) {
    return parseFloat(valueString);
  } else {
    return parseFloat(splitString[0] + "." + splitString[1]!.substr(0, p));
  }
}

// @lat: [[lib#Market math]]
function toSats(amount: number, precision: number): number {
  // Return the full integer amount in 'satoshis'
  // Round to prevent floating point math errors
  return Math.round(blockchainFloat(amount, precision));
}

// @lat: [[lib#Market math]]
/**
 * In order to make large numbers work properly, we assume numbers
 * larger than 100k do not need more than 5 decimals. Without this we
 * quickly encounter JavaScript floating point errors for large numbers.
 */
function evaluateTradingPair(
  real: number,
  base: number,
  basePrecision: number,
  quote: number,
  quotePrecision: number
): TradingPair;
function evaluateTradingPair(
  real: unknown,
  base: number,
  basePrecision: number,
  quote: number,
  quotePrecision: number
): TradingPair | undefined;
function evaluateTradingPair(
  real: unknown,
  base: number,
  basePrecision: number,
  quote: number,
  quotePrecision: number
): TradingPair | undefined {
  if (real && typeof real === "number") {
    let baseSats = toSats(base, basePrecision);
    let quoteSats = toSats(quote, quotePrecision);

    let numRatio = baseSats / quoteSats;
    let denRatio = quoteSats / baseSats;

    if (baseSats >= quoteSats) {
      denRatio = 1;
    } else {
      numRatio = 1;
    }

    /*
    if (real > 100000) {
      real = limitByPrecision(real, basePrecision);
    }

    if (real < 0.01) {
      real = limitByPrecision(real, basePrecision);
    }
    */

    real = limitByPrecision(real, basePrecision);

    let frac = new BigNumber((real as number).toString()).toFraction();

    return {
      base: (frac[0] as BigNumber & number) * numRatio,
      quote: (frac[1] as BigNumber & number) * denRatio,
    };
  } else if (real === 0) {
    return {
      base: 0,
      quote: 0,
    };
  }
}

export { limitByPrecision, toSats, evaluateTradingPair };
