import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { DATA_REQUEST } from "./definitions.js";

describe("ArtDataReply", () => {
  const packet = buildPacket({
    type: OP_CODES.DATA_REPLY,
    estaManufacturer: 0x0102,
    oem: 0x0304,
    request: DATA_REQUEST.URL_PRODUCT,
    payload: "http://a.b",
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x28]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0x01, 0x02]); // EstaMan
    expect([packet[14], packet[15]]).toEqual([0x03, 0x04]); // Oem
    expect([packet[16], packet[17]]).toEqual([0x00, 0x01]); // Request
    expect([packet[18], packet[19]]).toEqual([0x00, 11]); // PayLen, null included
    expect(packet.slice(20)).toEqual([...Buffer.from("http://a.b"), 0]); // PayLoad
  });

  it("should truncate the payload to 512 bytes, null terminator included", () => {
    const packet = buildPacket({
      type: OP_CODES.DATA_REPLY,
      estaManufacturer: 0,
      oem: 0,
      request: DATA_REQUEST.URL_PRODUCT,
      payload: "x".repeat(600),
    });

    expect([packet[18], packet[19]]).toEqual([0x02, 0x00]);
    expect(packet.length).toBe(20 + 512);
    expect(packet[20 + 511]).toBe(0);
    expect(parsePacket(packet)).toMatchObject({ payload: "x".repeat(511) });
  });

  it("should read the payload up to its null terminator", () => {
    const packet = buildPacket({
      type: OP_CODES.DATA_REPLY,
      estaManufacturer: 0,
      oem: 0,
      request: DATA_REQUEST.URL_PRODUCT,
      payload: "http://a.b",
    });
    const padded = [...packet.slice(0, 18), 0, 16, ...packet.slice(20)];
    padded.push(...new Array<number>(20 + 16 - padded.length).fill(0));

    expect(parsePacket(padded)).toMatchObject({ payload: "http://a.b" });
  });

  it("should read only the PayLen bytes of the payload", () => {
    const packet = buildPacket({
      type: OP_CODES.DATA_REPLY,
      estaManufacturer: 0,
      oem: 0,
      request: DATA_REQUEST.URL_PRODUCT,
      payload: "abcd",
    });
    packet[19] = 2;

    expect(parsePacket(packet)).toMatchObject({ payload: "ab" });
  });
});
