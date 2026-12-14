import dgram from "node:dgram";

export type IMockSocket = {
  bind: jest.Mock;
  setBroadcast: jest.Mock;
  on: jest.Mock;
  once: jest.Mock;
  off: jest.Mock;
  send: jest.Mock;
  close: jest.Mock;
  removeAllListeners: jest.Mock;
};

/**
 * Replaces the UDP sockets created by dgram with a mock, before each test, and enables the fake timers.
 * The test file must call `jest.mock("node:dgram")`.
 * @returns a getter on the mock of the current test
 */
export function useMockSocket(): () => IMockSocket {
  let mockSocket: IMockSocket;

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
    jest.restoreAllMocks();
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  return () => mockSocket;
}
