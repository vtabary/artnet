import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { readString } from "../utils/string.js";
import { PRIORITY } from "./definitions.js";

export interface IDiagData {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  diagPriority: PRIORITY;
  logicalPort: number;
  data: string;
}

export function buildContent(data: IDiagData): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  // Null terminated payload, 512 bytes maximum including the null character
  const payload = [...Buffer.from(data.data).subarray(0, 511), 0];
  const length = splitInt16(payload.length);

  return [
    // Protocol
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    0, // Ignore by receiver, set to zero by sender.
    data.diagPriority,
    data.logicalPort,
    0, // Ignore by receiver, set to zero by sender.
    length.high,
    length.low,
    ...payload,
  ];
}

export function parseContent(packet: number[]): IDiagData {
  const protocol = mergeInt16(packet[11] ?? 0, packet[10] ?? 0);
  const length = mergeInt16(packet[17] ?? 0, packet[16] ?? 0);

  return {
    protocol,
    diagPriority: packet[13] ?? PRIORITY.LOW,
    logicalPort: packet[14] ?? 0,
    data: readString(packet.slice(18, 18 + length)),
  };
}
