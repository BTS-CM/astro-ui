import assert from "assert";
import pkg from "bs58";
const { encode, decode } = pkg;
import deepEqual from "deep-equal";


import ChainConfig from "../ws/ChainConfig";
import { sha256, sha512, ripemd160 } from "./hash.ts";
import type PublicKey from "./PublicKey.ts";

// @lat: [[bts-ecc#Addresses]]
/** Addresses are shortened non-reversable hashes of a public key.  The full PublicKey is preferred.
 */
class Address {
  declare private addy: Buffer;

  constructor(addy: Buffer) {
    this.addy = addy;
  }

  static fromBuffer(buffer: Buffer): Address {
    var _hash = sha512(buffer);
    var addy = ripemd160(_hash);
    return new Address(addy);
  }

  static fromString(
    string: string,
    address_prefix: string = ChainConfig.address_prefix
  ): Address {
    var prefix = string.slice(0, address_prefix.length);
    assert.equal(
      address_prefix,
      prefix,
      `Expecting key to begin with ${address_prefix}, instead got ${prefix}`
    );
    var addyEncoded = string.slice(address_prefix.length);
    var addy = Buffer.from(decode(addyEncoded));
    var checksum = addy.slice(-4);
    addy = addy.slice(0, -4);
    var new_checksum = ripemd160(addy);
    new_checksum = new_checksum.slice(0, 4);
    var isEqual = deepEqual(checksum, new_checksum); //, 'Invalid checksum'
    if (!isEqual) {
      throw new Error("Checksum did not match");
    }
    return new Address(addy);
  }

  /** @return Address - Compressed PTS format (by default) */
  static fromPublic(
    public_key: PublicKey,
    compressed = true,
    version = 56
  ): Address {
    var sha2 = sha256(public_key.toBuffer(compressed));
    var rep = ripemd160(sha2);
    var versionBuffer = Buffer.alloc(1);
    versionBuffer.writeUInt8(0xff & version, 0);
    var addr = Buffer.concat([versionBuffer, rep]);
    var check = sha256(addr);
    check = sha256(check);
    var buffer = Buffer.concat([addr, check.slice(0, 4)]);
    return new Address(ripemd160(buffer));
  }

  toBuffer(): Buffer {
    return this.addy;
  }

  toString(address_prefix: string = ChainConfig.address_prefix): string {
    var checksum = ripemd160(this.addy);
    var addy = Buffer.concat([this.addy, checksum.slice(0, 4)]);
    return address_prefix + encode(addy);
  }
}

export default Address;
