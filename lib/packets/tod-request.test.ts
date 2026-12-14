import { OP_CODES } from "../definitions.js";
import { MalformedPacketError } from "./errors.js";
import { buildPacket, parsePacket } from "../packet.js";

describe("ArtTodRequest", () => {
  const packet = buildPacket({
    type: OP_CODES.TOD_REQUEST,
    net: 0x01,
    addresses: [0x12, 0x34],
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x80]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet.slice(12, 21)).toEqual(new Array(9).fill(0)); // Fillers and spares
    expect(packet[21]).toBe(0x01); // Net
    expect(packet[22]).toBe(0x00); // Command: TodFull
    expect(packet[23]).toBe(2); // AddCount
    expect(packet.slice(24, 26)).toEqual([0x12, 0x34]);
  });

  it("should always send the 32 entries of Address", () => {
    expect(packet.length).toBe(56);
  });

  it("should read only the AddCount entries of Address", () => {
    expect(parsePacket(packet)).toMatchObject({ addresses: [0x12, 0x34] });
  });

  it("should reject more than 32 addresses", () => {
    const invalid = [...packet];
    invalid[23] = 33;

    expect(() => parsePacket(invalid)).toThrow(MalformedPacketError);
  });

  it("should reject a packet shorter than its AddCount", () => {
    expect(() => parsePacket(packet.slice(0, 25))).toThrow(
      MalformedPacketError,
    );
  });
});
