import { OP_CODES } from "../definitions.js";
import { MalformedPacketError } from "./errors.js";
import { buildPacket, parsePacket } from "../packet.js";
import { STATUS } from "./ip-prog-reply.js";

describe("ArtIpProgReply", () => {
  const packet = buildPacket({
    type: OP_CODES.IP_PROG_REPLY,
    progIp: [10, 0, 0, 1],
    progSm: [255, 255, 0, 0],
    progPort: 0x1936,
    status: STATUS.DHCP_ENABLED,
    progDg: [10, 0, 0, 254],
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0xf9]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet.slice(12, 16)).toEqual([0, 0, 0, 0]); // Filler1 to Filler4
    expect(packet.slice(16, 20)).toEqual([10, 0, 0, 1]); // ProgIp
    expect(packet.slice(20, 24)).toEqual([255, 255, 0, 0]); // ProgSm
    expect([packet[24], packet[25]]).toEqual([0x19, 0x36]); // ProgPort
    expect(packet[26]).toBe(0b01000000); // Status
    expect(packet[27]).toBe(0); // Spare2
    expect(packet.slice(28, 32)).toEqual([10, 0, 0, 254]); // ProgDg
  });

  it("should end with the 2 spare bytes, 34 bytes long", () => {
    expect(packet.length).toBe(34);
    expect(packet.slice(32)).toEqual([0, 0]);
  });

  it("should accept a reply without default gateway, up to Status", () => {
    expect(parsePacket(packet.slice(0, 27))).toMatchObject({
      status: STATUS.DHCP_ENABLED,
      progDg: [0, 0, 0, 0],
    });
    expect(() => parsePacket(packet.slice(0, 26))).toThrow(
      MalformedPacketError,
    );
  });
});
