import ByteBuffer from "./ByteBuffer.ts";
import { Buffer } from "buffer";
import type { Serializer } from "./types.ts";

/**
 * Wrap a serializer `type` with hex/binary/buffer (de)serialization helpers.
 *
 * Ported from bitsharesjs `lib/serializer/src/convert.js`.
 * Modernized: uses the local `ByteBuffer` (drop-in for the `bytebuffer`
 * package) and native `Buffer` instead of `safe-buffer`. No new deps.
 */

// @lat: [[bts-serializer#Support modules]]
export default function convert<T>(type: Serializer<T>) {
  return {
    fromHex(hex: string): T {
      const b = ByteBuffer.fromHex(hex, ByteBuffer.LITTLE_ENDIAN);
      return type.fromByteBuffer(b);
    },

    toHex(object: T): string {
      const b = toByteBuffer(type, object);
      return b.toHex();
    },

    fromBuffer(buffer: Buffer): T {
      const b = ByteBuffer.fromBinary(
        Buffer.from(buffer).toString("binary"),
        ByteBuffer.LITTLE_ENDIAN
      );
      return type.fromByteBuffer(b);
    },

    toBuffer(object: T): Buffer {
      return Buffer.from(toByteBuffer(type, object).toBinary(), "binary");
    },

    fromBinary(string: string): T {
      const b = ByteBuffer.fromBinary(string, ByteBuffer.LITTLE_ENDIAN);
      return type.fromByteBuffer(b);
    },

    toBinary(object: T): string {
      return toByteBuffer(type, object).toBinary();
    },
  };
}

// @lat: [[bts-serializer#Support modules]]
const toByteBuffer = function <T>(
  type: Serializer<T>,
  object: T
): ByteBuffer {
  const b = new ByteBuffer(
    ByteBuffer.DEFAULT_CAPACITY,
    ByteBuffer.LITTLE_ENDIAN
  );
  type.appendByteBuffer(b, object);
  return b.copy(0, b.offset);
};
