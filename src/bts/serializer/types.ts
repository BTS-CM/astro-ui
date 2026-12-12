// Low-level types that make up operations
import ByteBuffer from "./ByteBuffer.ts";

import v from "./SerializerValidation.ts";
import fp from "./FastParser.ts";

import ChainTypes from "../chain/ChainTypes.ts";
import ObjectId from "../chain/ObjectId.ts";

import PublicKey from "../ecc/PublicKey.ts";
import Address from "../ecc/address.ts";

import ChainConfig from "../ws/ChainConfig";


// Debug-only flag (mirrors bitsharesjs: an npm config switch, normally
// unset/falsy). Defined here so the `if (HEX_DUMP)` checks don't throw
// ReferenceError during serialization.
const HEX_DUMP =
  typeof process !== "undefined" &&
  process.env &&
  process.env.npm_config__graphene_serializer_hex_dump;

/** toObject options: `use_default` fills omitted fields, `annotate` tags optional values. */
export interface DebugOptions {
  use_default?: boolean;
  annotate?: boolean;
}

/**
 * One wire-format codec. `T` is the value type it (de)serializes; inputs
 * from JSON are `unknown` because the registry is fed arbitrary node data
 * and each codec validates/narrows its own input.
 */
export interface Serializer<T = unknown> {
  fromByteBuffer(b: ByteBuffer): T;
  appendByteBuffer(b: ByteBuffer, object: T): void;
  fromObject(object: unknown): T;
  toObject(object: T | undefined, debug?: DebugOptions): unknown;
  compare?(a: unknown, b: unknown): number;
  nosort?: boolean;
  st_operations?: Serializer[];
  TYPE?: number;
  ID?: number;
}

/** A decoded vote id: `type` identifies the vote slot, `id` the instance. */
export interface VoteId {
  type: number | string;
  id: number | string;
}

/** `vote_id` codec exposes the wire masks used to split a 32-bit value. */
export interface VoteIdSerializer extends Serializer<string | VoteId> {
  TYPE: number;
  ID: number;
}

/** Field descriptor for `extension` types. */
export interface FieldDefinition {
  name: string;
  type: Serializer;
}

/** `static_variant` codecs carry their operation table and skip sorting. */
export interface StaticVariantSerializer extends Serializer<[number, unknown]> {
  nosort: true;
  st_operations: Serializer[];
}

/** `set` codecs validate duplicate-free arrays before sorting. */
export interface SetSerializer<T> extends Serializer<T[]> {
  validate(array: T[]): T[];
}

/** `map` codecs validate `[key, value]` pairs before sorting. */
export interface MapSerializer<K, V> extends Serializer<[K, V][]> {
  validate(array: [K, V][]): [K, V][];
}

/** `public_key` codec with a helper to normalize keys/addresses. */
export interface PublicKeySerializer extends Serializer<PublicKey | string> {
  toPublic(
    object: PublicKey | string | null | undefined
  ): PublicKey | string | null | undefined;
}

/** `address` codec with a helper to normalize addresses. */
export interface AddressSerializer extends Serializer<Address | string> {
  _to_address(object: Address | string): Address | string;
}

/** Shape of the registry consumed by operations.ts. */
export interface SerializerTypes {
  [name: string]: unknown;
  // operations.ts destructures this and immediately reassigns it from `void`.
  future_extensions?: Serializer;

  uint8: Serializer<number>;
  uint16: Serializer<number>;
  uint32: Serializer<number>;
  varint32: Serializer<number>;
  int64: Serializer<bigint>;
  uint64: Serializer<bigint>;
  varuint64: Serializer<bigint>;
  string: Serializer<Buffer | string>;
  bytes: (size?: number) => Serializer<Buffer | string>;
  bool: Serializer<boolean>;
  void: Serializer<undefined>;
  array: <T>(st_operation: Serializer<T>) => Serializer<T[]>;
  time_point_sec: Serializer<number | string | Date>;
  set: <T>(st_operation: Serializer<T>) => SetSerializer<T>;
  fixed_array: <T>(count: number, st_operation: Serializer<T>) => Serializer<T[]>;
  protocol_id_type: (name: string) => Serializer<string | number>;
  object_id_type: Serializer<ObjectId | string>;
  vote_id: VoteIdSerializer;
  optional: <T>(st_operation: Serializer<T>) => Serializer<T | undefined>;
  extension: (fields_def: FieldDefinition[]) => Serializer<Record<string, unknown> | undefined>;
  static_variant: (st_operations?: Serializer[]) => StaticVariantSerializer;
  map: <K, V>(key_st_operation: Serializer<K>, value_st_operation: Serializer<V>) => MapSerializer<K, V>;
  public_key: PublicKeySerializer;
  address: AddressSerializer;
}

const Types = {} as SerializerTypes;


Types.uint8 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint8();
  },
  appendByteBuffer(b: ByteBuffer, object: number) {
    v.require_range(0, 0xff, object, `uint8 ${object}`);
    b.writeUint8(object);
    return;
  },
  fromObject(object: number) {
    v.require_range(0, 0xff, object, `uint8 ${object}`);
    return object;
  },
  toObject(object?: number, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return 0;
    }
    v.require_range(0, 0xff, object, `uint8 ${object}`);
    return parseInt(object as string & number);
  },
};

Types.uint16 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint16();
  },
  appendByteBuffer(b: ByteBuffer, object: number) {
    v.require_range(0, 0xffff, object, `uint16 ${object}`);
    b.writeUint16(object);
    return;
  },
  fromObject(object: number) {
    v.require_range(0, 0xffff, object, `uint16 ${object}`);
    return object;
  },
  toObject(object?: number, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return 0;
    }
    v.require_range(0, 0xffff, object, `uint16 ${object}`);
    return parseInt(object as string & number);
  },
};

Types.uint32 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint32();
  },
  appendByteBuffer(b: ByteBuffer, object: number) {
    v.require_range(0, 0xffffffff, object, `uint32 ${object}`);
    b.writeUint32(object);
    return;
  },
  fromObject(object: number) {
    v.require_range(0, 0xffffffff, object, `uint32 ${object}`);
    return object;
  },
  toObject(object?: number, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return 0;
    }
    v.require_range(0, 0xffffffff, object, `uint32 ${object}`);
    return parseInt(object as string & number);
  },
};

var MIN_SIGNED_32 = -1 * Math.pow(2, 31);
var MAX_SIGNED_32 = Math.pow(2, 31) - 1;

Types.varint32 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readVarint32();
  },
  appendByteBuffer(b: ByteBuffer, object: number) {
    v.require_range(MIN_SIGNED_32, MAX_SIGNED_32, object, `uint32 ${object}`);
    b.writeVarint32(object);
    return;
  },
  fromObject(object: number) {
    v.require_range(MIN_SIGNED_32, MAX_SIGNED_32, object, `uint32 ${object}`);
    return object;
  },
  toObject(object?: number, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return 0;
    }
    v.require_range(MIN_SIGNED_32, MAX_SIGNED_32, object, `uint32 ${object}`);
    return parseInt(object as string & number);
  },
};

/** Values accepted by the 64-bit codecs (decimal strings, numbers or bigints). */
type LongLike = bigint | string | number;

Types.int64 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readInt64();
  },
  appendByteBuffer(b: ByteBuffer, object: LongLike) {
    v.required(object);
    b.writeInt64(v.to_long(object));
    return;
  },
  fromObject(object: LongLike) {
    v.required(object);
    return v.to_long(object);
  },
  toObject(object?: LongLike, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "0";
    }
    v.required(object);
    return v.to_long(object).toString();
  },
};

Types.uint64 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint64();
  },
  appendByteBuffer(b: ByteBuffer, object: LongLike) {
    b.writeUint64(v.to_long(v.unsigned(object), undefined, true));
    return;
  },
  fromObject(object: LongLike) {
    return v.to_long(v.unsigned(object), undefined, true);
  },
  toObject(object?: LongLike, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "0";
    }
    return v.to_long(object, undefined, true).toString();
  },
};

Types.varuint64 = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readVarint64();
  },
  appendByteBuffer(b: ByteBuffer, object: LongLike) {
    b.writeVarint64(v.to_long(v.unsigned(object), undefined, true));
    return;
  },
  fromObject(object: LongLike) {
    return v.to_long(v.unsigned(object), undefined, true);
  },
  toObject(object?: LongLike, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "0";
    }
    return v.to_long(object, undefined, true).toString();
  },
};

Types.string = {
  fromByteBuffer(b: ByteBuffer) {
    var b_copy: ByteBuffer;
    var len = b.readVarint32();
    (b_copy = b.copy(b.offset, b.offset + len)), b.skip(len);
    return Buffer.from(b_copy.toBinary(), "binary");
  },
  appendByteBuffer(b: ByteBuffer, object: Buffer | string) {
    v.required(object);
    b.writeVarint32(object.length);
    b.append(object.toString("binary"), "binary");
    return;
  },
  fromObject(object: Buffer | string) {
    v.required(object);
    return Buffer.from(object as string);
  },
  toObject(object?: Buffer | string, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "";
    }
    return object!.toString();
  },
};

Types.bytes = function (size?: number) {
  return {
    fromByteBuffer(b: ByteBuffer) {
      var b_copy: ByteBuffer;
      if (size === undefined) {
        var len = b.readVarint32();
        (b_copy = b.copy(b.offset, b.offset + len)), b.skip(len);
        return Buffer.from(b_copy.toBinary(), "binary");
      } else {
        (b_copy = b.copy(b.offset, b.offset + size)), b.skip(size);
        return Buffer.from(b_copy.toBinary(), "binary");
      }
    },
    appendByteBuffer(b: ByteBuffer, object: Buffer | string) {
      v.required(object);
      if (typeof object === "string") object = Buffer.from(object, "hex");

      if (size === undefined) {
        b.writeVarint32(object.length);
      }
      b.append(object.toString("binary"), "binary");
      return;
    },
    fromObject(object: Buffer | string) {
      v.required(object);
      if (Buffer.isBuffer(object)) return object;

      return Buffer.from(object, "hex");
    },
    toObject(object?: Buffer, debug: DebugOptions = {}) {
      if (debug.use_default && object === undefined) {
        var zeros = function (num: number) {
          return new Array(num).join("00");
        };
        return zeros(size as number);
      }
      v.required(object);
      return object!.toString("hex");
    },
  };
};

/** Values accepted by `bool` (the node encodes booleans as 0/1 or strings). */
type BoolLike = boolean | number | string;

Types.bool = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint8() === 1;
  },
  appendByteBuffer(b: ByteBuffer, object: BoolLike) {
    // supports boolean or integer
    b.writeUint8(JSON.parse(object as string) ? 1 : 0);
    return;
  },
  fromObject(object: BoolLike) {
    return JSON.parse(object as string) ? true : false;
  },
  toObject(object?: BoolLike, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return false;
    }
    return JSON.parse(object as string) ? true : false;
  },
};

Types.void = {
  fromByteBuffer(b: ByteBuffer) {
    throw new Error("(void) undefined type");
  },
  appendByteBuffer(b: ByteBuffer, object: undefined) {
    throw new Error("(void) undefined type");
  },
  fromObject(object: undefined) {
    throw new Error("(void) undefined type");
  },
  toObject(object?: undefined, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return undefined;
    }
    throw new Error("(void) undefined type");
  },
};

Types.array = function <T>(st_operation: Serializer<T>) {
  return {
    fromByteBuffer(b: ByteBuffer): T[] {
      var size = b.readVarint32();
      /*
      if (HEX_DUMP) {
        console.log("varint32 size = " + size.toString(16));
      }
      */
      var result: T[] = [];
      for (var i = 0; 0 < size ? i < size : i > size; 0 < size ? i++ : i++) {
        result.push(st_operation.fromByteBuffer(b));
      }
      return sortOperation(result, st_operation);
    },
    appendByteBuffer(b: ByteBuffer, object: T[]) {
      v.required(object);
      object = sortOperation(object, st_operation);
      b.writeVarint32(object.length);
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        st_operation.appendByteBuffer(b, o);
      }
    },
    fromObject(object: T[]) {
      v.required(object);
      object = sortOperation(object, st_operation);
      var result: T[] = [];
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        result.push(st_operation.fromObject(o));
      }
      return result;
    },
    toObject(object?: T[], debug: DebugOptions = {}): unknown[] {
      if (debug.use_default && object === undefined) {
        return [st_operation.toObject(object, debug)];
      }
      v.required(object);
      object = sortOperation(object as T[], st_operation);

      var result: unknown[] = [];
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        result.push(st_operation.toObject(o, debug));
      }
      return result;
    },
  };
};

Types.time_point_sec = {
  fromByteBuffer(b: ByteBuffer) {
    return b.readUint32();
  },
  appendByteBuffer(b: ByteBuffer, object: number | string | Date) {
    if (typeof object !== "number") object = Types.time_point_sec.fromObject(object);

    b.writeUint32(object as number);
    return;
  },
  fromObject(object: number | string | Date) {
    v.required(object);

    if (typeof object === "number") return object;

    if ((object as Date).getTime) return Math.floor((object as Date).getTime() / 1000);

    if (typeof object !== "string") throw new Error("Unknown date type: " + object);

    if (/T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]$/.test(object)) object = object + "Z";

    return Math.floor(new Date(object).getTime() / 1000);
  },
  toObject(object?: number | string | Date, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) return new Date(0).toISOString().split(".")[0];

    v.required(object);

    if (typeof object === "string") return object;

    if ((object as Date).getTime) return (object as Date).toISOString().split(".")[0];

    var int = parseInt(object as string & (number | Date));
    v.require_range(0, 0xffffffff, int, `uint32 ${object}`);
    return new Date(int * 1000).toISOString().split(".")[0];
  },
};

Types.set = function <T>(st_operation: Serializer<T>) {
  return {
    validate(array: T[]): T[] {
      var dup_map: Record<string, true> = {};
      for (var i = 0, o; i < array.length; i++) {
        o = array[i]!;
        var ref;
        if (((ref = typeof o), ["string", "number"].indexOf(ref) >= 0)) {
          if (dup_map[o as string] !== undefined) {
            throw new Error("duplicate (set)");
          }
          dup_map[o as string] = true;
        }
      }
      return sortOperation(array, st_operation);
    },
    fromByteBuffer(this: SetSerializer<T>, b: ByteBuffer): T[] {
      var size = b.readVarint32();
      /*
      if (HEX_DUMP) {
        console.log("varint32 size = " + size.toString(16));
      }
      */
      return this.validate(
        (() => {
          var result: T[] = [];
          for (var i = 0; 0 < size ? i < size : i > size; 0 < size ? i++ : i++) {
            result.push(st_operation.fromByteBuffer(b));
          }
          return result;
        })()
      );
    },
    appendByteBuffer(this: SetSerializer<T>, b: ByteBuffer, object: T[]) {
      if (!object) {
        object = [];
      }
      b.writeVarint32(object.length);
      var iterable = this.validate(object);
      for (var i = 0, o; i < iterable.length; i++) {
        o = iterable[i]!;
        st_operation.appendByteBuffer(b, o);
      }
      return;
    },
    fromObject(this: SetSerializer<T>, object: T[]) {
      if (!object) {
        object = [];
      }
      return this.validate(
        (() => {
          var result: T[] = [];
          for (var i = 0, o; i < object.length; i++) {
            o = object[i]!;
            result.push(st_operation.fromObject(o));
          }
          return result;
        })()
      );
    },
    toObject(this: SetSerializer<T>, object?: T[], debug: DebugOptions = {}): unknown[] {
      if (debug.use_default && object === undefined) {
        return [st_operation.toObject(object, debug)];
      }
      if (!object) {
        object = [];
      }
      return this.validate(
        (() => {
          var result: unknown[] = [];
          for (var i = 0, o; i < object.length; i++) {
            o = object[i]!;
            result.push(st_operation.toObject(o, debug));
          }
          return result;
        })() as T[]
      );
    },
  };
};

// global_parameters_update_operation current_fees
Types.fixed_array = function <T>(count: number, st_operation: Serializer<T>) {
  return {
    fromByteBuffer: function (b: ByteBuffer): T[] {
      var i: number, j: number, ref: number, results: T[];
      results = [];
      for (i = j = 0, ref = count; j < ref; i = j += 1) {
        results.push(st_operation.fromByteBuffer(b));
      }
      return sortOperation(results, st_operation);
    },
    appendByteBuffer: function (b: ByteBuffer, object: T[]) {
      var i: number, j: number, ref: number;
      if (count !== 0) {
        v.required(object);
        object = sortOperation(object, st_operation);
      }
      for (i = j = 0, ref = count; j < ref; i = j += 1) {
        st_operation.appendByteBuffer(b, object[i]!);
      }
    },
    fromObject: function (object: T[]) {
      var i: number, j: number, ref: number, results: T[];
      if (count !== 0) {
        v.required(object);
      }
      results = [];
      for (i = j = 0, ref = count; j < ref; i = j += 1) {
        results.push(st_operation.fromObject(object[i]));
      }
      return results;
    },
    toObject: function (object: T[], debug: DebugOptions) {
      var i: number, j: number, k: number, ref: number, ref1: number, results: unknown[], results1: unknown[];
      if (debug == null) {
        debug = {};
      }
      if (debug.use_default && object === void 0) {
        results = [];
        for (i = j = 0, ref = count; j < ref; i = j += 1) {
          results.push(st_operation.toObject(void 0, debug));
        }
        return results;
      }
      if (count !== 0) {
        v.required(object);
      }
      results1 = [];
      for (i = k = 0, ref1 = count; k < ref1; i = k += 1) {
        results1.push(st_operation.toObject(object[i], debug));
      }
      return results1;
    },
  };
};

// @lat: [[bts-serializer#Types registry]]
/* Supports instance numbers (11) or object types (1.2.11).  Object type
Validation is enforced when an object type is used. */
var id_type = function (reserved_spaces: number, object_type: string) {
  v.required(reserved_spaces, "reserved_spaces");
  v.required(object_type, "object_type");
  return {
    fromByteBuffer(b: ByteBuffer) {
      return b.readVarint32();
    },
    appendByteBuffer(b: ByteBuffer, object: string | number) {
      v.required(object);
      if ((object as { resolve?: unknown }).resolve !== undefined) {
        object = (object as { resolve: string | number } & (string | number)).resolve;
      }
      // convert 1.2.n into just n
      if (/^[0-9]+\.[0-9]+\.[0-9]+$/.test(object as string)) {
        object = v.get_instance(reserved_spaces, object_type, object as string);
      }
      b.writeVarint32(v.to_number(object));
      return;
    },
    fromObject(object: string | number) {
      v.required(object);
      if ((object as { resolve?: unknown }).resolve !== undefined) {
        object = (object as { resolve: string | number } & (string | number)).resolve;
      }
      if (v.is_digits(object)) {
        return v.to_number(object);
      }
      return v.get_instance(reserved_spaces, object_type, object as string);
    },
    toObject(object?: string | number, debug: DebugOptions = {}) {
      var object_type_id = ChainTypes.object_type[object_type];
      if (debug.use_default && object === undefined) {
        return `${reserved_spaces}.${object_type_id}.0`;
      }
      v.required(object);
      if ((object as { resolve?: unknown }).resolve !== undefined) {
        object = (object as { resolve: string | number } & (string | number | undefined)).resolve;
      }
      if (/^[0-9]+\.[0-9]+\.[0-9]+$/.test(object as string)) {
        object = v.get_instance(reserved_spaces, object_type, object as string);
      }

      return `${reserved_spaces}.${object_type_id}.` + object;
    },
  };
};

Types.protocol_id_type = function (name: string) {
  v.required(name, "name");
  return id_type(ChainTypes.reserved_spaces.protocol_ids!, name);
};

Types.object_id_type = {
  fromByteBuffer(b: ByteBuffer) {
    return ObjectId.fromByteBuffer(b);
  },
  appendByteBuffer(b: ByteBuffer, object: ObjectId | string) {
    v.required(object);
    if ((object as { resolve?: unknown }).resolve !== undefined) {
      object = (object as { resolve: string } & string).resolve;
    }
    object = ObjectId.fromString(object);
    object.appendByteBuffer(b);
    return;
  },
  fromObject(object: ObjectId | string) {
    v.required(object);
    if ((object as { resolve?: unknown }).resolve !== undefined) {
      object = (object as { resolve: string } & string).resolve;
    }
    return ObjectId.fromString(object);
  },
  toObject(object?: ObjectId | string, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "0.0.0";
    }
    v.required(object);
    if ((object as { resolve?: unknown }).resolve !== undefined) {
      object = (object as { resolve: string } & (string | undefined)).resolve;
    }
    object = ObjectId.fromString(object!);
    return object.toString();
  },
};

Types.vote_id = {
  TYPE: 0x000000ff,
  ID: 0xffffff00,
  fromByteBuffer(b: ByteBuffer) {
    var value = b.readUint32();
    return {
      type: value & this.TYPE,
      id: value & this.ID,
    };
  },
  appendByteBuffer(b: ByteBuffer, object: string | VoteId) {
    v.required(object);
    if (object === "string") object = Types.vote_id.fromObject(object);

    var value = ((object as VoteId).id as number << 8) | ((object as VoteId).type as number);
    b.writeUint32(value);
    return;
  },
  fromObject(object: string | VoteId) {
    v.required(object, "(type vote_id)");
    if (typeof object === "object") {
      v.required(object.type, "type");
      v.required(object.id, "id");
      return object;
    }
    v.require_test(/^[0-9]+:[0-9]+$/, object, `vote_id format ${object}`);
    var [type, id] = object.split(":") as [string, string];
    v.require_range(0, 0xff, type, `vote type ${object}`);
    v.require_range(0, 0xffffff, id, `vote id ${object}`);
    return { type, id };
  },
  toObject(object?: string | VoteId, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return "0:0";
    }
    v.required(object);
    if (typeof object === "string") object = Types.vote_id.fromObject(object);

    return (object as VoteId).type + ":" + (object as VoteId).id;
  },
  compare(a: string | VoteId, b: string | VoteId) {
    if (typeof a !== "object") a = Types.vote_id.fromObject(a) as VoteId;
    if (typeof b !== "object") b = Types.vote_id.fromObject(b) as VoteId;
    return parseInt(a.id as string) - parseInt(b.id as string);
  },
};

Types.optional = function <T>(st_operation: Serializer<T>) {
  v.required(st_operation, "st_operation");
  return {
    fromByteBuffer(b: ByteBuffer): T | undefined {
      if (!(b.readUint8() === 1)) {
        return undefined;
      }
      return st_operation.fromByteBuffer(b);
    },
    appendByteBuffer(b: ByteBuffer, object: T | undefined) {
      if (object !== null && object !== undefined) {
        b.writeUint8(1);
        st_operation.appendByteBuffer(b, object);
      } else {
        b.writeUint8(0);
      }
      return;
    },
    fromObject(object: T | undefined): T | undefined {
      if (object === undefined) {
        return undefined;
      }
      return st_operation.fromObject(object);
    },
    toObject(object?: T, debug: DebugOptions = {}) {
      // toObject is only null save if use_default is true
      var result_object: unknown = (() => {
        if (!debug.use_default && object === undefined) {
          return undefined;
        } else {
          return st_operation.toObject(object, debug);
        }
      })();

      if (debug.annotate) {
        if (typeof result_object === "object") {
          (result_object as Record<string, unknown>).__optional = "parent is optional";
        } else {
          result_object = { __optional: result_object };
        }
      }
      return result_object;
    },
  };
};

Types.extension = function (fields_def: FieldDefinition[]) {
  // fields_def is an array
  v.require_array(fields_def, (r: FieldDefinition) => {
    v.string(r.name);
    v.required(r.type, "st_operation");
  });
  return {
    fromByteBuffer(b: ByteBuffer) {
      let count = b.readVarint32();
      if (count === 0) {
        return undefined;
      }
      let o: Record<string, unknown> = {};
      if (count > fields_def.length) {
        throw new Error("two many fields");
      }
      while (count > 0) {
        let index = b.readVarint32();
        if (index >= fields_def.length) {
          throw new Error("index out of range");
        }
        let operation = fields_def[index]!;
        o[operation.name] = operation.type.fromByteBuffer(b);
        count--;
      }
      return o;
    },
    appendByteBuffer(b: ByteBuffer, object: Record<string, unknown>) {
      let tempBuffer = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, ByteBuffer.LITTLE_ENDIAN);
      var count = 0;
      if (object) {
        fields_def.forEach((f, i) => {
          if (object[f.name] !== undefined && object[f.name] !== null) {
            tempBuffer.writeVarint32(i);
            f.type.appendByteBuffer(tempBuffer, object[f.name]);
            count++;
          }
        });
      }
      b.writeVarint32(count);
      tempBuffer.flip();
      b.append(tempBuffer);

      return;
    },
    fromObject(object: Record<string, unknown>) {
      if (object === undefined) {
        return undefined;
      }
      /*
            return st_operation.fromObject(object);
            */
      var result: Record<string, unknown> = {};
      fields_def.forEach((f) => {
        if (object[f.name] !== undefined && object[f.name] !== null) {
          result[f.name] = f.type.fromObject(object[f.name]);
        }
      });
      return result;
    },
    toObject(object?: Record<string, unknown>, debug: DebugOptions = {}) {
      // toObject is only null save if use_default is true
      var result_object: Record<string, unknown> | undefined = (() => {
        if (object === undefined) {
          return undefined;
        } else {
          let result: Record<string, unknown> = {};
          fields_def.forEach((f) => {
            if (object[f.name] !== undefined && object[f.name] !== null) {
              result[f.name] = f.type.toObject(object[f.name], debug);
            }
          });
          return result;
        }
      })();

      if (debug.annotate) {
        if (typeof result_object === "object") {
          result_object.__optional = "parent is optional";
        } else {
          result_object = { __optional: result_object };
        }
      }
      return result_object;
    },
  };
};

Types.static_variant = function (_st_operations?: Serializer[]) {
  return {
    nosort: true as const,
    st_operations: _st_operations as Serializer[],
    fromByteBuffer(b: ByteBuffer): [number, unknown] {
      var type_id = b.readVarint32();
      var st_operation = this.st_operations[type_id]!;
      /*
      if (HEX_DUMP) {
        console.error(`static_variant id 0x${type_id.toString(16)} (${type_id})`);
      }
      */
      v.required(st_operation, `operation ${type_id}`);
      return [type_id, st_operation.fromByteBuffer(b)];
    },
    appendByteBuffer(b: ByteBuffer, object: [number, unknown]) {
      v.required(object);
      var type_id = object[0];
      var st_operation = this.st_operations[type_id]!;
      v.required(st_operation, `operation ${type_id}`);
      b.writeVarint32(type_id);
      st_operation.appendByteBuffer(b, object[1]);
      return;
    },
    fromObject(object: [number, unknown]): [number, unknown] {
      v.required(object);
      var type_id = object[0];
      var st_operation = this.st_operations[type_id]!;
      v.required(st_operation, `operation ${type_id}`);
      return [type_id, st_operation.fromObject(object[1])];
    },
    toObject(object?: [number, unknown], debug: DebugOptions = {}) {
      if (debug.use_default && object === undefined) {
        return [0, this.st_operations[0]!.toObject(undefined, debug)];
      }
      v.required(object);
      var type_id = object![0];
      var st_operation = this.st_operations[type_id]!;
      v.required(st_operation, `operation ${type_id}`);
      return [type_id, st_operation.toObject(object![1], debug)];
    },
  };
};

Types.map = function <K, V>(key_st_operation: Serializer<K>, value_st_operation: Serializer<V>) {
  return {
    validate(array: [K, V][]): [K, V][] {
      if (!Array.isArray(array)) {
        throw new Error("expecting array");
      }
      var dup_map: Record<string, true> = {};
      for (var i = 0, o; i < array.length; i++) {
        o = array[i]!;
        var ref;
        if (!(o.length === 2)) {
          throw new Error("expecting two elements");
        }
        if (((ref = typeof o[0]), ["number", "string"].indexOf(ref) >= 0)) {
          if (dup_map[o[0] as string] !== undefined) {
            throw new Error("duplicate (map)");
          }
          dup_map[o[0] as string] = true;
        }
      }
      return sortOperation(array, key_st_operation);
    },

    fromByteBuffer(this: MapSerializer<K, V>, b: ByteBuffer): [K, V][] {
      var result: [K, V][] = [];
      var end = b.readVarint32();
      for (var i = 0; 0 < end ? i < end : i > end; 0 < end ? i++ : i++) {
        result.push([key_st_operation.fromByteBuffer(b), value_st_operation.fromByteBuffer(b)]);
      }
      return this.validate(result);
    },

    appendByteBuffer(this: MapSerializer<K, V>, b: ByteBuffer, object: [K, V][]) {
      this.validate(object);
      b.writeVarint32(object.length);
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        key_st_operation.appendByteBuffer(b, o[0]);
        value_st_operation.appendByteBuffer(b, o[1]);
      }
      return;
    },
    fromObject(this: MapSerializer<K, V>, object: [K, V][]) {
      v.required(object);
      var result: [K, V][] = [];
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        result.push([key_st_operation.fromObject(o[0]), value_st_operation.fromObject(o[1])]);
      }
      return this.validate(result);
    },
    toObject(this: MapSerializer<K, V>, object?: [K, V][], debug: DebugOptions = {}): unknown[] {
      if (debug.use_default && object === undefined) {
        return [
          [
            key_st_operation.toObject(undefined, debug),
            value_st_operation.toObject(undefined, debug),
          ],
        ];
      }
      v.required(object);
      object = this.validate(object as [K, V][]);
      var result: unknown[] = [];
      for (var i = 0, o; i < object.length; i++) {
        o = object[i]!;
        result.push([
          key_st_operation.toObject(o[0], debug),
          value_st_operation.toObject(o[1], debug),
        ]);
      }
      return result;
    },
  };
};

Types.public_key = {
  toPublic(object: PublicKey | string | null | undefined): PublicKey | string | null | undefined {
    if ((object as { resolve?: unknown }).resolve !== undefined) {
      object = (object as { resolve: string } & (string | null | undefined)).resolve;
    }
    return object == null ? object : (object as PublicKey).Q ? object : PublicKey.fromStringOrThrow(object as string);
  },
  fromByteBuffer(b: ByteBuffer) {
    return fp.public_key(b) as PublicKey;
  },
  appendByteBuffer(b: ByteBuffer, object: PublicKey | string) {
    v.required(object);
    fp.public_key(b, Types.public_key.toPublic(object) as PublicKey | null | undefined);
    return;
  },
  fromObject(object: PublicKey | string) {
    v.required(object);
    if ((object as PublicKey).Q) {
      return object;
    }
    return Types.public_key.toPublic(object) as PublicKey | string;
  },
  toObject(object?: PublicKey | string, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return ChainConfig.address_prefix + "859gxfnXyUriMgUeThh1fWv3oqcpLFyHa3TfFYC4PK2HqhToVM";
    }
    v.required(object);
    return object!.toString();
  },
  compare(a: PublicKey | string, b: PublicKey | string) {
    return (Types.public_key.fromObject(a) as PublicKey)
      .toBlockchainAddress()
      .compare((Types.public_key.fromObject(b) as PublicKey).toBlockchainAddress());
  },
};

Types.address = {
  _to_address(object: Address | string): Address | string {
    v.required(object);
    if ((object as { addy?: Buffer }).addy) {
      return object;
    }
    return Address.fromString(object as string);
  },
  fromByteBuffer(b: ByteBuffer) {
    return new Address(fp.ripemd160(b) as Buffer);
  },
  appendByteBuffer(b: ByteBuffer, object: Address | string) {
    fp.ripemd160(b, (Types.address._to_address(object) as Address).toBuffer());
    return;
  },
  fromObject(object: Address | string) {
    return Types.address._to_address(object);
  },
  toObject(object?: Address | string, debug: DebugOptions = {}) {
    if (debug.use_default && object === undefined) {
      return ChainConfig.address_prefix + "664KmHxSuQyDsfwo4WEJvWpzg1QKdg67S";
    }
    return Types.address._to_address(object!).toString();
  },
  compare(a: Address, b: Address) {
    return strCmp(a.toString(), b.toString());
  },
};

// @lat: [[bts-serializer#Types registry]]
let strCmp = (a: string, b: string) => (a > b ? 1 : a < b ? -1 : 0);
// @lat: [[bts-serializer#Types registry]]
let firstEl: <T>(el: T) => unknown = (el) => (Array.isArray(el) ? el[0] : el);
// @lat: [[bts-serializer#Types registry]]
let sortOperation: <T>(array: T[], st_operation: Serializer) => T[] = (array, st_operation) =>
  st_operation.nosort
    ? array
    : st_operation.compare
    ? array.sort((a, b) => st_operation.compare!(firstEl(a), firstEl(b))) // custom compare operation
    : array.sort((a, b) =>
        typeof firstEl(a) === "number" && typeof firstEl(b) === "number"
          ? (firstEl(a) as number) - (firstEl(b) as number)
          : // A binary string compare does not work. Performanance is very good so HEX is used..  localeCompare is another option.
          Buffer.isBuffer(firstEl(a)) && Buffer.isBuffer(firstEl(b))
          ? strCmp((firstEl(a) as Buffer).toString("hex"), (firstEl(b) as Buffer).toString("hex"))
          : strCmp((firstEl(a) as string).toString(), (firstEl(b) as string).toString())
      );

export default Types;
