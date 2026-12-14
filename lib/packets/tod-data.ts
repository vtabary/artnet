import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { MalformedPacketError } from "./errors.js";
import { RDM_VERSION, UID_LENGTH, type IUid } from "./rdm-definitions.js";

/**
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtTodData
 */
export interface ITodData {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * @default RDM_VERSION.STANDARD
   */
  rdmVersion?: RDM_VERSION;
  /**
   * Physical port index, from 1 to 4
   */
  port: number;
  /**
   * The bound node which sent the packet, matching the BindIndex of its ArtPollReply. 1 means root device.
   */
  bindIndex: number;
  /**
   * The top 7 bits of the Port-Address of the output gateway DMX port
   */
  net: number;
  command: TOD_DATA_COMMAND;
  /**
   * The low 8 bits of the Port-Address of the output gateway DMX port: Sub-Net and Universe
   */
  address: number;
  /**
   * The total number of RDM devices discovered by this universe
   */
  uidTotal: number;
  /**
   * The index of this packet, when the TOD is sent in several packets (more than 200 UIDs)
   */
  blockCount: number;
  /**
   * The UIDs of this packet, 200 maximum
   */
  uids: IUid[];
}

export enum TOD_DATA_COMMAND {
  /**
   * The packet contains the entire TOD, or is the first packet of the TOD
   */
  TOD_FULL = 0x00,
  /**
   * The TOD is not available or the discovery is incomplete
   */
  TOD_NAK = 0xff,
}

const MAX_UIDS = 200;
const UIDS_OFFSET = 28;

export function buildContent(data: ITodData): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  const uidTotal = splitInt16(data.uidTotal);
  const uids = data.uids.slice(0, MAX_UIDS);

  return [
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    data.rdmVersion ?? RDM_VERSION.STANDARD, // RdmVer
    data.port, // Port
    ...new Array<number>(6).fill(0), // Spare1-6
    data.bindIndex, // BindIndex
    data.net, // Net
    data.command, // CommandResponse
    data.address, // Address
    uidTotal.high, // UidTotalHi
    uidTotal.low, // UidTotalLo
    data.blockCount, // BlockCount
    uids.length, // UidCount
    ...uids.flat(), // ToD
  ];
}

/**
 * The length required by the UidCount field
 */
export function getRequiredLength(packet: number[]): number {
  const count = packet[27] ?? 0;
  if (count > MAX_UIDS) {
    throw new MalformedPacketError(
      `TodData declares ${count} UIDs, ${MAX_UIDS} maximum`,
    );
  }
  return UIDS_OFFSET + count * UID_LENGTH;
}

export function parseContent(packet: number[]): ITodData {
  const count = packet[27] ?? 0;
  const uids: IUid[] = [];
  for (let i = 0; i < count; i++) {
    const start = UIDS_OFFSET + i * UID_LENGTH;
    uids.push(packet.slice(start, start + UID_LENGTH) as IUid);
  }

  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    rdmVersion: packet[12] ?? RDM_VERSION.STANDARD,
    port: packet[13] ?? 0,
    bindIndex: packet[20] ?? 0,
    net: packet[21] ?? 0,
    command: packet[22] ?? TOD_DATA_COMMAND.TOD_FULL,
    address: packet[23] ?? 0,
    uidTotal: mergeInt16(packet[25] ?? 0, packet[24] ?? 0),
    blockCount: packet[26] ?? 0,
    uids,
  };
}
