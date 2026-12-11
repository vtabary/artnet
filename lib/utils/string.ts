/**
 * Encode a string in a fixed size, null padded field.
 * @param size the size of the field in bytes
 * @param maxBytes the maximum number of bytes of the string, by default `size - 1` to keep a null terminator
 */
export function writeString(
  value: string,
  size: number,
  maxBytes = size - 1,
): number[] {
  const bytes = [...Buffer.from(value).subarray(0, Math.min(maxBytes, size))];

  return [...bytes, ...new Array<number>(size - bytes.length).fill(0)];
}

/**
 * Decode a null terminated string
 */
export function readString(bytes: number[]): string {
  const end = bytes.indexOf(0);

  return Buffer.from(end === -1 ? bytes : bytes.slice(0, end)).toString();
}
