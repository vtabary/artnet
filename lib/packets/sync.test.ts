import { OP_CODES } from "../definitions.js";
import { buildPacket } from "../packet.js";

describe("ArtSync", () => {
  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({ type: OP_CODES.SYNC });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x52]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0, 0]); // Aux1, Aux2
    expect(packet.length).toBe(14);
  });
});
