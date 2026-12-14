import os from "node:os";
import { DEVICE_STYLE, OP_CODES } from "./definitions.js";
import type { IPollReply } from "./packets/poll-reply.js";
import { FLAGS, type IPoll } from "./packets/poll.js";

type IPv4 = [number, number, number, number];

export type IPollReplyMessage = IPollReply & { type: OP_CODES.POLL_REPLY };

export interface INetworkInterface {
  ip: IPv4;
  netmask: IPv4;
  mac: [number, number, number, number, number, number];
}

export interface INodeDescription {
  shortNodeName: string;
  nodeName: string;
  deviceStyle: DEVICE_STYLE;
  /**
   * The universes (15 bits Port-Address) sent by the node
   */
  universes: number[];
}

/**
 * Port type: the port can input DMX512 data onto the Art-Net network
 */
const PORT_TYPE_INPUT_DMX = 0b0100_0000;
/**
 * Good input: data received
 */
const GOOD_INPUT_DATA_RECEIVED = 0b1000_0000;
/**
 * The maximum number of ports in a poll reply
 */
const MAX_PORTS = 4;
/**
 * Status2: the node supports the 15 bits Port-Address (Art-Net 3 or 4)
 */
const STATUS2_PORT_ADDRESS_15_BITS = 0b0000_1000;
/**
 * The NodeReport counter rolls over at 9999
 */
const NODE_REPORT_COUNTER_MAX = 10000;
const ART_NET_PORT = 0x1936;

function parseIPv4(address: string): IPv4 {
  return address.split(".").map(Number) as IPv4;
}

/**
 * The external IPv4 interfaces of the machine, or only the one matching the given IP address
 */
export function getNetworkInterfaces(iface?: string): INetworkInterface[] {
  const result: INetworkInterface[] = [];

  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family !== "IPv4" || address.internal) continue;
      if (iface && address.address !== iface) continue;

      result.push({
        ip: parseIPv4(address.address),
        netmask: parseIPv4(address.netmask),
        // MAC address bytes are written in hexadecimal
        mac: address.mac
          .split(":")
          .map((b) => parseInt(b, 16)) as INetworkInterface["mac"],
      });
    }
  }

  return result;
}

/**
 * Groups the universes (without duplicates) sharing the same Net and Sub-Net, by 4 at most: one poll reply can only describe 4 ports of the same Sub-Net
 */
export function groupUniverses(universes: number[]): number[][] {
  const groups: number[][] = [];
  const sorted = universes.toSorted((a, b) => a - b);

  for (const universe of sorted) {
    const last = groups.at(-1);
    if (last && last.length < MAX_PORTS && last[0]! >> 4 === universe >> 4) {
      last.push(universe);
    } else {
      groups.push([universe]);
    }
  }

  return groups;
}

/**
 * Pads the 4 values of the ports of a poll reply
 */
function ports(
  universes: number[],
  value: (universe: number) => number,
): [number, number, number, number] {
  return [0, 1, 2, 3].map((i) =>
    i < universes.length ? value(universes[i]!) : 0,
  ) as [number, number, number, number];
}

/**
 * Builds the poll replies of a network interface: one per group of 4 universes of the same Sub-Net, or one without port.
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtPollReply
 */
export function buildPollReplies(
  iface: INetworkInterface,
  node: INodeDescription,
): IPollReplyMessage[] {
  const groups = groupUniverses(node.universes);
  if (groups.length === 0) groups.push([]);

  return groups.map((universes, index) => {
    const portAddress = universes[0] ?? 0;

    return {
      type: OP_CODES.POLL_REPLY,
      ipAddress: iface.ip,
      port: ART_NET_PORT,
      versionInfo: 0,
      // Bits 14-8 of the Port-Address
      netSwitch: (portAddress >> 8) & 0x7f,
      // Bits 7-4 of the Port-Address
      subSwitch: (portAddress >> 4) & 0x0f,
      oem: 0,
      ubeaVersion: 0,
      status1: 0,
      estaManufacturer: 0,
      shortNodeName: node.shortNodeName,
      longNodeName: node.nodeName,
      nodeReport: "",
      numPorts: universes.length,
      portTypes: ports(universes, () => PORT_TYPE_INPUT_DMX),
      goodInput: ports(universes, () => GOOD_INPUT_DATA_RECEIVED),
      goodOutputA: [0, 0, 0, 0],
      // Bits 3-0 of the Port-Address
      swIn: ports(universes, (universe) => universe & 0x0f),
      swOut: [0, 0, 0, 0],
      sACNPriority: 0,
      swMacro: 0,
      swRemote: 0,
      deviceStyle: node.deviceStyle,
      macAddress: iface.mac,
      bindIp: iface.ip,
      // The replies of a same device are numbered from 1
      bindIndex: index + 1,
      status2: STATUS2_PORT_ADDRESS_15_BITS,
    };
  });
}

/**
 * Whether the node must reply to a poll: in Targeted Mode, only when one of its universes is in the range of the poll.
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtPoll, Targeted Mode
 */
export function isPollTarget(poll: IPoll, universes: number[]): boolean {
  if (!(poll.flags & FLAGS.ENABLE_TARGETED_MODE)) return true;

  const bottom = poll.bottomTargetPort ?? 0;
  const top = poll.topTargetPort ?? 0;
  return universes.some((universe) => universe >= bottom && universe <= top);
}

/**
 * The NodeReport of a poll reply: "#xxxx [yyyy] zzzz", with the status code RcPowerOk (0x0001)
 * and the counter of the poll replies sent, which rolls over at 9999.
 * See https://art-net.org.uk/downloads/art-net.pdf, ArtPollReply NodeReport and Table 3
 */
export function formatNodeReport(counter: number): string {
  const count = String(counter % NODE_REPORT_COUNTER_MAX).padStart(4, "0");
  return `#0001 [${count}] Power On Tests successful`;
}

/**
 * The interface which received a message from the sender: the one whose sub-network contains the sender address.
 * The listening socket is bound on all the interfaces, so the receiving interface is not known otherwise.
 * When none matches (e.g. a routed sender), the first interface is used, so that the node is announced only once.
 */
export function findReceivingInterface(
  interfaces: INetworkInterface[],
  sender: string,
): INetworkInterface | undefined {
  const senderIp = parseIPv4(sender);

  return (
    interfaces.find(({ ip, netmask }) =>
      netmask.every(
        (mask, i) => ((ip[i] ?? 0) & mask) === ((senderIp[i] ?? 0) & mask),
      ),
    ) ?? interfaces[0]
  );
}

/**
 * The poll replies of the node, for the interface which received the poll.
 * ArtPollReply must not be broadcast (Art-Net 4): they are sent to the sender of the poll only.
 */
export function buildPollRepliesFor(
  node: INodeDescription,
  sender: string,
  iface?: string,
): IPollReplyMessage[] {
  const networkInterface = findReceivingInterface(
    getNetworkInterfaces(iface),
    sender,
  );

  return networkInterface ? buildPollReplies(networkInterface, node) : [];
}
