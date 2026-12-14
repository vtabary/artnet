import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { readString } from "../utils/string.js";
import type { DATA_REQUEST } from "./definitions.js";

export interface IDataReply {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * The ESTA Manufacturer code
   */
  estaManufacturer: number;
  oem: number;
  request: DATA_REQUEST;
  payload: string;
}

export function buildContent(data: IDataReply): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  const estaManufacturer = splitInt16(data.estaManufacturer ?? 0);
  const oem = splitInt16(data.oem ?? 0);
  const request = splitInt16(data.request ?? 0);
  // Null terminated payload, 512 bytes maximum including the null character
  const payload = [...Buffer.from(data.payload).subarray(0, 511), 0];
  const payloadLength = splitInt16(payload.length);

  return [
    // Protocol
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    estaManufacturer.high, // Esta Manufacturer code High
    estaManufacturer.low, // Esta Manufacturer code Low
    oem.high, // Oem High
    oem.low, // Oem Low
    request.high, // Request high
    request.low, // Request low
    payloadLength.high,
    payloadLength.low,
    ...payload,
  ];
}

export function parseContent(packet: number[]): IDataReply {
  const payloadLength = mergeInt16(packet[19] ?? 0, packet[18] ?? 0);

  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    estaManufacturer: mergeInt16(packet[13] ?? 0, packet[12] ?? 0),
    oem: mergeInt16(packet[15] ?? 0, packet[14] ?? 0),
    request: mergeInt16(packet[17] ?? 0, packet[16] ?? 0),
    payload: readString(packet.slice(20, 20 + payloadLength)),
  };
}
