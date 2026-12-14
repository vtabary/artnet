import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { ADDRESS_COMMAND, type IAddress } from "./address.js";

describe("ArtAddress", () => {
  const ADDRESS = {
    type: OP_CODES.ADDRESS,
    netSwitch: 0x81,
    bindIndex: 1,
    shortName: "short",
    longName: "long",
    swIn: [1, 2, 3, 4],
    swOut: [5, 6, 7, 8],
    subSwitch: 0x82,
    sAcnPriority: 100,
    command: ADDRESS_COMMAND.LED_LOCATE,
  } as const;

  function build(overrides: Partial<IAddress> = {}): number[] {
    const data = { ...ADDRESS, ...overrides };

    return buildPacket({
      ...data,
      swIn: [...data.swIn],
      swOut: [...data.swOut],
    });
  }

  it("should write the fields at the offsets of the specification", () => {
    const packet = build();

    expect([packet[8], packet[9]]).toEqual([0x00, 0x60]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(0x81); // NetSwitch
    expect(packet[13]).toBe(1); // BindIndex
    expect(packet.slice(14, 32)).toEqual([
      ...Buffer.from("short"),
      ...new Array(13).fill(0),
    ]); // PortName[18]
    expect(packet.slice(32, 96)).toEqual([
      ...Buffer.from("long"),
      ...new Array(60).fill(0),
    ]); // LongName[64]
    expect(packet.slice(96, 100)).toEqual([1, 2, 3, 4]); // SwIn
    expect(packet.slice(100, 104)).toEqual([5, 6, 7, 8]); // SwOut
    expect(packet[104]).toBe(0x82); // SubSwitch
    expect(packet[105]).toBe(100); // AcnPriority
    expect(packet[106]).toBe(0x04); // Command
    expect(packet.length).toBe(107);
  });

  it("should truncate the names with their null terminator, without shifting the next fields", () => {
    const packet = build({
      shortName: "x".repeat(40),
      longName: "y".repeat(100),
    });

    expect(packet.length).toBe(107);
    expect(packet[31]).toBe(0);
    expect(packet[95]).toBe(0);
    expect(parsePacket(packet)).toMatchObject({
      shortName: "x".repeat(17),
      longName: "y".repeat(63),
      swIn: [1, 2, 3, 4],
      command: ADDRESS_COMMAND.LED_LOCATE,
    });
  });
});
