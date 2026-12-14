import { OP_CODES } from "../definitions.js";
import { buildPacket } from "../packet.js";
import { TOD_CONTROL_COMMAND } from "./tod-control.js";

describe("ArtTodControl", () => {
  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({
      type: OP_CODES.TOD_CONTROL,
      net: 0x01,
      command: TOD_CONTROL_COMMAND.FLUSH,
      address: 0x12,
    });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x82]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet.slice(12, 21)).toEqual(new Array(9).fill(0)); // Fillers and spares
    expect(packet[21]).toBe(0x01); // Net
    expect(packet[22]).toBe(0x01); // Command: AtcFlush
    expect(packet[23]).toBe(0x12); // Address
    expect(packet.length).toBe(24);
  });
});
