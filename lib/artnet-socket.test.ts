import dgram from "node:dgram";
import { ArtNetSocket } from "./artnet-socket.js";
import { OP_CODES } from "./definitions.js";
import * as packetModule from "./packet.js";
import { MalformedPacketError } from "./packets/errors.js";
import { buildPacket } from "./packet.js";

jest.mock("node:dgram");

const RINFO = { address: "10.0.0.2", family: "IPv4", port: 6454, size: 0 };

describe("ArtNetSocket", () => {
  let mockSocket: {
    bind: jest.Mock;
    setBroadcast: jest.Mock;
    on: jest.Mock;
    once: jest.Mock;
    off: jest.Mock;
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
      off: jest.fn(),
      send: jest.fn((msg, offset, length, port, address, cb) => {
        if (cb) cb(null, length);
      }),
      close: jest.fn((cb) => cb?.()),
    };
    (dgram.createSocket as jest.Mock).mockReturnValue(mockSocket);
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

    it("should send to the given destination instead of the host", async () => {
      const socket = new ArtNetSocket({ host: "10.0.0.2" });
      await socket.send(
        { type: OP_CODES.SYNC },
        { address: "10.0.0.50", port: 6455 },
      );

      expect(mockSocket.send).toHaveBeenCalledWith(
        expect.any(Buffer),
        0,
        14,
        6455,
        "10.0.0.50",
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

    it("should not emit an error for the not implemented packets", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onError = jest.fn();
      socket.events.on("error", onError);
      const handler = await listen(socket);

      // OpTodData
      handler(
        Buffer.from([65, 114, 116, 45, 78, 101, 116, 0, 0x00, 0x81]),
        RINFO,
      );

      expect(onError).not.toHaveBeenCalled();
    });

    it("should ignore the packets of other protocols without error", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onError = jest.fn();
      const onMessage = jest.fn();
      socket.events.on("error", onError);
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      handler(Buffer.from("hello world, this is not Art-Net"), RINFO);

      expect(onError).not.toHaveBeenCalled();
      expect(onMessage).not.toHaveBeenCalled();
    });

    it("should emit a MalformedPacketError for a truncated packet", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onError = jest.fn();
      const onMessage = jest.fn();
      socket.events.on("error", onError);
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      const packet = buildPacket({
        type: OP_CODES.DMX,
        sequence: 0,
        physical: 0,
        subUni: 0,
        net: 0,
        universe: 0,
        data: [1, 2, 3, 4],
      });
      handler(Buffer.from(packet.slice(0, -2)), RINFO);

      expect(onError).toHaveBeenCalledWith(expect.any(MalformedPacketError));
      expect(onMessage).not.toHaveBeenCalled();
    });

    it("should emit an error for a packet which can't be read", async () => {
      const error = new Error("malformed");
      jest.spyOn(packetModule, "parsePacket").mockImplementationOnce(() => {
        throw error;
      });
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onError = jest.fn();
      const onMessage = jest.fn();
      socket.events.on("error", onError);
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      handler(Buffer.from(buildPacket({ type: OP_CODES.SYNC })), RINFO);

      expect(onError).toHaveBeenCalledWith(error);
      expect(onMessage).not.toHaveBeenCalled();
    });

    it("should not throw for a packet which can't be read without error listener", async () => {
      jest.spyOn(packetModule, "parsePacket").mockImplementationOnce(() => {
        throw new Error("malformed");
      });
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const handler = await listen(socket);

      expect(() =>
        handler(Buffer.from(buildPacket({ type: OP_CODES.SYNC })), RINFO),
      ).not.toThrow();
    });

    it("should forward the socket errors happening after the binding", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      const onError = jest.fn();
      socket.events.on("error", onError);
      await listen(socket);

      const call = mockSocket.on.mock.calls.find(
        ([event]) => event === "error",
      );
      const error = new Error("EACCES");
      call[1](error);

      expect(onError).toHaveBeenCalledWith(error);
      // The binding error handler is removed, so the socket is not closed
      expect(mockSocket.off).toHaveBeenCalledWith(
        "error",
        expect.any(Function),
      );
      expect(mockSocket.close).not.toHaveBeenCalled();
    });

    it("should not throw for a socket error without error listener", async () => {
      const socket = new ArtNetSocket({ host: "255.255.255.255" });
      await listen(socket);

      const call = mockSocket.on.mock.calls.find(
        ([event]) => event === "error",
      );

      expect(() => call[1](new Error("EACCES"))).not.toThrow();
    });

    it("should receive the messages of the other hosts in unicast", async () => {
      // e.g. the poll of a controller, while driving the node 10.0.0.3
      const socket = new ArtNetSocket({ host: "10.0.0.3" });
      const onMessage = jest.fn();
      socket.events.on("message", onMessage);
      const handler = await listen(socket);

      const packet = buildPacket({ type: OP_CODES.SYNC });
      handler(Buffer.from(packet), RINFO);

      expect(onMessage).toHaveBeenCalledWith(
        { type: OP_CODES.SYNC, protocol: 14 },
        packet,
        RINFO,
      );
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
