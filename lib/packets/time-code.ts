import { mergeInt16, splitInt16 } from "../utils/int16.js";

/**
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtTimeCode
 */
export interface ITimeCode {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * The stream of time code, 0 is the master
   */
  streamId: number;
  /**
   * From 0 to 29, depending on the time code type
   */
  frames: number;
  seconds: number;
  minutes: number;
  hours: number;
  /**
   * The frame rate. Not named `type`, which is the opcode of the message.
   */
  timeCodeType: TIME_CODE_TYPE;
}

export enum TIME_CODE_TYPE {
  /**
   * 24fps
   */
  FILM = 0,
  /**
   * 25fps
   */
  EBU = 1,
  /**
   * 29.97fps
   */
  DF = 2,
  /**
   * 30fps
   */
  SMPTE = 3,
}

export function buildContent(data: ITimeCode): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);

  return [
    // Protocol
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    0, // Filler1
    data.streamId,
    data.frames,
    data.seconds,
    data.minutes,
    data.hours,
    data.timeCodeType,
  ];
}

export function parseContent(packet: number[]): ITimeCode {
  const protocol = mergeInt16(packet[11] ?? 0, packet[10] ?? 0);

  return {
    protocol,
    streamId: packet[13] ?? 0,
    frames: packet[14] ?? 0,
    seconds: packet[15] ?? 0,
    minutes: packet[16] ?? 0,
    hours: packet[17] ?? 0,
    timeCodeType: packet[18] ?? TIME_CODE_TYPE.FILM,
  };
}
