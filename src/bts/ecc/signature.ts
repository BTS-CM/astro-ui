import * as secp256k1Module from "@noble/curves/secp256k1.js";
const { secp256k1 } = secp256k1Module;
import assert from "assert";

import { sign, recoverPubKey, verify, calcPubKeyRecoveryParam, type Secp256k1Point } from "./ecdsa.ts";
import { sha256 } from "./hash.ts";
import PublicKey from "./PublicKey.ts";
import type PrivateKey from "./PrivateKey.ts";

import { Buffer } from "buffer";

import ByteBuffer from "../serializer/ByteBuffer.ts";

// @lat: [[bts-ecc#Signatures]]
class Signature {
  r: bigint;
  s: bigint;
  i: number;

  constructor(r1: bigint, s1: bigint, i1: number) {
    this.r = r1;
    this.s = s1;
    this.i = i1;
    assert.equal(this.r != null, true, "Missing parameter");
    assert.equal(this.s != null, true, "Missing parameter");
    assert.equal(this.i != null, true, "Missing parameter");
  }

  static fromBuffer(buf: Buffer): Signature {
    var i: number, r: bigint, s: bigint;
    assert.equal(buf.length, 65, "Invalid signature length");
    i = buf.readUInt8(0);
    assert.equal(i - 27, (i - 27) & 7, "Invalid signature parameter");
    r = readUInt256BE(buf, 1);
    s = readUInt256BE(buf, 33);
    return new Signature(r, s, i);
  }

  toBuffer(): Buffer {
    var buf;
    buf = Buffer.alloc(65);
    buf.writeUInt8(this.i, 0);
    writeUInt256BE(buf, this.r, 1);
    writeUInt256BE(buf, this.s, 33);
    return buf;
  }

  recoverPublicKeyFromBuffer(buffer: Buffer): PublicKey {
    return this.recoverPublicKey(sha256(buffer));
  }

  /**
   * @return {PublicKey}
   */
  recoverPublicKey(sha256_buffer: Buffer): PublicKey {
    let Q: Secp256k1Point | null, e: bigint, i: number;
    e = BigInt("0x" + Buffer.from(sha256_buffer).toString("hex"));
    i = this.i;
    i -= 27;
    i = i & 3;
    Q = recoverPubKey(secp256k1, e, this, i);
    return PublicKey.fromPoint(Q);
  }

  /**
   * @param {Buffer} buf
   * @param {PrivateKey} private_key
   * @return {Signature}
   */
  static signBuffer(
    buf: Buffer,
    private_key: PrivateKey,
    _public_key?: PublicKey
  ): Signature {
    var _hash = sha256(buf);
    return Signature.signBufferSha256(_hash, private_key);
  }

  /** Sign a buffer of exactly 32 bytes in size (sha256(text))
   * @param {Buffer} buf_sha256 - 32 bytes binary
   * @param {PrivateKey} private_key
   * @return {Signature}
   */
  static signBufferSha256(buf_sha256: Buffer, private_key: PrivateKey): Signature {
    if (buf_sha256.length !== 32 || !Buffer.isBuffer(buf_sha256))
      throw new Error("buf_sha256: 32 byte buffer requred");
    var der: Buffer, e: bigint, ecsignature: ReturnType<typeof sign>, i: number | null, nonce: number;
    i = null;
    nonce = 0;
    e = BigInt("0x" + buf_sha256.toString("hex"));
    while (true) {
      ecsignature = sign(secp256k1, buf_sha256, private_key.d, nonce++);
      der = ecsignature.toDER();
      // noble produces canonical low-S 32-byte r/s; length constraint satisfied
      i = calcPubKeyRecoveryParam(secp256k1, e, ecsignature, private_key.toPublicKey().Q!);
      i += 4; // compressed
      i += 27; // compact  //  24 or 27 :( forcing odd-y 2nd key candidate
      break;
    }
    return new Signature(ecsignature.r, ecsignature.s, i);
  }

  static sign(string: string, private_key: PrivateKey): Signature {
    return Signature.signBuffer(Buffer.from(string), private_key);
  }

  verifyBuffer(buf: Buffer, public_key: PublicKey): boolean {
    var _hash = sha256(buf);
    return this.verifyHash(_hash, public_key);
  }

  verifyHash(hash: Buffer, public_key: PublicKey): boolean {
    assert.equal(hash.length, 32, "A SHA 256 should be 32 bytes long, instead got " + hash.length);
    return verify(
      secp256k1,
      hash,
      {
        r: this.r,
        s: this.s,
      },
      public_key.Q!
    );
  }

  /* <HEX> */

  toByteBuffer(): ByteBuffer {
    var b;
    b = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, ByteBuffer.LITTLE_ENDIAN);
    (this as unknown as { appendByteBuffer(b: ByteBuffer): void }).appendByteBuffer(b);
    return b.copy(0, b.offset);
  }

  static fromHex(hex: string): Signature {
    return Signature.fromBuffer(Buffer.from(hex, "hex"));
  }

  toHex(): string {
    return this.toBuffer().toString("hex");
  }

  static signHex(hex: string, private_key: PrivateKey): Signature {
    var buf;
    buf = Buffer.from(hex, "hex");
    return Signature.signBuffer(buf, private_key);
  }

  verifyHex(hex: string, public_key: PublicKey): boolean {
    var buf;
    buf = Buffer.from(hex, "hex");
    return this.verifyBuffer(buf, public_key);
  }
}

// @lat: [[bts-ecc#Signatures]]
// --- 256-bit big-endian buffer <-> bigint helpers (shared shape with ecsignature) ---
function readUInt256BE(buffer: Buffer, start: number): bigint {
  var end = start + 32;
  if (end > buffer.length) end = buffer.length;
  var slice = buffer.slice(start, end);
  if (slice.length < 32) {
    slice = Buffer.concat([Buffer.alloc(32 - slice.length), slice]);
  }
  return BigInt("0x" + slice.toString("hex"));
}
// @lat: [[bts-ecc#Signatures]]
function writeUInt256BE(buffer: Buffer, value: bigint, offset: number): void {
  const hex = value.toString(16).padStart(64, "0");
  Buffer.from(hex, "hex").copy(buffer, offset);
}

export default Signature;
