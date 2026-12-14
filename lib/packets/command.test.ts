import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";

describe("ArtCommand", () => {
  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({
      type: OP_CODES.COMMAND,
      estaManufacturer: 0x4142,
      data: "abc",
    });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x24]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0x41, 0x42]); // EstaMan
    expect([packet[14], packet[15]]).toEqual([0, 4]); // Length, null included
    expect(packet.slice(16)).toEqual([97, 98, 99, 0]); // Data
  });

  it("should truncate the text to 512 bytes, null terminator included", () => {
    const packet = buildPacket({
      type: OP_CODES.COMMAND,
      estaManufacturer: 0xffff,
      data: "x".repeat(600),
    });

    expect([packet[14], packet[15]]).toEqual([0x02, 0x00]);
    expect(packet.length).toBe(16 + 512);
    expect(packet[16 + 511]).toBe(0);
    expect(parsePacket(packet)).toMatchObject({ data: "x".repeat(511) });
  });

  it("should read the text up to the null terminator of a null padded array", () => {
    const packet = buildPacket({
      type: OP_CODES.COMMAND,
      estaManufacturer: 0xffff,
      data: "SwoutText=Playback&",
    });
    const padded = [...packet.slice(0, 14), 0x02, 0x00, ...packet.slice(16)];
    padded.push(...new Array<number>(16 + 512 - padded.length).fill(0));

    expect(parsePacket(padded)).toMatchObject({ data: "SwoutText=Playback&" });
  });
});
