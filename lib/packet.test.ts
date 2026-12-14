import { DEVICE_STYLE, OP_CODES } from "./definitions.js";
import { buildPacket, parsePacket } from "./packet.js";
import { HEADER, MESSAGES, POLL_REPLY } from "./test-utils/packet-fixtures.js";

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

    it("should end the POLL_REPLY with the filler, 239 bytes long", () => {
      const packet = buildPacket(POLL_REPLY);

      expect(packet.length).toBe(239);
      expect(packet.slice(229)).toEqual(new Array(10).fill(0));
    });

    it("should end the DATA_REQUEST with the spare bytes, 40 bytes long", () => {
      expect(
        buildPacket({ type: OP_CODES.DATA_REQUEST, request: 1 }).length,
      ).toBe(40);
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
});
