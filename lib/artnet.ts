import EventEmitter from "node:events";
import { ArtNetSocket } from "./artnet-socket.js";
import { DEVICE_STYLE, OP_CODES, type IArtNetMessage } from "./definitions.js";
import type { CustomEvent } from "./event-handler.js";
import type { IDmx } from "./packets/dmx.js";
import { buildPollRepliesFor } from "./poll-replies.js";
import { splitInt16 } from "./utils/int16.js";
export class DMXEvent extends Event implements CustomEvent<"dmx"> {
  private readonly _values: number[];

  public readonly type = "dmx";

  constructor(values: number[]) {
    super("dmx");
    this._values = values;
  }

  public get values(): number[] {
    return this._values;
  }
}

export class ArtNet {
  /**
   * Index of the following arrays is the universe
   */
  private data: number[][] = []; // The 512 dmx channels
  /**
   * The intervals for the 4sec refresh
   */
  private interval: NodeJS.Timeout[] = [];
  /**
   * millisecond interval for sending unchanged data to the Art-Net node.
   * @default 4000
   */
  private readonly refresh: number;
  /**
   * The timeouts
   */
  private sendThrottle: (NodeJS.Timeout | null)[] = [];
  /**
   * The reference to the timeout of a poll reply
   */
  private pollReplyTimeout: NodeJS.Timeout | null = null;
  /**
   * The sequence number of the last DMX packet sent, for each universe: from 1 to 255
   */
  private sequence: number[] = [];
  /**
   * The network interface to use, all the interfaces when empty
   */
  private readonly iface: string;
  /**
   * Boolean flag indicating if data should be sent after sendThrottle timeout
   */
  private sendDelayed: boolean[] = [];
  /**
   * The highest channel number that had a change. mind that channel counting starts at 1!
   */
  private dataChanged: number[] = [];
  /**
   * sends always the full DMX universe instead of only changed values.
   * @default false
   */
  private readonly sendAll: boolean;
  /**
   * @default "Art Net device"
   */
  private readonly nodeName: string;
  /**
   * @default "ArtNet device"
   */
  private readonly shortNodeName: string;
  /**
   * @default DEVICE_STYLE.NODE
   */
  private readonly deviceStyle: DEVICE_STYLE;
  /**
   * Events managers
   */
  private readonly eventEmitter = new EventEmitter<{
    dmx: [message: IArtNetMessage];
    message: [message: IArtNetMessage, packet: number[]];
    error: [error: Error];
  }>();

  private readonly socket: ArtNetSocket;

  constructor(options: {
    /**
     * The destination of the sent messages. It does not filter the received messages.
     * @default "255.255.255.255"
     */
    host?: string;
    /**
     * @default 6454
     */
    port?: number;
    /**
     * millisecond interval for sending unchanged data to the Art-Net node.
     * @default 4000
     */
    refresh?: number;
    /**
     * optional string IP address
     * bind udp socket to specific network interface
     */
    iface?: string;
    /**
     * sends always the full DMX universe instead of only changed values.
     * @default false
     */
    sendAll?: boolean;
    /**
     * The long name for the current node to reply to the poll message
     * 63 ASCII characters maximum
     */
    nodeName?: string;
    /**
     * The short name for the current node to reply to the poll message
     * 17 ASCII characters maximum
     */
    shortNodeName?: string;
    /**
     * @deprecated use the deviceStyle option instead.
     * The style of the device defined in https://art-net.org.uk/downloads/art-net.pdf page 24
     */
    DEVICE_STYLE?: DEVICE_STYLE;
    /**
     * The style of the device defined in https://art-net.org.uk/downloads/art-net.pdf page 24
     */
    deviceStyle?: DEVICE_STYLE;
  }) {
    this.iface = options.iface ?? "";
    this.socket = new ArtNetSocket({
      host: options.host ?? "255.255.255.255",
      port: options.port ?? 6454,
      iface: this.iface,
    });

    this.refresh = options.refresh ?? 4000;
    this.sendAll = options.sendAll ?? false;
    this.nodeName = options.nodeName ?? "Art Net device";
    this.shortNodeName = options.shortNodeName ?? "ArtNet device";
    this.deviceStyle =
      options.deviceStyle ?? options.DEVICE_STYLE ?? DEVICE_STYLE.NODE;

    // Registered once, so that opening the connection again does not duplicate the events
    const socketEvents = this.socket.events;
    socketEvents.on("message", (message, packet, rinfo) => {
      // A failing poll reply must not end as an unhandled rejection
      this.onMessage(message, packet, rinfo?.address).catch((e) =>
        this.emitError(e),
      );
    });
    socketEvents.on("error", (e) => this.emitError(e));
  }

  /**
   * The "error" event receives the errors which can't be returned to the caller:
   * socket errors, unreadable packets, failing poll replies and failing background sends (refresh, throttling).
   * It is only emitted when a listener is registered, so that an unhandled "error" event does not crash the process.
   */
  public get events(): EventEmitter<{
    dmx: [message: IDmx];
    message: [message: IArtNetMessage, packet: number[]];
    error: [error: Error];
  }> {
    return this.eventEmitter;
  }

  private emitError(error: unknown): void {
    if (this.eventEmitter.listenerCount("error") === 0) return;
    this.eventEmitter.emit(
      "error",
      error instanceof Error ? error : new Error(String(error)),
    );
  }

  public async open(): Promise<void> {
    await this.socket.listen();
  }

  private async onMessage(
    message: IArtNetMessage,
    packet: number[],
    sender?: string,
  ) {
    switch (message.type) {
      case OP_CODES.POLL:
        await this.onPoll(sender);
        break;
      case OP_CODES.DMX:
        this.eventEmitter.emit("dmx", message);
        break;
    }

    this.eventEmitter.emit("message", message, packet);
  }

  /**
   * Replies to a poll, from the interface which received it (or the iface option), with poll replies
   * describing the universes sent as input ports.
   * The replies are sent to the sender of the poll only: ArtPollReply must not be broadcast (Art-Net 4).
   * See https://art-net.org.uk/downloads/art-net.pdf, ArtPoll and ArtPollReply
   */
  private async onPoll(sender?: string): Promise<void> {
    if (!sender) return;

    const universes: number[] = [];
    this.data.forEach((_, universe) => universes.push(universe));

    const replies = buildPollRepliesFor(
      {
        shortNodeName: this.shortNodeName,
        nodeName: this.nodeName,
        deviceStyle: this.deviceStyle,
        universes,
      },
      sender,
      this.iface,
    );

    await Promise.all(
      replies.map((reply) => this.socket.send(reply, { host: sender })),
    );
  }

  /**
   * Sends an ArtSync packet, so that the nodes in synchronous mode output the DMX data received since the previous ArtSync at the same time.
   * Call it once the `set()` promises of all the universes have resolved.
   * See https://art-net.org.uk/downloads/art-net.pdf, ArtSync
   */
  public async sync(): Promise<void> {
    await this.socket.send({ type: OP_CODES.SYNC });
  }

  /**
   * Every parameter except the value(s) is optional. If you supply a universe you need to supply the channel also. Defaults: universe = 0, channel = 0
   * In an array, a `null` value keeps the matching channel unchanged.
   * Nothing is sent when no value changed.
   * Resolves to `false` when called without any argument, `true` otherwise.
   */
  public async set(values: number | (number | null)[]): Promise<boolean>;
  public async set(
    channel: number,
    values: number | (number | null)[],
  ): Promise<boolean>;
  public async set(
    universe: number,
    channel: number,
    values: number | (number | null)[],
  ): Promise<boolean>;
  public async set(
    arg1: number | (number | null)[],
    ...args: (number | (number | null)[])[]
  ): Promise<boolean> {
    let universe: number;
    let channel: number;
    let value: number | (number | null)[];

    if (arguments.length === 3) {
      universe = arguments[0];
      channel = arguments[1];
      value = arguments[2];
    } else if (arguments.length === 2) {
      channel = arguments[0];
      value = arguments[1];
    } else if (arguments.length === 1) {
      channel = 0;
      value = arguments[0];
    } else {
      return false;
    }

    universe ??= 0;

    await this.setValues(
      universe,
      channel,
      typeof value === "object" ? value : [value],
    );

    return true;
  }

  /**
   * Override all the channel values for a universe and send a packet to the network with the new values
   */
  public async setFullUniverse(
    universe: number,
    values: (number | null)[],
  ): Promise<void> {
    await this.setValues(universe, 0, values);
  }

  /**
   * Set the values starting from the given channel and send a packet to the network if something changed
   */
  private async setValues(
    universe: number,
    channel: number,
    values: (number | null)[],
  ): Promise<void> {
    const universeData = this.data[universe] ?? new Array(512).fill(0);
    this.data[universe] = universeData;

    this.dataChanged[universe] ??= 0;

    values.forEach((val, i) => {
      this.setDataChanged(universeData, universe, channel + i, val);
    });

    if (this.dataChanged[universe]) {
      await this.send(universe);
    }
  }

  private setDataChanged(
    universeData: (number | null)[],
    universe: number,
    channel: number,
    value: number | null,
  ): void {
    // A DMX universe only has 512 channels
    if (!Number.isInteger(channel) || channel < 0 || channel >= 512) {
      return;
    }

    if (typeof value === "number" && universeData[channel] !== value) {
      universeData[channel] = value ?? 0;
      // dataChanged stores the number of channels to send, i.e. the highest changed index + 1
      if (
        !this.dataChanged[universe] ||
        channel + 1 > this.dataChanged[universe]
      ) {
        this.dataChanged[universe] = channel + 1;
      }
    }
  }

  /**
   * Sends an ArtNet ArtTrigger packet. ArtTriggers are typically device specific and perform functions like starting and stopping shows.
   * Every parameter except the key is optional. If you supply an oem, you need to supply a subkey also.
   * Triggers are NEVER throttled, as they are time sensitive. They are always sent immediately upon processing.
   * @param oem uint15
   * @param subkey uint9
   * @param  key uint8
   */
  public async trigger(key: number): Promise<boolean>;
  public async trigger(subkey: number, key: number): Promise<boolean>;
  public async trigger(
    oem: number,
    subkey: number,
    key: number,
  ): Promise<boolean>;
  public async trigger(
    arg1: number,
    arg2?: number,
    arg3?: number,
  ): Promise<boolean> {
    let oem: number | undefined = undefined;
    let subKey: number;
    let key: number;

    switch (arguments.length) {
      case 3:
        oem = arguments[0];
        subKey = arguments[1];
        key = arguments[2];
        break;
      case 2:
        subKey = arguments[0];
        key = arguments[1];
        break;
      case 1:
        subKey = 0;
        key = arguments[0];
        break;
      default:
        return false;
    }

    oem = oem ?? 0xffff; // Most devices respond to "0xFFFF", which is considered a triggered broadcast.
    key = key ?? 0xff;

    await this.socket.send({
      type: OP_CODES.TRIGGER,
      oem,
      key,
      subKey,
      data: Buffer.from(new Array<number>(512).fill(0)),
    });

    return true;
  }

  /**
   * Closes the connection and stops the send interval.
   */
  public async close(): Promise<void> {
    this.clear();

    await this.socket.close();
  }

  /**
   * Change the default destination of the sent messages after initialization
   */
  public setHost(host: string): void {
    this.socket.setHost(host);
  }

  /**
   * Change the Art-Net port after initialization. Does not work when using the broadcast address 255.255.255.255.
   */
  public setPort(port: number): void {
    this.socket.setPort(port);
  }

  private startRefresh(universe: number): void {
    this.interval[universe] = setInterval(() => {
      this.send(universe, true).catch((e) => this.emitError(e));
    }, this.refresh);
  }

  /**
   * If refresh is set to true all 512 channels will be sent, otherwise from channel 1 to the last changed channel
   */
  private async send(universe: number, refresh = false): Promise<void> {
    if (this.sendAll) {
      refresh = true;
    }

    if (!this.interval[universe]) {
      this.startRefresh(universe);
    }

    if (this.sendThrottle[universe]) {
      this.sendDelayed[universe] = true;
      return;
    }

    this.throttleUniverse(universe);

    // When nothing changed (e.g. a delayed refresh), send the full universe instead of an empty packet
    let length = refresh ? 512 : this.dataChanged[universe] || 512;
    // The DMX data length must be even, between 2 and 512
    length = Math.min(512, length + (length % 2));
    const universeData = this.data[universe] ?? new Array(512).fill(0);

    const { low: subUni, high: net } = splitInt16(universe);
    // From 1 to 255, 0 means that the sequence is disabled
    const sequence = ((this.sequence[universe] ?? 0) % 255) + 1;
    this.sequence[universe] = sequence;
    const message: IDmx = {
      data: universeData.slice(0, length),
      sequence,
      physical: 0,
      subUni,
      net,
      universe,
    };
    // Reset before sending, so that changes made while sending are not lost
    this.dataChanged[universe] = 0;
    await this.socket.send({
      type: OP_CODES.DMX,
      ...message,
    });
  }

  private throttleUniverse(universe: number): void {
    if (this.sendThrottle[universe]) {
      clearTimeout(this.sendThrottle[universe]);
    }

    this.sendThrottle[universe] = setTimeout(() => {
      this.sendThrottle[universe] = null;
      if (this.sendDelayed[universe]) {
        this.sendDelayed[universe] = false;
        this.send(universe).catch((e) => this.emitError(e));
      }
    }, 25);
  }

  public clear(): void {
    this.interval.forEach((interval) => {
      clearInterval(interval);
    });
    this.interval = [];

    this.sendThrottle.forEach((interval) => {
      if (interval) clearTimeout(interval);
    });
    this.sendThrottle = [];

    if (this.pollReplyTimeout) {
      clearTimeout(this.pollReplyTimeout);
      this.pollReplyTimeout = null;
    }

    this.sendDelayed = [];
    this.sequence = [];
    this.dataChanged = [];
    this.data = [];
  }
}
