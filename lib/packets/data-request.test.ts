import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { DATA_REQUEST } from "./definitions.js";

describe("ArtDataRequest", () => {
  const packet = buildPacket({
    type: OP_CODES.DATA_REQUEST,
    estaManufacturer: 0x0102,
    oem: 0x0304,
    request: DATA_REQUEST.URL_SUPPORT,
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0x27]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0x01, 0x02]); // EstaMan
    expect([packet[14], packet[15]]).toEqual([0x03, 0x04]); // Oem
    expect([packet[16], packet[17]]).toEqual([0x00, 0x03]); // Request
  });

  it("should end with the 22 spare bytes, 40 bytes long", () => {
    expect(packet.length).toBe(40);
    expect(packet.slice(18)).toEqual(new Array(22).fill(0));
  });

  it("should accept a request without the spare bytes", () => {
    expect(parsePacket(packet.slice(0, 18))).toMatchObject({
      request: DATA_REQUEST.URL_SUPPORT,
    });
  });
});
