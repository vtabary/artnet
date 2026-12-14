import { OP_CODES, type IArtNetContent } from "./definitions.js";
import * as addressFunctions from "./packets/address.js";
import * as commandFunctions from "./packets/command.js";
import * as dataReplyFunctions from "./packets/data-reply.js";
import * as dataRequestFunctions from "./packets/data-request.js";
import * as diagDataFunctions from "./packets/diag-data.js";
import {
  MalformedPacketError,
  NotArtNetPacketError,
} from "./packets/errors.js";
import * as dmxFunctions from "./packets/dmx.js";
import * as inputFunctions from "./packets/input.js";
import * as ipProgReplyFunctions from "./packets/ip-prog-reply.js";
import * as ipProgFunctions from "./packets/ip-prog.js";
import * as notImplementedFunctions from "./packets/not-implemented.js";
import * as nzsFunctions from "./packets/nzs.js";
import * as pollReplyFunctions from "./packets/poll-reply.js";
import * as pollFunctions from "./packets/poll.js";
import * as rdmSubFunctions from "./packets/rdm-sub.js";
import * as rdmFunctions from "./packets/rdm.js";
import * as syncFunctions from "./packets/sync.js";
import * as timeCodeFunctions from "./packets/time-code.js";
import * as todControlFunctions from "./packets/tod-control.js";
import * as todDataFunctions from "./packets/tod-data.js";
import * as todRequestFunctions from "./packets/tod-request.js";
import * as triggerFunctions from "./packets/trigger.js";
import { mergeInt16, splitInt16 } from "./utils/int16.js";

const FUNCTIONS = {
  [OP_CODES.POLL]: pollFunctions,
  [OP_CODES.POLL_REPLY]: pollReplyFunctions,
  [OP_CODES.IP_PROG]: ipProgFunctions,
  [OP_CODES.IP_PROG_REPLY]: ipProgReplyFunctions,
  [OP_CODES.ADDRESS]: addressFunctions,
  [OP_CODES.DATA_REQUEST]: dataRequestFunctions,
  [OP_CODES.DATA_REPLY]: dataReplyFunctions,
  [OP_CODES.DIAG_DATA]: diagDataFunctions,
  [OP_CODES.TIME_CODE]: timeCodeFunctions,
  [OP_CODES.COMMAND]: commandFunctions,
  [OP_CODES.TRIGGER]: triggerFunctions,
  [OP_CODES.DMX]: dmxFunctions,
  [OP_CODES.SYNC]: syncFunctions,
  [OP_CODES.NZS]: nzsFunctions,
  [OP_CODES.INPUT]: inputFunctions,

  // Deprecated
  [OP_CODES.MAC_MASTER]: notImplementedFunctions,
  // Deprecated
  [OP_CODES.MAC_SLAVE]: notImplementedFunctions,
  // Not supported yet

  [OP_CODES.FIRMWARE_MASTER]: notImplementedFunctions,
  [OP_CODES.FIRMWARE_REPLY]: notImplementedFunctions,
  [OP_CODES.TOD_REQUEST]: todRequestFunctions,
  [OP_CODES.TOD_DATA]: todDataFunctions,
  [OP_CODES.TOD_CONTROL]: todControlFunctions,
  [OP_CODES.RDM]: rdmFunctions,
  [OP_CODES.RDM_SUB]: rdmSubFunctions,
  [OP_CODES.VIDEO_SETUP]: notImplementedFunctions,
  [OP_CODES.VIDEO_PALETTE]: notImplementedFunctions,
  [OP_CODES.VIDEO_DATA]: notImplementedFunctions,
  [OP_CODES.MEDIA]: notImplementedFunctions,
  [OP_CODES.MEDIA_PATCH]: notImplementedFunctions,
  [OP_CODES.MEDIA_CONTROL]: notImplementedFunctions,
  [OP_CODES.MEDIA_CONTROL_REPLY]: notImplementedFunctions,
  [OP_CODES.DIRECTORY]: notImplementedFunctions,
  [OP_CODES.DIRECTORY_REPLY]: notImplementedFunctions,
  [OP_CODES.FILE_TN_MASTER]: notImplementedFunctions,
  [OP_CODES.FILE_TN_SLAVE]: notImplementedFunctions,
  [OP_CODES.FILE_TN_REPLY]: notImplementedFunctions,
  [OP_CODES.TIME_SYNC]: notImplementedFunctions,
};

const SHARED_HEADER = [
  65, // "A"
  114, // "r"
  116, // "t"
  45, // "-"
  78, // "N"
  101, // "e"
  116, // "t"
  0, // 0x00
];

/**
 * Minimal length of each packet type, header included.
 * Shorter packets from older versions of the protocol are accepted, their missing fields are read as 0.
 * See https://art-net.org.uk/downloads/art-net.pdf
 */
const MIN_LENGTHS: Partial<Record<OP_CODES, number>> = {
  [OP_CODES.POLL]: 14,
  // Required by the specification
  [OP_CODES.POLL_REPLY]: 207,
  // Up to ProgPort: ProgDg did not exist in the previous versions
  [OP_CODES.IP_PROG]: 26,
  // Up to Status: ProgDg did not exist in the previous versions
  [OP_CODES.IP_PROG_REPLY]: 27,
  [OP_CODES.ADDRESS]: 107,
  [OP_CODES.DATA_REQUEST]: 18,
  [OP_CODES.DATA_REPLY]: 20,
  [OP_CODES.DIAG_DATA]: 18,
  [OP_CODES.TIME_CODE]: 19,
  [OP_CODES.COMMAND]: 16,
  [OP_CODES.TRIGGER]: 18,
  [OP_CODES.DMX]: 18,
  [OP_CODES.SYNC]: 14,
  [OP_CODES.NZS]: 18,
  [OP_CODES.INPUT]: 20,
  [OP_CODES.TOD_REQUEST]: 24,
  [OP_CODES.TOD_DATA]: 28,
  [OP_CODES.TOD_CONTROL]: 24,
  [OP_CODES.RDM]: 24,
  [OP_CODES.RDM_SUB]: 32,
};

/**
 * For the packets whose length depends on a count field: the length required by this count.
 * Throws a MalformedPacketError when the count is not valid.
 */
const REQUIRED_LENGTHS: Partial<Record<OP_CODES, (data: number[]) => number>> =
  {
    [OP_CODES.TOD_REQUEST]: todRequestFunctions.getRequiredLength,
    [OP_CODES.TOD_DATA]: todDataFunctions.getRequiredLength,
    [OP_CODES.RDM_SUB]: rdmSubFunctions.getRequiredLength,
  };

/**
 * For the packets with a variable data length: position of the length (big endian, 2 bytes), followed by the data
 */
const DATA_LENGTH_OFFSETS: Partial<Record<OP_CODES, number>> = {
  [OP_CODES.DMX]: 16,
  [OP_CODES.NZS]: 16,
  [OP_CODES.COMMAND]: 14,
  [OP_CODES.DIAG_DATA]: 16,
  [OP_CODES.DATA_REPLY]: 18,
};

const MAX_DATA_LENGTH = 512;

/**
 * The largest fixed size of the supported packets (TRIGGER, DMX). Shorter packets are padded with 0 up to this size before being read.
 */
const PADDED_LENGTH = 530;

/**
 * Throws if the data is not an Art-Net packet or if it is too short for its type
 */
function checkPacket(data: number[], opCode: OP_CODES): void {
  const minLength = MIN_LENGTHS[opCode];
  if (minLength !== undefined && data.length < minLength) {
    throw new MalformedPacketError(
      `Packet 0x${opCode.toString(16)} too short: ${data.length} bytes, ${minLength} expected at least`,
    );
  }

  const lengthOffset = DATA_LENGTH_OFFSETS[opCode];
  if (lengthOffset !== undefined) {
    const length = mergeInt16(
      data[lengthOffset + 1] ?? 0,
      data[lengthOffset] ?? 0,
    );
    const available = data.length - lengthOffset - 2;
    if (length > MAX_DATA_LENGTH || length > available) {
      throw new MalformedPacketError(
        `Packet 0x${opCode.toString(16)} declares ${length} bytes of data, ${Math.min(available, MAX_DATA_LENGTH)} available at most`,
      );
    }
  }

  const requiredLength = REQUIRED_LENGTHS[opCode]?.(data);
  if (requiredLength !== undefined && data.length < requiredLength) {
    throw new MalformedPacketError(
      `Packet 0x${opCode.toString(16)} too short for its content: ${data.length} bytes, ${requiredLength} expected`,
    );
  }
}

export function buildPacket<T extends IArtNetContent>(
  data: { type: OP_CODES } & T,
): number[] {
  const leType = splitInt16(data.type);

  return [
    ...SHARED_HEADER,
    // Opcode, little endian
    leType.low,
    leType.high,
    // Content
    ...(FUNCTIONS[data.type]?.buildContent(data as any) ?? []),
  ];
}

/**
 * See http://www.artisticlicence.com/WebSiteMaster/User%20Guides/art-net.pdf page 40
 * @throws NotArtNetPacketError when the data does not start with the Art-Net header and an opcode
 * @throws MalformedPacketError when the packet is too short for its type or its data length is wrong
 * @throws NotImplementedPacketError when the packet type is not supported
 */
export function parsePacket<T extends IArtNetContent>(
  data: number[],
): { type: OP_CODES } & T {
  if (
    data.length < SHARED_HEADER.length + 2 ||
    SHARED_HEADER.some((byte, i) => data[i] !== byte)
  ) {
    throw new NotArtNetPacketError();
  }

  const opCode: OP_CODES = mergeInt16(data[8] ?? 0, data[9] ?? 0);
  checkPacket(data, opCode);

  // The fields missing in a short packet are read as 0
  const padded =
    data.length < PADDED_LENGTH
      ? [...data, ...new Array<number>(PADDED_LENGTH - data.length).fill(0)]
      : data;

  return {
    type: opCode,
    // The real length is given for the content without length field (e.g. the RDM packet of ArtRdm)
    ...(FUNCTIONS[opCode]?.parseContent(padded, data.length) as T),
  };
}
