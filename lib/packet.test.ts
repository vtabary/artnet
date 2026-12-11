import { DEVICE_STYLE, OP_CODES, type IArtNetMessage } from "./definitions.js";
import { buildPacket, parsePacket } from "./packet.js";

const HEADER = [65, 114, 116, 45, 78, 101, 116, 0]; // "Art-Net\0"

const POLL_REPLY: IArtNetMessage = {
  type: OP_CODES.POLL_REPLY,
  ipAddress: [10, 0, 0, 2],
  port: 0x1936,
  versionInfo: 3,
  netSwitch: 1,
  subSwitch: 2,
  oem: 0x1234,
  ubeaVersion: 5,
  status1: 6,
  estaManufacturer: 0x4142,
  shortNodeName: "short",
  longNodeName: "a long name",
  nodeReport: "#0001 [0000] ok",
  numPorts: 4,
  portTypes: [1, 2, 3, 4],
  goodInput: [5, 6, 7, 8],
  goodOutputA: [9, 10, 11, 12],
  swIn: [13, 14, 15, 16],
  swOut: [17, 18, 19, 20],
  sACNPriority: 100,
  swMacro: 21,
  swRemote: 22,
  deviceStyle: DEVICE_STYLE.MEDIA,
  macAddress: [0xa4, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f],
  bindIp: [1, 2, 3, 4],
  bindIndex: 7,
  status2: 8,
  goodOutputB: [1, 1, 1, 1],
  status3: 9,
  defaultRespUID: [1, 2, 3, 4, 5, 6],
  user: 0x0102,
  refreshRate: 44,
  backgroundQueuePolicy: 3,
};

const MESSAGES: [string, IArtNetMessage][] = [
  [
    "POLL",
    {
      type: OP_CODES.POLL,
      protocol: 14,
      flags: 0b00000110,
      diagPriority: 0x10,
      topTargetPort: 0x7fff,
      bottomTargetPort: 1,
      estaManufacturer: 0x4142,
      oem: 0x1234,
    },
  ],
  ["POLL_REPLY", POLL_REPLY],
  [
    "DMX",
    {
      type: OP_CODES.DMX,
      protocol: 14,
      sequence: 12,
      physical: 1,
      subUni: 0x23,
      net: 0x01,
      data: [1, 2, 3, 4],
      universe: 0x0123,
    },
  ],
  [
    "TRIGGER",
    {
      type: OP_CODES.TRIGGER,
      protocol: 14,
      oem: 0xffff,
      key: 2,
      subKey: 71,
      data: Buffer.alloc(512, 7),
    },
  ],
  [
    "IP_PROG",
    {
      type: OP_CODES.IP_PROG,
      protocol: 14,
      command: 0b10000100,
      progIp: [1, 2, 3, 4],
      progSm: [255, 255, 0, 0],
      progPort: 0x1936,
      progDg: [1, 2, 3, 254],
    },
  ],
  [
    "IP_PROG_REPLY",
    {
      type: OP_CODES.IP_PROG_REPLY,
      protocol: 14,
      progIp: [1, 2, 3, 4],
      progSm: [255, 255, 0, 0],
      progPort: 0x1936,
      status: 0b01000000,
      progDg: [1, 2, 3, 254],
    },
  ],
  [
    "NZS",
    {
      type: OP_CODES.NZS,
      protocol: 14,
      sequence: 1,
      startCode: 0xcc,
      subUni: 2,
      net: 3,
      data: [9, 8, 7],
    },
  ],
  [
    "NZS (VLC)",
    {
      type: OP_CODES.NZS,
      protocol: 14,
      sequence: 1,
      startCode: 0x91,
      subUni: 2,
      net: 3,
      data: [9, 8, 7],
      flags: 0b00100000,
      transaction: 0x0102,
      slotAddress: 3,
      payCount: 3,
      payCheck: 4,
      depth: 50,
      freq: 0x0203,
      modulation: 0x0304,
      payLang: 1,
      beaconRepeat: 0x0506,
    },
  ],
  [
    "ADDRESS",
    {
      type: OP_CODES.ADDRESS,
      protocol: 14,
      netSwitch: 1,
      bindIndex: 2,
      shortName: "short",
      longName: "long",
      swIn: [1, 2, 3, 4],
      swOut: [5, 6, 7, 8],
      subSwitch: 3,
      sAcnPriority: 100,
      command: 2,
    },
  ],
  [
    "COMMAND",
    {
      type: OP_CODES.COMMAND,
      protocol: 14,
      estaManufacturer: 0xffff,
      data: "SwoutText=Playback&",
    },
  ],
  [
    "DIAG_DATA",
    {
      type: OP_CODES.DIAG_DATA,
      protocol: 14,
      diagPriority: 0x10,
      logicalPort: 1,
      data: "hello",
    },
  ],
  [
    "DATA_REQUEST",
    {
      type: OP_CODES.DATA_REQUEST,
      protocol: 14,
      estaManufacturer: 1,
      oem: 2,
      request: 3,
    },
  ],
  [
    "DATA_REPLY",
    {
      type: OP_CODES.DATA_REPLY,
      protocol: 14,
      estaManufacturer: 1,
      oem: 2,
      request: 1,
      payload: "https://example.com",
    },
  ],
  [
    "INPUT",
    {
      type: OP_CODES.INPUT,
      protocol: 14,
      bindIndex: 1,
      numPorts: 4,
      input: [0, 1, 0, 1],
    },
  ],
  ["SYNC", { type: OP_CODES.SYNC, protocol: 14 }],
];

describe("packet", () => {
  describe("buildPacket() / parsePacket()", () => {
    it.each(MESSAGES)("should parse back a built %s packet", (_, message) => {
      const packet = buildPacket(message);

      expect(packet.slice(0, 8)).toEqual(HEADER);
      expect(parsePacket(packet)).toEqual(message);
    });
  });

  describe("buildPacket()", () => {
    it("should write the opcode in little endian", () => {
      const packet = buildPacket(POLL_REPLY);

      expect(packet[8]).toBe(0x00);
      expect(packet[9]).toBe(0x21);
    });

    it("should write the POLL_REPLY fields at the offsets of the specification", () => {
      const packet = buildPacket(POLL_REPLY);

      expect(packet[14]).toBe(0x36); // Port, low byte first
      expect(packet[15]).toBe(0x19);
      expect(packet[24]).toBe(0x42); // ESTA manufacturer, low byte first
      expect(packet[25]).toBe(0x41);
      expect(packet[172 + 1]).toBe(4); // NumPorts low
      expect(packet[200]).toBe(DEVICE_STYLE.MEDIA);
      expect(packet.slice(201, 207)).toEqual([
        0xa4, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
      ]);
    });

    it("should truncate the POLL_REPLY names without shifting the next fields", () => {
      const packet = buildPacket({
        ...POLL_REPLY,
        shortNodeName: "x".repeat(40),
        longNodeName: "y".repeat(100),
        nodeReport: "z".repeat(100),
      });
      const parsed = parsePacket(packet);

      expect(parsed).toEqual({
        ...POLL_REPLY,
        shortNodeName: "x".repeat(17),
        longNodeName: "y".repeat(63),
        nodeReport: "z".repeat(63),
      });
    });

    it("should pad the node report independently of the long name", () => {
      const packet = buildPacket({
        ...POLL_REPLY,
        longNodeName: "a".repeat(60),
        nodeReport: "",
      });

      expect(parsePacket(packet)).toMatchObject({ numPorts: 4 });
    });

    it("should send a 512 bytes TRIGGER payload", () => {
      const packet = buildPacket({
        type: OP_CODES.TRIGGER,
        oem: 0xffff,
        key: 1,
        subKey: 0,
        data: Buffer.alloc(512, 1),
      });

      expect(packet.length).toBe(18 + 512);
      expect(packet[18 + 511]).toBe(1);
    });

    it("should count the null terminator in the COMMAND length", () => {
      const packet = buildPacket({
        type: OP_CODES.COMMAND,
        estaManufacturer: 0xffff,
        data: "abc",
      });

      expect(packet[14]).toBe(0);
      expect(packet[15]).toBe(4);
      expect(packet.slice(16)).toEqual([97, 98, 99, 0]);
    });
  });

  describe("parsePacket()", () => {
    it("should throw for not implemented packets", () => {
      expect(() => parsePacket([...HEADER, 0x00, 0x83, 0, 14])).toThrow();
    });
  });
});
