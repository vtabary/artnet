import { RDM_VERSION } from "./rdm-definitions.js";
import { mergeInt16, splitInt16 } from "../utils/int16.js";

/**
 * Transports the non-discovery RDM messages.
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtRdm
 */
export interface IRdm {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * @default RDM_VERSION.STANDARD
   */
  rdmVersion?: RDM_VERSION;
  /**
   * The number of free entries in the RDM transmit queue of the gateway, 0 if not implemented
   * @default 0
   */
  fifoAvailable?: number;
  /**
   * The maximum number of entries in the RDM transmit queue of the gateway, 0 if not implemented
   * @default 0
   */
  fifoMax?: number;
  /**
   * The top 7 bits of the Port-Address which must action the command
   */
  net: number;
  command?: RDM_COMMAND;
  /**
   * The low 8 bits of the Port-Address which must action the command
   */
  address: number;
  /**
   * The RDM packet, without the DMX start code
   */
  rdmPacket: number[];
}

export enum RDM_COMMAND {
  /**
   * Process the RDM packet
   */
  PROCESS = 0x00,
}

const RDM_PACKET_OFFSET = 24;

export function buildContent(data: IRdm): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);

  return [
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    data.rdmVersion ?? RDM_VERSION.STANDARD, // RdmVer
    0, // Filler2
    ...new Array<number>(5).fill(0), // Spare1-5
    data.fifoAvailable ?? 0, // FifoAvail
    data.fifoMax ?? 0, // FifoMax
    data.net, // Net
    data.command ?? RDM_COMMAND.PROCESS, // Command
    data.address, // Address
    ...data.rdmPacket, // RdmPacket
  ];
}

/**
 * @param length the length of the packet received: the RDM packet has no length field, it ends with the UDP packet
 */
export function parseContent(packet: number[], length: number): IRdm {
  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    rdmVersion: packet[12] ?? RDM_VERSION.STANDARD,
    fifoAvailable: packet[19] ?? 0,
    fifoMax: packet[20] ?? 0,
    net: packet[21] ?? 0,
    command: packet[22] ?? RDM_COMMAND.PROCESS,
    address: packet[23] ?? 0,
    rdmPacket: packet.slice(RDM_PACKET_OFFSET, length),
  };
}
