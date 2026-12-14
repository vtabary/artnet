import { OP_CODES } from "../definitions.js";
import { MalformedPacketError } from "./errors.js";
import { buildPacket, parsePacket } from "../packet.js";
import { TOD_DATA_COMMAND } from "./tod-data.js";

describe("ArtTodData", () => {
  const packet = buildPacket({
    type: OP_CODES.TOD_DATA,
    port: 1,
    bindIndex: 2,
    net: 0x01,
    command: TOD_DATA_COMMAND.TOD_NAK,
    address: 0x12,
    uidTotal: 0x0123,
    blockCount: 3,
    uids: [[1, 2, 3, 4, 5, 6]],
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x81]);
    expect(packet[12]).toBe(0x01); // RdmVer: STANDARD by default
    expect(packet[13]).toBe(1); // Port
    expect(packet.slice(14, 20)).toEqual(new Array(6).fill(0)); // Spares
    expect(packet[20]).toBe(2); // BindIndex
    expect(packet[21]).toBe(0x01); // Net
    expect(packet[22]).toBe(0xff); // CommandResponse: TodNak
    expect(packet[23]).toBe(0x12); // Address
    expect([packet[24], packet[25]]).toEqual([0x01, 0x23]); // UidTotal, high first
    expect(packet[26]).toBe(3); // BlockCount
    expect(packet[27]).toBe(1); // UidCount
    expect(packet.slice(28)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("should reject more than 200 UIDs", () => {
    const invalid = [...packet];
    invalid[27] = 201;

    expect(() => parsePacket(invalid)).toThrow(MalformedPacketError);
  });

  it("should reject a packet shorter than its UidCount", () => {
    expect(() => parsePacket(packet.slice(0, 33))).toThrow(
      MalformedPacketError,
    );
  });
});
