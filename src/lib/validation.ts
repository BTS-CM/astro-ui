/**
 * Shared account/password validation helpers.
 * Previously copy-pasted between ChangePassword.jsx and CreateAccount.jsx.
 */

// @lat: [[lib#Utilities]]
export function getValidationBorder(isValid: boolean): string {
  return isValid ? "border-green-500" : "border-red-500";
}

// @lat: [[lib#Utilities]]
export function passwordsMatch(a: unknown, b: unknown): boolean {
  return typeof a === "string" && a.length > 0 && a === b;
}

// @lat: [[lib#Utilities]]
export function isValidAccountName(name: unknown): boolean {
  if (!name || typeof name !== "string") return false;
  if (name.length > 63 || name.length < 1) return false;
  return /^[a-z0-9.-]+$/.test(name);
}
