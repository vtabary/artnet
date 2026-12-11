import dgram from "node:dgram";
import { ArtNetSocket } from "./artnet-socket.js";
import { OP_CODES } from "./definitions.js";
import { buildPacket } from "./packet.js";

jest.mock("node:dgram");

const RINFO = { address: "10.0.0.2", family: "IPv4", port: 6454, size: 0 };

describe("ArtNetSocket", () => {
  let mockSocket: {
    bind: jest.Mock;
    setBroadcast: jest.Mock;
    on: jest.Mock;
    once: jest.Mock;
    send: jest.Mock;
    close: jest.Mock;
  };

  beforeEach(() => {
    mockSocket = {
      bind: jest.fn((port, addressOrCb, cb) => {
        const callback = typeof addressOrCb === "function" ? addressOrCb : cb;
        if (callback) setImmediate(callback);
      }),
      setBroadcast: jest.fn(),
      on: jest.fn(),
      once: jest.fn(),
      send: jest.fn((msg, offset, length, port, address, cb) => {
        if (cb) cb(null, length);
      }),
      close: jest.fn((cb) => cb?.()),
    };
    (dgram.createSocket as jest.Mock).mockReturnValue(mockSocket);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  /**
   * Start listening and return the handler registered for the "message" event
   */
  async function listen(
    socket: ArtNetSocket,
  ): Promise<(message: Buffer, rinfo: typeof RINFO) => void> {
    await socket.listen();
    const call = mockSocket.on.mock.calls.find(
      ([event]) => event === "message",
    );
    return call[1];
  }

  describe("send()", () => {
    it("should bind the sender socket on the interface, not on the host", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.2", iface: "10.0.0.1" });
      await socket.send({ type: OP_CODES.SYNC });

      expect(mockSocket.bind).toHaveBeenCalledWith(
        0,
        "10.0.0.1",
        expect.any(Function),
      );
      expect(mockSocket.send).toHaveBeenCalledWith(
        expect.any(Buffer),
        0,
        14,
        6454,
        "10.0.0.2",
        expect.any(Function),
      );
    });

    it("should bind the sender socket on all the interfaces without iface", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.2" });
      await socket.send({ type: OP_CODES.SYNC });

      expect(mockSocket.bind).toHaveBeenCalledWith(0, expect.any(Function));
    });

    it("should create only one socket for concurrent sends", async () => {
      const socket = new ArtNetSocket({});
      await Promise.all([
        socket.send({ type: OP_CODES.SYNC }),
        socket.send({ type: OP_CODES.SYNC }),
        socket.send({ type: OP_CODES.SYNC }),
      ]);

      expect(dgram.createSocket).toHaveBeenCalledTimes(1);
      expect(mockSocket.send).toHaveBeenCalledTimes(3);
    });

    it("should create a new socket after closing", async () => {
      const socket = new ArtNetSocket({});
      await socket.send({ type: OP_CODES.SYNC });
      await socket.close();
      await socket.send({ type: OP_CODES.SYNC });

      expect(mockSocket.close).toHaveBeenCalledTimes(1);
      expect(dgram.createSocket).toHaveBeenCalledTimes(2);
    });
  });

  describe("listen()", () => {
    it("should throw when already listening", async () => {
      const socket = new ArtNetSocket({});
      await socket.listen();

      await expect(socket.listen()).rejects.toThrow();
    });

    it("should emit the parsed messages", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onMessage = jest.fn();
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      const packet = buildPacket({ type: OP_CODES.SYNC, protocol: 14 });
      handler(Buffer.from(packet), RINFO);

      expect(onMessage).toHaveBeenCalledWith(
        { type: OP_CODES.SYNC, protocol: 14 },
        packet,
        RINFO,
      );
    });

    it("should ignore the not implemented packets instead of throwing", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onMessage = jest.fn();
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      // OpTodData
      const packet = Buffer.from([
        65, 114, 116, 45, 78, 101, 116, 0, 0x00, 0x81,
      ]);

      expect(() => handler(packet, RINFO)).not.toThrow();
      expect(onMessage).not.toHaveBeenCalled();
    });

    it("should ignore the messages from an other host in unicast", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.3" });
      const onMessage = jest.fn();
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      handler(Buffer.from(buildPacket({ type: OP_CODES.SYNC })), RINFO);

      expect(onMessage).not.toHaveBeenCalled();
    });

    it("should use the host changed after listening to filter the messages", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.3" });
      const onMessage = jest.fn();
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      socket.setHost("10.0.0.2");
      handler(Buffer.from(buildPacket({ type: OP_CODES.SYNC })), RINFO);

      expect(onMessage).toHaveBeenCalledTimes(1);
    });
  });

  describe("setPort()", () => {
    it("should throw when listening", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.2" });
      await socket.listen();

      expect(() => socket.setPort(1234)).toThrow();
    });
  });
});
