import os from "node:os";
import { DEVICE_STYLE, OP_CODES } from "./definitions.js";
import {
  buildPollReplies,
  buildPollRepliesFor,
  findReceivingInterface,
  formatNodeReport,
  isPollTarget,
  getNetworkInterfaces,
  groupUniverses,
  type INetworkInterface,
} from "./poll-replies.js";

const NODE = {
  shortNodeName: "short",
  nodeName: "long",
  deviceStyle: DEVICE_STYLE.CONTROLLER,
  universes: [],
};

const IFACE: INetworkInterface = {
  ip: [10, 0, 0, 1],
  netmask: [255, 0, 0, 0],
  mac: [0xa4, 0x0b, 0x0c, 0x0d, 0x0e, 0xff],
};

const IFACE_2: INetworkInterface = {
  ip: [192, 168, 1, 10],
  netmask: [255, 255, 255, 0],
  mac: [1, 2, 3, 4, 5, 6],
};

function mockInterfaces(): void {
  const common = { netmask: "255.0.0.0", cidr: null };
  jest.spyOn(os, "networkInterfaces").mockReturnValue({
    lo: [
      {
        ...common,
        address: "127.0.0.1",
        family: "IPv4",
        mac: "00:00:00:00:00:00",
        internal: true,
      },
    ],
    eth0: [
      {
        ...common,
        address: "10.0.0.1",
        family: "IPv4",
        mac: "a4:0b:0c:0d:0e:ff",
        internal: false,
      },
      {
        ...common,
        address: "fe80::1",
        family: "IPv6",
        mac: "a4:0b:0c:0d:0e:ff",
        internal: false,
        scopeid: 0,
      },
    ],
    eth1: [
      {
        ...common,
        address: "192.168.1.10",
        netmask: "255.255.255.0",
        family: "IPv4",
        mac: "01:02:03:04:05:06",
        internal: false,
      },
    ],
  });
}

describe("poll replies", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getNetworkInterfaces()", () => {
    it("should return the external IPv4 interfaces, with the hexadecimal MAC address", () => {
      mockInterfaces();

      expect(getNetworkInterfaces()).toEqual([IFACE, IFACE_2]);
    });

    it("should return only the interface matching the iface option", () => {
      mockInterfaces();

      expect(getNetworkInterfaces("192.168.1.10")).toEqual([IFACE_2]);
    });
  });

  describe("groupUniverses()", () => {
    it("should group the universes of the same Sub-Net by 4", () => {
      expect(groupUniverses([5, 0, 1, 2, 3, 4, 16, 0x123])).toEqual([
        [0, 1, 2, 3],
        [4, 5],
        [16],
        [0x123],
      ]);
    });

    it("should return no group without universe", () => {
      expect(groupUniverses([])).toEqual([]);
    });
  });

  describe("buildPollReplies()", () => {
    it("should build a single reply without port when no universe is used", () => {
      const replies = buildPollReplies(IFACE, NODE);

      expect(replies).toHaveLength(1);
      expect(replies[0]).toMatchObject({
        type: OP_CODES.POLL_REPLY,
        ipAddress: [10, 0, 0, 1],
        port: 6454,
        shortNodeName: "short",
        longNodeName: "long",
        deviceStyle: DEVICE_STYLE.CONTROLLER,
        macAddress: IFACE.mac,
        numPorts: 0,
        portTypes: [0, 0, 0, 0],
        swIn: [0, 0, 0, 0],
        bindIp: [10, 0, 0, 1],
        bindIndex: 1,
        // Supports the 15 bits Port-Address
        status2: 0x08,
      });
    });

    it("should declare the universes as DMX input ports", () => {
      const [reply] = buildPollReplies(IFACE, {
        ...NODE,
        universes: [0x123, 0x125],
      });

      expect(reply).toMatchObject({
        netSwitch: 0x01,
        subSwitch: 0x02,
        numPorts: 2,
        portTypes: [0x40, 0x40, 0, 0],
        goodInput: [0x80, 0x80, 0, 0],
        swIn: [0x03, 0x05, 0, 0],
      });
    });

    it("should build a reply for each group of universes, numbered from 1", () => {
      const replies = buildPollReplies(IFACE, {
        ...NODE,
        universes: [0, 1, 2, 3, 4, 16],
      });

      expect(
        replies.map(({ bindIndex, numPorts, subSwitch }) => ({
          bindIndex,
          numPorts,
          subSwitch,
        })),
      ).toEqual([
        { bindIndex: 1, numPorts: 4, subSwitch: 0 },
        { bindIndex: 2, numPorts: 1, subSwitch: 0 },
        { bindIndex: 3, numPorts: 1, subSwitch: 1 },
      ]);
    });
  });

  describe("isPollTarget()", () => {
    const TARGETED = {
      flags: 0x20,
      diagPriority: 0x10,
      bottomTargetPort: 0x10,
      topTargetPort: 0x1f,
    };

    it("should reply to a poll without Targeted Mode", () => {
      expect(isPollTarget({ ...TARGETED, flags: 0 }, [])).toBe(true);
    });

    it("should reply in Targeted Mode when a universe is in the range, bounds included", () => {
      expect(isPollTarget(TARGETED, [0, 0x10])).toBe(true);
      expect(isPollTarget(TARGETED, [0x1f])).toBe(true);
    });

    it("should not reply in Targeted Mode when no universe is in the range", () => {
      expect(isPollTarget(TARGETED, [0x0f, 0x20])).toBe(false);
      expect(isPollTarget(TARGETED, [])).toBe(false);
    });
  });

  describe("formatNodeReport()", () => {
    it("should format the report as #xxxx [yyyy] zzzz", () => {
      expect(formatNodeReport(42)).toBe(
        "#0001 [0042] Power On Tests successful",
      );
    });

    it("should roll the counter over after 9999", () => {
      expect(formatNodeReport(9999)).toContain("[9999]");
      expect(formatNodeReport(10000)).toContain("[0000]");
    });
  });

  describe("findReceivingInterface()", () => {
    it("should find the interface whose sub-network contains the sender", () => {
      expect(findReceivingInterface([IFACE, IFACE_2], "192.168.1.50")).toBe(
        IFACE_2,
      );
      expect(findReceivingInterface([IFACE, IFACE_2], "10.20.30.40")).toBe(
        IFACE,
      );
    });

    it("should use the first interface when no sub-network contains the sender", () => {
      expect(findReceivingInterface([IFACE_2, IFACE], "172.16.0.1")).toBe(
        IFACE_2,
      );
    });

    it("should return nothing without interface", () => {
      expect(findReceivingInterface([], "10.0.0.2")).toBeUndefined();
    });
  });

  describe("buildPollRepliesFor()", () => {
    it("should build the replies of the interface which received the poll only", () => {
      mockInterfaces();

      const replies = buildPollRepliesFor(
        { ...NODE, universes: [0] },
        "192.168.1.50",
      );

      expect(replies).toHaveLength(1);
      expect(replies[0]).toMatchObject({
        type: OP_CODES.POLL_REPLY,
        ipAddress: [192, 168, 1, 10],
        numPorts: 1,
      });
    });

    it("should build the replies of the iface option only", () => {
      mockInterfaces();

      const replies = buildPollRepliesFor(NODE, "192.168.1.50", "10.0.0.1");

      expect(replies).toHaveLength(1);
      expect(replies[0]).toMatchObject({ ipAddress: [10, 0, 0, 1] });
    });
  });
});
