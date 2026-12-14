import {
  parseSetArguments,
  parseTriggerArguments,
} from "./artnet-arguments.js";

describe("ArtNet arguments", () => {
  describe("parseSetArguments()", () => {
    it.each([
      ["values", [255], { universe: 0, channel: 0, values: [255] }],
      ["array", [[1, null]], { universe: 0, channel: 0, values: [1, null] }],
      ["channel, values", [3, 255], { universe: 0, channel: 3, values: [255] }],
      [
        "universe, channel, values",
        [2, 3, [1, 2]],
        { universe: 2, channel: 3, values: [1, 2] },
      ],
      [
        "options",
        [{ universe: 2, channel: 3, values: 255 }],
        { universe: 2, channel: 3, values: [255] },
      ],
      [
        "options with defaults",
        [{ values: [1, 2] }],
        { universe: 0, channel: 0, values: [1, 2] },
      ],
    ] as const)("should read the %s form", (_, args, expected) => {
      expect(parseSetArguments(args as never)).toEqual(expected);
    });

    it("should return undefined without arguments", () => {
      expect(parseSetArguments([])).toBeUndefined();
    });
  });

  describe("parseTriggerArguments()", () => {
    it.each([
      ["key", [3], { oem: 0xffff, subKey: 0, key: 3 }],
      ["subKey, key", [1, 3], { oem: 0xffff, subKey: 1, key: 3 }],
      [
        "oem, subKey, key",
        [0x6a6b, 71, 2],
        { oem: 0x6a6b, subKey: 71, key: 2 },
      ],
      [
        "options",
        [{ oem: 0x6a6b, subKey: 71, key: 2 }],
        { oem: 0x6a6b, subKey: 71, key: 2 },
      ],
      [
        "options with defaults",
        [{ key: 2 }],
        { oem: 0xffff, subKey: 0, key: 2 },
      ],
    ] as const)("should read the %s form", (_, args, expected) => {
      expect(parseTriggerArguments(args as never)).toEqual(expected);
    });

    it("should return undefined without arguments", () => {
      expect(parseTriggerArguments([])).toBeUndefined();
    });
  });
});
