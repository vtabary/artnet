import * as api from "./index.js";

describe("public API", () => {
  it("should export the classes, the error and the enums", () => {
    expect(Object.keys(api).sort()).toEqual([
      "ADDRESS_COMMAND",
      "ArtNet",
      "ArtNetSocket",
      "DATA_REQUEST",
      "DEVICE_STYLE",
      "FLAGS",
      "IP_PROG_COMMAND",
      "MalformedPacketError",
      "OP_CODES",
      "PRIORITY",
      "RDM_COMMAND",
      "RDM_COMMAND_CLASS",
      "RDM_VERSION",
      "STATUS",
      "TIME_CODE_TYPE",
      "TOD_CONTROL_COMMAND",
      "TOD_DATA_COMMAND",
      "TOD_REQUEST_COMMAND",
      "TRIGGER_KEY_VALUES",
      "VLC_FLAGS",
      "VLC_PAYLOAD_LANG",
    ]);
  });
});
