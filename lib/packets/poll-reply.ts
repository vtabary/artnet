import type { DEVICE_STYLE } from "../definitions.js";
import { mergeInt16, splitInt16 } from "../utils/int16.js";
import { readString, writeString } from "../utils/string.js";

export interface IPollReply {
  ipAddress: [number, number, number, number];
  port: number;
  versionInfo: number;
  netSwitch: number;
  subSwitch: number;
  oem: number;
  ubeaVersion: number;
  status1: number;
  estaManufacturer: number;
  shortNodeName: string;
  longNodeName: string;
  nodeReport: string;
  numPorts: number;
  portTypes: [number, number, number, number];
  goodInput: [number, number, number, number];
  goodOutputA: [number, number, number, number];
  swIn: [number, number, number, number];
  swOut: [number, number, number, number];
  sACNPriority: number;
  swMacro: number;
  swRemote: number;
  deviceStyle: DEVICE_STYLE;
  macAddress: [number, number, number, number, number, number];
  bindIp?: [number, number, number, number];
  bindIndex?: number;
  status2?: number;
  goodOutputB?: [number, number, number, number];
  status3?: number;
  defaultRespUID?: [number, number, number, number, number, number];
  user?: number;
  refreshRate?: number;
  backgroundQueuePolicy?: number;
}

export function buildContent(data: IPollReply): number[] {
  const port = splitInt16(data.port ?? 0);
  const versionInfo = splitInt16(data.versionInfo ?? 0);
  const oem = splitInt16(data.oem ?? 0);
  const estaManufacturer = splitInt16(data.estaManufacturer ?? 0);
  const numPorts = splitInt16(data.numPorts ?? 0);
  const user = splitInt16(data.user ?? 0);
  const refreshRate = splitInt16(data.refreshRate ?? 0);

  return [
    ...data.ipAddress, // IP Address
    port.low, // Port, low first
    port.high, // Port, high
    versionInfo.high, // Version info, high first
    versionInfo.low, // Version info, low
    data.netSwitch, // NetSwitch
    data.subSwitch, // SubSwitch
    oem.high, // OEM, high first
    oem.low, // OEM, low
    data.ubeaVersion, // UBEA Version
    data.status1, // Status 1
    estaManufacturer.low, // ESTA Manufacturer, low first
    estaManufacturer.high, // ESTA Manufacturer, high
    ...writeString(data.shortNodeName, 18), // Port name, 17 characters maximum, null terminated
    ...writeString(data.longNodeName, 64), // Long name for the node, 63 characters maximum, null terminated
    ...writeString(data.nodeReport, 64), // Node report, 63 characters maximum, null terminated
    numPorts.high, // Number of input or output ports, high first
    numPorts.low, // Number of input or output ports, low, maximum value is 4
    ...data.portTypes, // Port type
    ...data.goodInput, // Good input for the 4 ports
    ...data.goodOutputA, // Good output for the 4 ports
    ...data.swIn, // Sw In for the 4 ports
    ...data.swOut, // Sw Out for the 4 ports
    data.sACNPriority, // ACN priority
    data.swMacro, // SW Macro
    data.swRemote, // SW Remote
    0, // Not used
    0, // Not used
    0, // Not used
    data.deviceStyle, // Device style
    ...data.macAddress, // MAC address
    ...(data.bindIp ?? [0, 0, 0, 0]),
    data.bindIndex ?? 0,
    data.status2 ?? 0,
    ...(data.goodOutputB ?? [0, 0, 0, 0]),
    data.status3 ?? 0,
    ...(data.defaultRespUID ?? [0, 0, 0, 0, 0, 0]),
    user.high,
    user.low,
    refreshRate.high,
    refreshRate.low,
    data.backgroundQueuePolicy ?? 0,
    ...new Array<number>(10).fill(0), // Filler, the packet is 239 bytes long
  ];
}

export function parseContent(packet: number[]): IPollReply {
  return {
    ipAddress: packet.slice(10, 14) as [number, number, number, number],
    port: mergeInt16(packet[14] ?? 0, packet[15] ?? 0),
    versionInfo: mergeInt16(packet[17] ?? 0, packet[16] ?? 0),
    netSwitch: packet[18] ?? 0,
    subSwitch: packet[19] ?? 0,
    oem: mergeInt16(packet[21] ?? 0, packet[20] ?? 0),
    ubeaVersion: packet[22] ?? 0,
    status1: packet[23] ?? 0,
    estaManufacturer: mergeInt16(packet[24] ?? 0, packet[25] ?? 0),
    shortNodeName: readString(packet.slice(26, 44)),
    longNodeName: readString(packet.slice(44, 108)),
    nodeReport: readString(packet.slice(108, 172)),
    numPorts: mergeInt16(packet[173] ?? 0, packet[172] ?? 0),
    portTypes: packet.slice(174, 178) as [number, number, number, number],
    goodInput: packet.slice(178, 182) as [number, number, number, number],
    goodOutputA: packet.slice(182, 186) as [number, number, number, number],
    swIn: packet.slice(186, 190) as [number, number, number, number],
    swOut: packet.slice(190, 194) as [number, number, number, number],
    sACNPriority: packet[194] ?? 0,
    swMacro: packet[195] ?? 0,
    swRemote: packet[196] ?? 0,
    deviceStyle: packet[200] ?? 0,
    macAddress: packet.slice(201, 207) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
    bindIp: packet.slice(207, 211) as [number, number, number, number],
    bindIndex: packet[211] ?? 0,
    status2: packet[212] ?? 0,
    goodOutputB: packet.slice(213, 217) as [number, number, number, number],
    status3: packet[217] ?? 0,
    defaultRespUID: packet.slice(218, 224) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
    user: mergeInt16(packet[225] ?? 0, packet[224] ?? 0),
    refreshRate: mergeInt16(packet[227] ?? 0, packet[226] ?? 0),
    backgroundQueuePolicy: packet[228] ?? 0,
  };
}
