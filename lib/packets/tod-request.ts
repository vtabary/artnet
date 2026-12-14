import { MalformedPacketError } from "./errors.js";
import { mergeInt16, splitInt16 } from "../utils/int16.js";

/**
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtTodRequest
 */
export interface ITodRequest {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * The top 7 bits of the Port-Address of the nodes which must respond
   */
  net: number;
  command?: TOD_REQUEST_COMMAND;
  /**
   * The low bytes of the Port-Addresses of the output gateways which must respond, 32 maximum
   */
  addresses: number[];
}

export enum TOD_REQUEST_COMMAND {
  /**
   * Send the entire TOD
   */
  TOD_FULL = 0x00,
}

const MAX_ADDRESSES = 32;
const ADDRESSES_OFFSET = 24;

export function buildContent(data: ITodRequest): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  const addresses = data.addresses.slice(0, MAX_ADDRESSES);

  return [
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    0, // Filler1
    0, // Filler2
    ...new Array<number>(7).fill(0), // Spare1-7
    data.net, // Net
    data.command ?? TOD_REQUEST_COMMAND.TOD_FULL, // Command
    addresses.length, // AddCount
    // Address[32]: the unused entries are sent as 0
    ...addresses,
    ...new Array<number>(MAX_ADDRESSES - addresses.length).fill(0),
  ];
}

/**
 * The length required by the AddCount field
 */
export function getRequiredLength(packet: number[]): number {
  const count = packet[23] ?? 0;
  if (count > MAX_ADDRESSES) {
    throw new MalformedPacketError(
      `TodRequest declares ${count} addresses, ${MAX_ADDRESSES} maximum`,
    );
  }
  return ADDRESSES_OFFSET + count;
}

export function parseContent(packet: number[]): ITodRequest {
  const count = packet[23] ?? 0;

  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    net: packet[21] ?? 0,
    command: packet[22] ?? TOD_REQUEST_COMMAND.TOD_FULL,
    addresses: packet.slice(ADDRESSES_OFFSET, ADDRESSES_OFFSET + count),
  };
}
