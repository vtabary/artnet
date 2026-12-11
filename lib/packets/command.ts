import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { readString, writeString } from "../utils/string.js";

export interface ICommand {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * The ESTA Manufacturer code
   */
  estaManufacturer: number;
  data: string;
}

export function buildContent(data: ICommand): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  const estaManufacturer = splitInt16(data.estaManufacturer ?? 0);
  // Null terminated payload, 512 bytes maximum including the null character
  const payload = [...Buffer.from(data.data).subarray(0, 511), 0];
  const payloadLength = splitInt16(payload.length);

  return [
    // Protocol
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    estaManufacturer.high, // Esta Manufacturer code High
    estaManufacturer.low, // Esta Manufacturer code Low
    payloadLength.high,
    payloadLength.low,
    ...payload,
  ];
}

export function parseContent(packet: number[]): ICommand {
  const payloadLength = mergeInt16(packet[15] ?? 0, packet[14] ?? 0);

  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    estaManufacturer: mergeInt16(packet[13] ?? 0, packet[12] ?? 0),
    data: readString(packet.slice(16, 16 + payloadLength)),
  };
}
