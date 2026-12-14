import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";

describe("ArtRdm", () => {
  const packet = buildPacket({
    type: OP_CODES.RDM,
    fifoAvailable: 3,
    fifoMax: 8,
    net: 0x01,
    address: 0x12,
    rdmPacket: [0x01, 0x18, 0xaa],
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x83]);
    expect(packet[12]).toBe(0x01); // RdmVer: STANDARD by default
    expect(packet.slice(13, 19)).toEqual(new Array(6).fill(0)); // Filler and spares
    expect(packet[19]).toBe(3); // FifoAvail
    expect(packet[20]).toBe(8); // FifoMax
    expect(packet[21]).toBe(0x01); // Net
    expect(packet[22]).toBe(0x00); // Command: ArProcess
    expect(packet[23]).toBe(0x12); // Address
    expect(packet.slice(24)).toEqual([0x01, 0x18, 0xaa]);
  });

  it("should read the RDM packet up to the end of the received packet, without the padding", () => {
    expect(parsePacket(packet)).toMatchObject({
      rdmPacket: [0x01, 0x18, 0xaa],
    });
  });
});
