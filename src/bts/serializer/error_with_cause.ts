// @lat: [[bts-serializer#Serializer core]]
/** Exception nesting.  */
class ErrorWithCause {
    declare message: string;
    declare stack: string;

    constructor(message: string, cause?: unknown) {
        this.message = message;
        if (
            typeof cause !== "undefined" && cause !== null
                ? (cause as { message?: string }).message
                : undefined
        ) {
            this.message =
                `cause\t${(cause as { message?: string }).message}\t` + this.message;
        }

        var stack = ""; //(new Error).stack
        if (
            typeof cause !== "undefined" && cause !== null
                ? (cause as { stack?: string }).stack
                : undefined
        ) {
            stack = `caused by\n\t${(cause as { stack?: string }).stack}\t` + stack;
        }

        this.stack = this.message + "\n" + stack;
    }

    static throw(message: string, cause?: unknown): never {
        var msg = message;
        if (
            typeof cause !== "undefined" && cause !== null
                ? (cause as { message?: string }).message
                : undefined
        ) {
            msg += `\t cause: ${(cause as { message?: string }).message} `;
        }
        if (
            typeof cause !== "undefined" && cause !== null
                ? (cause as { stack?: string }).stack
                : undefined
        ) {
            msg += `\n stack: ${(cause as { stack?: string }).stack} `;
        }
        throw new Error(msg);
    }
}

export default ErrorWithCause;
