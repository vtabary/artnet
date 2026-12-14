import { OP_CODES } from "../definitions.js";
import { buildPacket, parsePacket } from "../packet.js";
import { VLC_FLAGS, VLC_PAYLOAD_LANG } from "./nzs.js";

describe("ArtNzs", () => {
  const NZS = {
    type: OP_CODES.NZS,
    sequence: 1,
    startCode: 0xcc,
    subUni: 0x23,
    net: 0x01,
    data: [9, 8, 7],
  } as const;

  it("should write the fields at the offsets of the specification", () => {
    const packet = buildPacket({ ...NZS, data: [...NZS.data] });

    expect([packet[8], packet[9]]).toEqual([0x00, 0x51]);
    expect([packet[10], packet[11]]).toEqual([0, 14]); // ProtVer
    expect(packet[12]).toBe(1); // Sequence
    expect(packet[13]).toBe(0xcc); // StartCode
    expect(packet[14]).toBe(0x23); // SubUni
    expect(packet[15]).toBe(0x01); // Net
    expect([packet[16], packet[17]]).toEqual([0, 3]); // Length
    expect(packet.slice(18)).toEqual([9, 8, 7]); // Data
  });

  it("should not read as VLC a 0x91 start code without the magic number", () => {
    const packet = buildPacket({
      ...NZS,
      startCode: 0x91,
      data: [0x41, 0x4c, 0x00],
    });

    expect(parsePacket(packet)).toEqual({
      ...NZS,
      protocol: 14,
      startCode: 0x91,
      data: [0x41, 0x4c, 0x00],
    });
  });
});

describe("ArtVlc", () => {
  const VLC = {
    type: OP_CODES.NZS,
    sequence: 1,
    startCode: 0x91,
    subUni: 0x23,
    net: 0x01,
    flags: VLC_FLAGS.BEACON,
    transaction: 0x0102,
    slotAddress: 0x0103,
    payCount: 3,
    payCheck: 0x0405,
    depth: 50,
    freq: 0x0607,
    modulation: 0x0809,
    payLang: VLC_PAYLOAD_LANG.TEXT,
    beaconRepeat: 0x0a0b,
  } as const;
  const packet = buildPacket({ ...VLC, data: [9, 8, 7] });

  it("should write the VLC fields at the offsets of the specification", () => {
    expect(packet[13]).toBe(0x91); // StartCode
    expect([packet[16], packet[17]]).toEqual([0, 22 + 3]); // Length, VLC header included
    expect(packet.slice(18, 21)).toEqual([0x41, 0x4c, 0x45]); // Magic number
    expect(packet[21]).toBe(0b00100000); // Flags
    expect([packet[22], packet[23]]).toEqual([0x01, 0x02]); // Transaction
    expect([packet[24], packet[25]]).toEqual([0x01, 0x03]); // SlotAddr
    expect([packet[26], packet[27]]).toEqual([0, 3]); // PayCount
    expect([packet[28], packet[29]]).toEqual([0x04, 0x05]); // PayCheck
    expect(packet[30]).toBe(0); // Spare
    expect(packet[31]).toBe(50); // VlcDepth
    expect([packet[32], packet[33]]).toEqual([0x06, 0x07]); // VlcFreq
    expect([packet[34], packet[35]]).toEqual([0x08, 0x09]); // VlcMod
    expect([packet[36], packet[37]]).toEqual([0x00, 0x01]); // PayLang
    expect([packet[38], packet[39]]).toEqual([0x0a, 0x0b]); // BeaconRepeat
    expect(packet.slice(40)).toEqual([9, 8, 7]); // Payload
  });

  it("should read the payload without the VLC header", () => {
    expect(parsePacket(packet)).toMatchObject({ data: [9, 8, 7] });
  });
});
