import EventEmitter from "node:events";
import {
  parseSetArguments,
  parseTriggerArguments,
  type ISetArguments,
  type ITriggerArguments,
} from "./artnet-arguments.js";
import { ArtNetSocket } from "./artnet-socket.js";
import { DEVICE_STYLE, OP_CODES, type IArtNetMessage } from "./definitions.js";
import { DmxSender } from "./dmx-sender.js";
import type { IDmx } from "./packets/dmx.js";
import type { IPoll } from "./packets/poll.js";
import {
  buildPollRepliesFor,
  formatNodeReport,
  isPollTarget,
} from "./poll-replies.js";

export interface IArtNetOptions {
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
   * @default "Art Net device"
   */
  nodeName?: string;
  /**
   * The short name for the current node to reply to the poll message
   * 17 ASCII characters maximum
   * @default "ArtNet device"
   */
  shortNodeName?: string;
  /**
   * @deprecated use the deviceStyle option instead.
   * The style of the device defined in https://art-net.org.uk/downloads/art-net.pdf page 24
   */
  DEVICE_STYLE?: DEVICE_STYLE;
  /**
   * The style of the device defined in https://art-net.org.uk/downloads/art-net.pdf page 24
   * @default DEVICE_STYLE.NODE
   */
  deviceStyle?: DEVICE_STYLE;
  /**
   * The maximum delay before replying to a poll, in milliseconds: the reply is sent after a random delay between 0 and this value,
   * as recommended by Art-Net so that the replies of a large network are not bunched. 0 replies immediately.
   * @default 1000
   */
  pollReplyDelay?: number;
}

export type IArtNetEvents = {
  /**
   * Every DMX message received
   */
  dmx: [message: IDmx & { type: OP_CODES.DMX }];
  /**
   * Every message received, parsed, with the raw packet
   */
  message: [message: IArtNetMessage, packet: number[]];
  /**
   * The errors which can't be returned to the caller: socket errors, unreadable packets,
   * failing poll replies and failing background sends (refresh, throttling).
   * Only emitted when a listener is registered, so that an unhandled "error" event does not crash the process.
   */
  error: [error: Error];
};

export class ArtNet {
  private readonly socket: ArtNetSocket;
  private readonly dmx: DmxSender;
  private readonly eventEmitter = new EventEmitter<IArtNetEvents>();
  /**
   * The network interface to use, all the interfaces when empty
   */
  private readonly iface: string;
  private readonly nodeName: string;
  private readonly shortNodeName: string;
  private readonly deviceStyle: DEVICE_STYLE;
  /**
   * The number of poll replies sent, reported in their NodeReport
   */
  private pollReplyCounter = 0;
  private readonly pollReplyDelay: number;
  /**
   * The poll replies waiting for their random delay, cancelled by clear()
   */
  private readonly pendingPollReplies = new Set<NodeJS.Timeout>();

  constructor(options: IArtNetOptions) {
    this.iface = options.iface ?? "";
    this.socket = new ArtNetSocket({
      host: options.host ?? "255.255.255.255",
      port: options.port ?? 6454,
      iface: this.iface,
    });
    this.dmx = new DmxSender({
      refresh: options.refresh ?? 4000,
      sendAll: options.sendAll ?? false,
      send: (message) => this.socket.send(message),
      onError: (e) => this.emitError(e),
    });
    this.nodeName = options.nodeName ?? "Art Net device";
    this.shortNodeName = options.shortNodeName ?? "ArtNet device";
    this.deviceStyle =
      options.deviceStyle ?? options.DEVICE_STYLE ?? DEVICE_STYLE.NODE;
    this.pollReplyDelay = options.pollReplyDelay ?? 1000;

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

  public get events(): EventEmitter<IArtNetEvents> {
    return this.eventEmitter;
  }

  private emitError(error: unknown): void {
    if (this.eventEmitter.listenerCount("error") === 0) return;
    this.eventEmitter.emit(
      "error",
      error instanceof Error ? error : new Error(String(error)),
    );
  }

  /**
   * Listens to the Art-Net messages and replies to the polls
   */
  public async open(): Promise<void> {
    await this.socket.listen();
  }

  private async onMessage(
    message: IArtNetMessage,
    packet: number[],
    sender?: string,
  ): Promise<void> {
    switch (message.type) {
      case OP_CODES.POLL:
        await this.onPoll(message, sender);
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
  private async onPoll(poll: IPoll, sender?: string): Promise<void> {
    if (!sender || !isPollTarget(poll, this.dmx.universes)) return;

    // Art-Net recommends a random delay of up to 1s, so that the replies of a large network are not bunched.
    // The reply is not awaited, so that the "message" event of the poll is not delayed.
    const delay = Math.random() * this.pollReplyDelay;
    if (delay === 0) {
      await this.sendPollReplies(sender);
      return;
    }

    const timer = setTimeout(() => {
      this.pendingPollReplies.delete(timer);
      this.sendPollReplies(sender).catch((e) => this.emitError(e));
    }, delay);
    this.pendingPollReplies.add(timer);
  }

  private async sendPollReplies(sender: string): Promise<void> {
    const replies = buildPollRepliesFor(
      {
        shortNodeName: this.shortNodeName,
        nodeName: this.nodeName,
        deviceStyle: this.deviceStyle,
        universes: this.dmx.universes,
      },
      sender,
      this.iface,
    );

    await Promise.all(
      replies.map((reply) =>
        this.socket.send(
          { ...reply, nodeReport: formatNodeReport(++this.pollReplyCounter) },
          { address: sender },
        ),
      ),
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
   * Sets one or several channel values, and sends a packet to the network when something changed.
   * Accepts `set({ universe, channel, values })`, or the positional forms `set(values)`, `set(channel, values)`
   * and `set(universe, channel, values)`. Defaults: universe = 0, channel = 0.
   * In an array, a `null` value keeps the matching channel unchanged.
   * Resolves to `false` when called without any argument, `true` otherwise.
   */
  public async set(...args: ISetArguments): Promise<boolean> {
    const parsed = parseSetArguments(args);
    if (!parsed) return false;

    await this.dmx.setValues(parsed.universe, parsed.channel, parsed.values);
    return true;
  }

  /**
   * Override all the channel values for a universe and send a packet to the network with the new values
   */
  public async setFullUniverse(
    universe: number,
    values: (number | null)[],
  ): Promise<void> {
    await this.dmx.setValues(universe, 0, values);
  }

  /**
   * Sends an ArtTrigger packet. ArtTriggers are typically device specific and perform functions like starting and stopping shows.
   * Accepts `trigger({ oem, subKey, key })`, or the positional forms `trigger(key)`, `trigger(subKey, key)`
   * and `trigger(oem, subKey, key)`. Defaults: oem = 0xFFFF (all the devices), subKey = 0.
   * Triggers are NEVER throttled, as they are time sensitive. They are always sent immediately upon processing.
   * Resolves to `false` when called without any argument, `true` otherwise.
   */
  public async trigger(...args: ITriggerArguments): Promise<boolean> {
    const parsed = parseTriggerArguments(args);
    if (!parsed) return false;

    await this.socket.send({
      type: OP_CODES.TRIGGER,
      ...parsed,
      data: Buffer.alloc(512),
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

  /**
   * Stops the refresh, cancels the pending poll replies and forgets all the values
   */
  public clear(): void {
    this.dmx.clear();

    this.pendingPollReplies.forEach((timer) => clearTimeout(timer));
    this.pendingPollReplies.clear();
  }
}
