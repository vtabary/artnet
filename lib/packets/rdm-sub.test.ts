import { OP_CODES } from "../definitions.js";
import { MalformedPacketError } from "./errors.js";
import { buildPacket, parsePacket } from "../packet.js";
import { RDM_COMMAND_CLASS } from "./rdm-definitions.js";

describe("ArtRdmSub", () => {
  const SET = {
    type: OP_CODES.RDM_SUB,
    uid: [1, 2, 3, 4, 5, 6],
    commandClass: RDM_COMMAND_CLASS.SET,
    parameterId: 0x0102,
    subDevice: 0x0304,
    subCount: 2,
    data: [0x1234, 0x5678],
  } as const;

  it("should write the fields at the offsets of the specification, in big endian", () => {
    const packet = buildPacket({
      ...SET,
      uid: [...SET.uid],
      data: [...SET.data],
    });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x84]);
    expect(packet[12]).toBe(0x01); // RdmVer: STANDARD by default
    expect(packet[13]).toBe(0); // Filler2
    expect(packet.slice(14, 20)).toEqual([1, 2, 3, 4, 5, 6]); // UID
    expect(packet[20]).toBe(0); // Spare1
    expect(packet[21]).toBe(0x30); // CommandClass
    expect([packet[22], packet[23]]).toEqual([0x01, 0x02]); // ParameterId
    expect([packet[24], packet[25]]).toEqual([0x03, 0x04]); // SubDevice
    expect([packet[26], packet[27]]).toEqual([0x00, 0x02]); // SubCount
    expect(packet.slice(28, 32)).toEqual([0, 0, 0, 0]); // Spares
    expect(packet.slice(32)).toEqual([0x12, 0x34, 0x56, 0x78]); // Data
  });

  it.each([
    [RDM_COMMAND_CLASS.GET, 0],
    [RDM_COMMAND_CLASS.SET_RESPONSE, 0],
    [RDM_COMMAND_CLASS.GET_RESPONSE, 2],
  ])(
    "should send the data matching the command class 0x%s",
    (commandClass, count) => {
      const packet = buildPacket({
        ...SET,
        uid: [...SET.uid],
        data: [...SET.data],
        commandClass,
      });

      expect(packet.length).toBe(32 + count * 2);
      expect(parsePacket(packet)).toMatchObject({
        data: [...SET.data].slice(0, count),
      });
    },
  );

  it("should reject a SubCount of 0", () => {
    const packet = buildPacket({
      ...SET,
      uid: [...SET.uid],
      data: [],
      subCount: 0,
    });

    expect(() => parsePacket(packet)).toThrow(MalformedPacketError);
  });

  it("should reject a packet without the data of its SubCount", () => {
    const packet = buildPacket({
      ...SET,
      uid: [...SET.uid],
      data: [...SET.data],
    });

    expect(() => parsePacket(packet.slice(0, 34))).toThrow(
      MalformedPacketError,
    );
  });
});
