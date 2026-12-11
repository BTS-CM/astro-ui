import ChainTypes from "../chain/ChainTypes.ts";

// @lat: [[bts-serializer#Validation]]
var MAX_SAFE_INT = 9007199254740991;
var MIN_SAFE_INT = -9007199254740991;

/** A wire value accepted by the validators: nullish or a primitive. */
type WireValue = string | number | bigint | null | undefined;

/**
    Most validations are skipped and the value returned unchanged when an empty string, null, or undefined is encountered (except "required").

    Validations support a string format for dealing with large numbers.
*/
var _my = {
  is_empty: function (value: unknown): value is null | undefined {
    return value === null || value === undefined;
  },

  required<T>(value: T, field_name = ""): T {
    if (this.is_empty(value)) {
      throw new Error(`value required ${field_name} ${value}`);
    }
    return value;
  },
  require_array: function <T extends unknown[]>(
    value: T,
    instance_require?: (i: T[number]) => void
  ): T {
    if (!(value instanceof Array)) {
      throw new Error(`array required`);
    }
    if (instance_require) {
      value.forEach((i) => {
        instance_require(i);
      });
    }
    return value;
  },
  require_long(value: unknown, field_name = ""): bigint {
    if (typeof value !== "bigint") {
      throw new Error(`Long value required ${field_name} ${value}`);
    }
    return value;
  },

  string(value: WireValue): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    if (typeof value !== "string") {
      throw new Error(`string required: ${value}`);
    }
    return value;
  },

  number(value: WireValue, _field_name?: string): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    if (typeof value !== "number") {
      throw new Error(`number required: ${value}`);
    }
    return value;
  },

  whole_number(value: WireValue, field_name = ""): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    if (/\./.test(value as string)) {
      throw new Error(`whole number required ${field_name} ${value}`);
    }
    return value;
  },

  unsigned(value: WireValue, field_name = ""): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    if (/-/.test(value as string)) {
      throw new Error(`unsigned required ${field_name} ${value}`);
    }
    return value;
  },

  is_digits: function (value: WireValue): boolean {
    if ((typeof value as string) === "numeric") {
      return true;
    }
    return /^[0-9]+$/.test(value as string);
  },

  to_number: function (value: WireValue, field_name = ""): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.no_overflow53(value, field_name);
    var int_value = (() => {
      if (typeof value === "number") {
        return value;
      } else {
        return parseInt(value as string);
      }
    })();
    return int_value;
  },

  to_long(value: WireValue, field_name = "", unsigned = false): bigint {
    if (this.is_empty(value)) {
      return value as unknown as bigint;
    }
    if (typeof value === "bigint") {
      return value;
    }

    this.no_overflow64(value, field_name, unsigned);
    if (typeof value === "number") {
      value = "" + value;
    }
    value = ("" + value).trim();
    var long_value = unsigned
      ? (BigInt(value) & 0xffffffffffffffffn)
      : BigInt(value);
    if (long_value.toString() !== value) {
      throw new Error(`Unable to safely convert ${field_name} ${value} to long`);
    }
    return long_value;
  },

  to_string(value: WireValue, field_name = ""): string {
    if (this.is_empty(value)) {
      return value as unknown as string;
    }
    if (typeof value === "string") {
      return value;
    }
    if (typeof value === "number") {
      this.no_overflow53(value, field_name);
      return "" + value;
    }
    if (typeof value === "bigint") {
      return value.toString();
    }
    throw `unsupported type ${field_name}: (${typeof value}) ${value}`;
  },

  require_test(regex: RegExp, value: WireValue, field_name = ""): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    if (!regex.test(value as string)) {
      throw new Error(`unmatched ${regex} ${field_name} ${value}`);
    }
    return value;
  },

  require_match: function (
    regex: RegExp,
    value: string,
    field_name = ""
  ): RegExpMatchArray | string {
    if (this.is_empty(value)) {
      return value;
    }
    var match = value.match(regex);
    if (match === null) {
      throw new Error(`unmatched ${regex} ${field_name} ${value}`);
    }
    return match;
  },

  require_object_id: function (value: string, field_name?: string): RegExpMatchArray | string {
    // @ts-expect-error pre-existing bug: `require_match` is not in scope here (see future_plans/latent-bugs.md)
    return require_match(/^([0-9]+)\.([0-9]+)\.([0-9]+)$/, value, field_name);
  },

  // Does not support over 53 bits
  require_range(min: number, max: number, value: WireValue, field_name = ""): WireValue {
    if (this.is_empty(value)) {
      return value;
    }
    var number = this.to_number(value);
    if ((value as number) < min || (value as number) > max) {
      throw new Error(`out of range ${value} ${field_name} ${value}`);
    }
    return value;
  },

  require_object_type: function (
    reserved_spaces = 1,
    type: string,
    value: string,
    field_name = ""
  ): string {
    if (this.is_empty(value)) {
      return value;
    }
    var object_type = ChainTypes.object_type[type];
    if (!object_type) {
      throw new Error(`Unknown object type ${type} ${field_name} ${value}`);
    }
    var re = new RegExp(`${reserved_spaces}\.${object_type}\.[0-9]+$`);
    if (!re.test(value)) {
      throw new Error(
        `Expecting ${type} in format ` +
          `${reserved_spaces}.${object_type}.[0-9]+ ` +
          `instead of ${value} ${field_name} ${value}`
      );
    }
    return value;
  },

  get_instance: function (
    reserve_spaces: number,
    type: string,
    value: string,
    field_name?: string
  ): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.require_object_type(reserve_spaces, type, value, field_name);
    return this.to_number(value.split(".")[2]);
  },

  require_relative_type: function (
    type: string,
    value: string,
    field_name?: string
  ): string {
    this.require_object_type(0, type, value, field_name);
    return value;
  },

  get_relative_instance: function (
    type: string,
    value: string,
    field_name?: string
  ): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.require_object_type(0, type, value, field_name);
    return this.to_number(value.split(".")[2]);
  },

  require_protocol_type: function (
    type: string,
    value: string,
    field_name?: string
  ): string {
    this.require_object_type(1, type, value, field_name);
    return value;
  },

  get_protocol_instance: function (
    type: string,
    value: string,
    field_name?: string
  ): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.require_object_type(1, type, value, field_name);
    return this.to_number(value.split(".")[2]);
  },

  get_protocol_type: function (value: string, field_name?: string): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.require_object_id(value, field_name);
    var values = value.split(".");
    return this.to_number(values[1]);
  },

  get_protocol_type_name(value: string, field_name?: string): string | number {
    if (this.is_empty(value)) {
      return value;
    }
    var type_id = this.get_protocol_type(value, field_name);
    return Object.keys(ChainTypes.object_type)[type_id];
  },

  require_implementation_type: function (
    type: string,
    value: string,
    field_name?: string
  ): string {
    this.require_object_type(2, type, value, field_name);
    return value;
  },

  get_implementation_instance: function (
    type: string,
    value: string,
    field_name?: string
  ): number {
    if (this.is_empty(value)) {
      return value as unknown as number;
    }
    this.require_object_type(2, type, value, field_name);
    return this.to_number(value.split(".")[2]);
  },

  // signed / unsigned decimal
  no_overflow53(value: WireValue, field_name = ""): void {
    if (typeof value === "number") {
      if (value > MAX_SAFE_INT || value < MIN_SAFE_INT) {
        throw new Error(`overflow ${field_name} ${value}`);
      }
      return;
    }
    if (typeof value === "string") {
      var int = parseInt(value);
      if ((value as unknown as number) > MAX_SAFE_INT || (value as unknown as number) < MIN_SAFE_INT) {
        throw new Error(`overflow ${field_name} ${value}`);
      }
      return;
    }
    if (typeof value === "bigint") {
      // typeof value.toInt() is 'number'
      this.no_overflow53(Number(value), field_name);
      return;
    }
    throw `unsupported type ${field_name}: (${typeof value}) ${value}`;
  },

  // signed / unsigned whole numbers only
  no_overflow64(value: WireValue, field_name = "", unsigned = false): void {
    if (typeof value === "bigint") {
      return;
    }

    if (typeof value === "string") {
      // remove leading zeros, will cause a false positive
      value = value.replace(/^0+/, "");
      // remove trailing zeros
      while (/0$/.test(value)) {
        value = value.substring(0, value.length - 1);
      }
      if (/\.$/.test(value)) {
        // remove trailing dot
        value = value.substring(0, value.length - 1);
      }
      if (value === "") {
        value = "0";
      }
      var long_value = BigInt(value);
      if (unsigned) {
        if (long_value < 0n || long_value > 0xffffffffffffffffn) {
          throw new Error(`overflow ${field_name} ${value}`);
        }
      } else {
        if (long_value < -(1n << 63n) || long_value > (1n << 63n) - 1n) {
          throw new Error(`overflow ${field_name} ${value}`);
        }
      }
      if (long_value.toString() !== value.trim()) {
        throw new Error(`overflow ${field_name} ${value}`);
      }
      return;
    }
    if (typeof value === "number") {
      if (value > MAX_SAFE_INT || value < MIN_SAFE_INT) {
        throw new Error(`overflow ${field_name} ${value}`);
      }
      return;
    }

    throw `unsupported type ${field_name}: (${typeof value}) ${value}`;
  },
};

export default _my;
