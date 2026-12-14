import dgram from "node:dgram";
import EventEmitter from "node:events";
import os from "node:os";
import { ArtNetSocket } from "./artnet-socket.js";
import { ArtNet } from "./artnet.js";
import { OP_CODES, type IArtNetMessage } from "./definitions.js";

import { useMockSocket, type IMockSocket } from "./test-utils/mock-socket.js";

jest.mock("node:dgram");

describe("ArtNet", () => {
  const getMockSocket = useMockSocket();
  let mockSocket: IMockSocket;
  beforeEach(() => {
    mockSocket = getMockSocket();
  });

  describe("#new", () => {
    it("should initialize with default options", () => {
      new ArtNet({});
    });
  });

  describe("open()", () => {
    it("should open the socket with default options", () => {
      const artnet = new ArtNet({});
      artnet.open();
      // Default host is broadcast, so it should bind

      expect(dgram.createSocket).toHaveBeenCalledWith({
        type: "udp4",
        reuseAddr: true,
      });

      expect(mockSocket.bind).toHaveBeenCalled();
      expect(mockSocket.setBroadcast).toHaveBeenCalledWith(true);
    });

    it("should open the socket with specific host (unicast)", () => {
      const artnet = new ArtNet({ host: "192.168.1.10" });
      artnet.open();
      // Unicast usually doesn't bind in this implementation unless it ends in 255
      expect(mockSocket.bind).toHaveBeenCalled();
    });

    it("should open the socket if host ends in 255", () => {
      const artnet = new ArtNet({ host: "192.168.1.255" });
      artnet.open();
      expect(mockSocket.bind).toHaveBeenCalled();
      expect(mockSocket.setBroadcast).toHaveBeenCalledWith(true);
    });

    it("should open the socket to interface if provided", () => {
      const artnet = new ArtNet({ iface: "1.2.3.4" });
      artnet.open();
      expect(mockSocket.bind).toHaveBeenCalledWith(
        6454,
        "1.2.3.4",
        expect.any(Function),
      );
    });
  });

  describe("setFullUniverse()", () => {
    it("should set the values from the first channel", async () => {
      const artnet = new ArtNet({});
      await artnet.setFullUniverse(3, [7, 8]);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[14]).toBe(3);
      expect(buffer[18]).toBe(7);
      expect(buffer[19]).toBe(8);
      artnet.close();
    });
  });

  describe("trigger()", () => {
    it("should send trigger packet", async () => {
      const artnet = new ArtNet({});
      artnet.open();

      await artnet.trigger(100, 200);
      expect(mockSocket.send).toHaveBeenCalled();
      const buffer = mockSocket.send.mock.calls[0][0];
      // Check OpCode for ArtTrigger (0x9900 -> 153, 0 at index 8, 9)
      expect(buffer[9]).toBe(153); // 153 is 0x99
      expect(buffer[8]).toBe(0);

      // Check key/subkey
      // triggerPackage(oem, key, subkey)
      // trigger(subkey, key) -> oem default 65535
      // header: ... hOem, lOem, key, subkey
      // index 14, 15, 16, 17
      expect(buffer[16]).toBe(200); // key
      expect(buffer[17]).toBe(100); // subkey
      artnet.close();
    });
  });

  describe("object forms", () => {
    it("should set the values with set({ universe, channel, values })", async () => {
      const artnet = new ArtNet({});
      await artnet.set({ universe: 1, channel: 2, values: [255] });

      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[14]).toBe(1); // Universe
      expect([...buffer.subarray(18)]).toEqual([0, 0, 255, 0]);
      artnet.close();
    });

    it("should send a trigger with trigger({ oem, subKey, key })", async () => {
      const artnet = new ArtNet({});
      await artnet.trigger({ oem: 0x6a6b, subKey: 71, key: 2 });

      const buffer = mockSocket.send.mock.calls[0][0];
      expect([...buffer.subarray(14, 18)]).toEqual([0x6a, 0x6b, 2, 71]);
      artnet.close();
    });
  });

  describe("close()", () => {
    it("should close the socket", async () => {
      const artnet = new ArtNet({});
      artnet.open();
      await artnet.set(1, 255);
      artnet.close();
      expect(mockSocket.close).toHaveBeenCalled();
    });
  });

  describe("events", () => {
    it("should emit dmx event on set", async () => {
      const mockEvents = new EventEmitter<{
        message: [
          IArtNetMessage,
          number[],
          { address: string; family: string; port: number; size: number },
        ];
      }>();

      jest
        .spyOn(ArtNetSocket.prototype, "events", "get")
        .mockReturnValueOnce(mockEvents);

      const dmxHandler = jest.fn();
      const artnet = new ArtNet({});

      artnet.events.on("dmx", dmxHandler);
      artnet.open();

      mockEvents.emit(
        "message",
        {
          type: OP_CODES.DMX,
          protocol: 14,
          sequence: 1,
          physical: 0,
          subUni: 0,
          net: 0,
          data: [255, 0, 0, 255],
          universe: 0,
        },
        [],
        {
          address: "",
          family: "",
          port: 0,
          size: 0,
        },
      );

      expect(dmxHandler).toHaveBeenCalledWith(
        expect.objectContaining({
          type: OP_CODES.DMX,
          protocol: 14,
          sequence: 1,
          physical: 0,
          subUni: 0,
          net: 0,
          data: [255, 0, 0, 255],
        }),
      );

      artnet.close();
    });
  });

  describe("poll", () => {
    it("should reply to a poll with the hexadecimal MAC address of each interface", async () => {
      jest.spyOn(os, "networkInterfaces").mockReturnValue({
        eth0: [
          {
            address: "10.0.0.1",
            netmask: "255.0.0.0",
            family: "IPv4",
            mac: "a4:0b:0c:0d:0e:ff",
            internal: false,
            cidr: "10.0.0.1/8",
          },
        ],
      });
      const mockEvents = new EventEmitter<{
        message: [
          IArtNetMessage,
          number[],
          { address: string; family: string; port: number; size: number },
        ];
      }>();
      jest
        .spyOn(ArtNetSocket.prototype, "events", "get")
        .mockReturnValueOnce(mockEvents);
      const artnet = new ArtNet({ nodeName: "long", shortNodeName: "short" });

      mockEvents.emit(
        "message",
        { type: OP_CODES.POLL, flags: 0, diagPriority: 0x10 },
        [],
        { address: "10.0.0.50", family: "IPv4", port: 6454, size: 0 },
      );
      // Let the reply be sent
      // Let the reply be sent after its random delay
      await jest.advanceTimersByTimeAsync(1000);

      expect(mockSocket.send).toHaveBeenCalledTimes(1);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[9]).toBe(0x21); // OpPollReply
      expect([...buffer.subarray(10, 14)]).toEqual([10, 0, 0, 1]);
      expect([...buffer.subarray(201, 207)]).toEqual([
        0xa4, 0x0b, 0x0c, 0x0d, 0x0e, 0xff,
      ]);
      artnet.close();
    });
  });

  describe("open()", () => {
    it("should listen to the socket messages only once", () => {
      const mockEvents = new EventEmitter();
      jest
        .spyOn(ArtNetSocket.prototype, "events", "get")
        .mockReturnValue(mockEvents as never);
      const artnet = new ArtNet({});
      artnet.open();

      expect(mockEvents.listenerCount("message")).toBe(1);
      artnet.close();
    });
  });

  describe("Configuration", () => {
    it("setHost should update host", async () => {
      const artnet = new ArtNet({});
      artnet.setHost("10.0.0.1");

      artnet.open();
      await artnet.set(1, 255);
      expect(mockSocket.send).toHaveBeenCalledWith(
        expect.any(Buffer),
        0,
        expect.any(Number),
        6454,
        "10.0.0.1",
        expect.any(Function),
      );
      artnet.close();
    });

    it("setPort should update port", async () => {
      const artnet = new ArtNet({ host: "10.0.0.1" });
      artnet.setPort(1234);

      artnet.open();
      await artnet.set(1, 255);
      expect(mockSocket.send).toHaveBeenCalledWith(
        expect.any(Buffer),
        0,
        expect.any(Number),
        1234,
        "10.0.0.1",
        expect.any(Function),
      );
      artnet.close();
    });

    it("setPort should throw if broadcast", () => {
      const artnet = new ArtNet({});
      expect(() => artnet.setPort(1234)).toThrow();
      artnet.close();
    });
  });
});
