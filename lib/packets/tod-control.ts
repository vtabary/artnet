import { mergeInt16, splitInt16 } from "../utils/int16.js";

/**
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtTodControl
 */
export interface ITodControl {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * The top 7 bits of the Port-Address of the DMX port which must action the command
   */
  net: number;
  command: TOD_CONTROL_COMMAND;
  /**
   * The low byte of the Port-Address of the DMX port which must action the command
   */
  address: number;
}

export enum TOD_CONTROL_COMMAND {
  /**
   * No action
   */
  NONE = 0x00,
  /**
   * The port flushes its TOD and instigates full discovery
   */
  FLUSH = 0x01,
  /**
   * The port ends current discovery but does not flush its TOD
   */
  END = 0x02,
  /**
   * The port enables incremental discovery
   */
  INC_ON = 0x03,
  /**
   * The port disables incremental discovery
   */
  INC_OFF = 0x04,
}

export function buildContent(data: ITodControl): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);

  return [
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    0, // Filler1
    0, // Filler2
    ...new Array<number>(7).fill(0), // Spare1-7
    data.net, // Net
    data.command, // Command
    data.address, // Address
  ];
}

export function parseContent(packet: number[]): ITodControl {
  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    net: packet[21] ?? 0,
    command: packet[22] ?? TOD_CONTROL_COMMAND.NONE,
    address: packet[23] ?? 0,
  };
}
