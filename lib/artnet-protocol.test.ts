import EventEmitter from "node:events";
import os from "node:os";
import { ArtNetSocket } from "./artnet-socket.js";
import { ArtNet, type IArtNetOptions } from "./artnet.js";
import { OP_CODES } from "./definitions.js";
import { useMockSocket, type IMockSocket } from "./test-utils/mock-socket.js";

jest.mock("node:dgram");

describe("ArtNet protocol", () => {
  const getMockSocket = useMockSocket();
  let mockSocket: IMockSocket;
  beforeEach(() => {
    mockSocket = getMockSocket();
  });

  /**
   * The buffers sent, with their destination
   */
  function sent(): { buffer: Buffer; port: number; host: string }[] {
    return mockSocket.send.mock.calls.map(([buffer, , , port, host]) => ({
      buffer,
      port,
      host,
    }));
  }

  describe("DMX sequence", () => {
    it("should number the DMX packets of each universe from 1", async () => {
      const artnet = new ArtNet({});
      await artnet.set(0, 0, 1);
      await artnet.set(1, 0, 1);
      await jest.advanceTimersByTimeAsync(30);
      await artnet.set(0, 0, 2);

      // Sequence at byte 12, universe at byte 14
      expect(sent().map(({ buffer }) => [buffer[14], buffer[12]])).toEqual([
        [0, 1],
        [1, 1],
        [0, 2],
      ]);
      artnet.close();
    });

    it("should go back to 1 after 255", async () => {
      // No periodic refresh during the test
      const artnet = new ArtNet({ refresh: 60_000 });
      for (let i = 1; i <= 256; i++) {
        await artnet.set(0, 0, i % 256);
        await jest.advanceTimersByTimeAsync(30);
      }

      const sequences = sent().map(({ buffer }) => buffer[12]);
      expect(sequences.at(-2)).toBe(255);
      expect(sequences.at(-1)).toBe(1);
      expect(sequences).not.toContain(0);
      artnet.close();
    });
  });

  describe("sync()", () => {
    it("should send an ArtSync packet to the host", async () => {
      const artnet = new ArtNet({ host: "10.0.0.2" });
      await artnet.sync();

      const { buffer, host, port } = sent()[0]!;
      expect([buffer[8], buffer[9]]).toEqual([0x00, 0x52]);
      expect(buffer.length).toBe(14);
      expect(host).toBe("10.0.0.2");
      expect(port).toBe(6454);
      artnet.close();
    });
  });

  describe("poll reply", () => {
    function poll(
      sender?: string,
      message: object = { flags: 0, diagPriority: 0x10 },
      options: IArtNetOptions = {},
    ): ArtNet {
      jest.spyOn(os, "networkInterfaces").mockReturnValue({
        lo: [
          {
            address: "127.0.0.1",
            netmask: "255.0.0.0",
            family: "IPv4",
            mac: "00:00:00:00:00:00",
            internal: true,
            cidr: "127.0.0.1/8",
          },
        ],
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
      const mockEvents = new EventEmitter();
      jest
        .spyOn(ArtNetSocket.prototype, "events", "get")
        .mockReturnValue(mockEvents as never);
      const artnet = new ArtNet(options);

      // The poll is emitted after the set() calls of the test
      setImmediate(() =>
        mockEvents.emit(
          "message",
          { type: OP_CODES.POLL, ...message },
          [],
          sender
            ? { address: sender, family: "IPv4", port: 6454, size: 0 }
            : undefined,
        ),
      );
      return artnet;
    }

    /**
     * The poll replies sent, once their random delay (1s at most) is over
     */
    async function replies(): Promise<ReturnType<typeof sent>> {
      await jest.advanceTimersByTimeAsync(1000);
      return sent().filter(({ buffer }) => buffer[9] === 0x21);
    }

    it("should reply to the sender of the poll, without the internal interfaces", async () => {
      const artnet = poll("10.0.0.50");

      const result = await replies();
      expect(result).toHaveLength(1);
      expect(result[0]!.host).toBe("10.0.0.50");
      expect(result[0]!.port).toBe(6454);
      expect(result[0]!.buffer.length).toBe(239);
      expect([...result[0]!.buffer.subarray(10, 14)]).toEqual([10, 0, 0, 1]);
      artnet.close();
    });

    it("should not reply when the sender is unknown, as a poll reply must not be broadcast", async () => {
      const artnet = poll();

      expect(await replies()).toEqual([]);
      artnet.close();
    });

    it("should reply after a random delay of 1s at most", async () => {
      jest.spyOn(Math, "random").mockReturnValue(0.5);
      const artnet = poll("10.0.0.50");

      await jest.advanceTimersByTimeAsync(499);
      expect(sent()).toEqual([]);

      await jest.advanceTimersByTimeAsync(1);
      expect(sent()).toHaveLength(1);
      artnet.close();
    });

    it("should use the pollReplyDelay option as maximum delay", async () => {
      jest.spyOn(Math, "random").mockReturnValue(0.5);
      const artnet = poll("10.0.0.50", undefined, { pollReplyDelay: 100 });

      await jest.advanceTimersByTimeAsync(50);
      expect(sent()).toHaveLength(1);
      artnet.close();
    });

    it("should reply immediately with a pollReplyDelay of 0", async () => {
      const artnet = poll("10.0.0.50", undefined, { pollReplyDelay: 0 });

      // The poll is emitted by setImmediate, without timer delay
      await jest.advanceTimersByTimeAsync(0);
      expect(sent()).toHaveLength(1);
      artnet.close();
    });

    it("should not delay the message event of the poll", async () => {
      const artnet = poll("10.0.0.50");
      const onMessage = jest.fn();
      artnet.events.on("message", onMessage);

      await jest.advanceTimersByTimeAsync(0);
      expect(onMessage).toHaveBeenCalledTimes(1);
      artnet.close();
    });

    it("should cancel the pending replies on close", async () => {
      jest.spyOn(Math, "random").mockReturnValue(0.5);
      const artnet = poll("10.0.0.50");
      await jest.advanceTimersByTimeAsync(0);

      await artnet.close();
      await jest.advanceTimersByTimeAsync(1000);

      expect(sent()).toEqual([]);
    });

    it("should count the replies sent in the NodeReport", async () => {
      const artnet = poll("10.0.0.50");
      await replies();
      mockSocket.send.mockClear();
      // Second poll
      (
        ArtNetSocket.prototype as unknown as { events: EventEmitter }
      ).events.emit(
        "message",
        { type: OP_CODES.POLL, flags: 0, diagPriority: 0x10 },
        [],
        { address: "10.0.0.50", family: "IPv4", port: 6454, size: 0 },
      );

      const { buffer } = (await replies())[0]!;
      // NodeReport at bytes 108 to 171
      expect(buffer.subarray(108, 108 + 12).toString()).toBe("#0001 [0002]");
      artnet.close();
    });

    it("should not reply to a targeted poll out of its universes", async () => {
      const artnet = poll("10.0.0.50", {
        flags: 0x20,
        diagPriority: 0x10,
        bottomTargetPort: 0x10,
        topTargetPort: 0x1f,
      });
      await artnet.set(0, 0, 255);

      expect(await replies()).toEqual([]);
      artnet.close();
    });

    it("should reply to a targeted poll including one of its universes", async () => {
      const artnet = poll("10.0.0.50", {
        flags: 0x20,
        diagPriority: 0x10,
        bottomTargetPort: 0x10,
        topTargetPort: 0x1f,
      });
      await artnet.set(0x12, 0, 255);

      expect(await replies()).toHaveLength(1);
      artnet.close();
    });

    it("should declare the universes sent as input ports", async () => {
      const artnet = poll("10.0.0.50");
      await artnet.set(0, 0, 255);
      await artnet.set(2, 0, 255);

      const { buffer } = (await replies())[0]!;
      expect(buffer[173]).toBe(2); // NumPorts low
      expect([...buffer.subarray(174, 178)]).toEqual([0x40, 0x40, 0, 0]); // PortTypes
      expect([...buffer.subarray(186, 190)]).toEqual([0, 2, 0, 0]); // SwIn
      artnet.close();
    });
  });
});
