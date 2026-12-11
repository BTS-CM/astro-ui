/**
 * Forum validation + catalog helpers.
 *
 * Pure module (no DOM, no network, no store imports) so it can be unit
 * tested in Node. Mirrors the trust model of trollboxAttach.js:
 * - Shape is checked here with anchored regexes + exact-keys checks.
 *   Anything malformed decodes to null and never renders.
 * - Authorship is NEVER taken from payload fields: there are no `u`/`v`/`t`
 *   fields at all. The author is always `storageObject.account`
 *   (chain-stamped payer). Display names resolve live via get_accounts.
 * - Topics/replies carry an optional `attach` (trollbox attachment shape,
 *   at most one per post). Attachment validation is injected by the caller
 *   (customOperations.js wires validateAttachmentShape) to keep this
 *   module dependency-free.
 * - The catalog IS the type: objects in `forum-<channel>` are topics,
 *   objects in `forum-topic-<hash16>` are replies. Cross-shaped payloads
 *   are hidden.
 *
 * Thread identity: topic key `th` (buildMessageKey format) + creator
 * account id bind the thread's reply catalog:
 *   cc = `forum-topic-${threadHash(creatorAccountId, th)}`
 * where threadHash = first 16 hex chars of SHA256("<accountId>|<th>").
 * Only the (account, th) pair that created the topic reproduces the hash,
 * so forged thread pointers fail verification and are hidden.
 */

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex as toHex, utf8ToBytes } from "@noble/hashes/utils.js";

/** Static sub-forum channel. */
export interface ForumChannel { id: string }

/** Canonical validated forum topic (trimmed). */
export interface ForumTopicShape {
  title: string;
  text: string;
  attach?: unknown;
}
/** Canonical validated forum reply (trimmed). */
export interface ForumReplyShape {
  text: string;
  attach?: unknown;
}
/** Injected attachment validator (customOperations wires the trollbox one). */
export type AttachmentValidator = (value: unknown) => unknown;

/** Static sub-forum channels. No language partitions: the topic's own
 *  title/body implies its language. */
export const FORUM_CHANNELS: ForumChannel[] = [
  { id: "general" },
  { id: "announcements" },
  { id: "trading" },
  { id: "governance" },
  { id: "dev" },
];

// @lat: [[lib#Forum content]]
export function isForumChannel(id: unknown): boolean {
  return (
    typeof id === "string" && FORUM_CHANNELS.some((c) => c.id === id)
  );
}

// @lat: [[lib#Forum content]]
/** Index catalog for a channel: the only messages in it are topics
 *  (ad + OP unified in a single object). */
export function forumChannelCatalog(channelId: unknown): string | null {
  if (!isForumChannel(channelId)) {
    return null;
  }
  return `forum-${channelId}`;
}

// @lat: [[lib#Forum content]]
/** Canonical hash preimage. Separator `|` cannot appear in either side:
 *  account ids match /^1\.2\.\d+$/ and thread keys match /^\d+-[0-9a-f]{6}$/. */
export function threadHashInput(accountId: string, threadKey: string) {
  return `${accountId}|${threadKey}`;
}

// @lat: [[lib#Forum content]]
/** First 16 lowercase hex chars of SHA256(accountId|threadKey) — 64-bit,
 *  collision-negligible, keeps catalogs short. Frozen at v1: changing the
 *  algo or truncation orphans existing threads. */
export function threadHash(accountId: unknown, threadKey: unknown): string | null {
  if (!isAccountId(accountId) || !isThreadKey(threadKey)) {
    return null;
  }
  return toHex(sha256(utf8ToBytes(threadHashInput(accountId, threadKey)))).slice(
    0,
    16
  );
}

// @lat: [[lib#Forum content]]
/** Reply catalog for a thread, or null when the inputs are malformed. */
export function forumTopicCatalog(accountId: unknown, threadKey: unknown): string | null {
  const h = threadHash(accountId, threadKey);
  return h ? `forum-topic-${h}` : null;
}

// @lat: [[lib#Forum content]]
/** Display noun for an attachment kind ("pair" → "trading pair").
 *  Used for hover text; callers translate via Forum:attachNoun* keys. */
export function attachmentNoun(type: string | null | undefined): string {
  switch (type) {
    case "asset":
      return "asset";
    case "pair":
      return "trading pair";
    case "pool":
      return "liquidity pool";
    case "offer":
      return "credit offer";
    case "barter":
      return "barter proposal";
    default:
      return "attachment";
  }
}

// @lat: [[lib#Forum content]]
/** True when `catalog` is a well-formed thread-reply catalog name. */
export function isForumTopicCatalog(catalog: unknown): catalog is string {
  return typeof catalog === "string" && /^forum-topic-[0-9a-f]{16}$/.test(catalog);
}

// @lat: [[lib#Forum content]]
/**
 * Verify a thread pointer: does `catalog` equal the catalog derived from
 * the topic's chain-stamped author account + key? Mismatch → hide.
 */
export function verifyThreadCatalog(topicAccount: unknown, topicKey: unknown, catalog: unknown): boolean {
  if (!isAccountId(topicAccount) || !isThreadKey(topicKey)) {
    return false;
  }
  return forumTopicCatalog(topicAccount, topicKey) === catalog;
}

// @lat: [[lib#Forum content]]
export function isAccountId(v: unknown): v is string {
  return typeof v === "string" && /^1\.2\.\d+$/.test(v);
}

// @lat: [[lib#Forum content]]
/** buildMessageKey format: "<ms>-<rand6hex>". */
export function isThreadKey(v: unknown): v is string {
  return typeof v === "string" && /^\d+-[0-9a-f]{6}$/.test(v);
}

export const FORUM_TITLE_MIN = 3;
export const FORUM_TITLE_MAX = 120;
/** Max forum post/reply body size in UTF-8 bytes of the trimmed text field.
 *  Chain `maxBytes` (maximum_transaction_size - reserve) still hard-caps the
 *  packed value on top of this. */
export const FORUM_TEXT_MAX_BYTES = 256 * 1024;
// Legacy char cap, kept for reference only (no longer enforced).
export const FORUM_TEXT_MAX_CHARS = 1500;

// @lat: [[lib#Forum content]]
function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str).length;
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.byteLength(str, "utf8");
  }
  // Fallback: approximate (ASCII-heavy paths only).
  return unescape(encodeURIComponent(str)).length;
}

// @lat: [[lib#Forum content]]
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

// @lat: [[lib#Forum content]]
function hasExactKeys(obj: Record<string, unknown>, keys: readonly string[]) {
  const actual = Object.keys(obj).sort();
  const expected = [...keys].sort();
  return (
    actual.length === expected.length &&
    actual.every((k, i) => k === expected[i])
  );
}

// @lat: [[lib#Forum content]]
function isTitleString(v: unknown): v is string {
  if (typeof v !== "string") {
    return false;
  }
  const t = v.trim();
  return t.length >= FORUM_TITLE_MIN && t.length <= FORUM_TITLE_MAX;
}

// @lat: [[lib#Forum content]]
function isTextString(v: unknown): v is string {
  if (typeof v !== "string") {
    return false;
  }
  const t = v.trim();
  if (t.length === 0) {
    return false;
  }
  return utf8ByteLength(t) <= FORUM_TEXT_MAX_BYTES;
}

// @lat: [[lib#Forum content]]
/**
 * Validate a raw topic value (from a `forum-<channel>` catalog).
 * Shape is {title, text} with an optional `attach` (trollbox attachment
 * shape, at most one). Returns the canonical {title, text, attach?}
 * (trimmed) or null. Authorship is never read here — it always comes
 * from storageObject.account (chain-stamped payer).
 */
export function validateTopicShape(
  raw: unknown,
  validateAttachment?: AttachmentValidator
): ForumTopicShape | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const hasAttach = Object.prototype.hasOwnProperty.call(raw, "attach");
  if (!hasExactKeys(raw, hasAttach ? ["title", "text", "attach"] : ["title", "text"])) {
    return null;
  }
  if (!isTitleString(raw.title) || !isTextString(raw.text)) {
    return null;
  }
  const out: ForumTopicShape = { title: raw.title.trim(), text: raw.text.trim() };
  if (hasAttach) {
    if (typeof validateAttachment !== "function") {
      return null;
    }
    const attach = validateAttachment(raw.attach);
    if (!attach) {
      return null;
    }
    out.attach = attach;
  }
  return out;
}

// @lat: [[lib#Forum content]]
/**
 * Validate a raw reply value (from a `forum-topic-<hash>` catalog).
 * Shape is {text} with an optional `attach`. Threading is a `> ` quote
 * convention inside the text, not a protocol field. Returns {text,
 * attach?} (trimmed) or null.
 */
export function validateReplyShape(
  raw: unknown,
  validateAttachment?: AttachmentValidator
): ForumReplyShape | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const hasAttach = Object.prototype.hasOwnProperty.call(raw, "attach");
  if (!hasExactKeys(raw, hasAttach ? ["text", "attach"] : ["text"])) {
    return null;
  }
  if (!isTextString(raw.text)) {
    return null;
  }
  const out: ForumReplyShape = { text: raw.text.trim() };
  if (hasAttach) {
    if (typeof validateAttachment !== "function") {
      return null;
    }
    const attach = validateAttachment(raw.attach);
    if (!attach) {
      return null;
    }
    out.attach = attach;
  }
  return out;
}
