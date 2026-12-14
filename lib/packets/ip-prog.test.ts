import { OP_CODES } from "../definitions.js";
import { buildPacket } from "../packet.js";
import { IP_PROG_COMMAND } from "./ip-prog.js";

describe("ArtIpProg", () => {
  const packet = buildPacket({
    type: OP_CODES.IP_PROG,
    command:
      IP_PROG_COMMAND.ENABLE_PROGRAMMING | IP_PROG_COMMAND.PROGRAM_IP_ADDRESS,
    progIp: [10, 0, 0, 1],
    progSm: [255, 255, 0, 0],
    progPort: 0x1936,
    progDg: [10, 0, 0, 254],
  });

  it("should write the fields at the offsets of the specification", () => {
    expect([packet[8], packet[9]]).toEqual([0x00, 0xf8]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect([packet[12], packet[13]]).toEqual([0, 0]); // Filler1, Filler2
    expect(packet[14]).toBe(0b10000100); // Command
    expect(packet[15]).toBe(0); // Filler4
    expect(packet.slice(16, 20)).toEqual([10, 0, 0, 1]); // ProgIp
    expect(packet.slice(20, 24)).toEqual([255, 255, 0, 0]); // ProgSm
    expect([packet[24], packet[25]]).toEqual([0x19, 0x36]); // ProgPort
    expect(packet.slice(26, 30)).toEqual([10, 0, 0, 254]); // ProgDg
  });

  it("should end with the 4 spare bytes, 34 bytes long", () => {
    expect(packet.length).toBe(34);
    expect(packet.slice(30)).toEqual([0, 0, 0, 0]);
  });
});
