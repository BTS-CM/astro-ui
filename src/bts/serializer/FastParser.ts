import PublicKey from "../ecc/PublicKey.ts";
import type ByteBuffer from "./ByteBuffer.ts";

// @lat: [[bts-serializer#Support modules]]
class FastParser {
  static fixed_data(
    b: ByteBuffer | false | null | undefined,
    len: number,
    buffer?: Buffer | null
  ): Buffer | undefined {
    if (!b) {
      return;
    }
    if (buffer) {
      let data = buffer.slice(0, len).toString("binary");
      b.append(data, "binary");
      while (len-- > data.length) {
        b.writeUint8(0);
      }
    } else {
      let b_copy = b.copy(b.offset, b.offset + len);
      b.skip(len);
      return Buffer.from(b_copy.toBinary(), "binary");
    }
  }

  static public_key(
    b: ByteBuffer | false | null | undefined,
    public_key?: PublicKey | null
  ): PublicKey | undefined {
    if (!b) {
      return;
    }
    if (public_key) {
      var buffer = public_key.toBuffer();
      b.append(buffer.toString("binary"), "binary");
      return;
    } else {
      buffer = FastParser.fixed_data(b, 33) as Buffer;
      return PublicKey.fromBuffer(buffer);
    }
  }

  static ripemd160(
    b: ByteBuffer | false | null | undefined,
    ripemd160?: Buffer | null
  ): Buffer | undefined {
    if (!b) {
      return;
    }
    if (ripemd160) {
      FastParser.fixed_data(b, 20, ripemd160);
      return;
    } else {
      return FastParser.fixed_data(b, 20);
    }
  }

  static time_point_sec(
    b: ByteBuffer | false | null | undefined,
    epoch?: number
  ): Date | undefined {
    if (epoch) {
      epoch = Math.ceil(epoch / 1000);
      (b as ByteBuffer).writeInt32(epoch);
      return;
    } else {
      epoch = (b as ByteBuffer).readInt32(); // fc::time_point_sec
      return new Date((epoch as number) * 1000);
    }
  }
}

export default FastParser;
