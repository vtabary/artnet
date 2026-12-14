import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { TRIGGER_KEY_VALUES } from "./trigger.js";

describe("ArtTrigger", () => {
  function build(data: Buffer): number[] {
    return buildPacket({
      type: OP_CODES.TRIGGER,
      oem: 0x0102,
      key: TRIGGER_KEY_VALUES.KEY_SHOW,
      subKey: 5,
      data,
    });
  }

  it("should write the fields at the offsets of the specification", () => {
    const packet = build(Buffer.alloc(512, 7));

    expect([packet[8], packet[9]]).toEqual([0x00, 0x99]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0, 0]); // Filler1, Filler2
    expect([packet[14], packet[15]]).toEqual([0x01, 0x02]); // Oem
    expect(packet[16]).toBe(3); // Key
    expect(packet[17]).toBe(5); // SubKey
    expect(packet.slice(18)).toEqual(new Array(512).fill(7)); // Data[512]
  });

  it("should pad a shorter payload with zeros up to 512 bytes", () => {
    const packet = build(Buffer.from([1, 2]));

    expect(packet.length).toBe(18 + 512);
    expect(packet.slice(18, 21)).toEqual([1, 2, 0]);
  });

  it("should truncate a longer payload to 512 bytes", () => {
    const packet = build(Buffer.alloc(600, 1));

    expect(packet.length).toBe(18 + 512);
  });

  it("should read a 512 bytes payload from a shorter packet", () => {
    const parsed = parsePacket(build(Buffer.from([1, 2])).slice(0, 20));

    expect(parsed).toMatchObject({ key: TRIGGER_KEY_VALUES.KEY_SHOW });
    expect((parsed as { data: Buffer }).data).toEqual(
      Buffer.from([1, 2, ...new Array<number>(510).fill(0)]),
    );
  });
});
