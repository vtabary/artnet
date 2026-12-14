import { OP_CODES } from "./definitions.js";
import { buildPacket, parsePacket } from "./packet.js";
import {
  MalformedPacketError,
  NotArtNetPacketError,
  NotImplementedPacketError,
} from "./packets/errors.js";
import { HEADER, MESSAGES, POLL_REPLY } from "./test-utils/packet-fixtures.js";

describe("packet validation", () => {
  describe("parsePacket()", () => {
    it("should throw for not implemented packets", () => {
      expect(() => parsePacket([...HEADER, 0x00, 0x90, 0, 14])).toThrow(
        NotImplementedPacketError,
      );
    });

    it("should throw a NotArtNetPacketError without the Art-Net header", () => {
      const packet = buildPacket({ type: OP_CODES.SYNC });
      packet[0] = 66;

      expect(() => parsePacket(packet)).toThrow(NotArtNetPacketError);
    });

    it("should throw a NotArtNetPacketError without opcode", () => {
      expect(() => parsePacket([...HEADER, 0x00])).toThrow(
        NotArtNetPacketError,
      );
      expect(() => parsePacket([])).toThrow(NotArtNetPacketError);
    });

    it.each(MESSAGES)(
      "should throw a MalformedPacketError for a truncated %s packet",
      (_, message) => {
        // Keep the header and the opcode, and cut the content
        const packet = buildPacket(message).slice(0, 11);

        expect(() => parsePacket(packet)).toThrow(MalformedPacketError);
      },
    );

    it("should accept a POLL_REPLY of 207 bytes and read the missing fields as 0", () => {
      const packet = buildPacket(POLL_REPLY).slice(0, 207);

      expect(parsePacket(packet)).toEqual({
        ...POLL_REPLY,
        bindIp: [0, 0, 0, 0],
        bindIndex: 0,
        status2: 0,
        goodOutputB: [0, 0, 0, 0],
        status3: 0,
        defaultRespUID: [0, 0, 0, 0, 0, 0],
        user: 0,
        refreshRate: 0,
        backgroundQueuePolicy: 0,
      });
      expect(() => parsePacket(packet.slice(0, 206))).toThrow(
        MalformedPacketError,
      );
    });

    it("should accept an IP_PROG without default gateway", () => {
      const packet = buildPacket({
        type: OP_CODES.IP_PROG,
        command: 0,
        progIp: [10, 0, 0, 1],
        progSm: [255, 0, 0, 0],
        progPort: 6454,
        progDg: [10, 0, 0, 254],
      }).slice(0, 26);

      expect(parsePacket(packet)).toMatchObject({
        progIp: [10, 0, 0, 1],
        progDg: [0, 0, 0, 0],
      });
    });

    it("should accept a longer packet than expected", () => {
      const packet = [...buildPacket({ type: OP_CODES.SYNC }), 0, 0, 0];

      expect(parsePacket(packet)).toEqual({
        type: OP_CODES.SYNC,
        protocol: 14,
      });
    });

    it.each([
      ["DMX", OP_CODES.DMX, 16],
      ["NZS", OP_CODES.NZS, 16],
      ["COMMAND", OP_CODES.COMMAND, 14],
      ["DIAG_DATA", OP_CODES.DIAG_DATA, 16],
      ["DATA_REPLY", OP_CODES.DATA_REPLY, 18],
    ])(
      "should throw a MalformedPacketError when the %s data length is wrong",
      (_, opCode, offset) => {
        const packet = [
          ...HEADER,
          opCode & 0xff,
          opCode >> 8,
          ...new Array<number>(offset - 10).fill(0),
          // Length, high byte first
          0,
          4,
          ...[1, 2, 3, 4],
        ];
        expect(() => parsePacket(packet)).not.toThrow();

        // More than the data available
        expect(() => parsePacket(packet.slice(0, -1))).toThrow(
          MalformedPacketError,
        );

        // More than 512 bytes
        const tooLong = [...packet.slice(0, offset), 0x02, 0x02];
        tooLong.push(...new Array<number>(514).fill(0));
        expect(() => parsePacket(tooLong)).toThrow(MalformedPacketError);
      },
    );
  });
});
