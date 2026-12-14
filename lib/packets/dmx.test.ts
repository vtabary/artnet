import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";

describe("ArtDmx", () => {
  const DMX = {
    type: OP_CODES.DMX,
    sequence: 12,
    physical: 1,
    subUni: 0x23,
    net: 0x01,
    universe: 0x0123,
  } as const;

  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({ ...DMX, data: [1, 2, 3, 4] });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x50]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(12); // Sequence
    expect(packet[13]).toBe(1); // Physical
    expect(packet[14]).toBe(0x23); // SubUni
    expect(packet[15]).toBe(0x01); // Net
    expect([packet[16], packet[17]]).toEqual([0, 4]); // Length
    expect(packet.slice(18)).toEqual([1, 2, 3, 4]); // Data
  });

  it("should write the length of 512 channels high byte first", () => {
    const packet = buildPacket({
      ...DMX,
      data: new Array<number>(512).fill(255),
    });

    expect([packet[16], packet[17]]).toEqual([0x02, 0x00]);
    expect(packet.length).toBe(18 + 512);
  });

  it("should read the 15 bits Port-Address from Net and SubUni", () => {
    const packet = buildPacket({
      ...DMX,
      subUni: 0xff,
      net: 0x7f,
      data: [1, 2],
    });

    expect(parsePacket(packet)).toMatchObject({ universe: 0x7fff });
  });

  it("should read only the Length bytes of data", () => {
    const packet = [...buildPacket({ ...DMX, data: [1, 2] }), 3, 4];

    expect(parsePacket(packet)).toMatchObject({ data: [1, 2] });
  });
});
