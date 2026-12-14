import dgram from "node:dgram";
import { EventEmitter } from "node:events";
import type { IArtNetMessage } from "./definitions.js";
import { buildPacket, parsePacket } from "./packet.js";
import {
  NotArtNetPacketError,
  NotImplementedPacketError,
} from "./packets/errors.js";

export type IArtNetSocketEvents = {
  message: [
    IArtNetMessage,
    number[],
    { address: string; family: string; port: number; size: number },
  ];
  /**
   * Emitted on a socket error after it was opened, or on a received packet which can't be read.
   * Only emitted when a listener is registered, so that an unhandled "error" event does not crash the process.
   */
  error: [Error];
};

export class ArtNetSocket {
  private socketListener: dgram.Socket | null = null;
  private socketSender: Promise<dgram.Socket> | null = null;
  private socketSenderReady: dgram.Socket | null = null;

  /**
   * @default "255.255.255.255"
   */
  private host = "255.255.255.255";
  /**
   * @default 6454
   */
  private port = 6454;
  private readonly iface: string | undefined;
  /**
   * Events managers
   */
  private readonly _events = new EventEmitter<IArtNetSocketEvents>();

  constructor(options: {
    /**
     * The default destination of the sent messages. It does not filter the received messages.
     * 255.255.255.255 means broadcasting on all interface
     * @default "127.0.0.1"
     */
    host?: string;
    /**
     * @default 6454
     */
    port?: number;
    /**
     * optional string IP address
     * bind udp socket to specific network interface for listening
     * when undefined, the socket will listen to all interface
     */
    iface?: string;
  }) {
    this.host = options.host ?? "127.0.0.1";
    this.iface = options.iface;
    this.port = options.port ?? 6454;
  }

  public get events(): EventEmitter<IArtNetSocketEvents> {
    return this._events;
  }

  private emitError(error: unknown): void {
    if (this._events.listenerCount("error") === 0) return;
    this._events.emit(
      "error",
      error instanceof Error ? error : new Error(String(error)),
    );
  }

  private async bind(port: number, address?: string): Promise<dgram.Socket> {
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });

    return new Promise((resolve, reject) => {
      const onBindError = (e: Error): void => {
        socket.close();
        reject(e);
      };
      socket.once("error", onBindError);

      // iface defined : bind on this IP ; otherwise all the interfaces
      const onListening = (): void => {
        // The errors happening after the binding are forwarded to the "error" event
        socket.off("error", onBindError);
        socket.on("error", (e) => this.emitError(e));
        socket.setBroadcast(true);
        resolve(socket);
      };
      if (address) socket.bind(port, address, onListening);
      else socket.bind(port, onListening);
    });
  }

  public async listen(): Promise<void> {
    if (this.socketListener) {
      throw new Error("Listener is already opened. Close it first");
    }

    const socket = await this.bind(this.port, this.iface);
    this.socketListener = socket;

    // All the Art-Net messages are received, whatever their source: the host is only the default destination of the sent messages.
    // E.g. a node driven in unicast must still receive the polls of the other controllers.
    // The source of a message is given by rinfo.address, to filter them if needed.
    socket.on("message", (message, rinfo) => {
      let parsed: IArtNetMessage;
      try {
        parsed = parsePacket(Array.from(message));
      } catch (e) {
        // Never throw in the socket handler, it would crash the process.
        // Other protocols and unsupported packets are expected on the network, only the malformed ones are reported.
        if (
          !(e instanceof NotImplementedPacketError) &&
          !(e instanceof NotArtNetPacketError)
        ) {
          this.emitError(e);
        }
        return;
      }

      this.events.emit("message", parsed, [...message], rinfo);
    });
  }

  /**
   * Closes the connection and stops the send interval.
   */
  public async close(): Promise<void> {
    await this.closeListener();
    await this.closeSender();
  }

  private async closeListener(): Promise<void> {
    if (!this.socketListener) {
      return;
    }
    const socket = this.socketListener;
    await new Promise((resolve) => socket.close(() => resolve(undefined)));
    this.socketListener = null;
  }

  private async closeSender(): Promise<void> {
    if (!this.socketSender) {
      return;
    }

    const pending = this.socketSender;
    this.socketSender = null;
    this.socketSenderReady = null;

    let socket: dgram.Socket;
    try {
      socket = await pending;
    } catch {
      // The socket was never opened
      return;
    }
    await new Promise((resolve) => socket.close(() => resolve(undefined)));
  }

  /**
   * Change the default destination of the sent messages after initialization
   */
  public setHost(host: string): void {
    this.host = host;
  }

  /**
   * Change the Art-Net port after initialization. Does not work when using the broadcast address 255.255.255.255.
   */
  public setPort(port: number): void {
    if (this.socketListener) {
      throw new Error(
        "Socket is already opened. Close the socket before changing the port",
      );
    }

    if (this.host === "255.255.255.255") {
      throw new Error(
        "Can't change port when using broadcast address 255.255.255.255",
      );
    }

    this.port = port;
  }

  /**
   * Sends a message to the host and port of the socket, or to the given destination (e.g. the sender of a received message)
   * @returns the number of bytes sent
   */
  public async send(
    message: IArtNetMessage,
    destination: { address?: string; port?: number } = {},
  ): Promise<number> {
    // Share the same pending promise between concurrent calls to create only one socket.
    // The socket is bound on the interface (if any), not on the destination host.
    if (!this.socketSender) {
      const pending = this.bind(0, this.iface);
      this.socketSender = pending;
      pending.then(
        (socket) => {
          if (this.socketSender === pending) this.socketSenderReady = socket;
        },
        () => {
          if (this.socketSender === pending) this.socketSender = null;
        },
      );
    }
    const socket = this.socketSenderReady ?? (await this.socketSender);
    const buf = Buffer.from(buildPacket(message));

    return new Promise((resolve, reject) =>
      socket.send(
        buf,
        0,
        buf.length,
        destination.port ?? this.port,
        destination.address ?? this.host,
        (err, bytes) => {
          if (err) {
            reject(err);
          } else {
            resolve(bytes);
          }
        },
      ),
    );
  }
}
