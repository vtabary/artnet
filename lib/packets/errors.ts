/**
 * Thrown when a packet type is known but not supported by this library yet
 */
export class NotImplementedPacketError extends Error {
  constructor() {
    super("Function not implemented.");
    this.name = "NotImplementedPacketError";
  }
}

/**
 * Thrown when the data is not an Art-Net packet (missing "Art-Net" header), e.g. another protocol on the same port
 */
export class NotArtNetPacketError extends Error {
  constructor() {
    super("Not an Art-Net packet");
    this.name = "NotArtNetPacketError";
  }
}

/**
 * Thrown when an Art-Net packet can't be read: too short for its type, or with a data length that does not match its content
 */
export class MalformedPacketError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedPacketError";
  }
}
