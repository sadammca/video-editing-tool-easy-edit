const HEX_PATTERN = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Parse a user-typed colour code (`#E13737`, `e13737`, `#f00`, `f00`) into a
 * normalised lowercase `#rrggbb` string, or `null` when it is not a valid code.
 */
export function parseHexColor(input: string): string | null {
  const match = HEX_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  let digits = match[1]!.toLowerCase();
  if (digits.length === 3) {
    digits = digits
      .split("")
      .map((digit) => digit + digit)
      .join("");
  }
  return `#${digits}`;
}
