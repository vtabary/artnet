import { OP_CODES, type IArtNetMessage } from "./definitions.js";
import { DmxSender } from "./dmx-sender.js";

describe("DmxSender", () => {
  let send: jest.Mock<Promise<unknown>, [IArtNetMessage]>;
  let onError: jest.Mock;
  let sender: DmxSender;

  function create(options: { sendAll?: boolean } = {}): DmxSender {
    return new DmxSender({
      refresh: 4000,
      sendAll: options.sendAll ?? false,
      send,
      onError,
    });
  }

  /**
   * The data of the DMX messages sent
   */
  function sentData(): number[][] {
    return send.mock.calls.map(([message]) =>
      "data" in message ? [...(message.data as number[])] : [],
    );
  }

  beforeEach(() => {
    jest.useFakeTimers();
    send = jest.fn().mockResolvedValue(undefined);
    onError = jest.fn();
    sender = create();
  });

  afterEach(() => {
    sender.clear();
    jest.useRealTimers();
  });

  it("should send the channels up to the last changed one, with an even length", async () => {
    await sender.setValues(0, 2, [255]);

    expect(send).toHaveBeenCalledWith({
      type: OP_CODES.DMX,
      data: [0, 0, 255, 0],
      sequence: 1,
      physical: 0,
      subUni: 0,
      net: 0,
      universe: 0,
    });
  });

  it("should split the universe in Sub-Net/Universe and Net", async () => {
    await sender.setValues(0x123, 0, [1]);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ subUni: 0x23, net: 0x01, universe: 0x123 }),
    );
  });

  it("should send the full universe with sendAll", async () => {
    sender = create({ sendAll: true });
    await sender.setValues(0, 0, [1]);

    expect(sentData()[0]).toHaveLength(512);
  });

  it("should not send when nothing changed, nor for null values", async () => {
    await sender.setValues(0, 0, [0, null]);

    expect(send).not.toHaveBeenCalled();
  });

  it("should ignore the channels out of the universe", async () => {
    await sender.setValues(0, 511, [1, 2, 3]);

    expect(sentData()[0]).toHaveLength(512);
    expect(sentData()[0]![511]).toBe(1);
  });

  it("should throttle the sends of a universe and send the last values once", async () => {
    await sender.setValues(0, 0, [1]);
    await sender.setValues(0, 0, [2]);
    await sender.setValues(0, 0, [3]);
    expect(send).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(25);

    expect(send).toHaveBeenCalledTimes(2);
    expect(sentData()[1]![0]).toBe(3);
  });

  it("should refresh the full universe periodically", async () => {
    await sender.setValues(0, 0, [1]);
    await jest.advanceTimersByTimeAsync(4000);

    expect(send).toHaveBeenCalledTimes(2);
    expect(sentData()[1]).toHaveLength(512);
  });

  it("should give the errors of the background sends to onError", async () => {
    await sender.setValues(0, 0, [1]);
    const error = new Error("send failed");
    send.mockRejectedValue(error);
    await jest.advanceTimersByTimeAsync(4000);

    expect(onError).toHaveBeenCalledWith(error);
  });

  it("should list the universes which received values", async () => {
    await sender.setValues(2, 0, [1]);
    await sender.setValues(0, 0, [1]);

    expect(sender.universes).toEqual([2, 0]);
  });

  it("should stop the refresh and forget the values on clear", async () => {
    await sender.setValues(0, 0, [1]);
    sender.clear();
    await jest.advanceTimersByTimeAsync(10000);

    expect(send).toHaveBeenCalledTimes(1);
    expect(sender.universes).toEqual([]);
  });
});
