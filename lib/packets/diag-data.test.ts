import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { PRIORITY } from "./definitions.js";

describe("ArtDiagData", () => {
  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({
      type: OP_CODES.DIAG_DATA,
      diagPriority: PRIORITY.HIGH,
      logicalPort: 2,
      data: "abc",
    });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x23]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(0); // Filler1
    expect(packet[13]).toBe(0x80); // DiagPriority
    expect(packet[14]).toBe(2); // LogicalPort
    expect(packet[15]).toBe(0); // Filler3
    expect([packet[16], packet[17]]).toEqual([0, 4]); // Length, null included
    expect(packet.slice(18)).toEqual([97, 98, 99, 0]); // Data
  });

  it("should truncate the text to 512 bytes, null terminator included", () => {
    const packet = buildPacket({
      type: OP_CODES.DIAG_DATA,
      diagPriority: PRIORITY.LOW,
      logicalPort: 0,
      data: "x".repeat(600),
    });

    expect([packet[16], packet[17]]).toEqual([0x02, 0x00]);
    expect(packet.length).toBe(18 + 512);
    expect(packet[18 + 511]).toBe(0);
    expect(parsePacket(packet)).toMatchObject({ data: "x".repeat(511) });
  });
});
