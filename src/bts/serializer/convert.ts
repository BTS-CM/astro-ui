import ByteBuffer from "./ByteBuffer.ts";
import { Buffer } from "buffer";

/**
 * Wrap a serializer `type` with hex/binary/buffer (de)serialization helpers.
 *
 * Ported from bitsharesjs `lib/serializer/src/convert.js`.
 * Modernized: uses the local `ByteBuffer` (drop-in for the `bytebuffer`
 * package) and native `Buffer` instead of `safe-buffer`. No new deps.
 */

// @lat: [[bts-serializer#Support modules]]
export default function convert(type: any) {
  return {
    fromHex(hex: string) {
      const b = ByteBuffer.fromHex(hex, ByteBuffer.LITTLE_ENDIAN);
      return type.fromByteBuffer(b);
    },

    toHex(object: any) {
      const b = toByteBuffer(type, object);
      return b.toHex();
    },

    fromBuffer(buffer: Buffer) {
      const b = ByteBuffer.fromBinary(
        Buffer.from(buffer).toString("binary"),
        ByteBuffer.LITTLE_ENDIAN
      );
      return type.fromByteBuffer(b);
    },

    toBuffer(object: any) {
      return Buffer.from(toByteBuffer(type, object).toBinary(), "binary");
    },

    fromBinary(string: string) {
      const b = ByteBuffer.fromBinary(string, ByteBuffer.LITTLE_ENDIAN);
      return type.fromByteBuffer(b);
    },

    toBinary(object: any) {
      return toByteBuffer(type, object).toBinary();
    },
  };
}

// @lat: [[bts-serializer#Support modules]]
const toByteBuffer = function (type: any, object: any): ByteBuffer {
  const b = new ByteBuffer(
    ByteBuffer.DEFAULT_CAPACITY,
    ByteBuffer.LITTLE_ENDIAN
  );
  type.appendByteBuffer(b, object);
  return b.copy(0, b.offset);
};
