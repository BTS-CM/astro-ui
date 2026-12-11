import v from "./SerializerValidation";

/** Values the precision helpers accept: decimal strings, numbers or bigints. */
type NumberLike = bigint | number | string;

// _internal is for low-level transaction code
// @lat: [[bts-serializer#Support modules]]
const _internal = {
  // Warning: Long operations may over-flow without detection
  to_long64(
    number_or_string: NumberLike,
    precision: NumberLike,
    error_info = ""
  ): bigint {
    v.required(number_or_string, "number_or_string " + error_info);
    v.required(precision, "precision " + error_info);
    return v.to_long(
      _internal.decimal_precision_string(
        number_or_string,
        precision,
        error_info
      )
    );
  },

  decimal_precision_string(
    number: NumberLike,
    precision: NumberLike,
    error_info = ""
  ): string {
    v.required(number, "number " + error_info);
    v.required(precision, "precision " + error_info);

    const number_string = v.to_string(number);
    const trimmed = number_string.trim();
    precision = v.to_number(precision) as number;

    // remove leading zeros (not suffixing)
    const number_parts = trimmed.match(/^-?0*([0-9]*)\.?([0-9]*)$/);
    if (!number_parts) {
      throw new Error(`Invalid number: ${trimmed} ${error_info}`);
    }

    const sign = trimmed.charAt(0) === "-" ? "-" : "";
    let int_part = number_parts[1];
    let decimal_part = number_parts[2] || "";

    // remove trailing zeros
    while (/0$/.test(decimal_part)) {
      decimal_part = decimal_part.substring(0, decimal_part.length - 1);
    }

    const zero_pad_count = precision - decimal_part.length;
    if (zero_pad_count < 0) {
      throw new Error(
        `overflow, up to ${precision} decimals may be used ${error_info}`
      );
    }

    if (sign === "-" && !/[1-9]/.test(int_part + decimal_part)) {
      // negative zero -> positive zero
      // (sign already "", but keep explicit for clarity)
    }
    if (int_part === "") {
      int_part = "0";
    }
    for (let i = 0; i < zero_pad_count; i++) {
      decimal_part += "0";
    }

    return sign + int_part + decimal_part;
  },
};

const _my = {
  // Result may be used for int64 types (like transfer amount).  Asset's
  // precision is used to convert the number to a whole number with an implied
  // decimal place.

  // "1.01" with a precision of 2 returns long 101
  // See http://cryptocoinjs.com/modules/misc/bigi/#example

  to_bigint64(
    number_or_string: NumberLike,
    precision: NumberLike,
    error_info = ""
  ): bigint {
    return _internal.to_long64(number_or_string, precision, error_info);
  },

  // 101 string or long with a precision of 2 returns "1.01"
  to_string64(
    number_or_string: NumberLike,
    precision: NumberLike,
    error_info = ""
  ): string {
    v.required(number_or_string, error_info);
    v.number(precision, error_info);
    const number_long = v.to_long(number_or_string, error_info);
    const string64 = _internal.decimal_precision_string(
      number_long,
      precision,
      error_info
    );
    v.no_overflow64(string64, error_info);
    return string64;
  },

  _internal,
};

export default _my;
