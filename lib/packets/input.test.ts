import { OP_CODES } from "../definitions.js";
import { buildPacket } from "../packet.js";

describe("ArtInput", () => {
  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({
      type: OP_CODES.INPUT,
      bindIndex: 2,
      numPorts: 4,
      input: [1, 0, 1, 0],
    });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x70]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(0); // Filler1
    expect(packet[13]).toBe(2); // BindIndex
    expect([packet[14], packet[15]]).toEqual([0, 4]); // NumPorts
    expect(packet.slice(16, 20)).toEqual([1, 0, 1, 0]); // Input[4]
    expect(packet.length).toBe(20);
  });
});
