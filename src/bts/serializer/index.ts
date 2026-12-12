// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { ByteBuffer as bytebuffer, default as ByteBuffer } from "./ByteBuffer";
export { default as convert } from "./convert";
// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { default as ErrorWithCause, ErrorWithCause as error_with_cause } from "./error_with_cause";
// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { default as FastParser, FastParser as fastParser } from "./FastParser";
export * as ops from "./operations";
// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { default as precision, precision as Precision } from "./precision";
export {
	default as SerializerValidation,
	// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
	SerializerValidation as validator,
} from "./SerializerValidation";
// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { default as Serializer, Serializer as SerializerImpl } from "./serializer";
// @ts-expect-error pre-existing: aliases a named export that only exists as default (see future_plans/latent-bugs.md)
export { default as template, template as Template } from "./template";
export { default as types } from "./types";
