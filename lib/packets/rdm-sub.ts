import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { MalformedPacketError } from "./errors.js";
import {
  RDM_COMMAND_CLASS,
  RDM_VERSION,
  type IUid,
} from "./rdm-definitions.js";

/**
 * Transfers the Get, Set, GetResponse and SetResponse data of several sub-devices of an RDM device.
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtRdmSub
 */
export interface IRdmSub {
  /**
   * Art-Net protocol revision number
   */
  protocol?: number;
  /**
   * @default RDM_VERSION.STANDARD
   */
  rdmVersion?: RDM_VERSION;
  /**
   * The UID of the target RDM device
   */
  uid: IUid;
  commandClass: RDM_COMMAND_CLASS;
  /**
   * The type of parameter, as per the RDM specification
   */
  parameterId: number;
  /**
   * The first sub-device: 0 is the root device, 1 the first sub-device
   */
  subDevice: number;
  /**
   * The number of sub-devices, 0 is illegal
   */
  subCount: number;
  /**
   * The 16 bits values: one per sub-device for SET and GET_RESPONSE, none for GET and SET_RESPONSE
   */
  data: number[];
}

const DATA_OFFSET = 32;

/**
 * The number of 16 bits values carried by the packet
 */
function dataCount(commandClass: number, subCount: number): number {
  return commandClass === RDM_COMMAND_CLASS.SET ||
    commandClass === RDM_COMMAND_CLASS.GET_RESPONSE
    ? subCount
    : 0;
}

export function buildContent(data: IRdmSub): number[] {
  const protocol = splitInt16(data.protocol ?? 0x000e);
  const parameterId = splitInt16(data.parameterId);
  const subDevice = splitInt16(data.subDevice);
  const subCount = splitInt16(data.subCount);
  const values = data.data.slice(
    0,
    dataCount(data.commandClass, data.subCount),
  );

  return [
    protocol.high, // Protocol Version High
    protocol.low, // Protocol Version Low
    data.rdmVersion ?? RDM_VERSION.STANDARD, // RdmVer
    0, // Filler2
    ...data.uid, // UID
    0, // Spare1
    data.commandClass, // CommandClass
    parameterId.high, // ParameterId, big endian
    parameterId.low,
    subDevice.high, // SubDevice, big endian
    subDevice.low,
    subCount.high, // SubCount, big endian
    subCount.low,
    0, // Spare2
    0, // Spare3
    0, // Spare4
    0, // Spare5
    // Data, 16 bits big endian
    ...values.flatMap((value) => {
      const { high, low } = splitInt16(value);
      return [high, low];
    }),
  ];
}

/**
 * The length required by the CommandClass and SubCount fields
 */
export function getRequiredLength(packet: number[]): number {
  const subCount = mergeInt16(packet[27] ?? 0, packet[26] ?? 0);
  if (subCount === 0) {
    throw new MalformedPacketError("RdmSub declares 0 sub-device");
  }
  return DATA_OFFSET + dataCount(packet[21] ?? 0, subCount) * 2;
}

export function parseContent(packet: number[]): IRdmSub {
  const commandClass = packet[21] ?? 0;
  const subCount = mergeInt16(packet[27] ?? 0, packet[26] ?? 0);
  const data: number[] = [];
  for (let i = 0; i < dataCount(commandClass, subCount); i++) {
    const offset = DATA_OFFSET + i * 2;
    data.push(mergeInt16(packet[offset + 1] ?? 0, packet[offset] ?? 0));
  }

  return {
    protocol: mergeInt16(packet[11] ?? 0, packet[10] ?? 0),
    rdmVersion: packet[12] ?? RDM_VERSION.STANDARD,
    uid: packet.slice(14, 20) as IUid,
    commandClass,
    parameterId: mergeInt16(packet[23] ?? 0, packet[22] ?? 0),
    subDevice: mergeInt16(packet[25] ?? 0, packet[24] ?? 0),
    subCount,
    data,
  };
}
