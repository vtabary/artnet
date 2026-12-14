import dgram from "node:dgram";
import EventEmitter from "node:events";
import os from "node:os";
import { ArtNetSocket } from "./artnet-socket.js";
import { ArtNet } from "./artnet.js";
import { OP_CODES, type IArtNetMessage } from "./definitions.js";

jest.mock("node:dgram");

describe("ArtNet", () => {
  let mockSocket: {
    bind: jest.Mock;
    setBroadcast: jest.Mock;
    on: jest.Mock;
    once: jest.Mock;
    off: jest.Mock;
    send: jest.Mock;
    close: jest.Mock;
    removeAllListeners: jest.Mock;
  };

  beforeEach(() => {
    mockSocket = {
      bind: jest.fn((port, addressOrCb, cb) => {
        const callback = typeof addressOrCb === "function" ? addressOrCb : cb;
        if (callback) callback();
      }),
      setBroadcast: jest.fn(),
      on: jest.fn(),
      once: jest.fn(),
      off: jest.fn(),
      send: jest.fn((msg, offset, length, port, address, cb) => {
        if (cb) cb(null, length);
      }),
      close: jest.fn(),
      removeAllListeners: jest.fn(),
    };
    (dgram.createSocket as jest.Mock).mockReturnValue(mockSocket);
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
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

  describe("set()", () => {
    let artnet: ArtNet;

    beforeEach(() => {
      artnet = new ArtNet({});
      artnet.open();
    });

    afterEach(() => {
      artnet.close();
    });

    it("should create a socket during the first call", async () => {
      await artnet.set(255);

      expect(dgram.createSocket).toHaveBeenCalledWith({
        type: "udp4",
        reuseAddr: true,
      });
    });

    it("should set a single value (channel 1 default)", async () => {
      await artnet.set(255);
      expect(mockSocket.send).toHaveBeenCalled();
      const buffer = mockSocket.send.mock.calls[0][0];
      // Header is 18 bytes. Channel 1 is at index 18.
      expect(buffer[18]).toBe(255);
    });

    it("should set a single value with channel", async () => {
      // 10 is matching the channel 11 since, the channel 1 is at index 0
      await artnet.set(10, 128);
      expect(mockSocket.send).toHaveBeenCalled();
      const buffer = mockSocket.send.mock.calls[0][0];
      // Channel 11 is at index 18 + 10 = 28
      expect(buffer[28]).toBe(128);
    });

    it("should set multiple values", async () => {
      await artnet.set([10, 20, 30]);
      expect(mockSocket.send).toHaveBeenCalled();
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[18]).toBe(10);
      expect(buffer[19]).toBe(20);
      expect(buffer[20]).toBe(30);
    });

    it("should set values with universe", async () => {
      await artnet.set(1, 1, 255);
      expect(mockSocket.send).toHaveBeenCalled();
      const buffer = mockSocket.send.mock.calls[0][0];
      // Universe 1 -> lUni=1, hUni=0 at index 14, 15
      expect(buffer[14]).toBe(1);
      expect(buffer[15]).toBe(0);
    });

    it("should throttle sending", async () => {
      await artnet.set(1, 255);
      expect(mockSocket.send).toHaveBeenCalledTimes(1);

      await artnet.set(1, 0);
      expect(mockSocket.send).toHaveBeenCalledTimes(1); // Throttled

      jest.advanceTimersByTime(30);
      expect(mockSocket.send).toHaveBeenCalledTimes(2); // Delayed sent
    });

    it("should send refresh packets", async () => {
      // Re-init with short refresh
      artnet.close();
      artnet = new ArtNet({ refresh: 100 });
      artnet.open();

      await artnet.set(1, 255);
      expect(mockSocket.send).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(100);
      expect(mockSocket.send).toHaveBeenCalledTimes(2);
    });

    it("should set multiple values from the given channel", async () => {
      await artnet.set(100, [10, 20, 30]);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[18 + 99]).toBe(0);
      expect(buffer[18 + 100]).toBe(10);
      expect(buffer[18 + 101]).toBe(20);
      expect(buffer[18 + 102]).toBe(30);
    });

    it("should set multiple values from the given universe and channel", async () => {
      await artnet.set(2, 5, [10, 20]);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[14]).toBe(2); // SubUni
      expect(buffer[18 + 5]).toBe(10);
      expect(buffer[18 + 6]).toBe(20);
    });

    it("should keep the channels set to null unchanged", async () => {
      await artnet.set(0, [1, 2, 3]);
      jest.advanceTimersByTime(30);
      await artnet.set(0, [255, null, 127]);
      jest.advanceTimersByTime(30);

      const buffer = mockSocket.send.mock.calls[1][0];
      expect(buffer[18]).toBe(255);
      expect(buffer[19]).toBe(2);
      expect(buffer[20]).toBe(127);
    });

    it("should send every changed channel, including the consecutive ones", async () => {
      await artnet.set([10, 20]);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer[18]).toBe(10);
      expect(buffer[19]).toBe(20);
    });

    it("should send an even DMX length", async () => {
      await artnet.set(2, 255);
      const buffer = mockSocket.send.mock.calls[0][0];
      // Length, high byte first
      expect(buffer[16]).toBe(0);
      expect(buffer[17]).toBe(4);
      expect(buffer.length).toBe(18 + 4);
    });

    it("should ignore the channels out of the universe", async () => {
      await artnet.set(0, 1);
      jest.advanceTimersByTime(30);
      await artnet.set(512, 255);
      expect(mockSocket.send).toHaveBeenCalledTimes(1);
    });

    it("should not send anything when the value is unchanged", async () => {
      await artnet.set(0, 1);
      jest.advanceTimersByTime(30);
      await artnet.set(0, 1);
      expect(mockSocket.send).toHaveBeenCalledTimes(1);
    });

    it("should send the full universe on a delayed refresh", async () => {
      artnet.close();
      artnet = new ArtNet({ refresh: 10 });
      artnet.open();

      await artnet.set(0, 1);
      // The refresh is throttled, then sent when the throttle ends
      jest.advanceTimersByTime(25);

      expect(mockSocket.send).toHaveBeenCalledTimes(2);
      const buffer = mockSocket.send.mock.calls[1][0];
      expect(buffer.length).toBe(18 + 512);
    });

    it("should send all the channels with the sendAll option", async () => {
      artnet.close();
      artnet = new ArtNet({ sendAll: true });
      artnet.open();

      await artnet.set(0, 1);
      const buffer = mockSocket.send.mock.calls[0][0];
      expect(buffer.length).toBe(18 + 512);
    });

    it("should return false without any argument", async () => {
      await expect((artnet.set as () => Promise<boolean>)()).resolves.toBe(
        false,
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
        { address: "", family: "", port: 0, size: 0 },
      );
      // Let the reply be sent
      for (let i = 0; i < 10; i++) await Promise.resolve();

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

  describe("errors", () => {
    function mockSocketEvents() {
      const mockEvents = new EventEmitter();
      jest
        .spyOn(ArtNetSocket.prototype, "events", "get")
        .mockReturnValue(mockEvents as never);
      return mockEvents;
    }

    it("should forward the socket errors", () => {
      const mockEvents = mockSocketEvents();
      const artnet = new ArtNet({});
      const onError = jest.fn();
      artnet.events.on("error", onError);

      const error = new Error("EACCES");
      mockEvents.emit("error", error);

      expect(onError).toHaveBeenCalledWith(error);
      artnet.close();
    });

    it("should not throw for a socket error without error listener", () => {
      const mockEvents = mockSocketEvents();
      const artnet = new ArtNet({});

      expect(() => mockEvents.emit("error", new Error("EACCES"))).not.toThrow();
      artnet.close();
    });

    it("should emit an error when the poll reply fails", async () => {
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
      const error = new Error("send failed");
      mockSocket.send.mockImplementation((...args) => args[5](error));
      const mockEvents = mockSocketEvents();
      const artnet = new ArtNet({});
      const onError = jest.fn();
      artnet.events.on("error", onError);

      mockEvents.emit(
        "message",
        { type: OP_CODES.POLL, flags: 0, diagPriority: 0x10 },
        [],
      );
      for (let i = 0; i < 10; i++) await Promise.resolve();

      expect(onError).toHaveBeenCalledWith(error);
      artnet.close();
    });

    it("should emit an error when the periodic refresh fails", async () => {
      const artnet = new ArtNet({ refresh: 1000 });
      const onError = jest.fn();
      artnet.events.on("error", onError);
      await artnet.set(0, 255);

      const error = new Error("send failed");
      mockSocket.send.mockImplementation((...args) => args[5](error));
      await jest.advanceTimersByTimeAsync(1000);

      expect(onError).toHaveBeenCalledWith(error);
      artnet.close();
    });

    it("should emit an error when a throttled send fails", async () => {
      const artnet = new ArtNet({});
      const onError = jest.fn();
      artnet.events.on("error", onError);
      await artnet.set(0, 255);
      // Throttled: sent after 25ms
      await artnet.set(1, 255);

      const error = new Error("send failed");
      mockSocket.send.mockImplementation((...args) => args[5](error));
      await jest.advanceTimersByTimeAsync(25);

      expect(onError).toHaveBeenCalledWith(error);
      artnet.close();
    });

    it("should reject set() when the send fails", async () => {
      const artnet = new ArtNet({});
      const error = new Error("send failed");
      mockSocket.send.mockImplementation((...args) => args[5](error));

      await expect(artnet.set(0, 255)).rejects.toBe(error);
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
