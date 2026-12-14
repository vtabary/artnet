import dgram from "node:dgram";
import { ArtNet } from "./artnet.js";
import { useMockSocket, type IMockSocket } from "./test-utils/mock-socket.js";

jest.mock("node:dgram");

describe("ArtNet set()", () => {
  const getMockSocket = useMockSocket();
  let mockSocket: IMockSocket;
  beforeEach(() => {
    mockSocket = getMockSocket();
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
});
