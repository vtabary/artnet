import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { HEADER } from "../test-utils/packet-fixtures.js";
import { PRIORITY } from "./definitions.js";
import { FLAGS } from "./poll.js";

describe("ArtPoll", () => {
  const packet = buildPacket({
    type: OP_CODES.POLL,
    flags: FLAGS.ENABLE_TARGETED_MODE | FLAGS.DIAGNOSTICS,
    diagPriority: PRIORITY.MEDIUM,
    topTargetPort: 0x0102,
    bottomTargetPort: 0x0304,
    estaManufacturer: 0x0506,
    oem: 0x0708,
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x20]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(0b00100100); // Flags
    expect(packet[13]).toBe(0x40); // DiagPriority
    expect([packet[14], packet[15]]).toEqual([0x01, 0x02]); // Top TargetPort
    expect([packet[16], packet[17]]).toEqual([0x03, 0x04]); // Bottom TargetPort
    expect([packet[18], packet[19]]).toEqual([0x05, 0x06]); // EstaMan
    expect([packet[20], packet[21]]).toEqual([0x07, 0x08]); // Oem
    expect(packet.length).toBe(22);
  });

  it("should send 0 for the optional fields", () => {
    const minimal = buildPacket({
      type: OP_CODES.POLL,
      flags: 0,
      diagPriority: PRIORITY.LOW,
    });

    expect(minimal.slice(14)).toEqual(new Array(8).fill(0));
  });

  it("should accept the 14 bytes ArtPoll of the previous versions", () => {
    expect(parsePacket([...HEADER, 0x00, 0x20, 0, 14, 0x02, 0x10])).toEqual({
      type: OP_CODES.POLL,
      protocol: 14,
      flags: 0x02,
      diagPriority: PRIORITY.LOW,
      topTargetPort: 0,
      bottomTargetPort: 0,
      estaManufacturer: 0,
      oem: 0,
    });
  });
});
