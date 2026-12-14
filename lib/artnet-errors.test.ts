import EventEmitter from "node:events";
import os from "node:os";
import { ArtNetSocket } from "./artnet-socket.js";
import { ArtNet } from "./artnet.js";
import { OP_CODES } from "./definitions.js";
import { useMockSocket, type IMockSocket } from "./test-utils/mock-socket.js";

jest.mock("node:dgram");

describe("ArtNet errors", () => {
  const getMockSocket = useMockSocket();
  let mockSocket: IMockSocket;
  beforeEach(() => {
    mockSocket = getMockSocket();
  });

  function mockSocketEvents(): EventEmitter {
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
      { address: "10.0.0.50", family: "IPv4", port: 6454, size: 0 },
    );
    // Let the reply be sent after its random delay
    await jest.advanceTimersByTimeAsync(1000);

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
