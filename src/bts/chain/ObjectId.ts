import v from "../serializer/SerializerValidation.ts";
import type ByteBuffer from "../serializer/ByteBuffer.ts";

var DB_MAX_INSTANCE_ID = (1n << 48n) - 1n;

// @lat: [[bts-chain#Object model helpers]]
class ObjectId {
  declare space: number;
  declare type: number;
  declare instance: bigint;

  constructor(space: number, type: number, instance: bigint) {
    this.space = space;
    this.type = type;
    this.instance = instance;
    var instance_string = this.instance.toString();
    var ObjectId = `${this.space}.${this.type}.${instance_string}`;
    if (!v.is_digits(instance_string)) {
      // @ts-expect-error pre-existing malformed throw (see future_plans/latent-bugs.md #4)
      throw new `Invalid object id ${ObjectId}`();
    }
  }

  static fromString(value: ObjectId | string): ObjectId {
    if (
      (value as ObjectId).space !== undefined &&
      (value as ObjectId).type !== undefined &&
      (value as ObjectId).instance !== undefined
    ) {
      return value as ObjectId;
    }

    var params = v.require_match(
      /^([0-9]+)\.([0-9]+)\.([0-9]+)$/,
      v.required(value, "ObjectId") as string,
      "ObjectId"
    );
    return new ObjectId(parseInt(params[1]!), parseInt(params[2]!), BigInt(params[3]!));
  }

  static fromLong(long: bigint): ObjectId {
    var space = Number(long >> 56n);
    var type = Number((long >> 48n) & 0x00ffn);
    var instance = long & DB_MAX_INSTANCE_ID;
    return new ObjectId(space, type, instance);
  }

  static fromByteBuffer(b: ByteBuffer): ObjectId {
    return ObjectId.fromLong(b.readUint64());
  }

  toLong(): bigint {
    return (BigInt(this.space) << 56n) | ((BigInt(this.type) << 48n) | BigInt(this.instance));
  }

  appendByteBuffer(b: ByteBuffer): ByteBuffer {
    return b.writeUint64(this.toLong());
  }

  toString(): string {
    return `${this.space}.${this.type}.${this.instance.toString()}`;
  }
}

export default ObjectId;

