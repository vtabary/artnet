import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { TIME_CODE_TYPE } from "./time-code.js";

describe("ArtTimeCode", () => {
  const packet = buildPacket({
    type: OP_CODES.TIME_CODE,
    streamId: 1,
    frames: 12,
    seconds: 34,
    minutes: 56,
    hours: 7,
    timeCodeType: TIME_CODE_TYPE.SMPTE,
  });

  it("should write the opcode and the time code type in their own fields", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x97]); // OpTimeCode, low first
    expect(packet[18]).toBe(TIME_CODE_TYPE.SMPTE);
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(0); // Filler1
    expect(packet.slice(13, 18)).toEqual([1, 12, 34, 56, 7]);
    expect(packet.length).toBe(19);
  });

  it("should keep the opcode as type of the parsed message", () => {
    expect(parsePacket(packet)).toMatchObject({
      type: OP_CODES.TIME_CODE,
      timeCodeType: TIME_CODE_TYPE.SMPTE,
    });
  });
});
