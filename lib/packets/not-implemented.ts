/**
 * Thrown when a packet type is known but not supported by this library yet
 */
export class NotImplementedPacketError extends Error {
  constructor() {
    super("Function not implemented.");
    this.name = "NotImplementedPacketError";
  }
}

export function buildContent(data: unknown): number[] {
  throw new NotImplementedPacketError();
}

export function parseContent(packet: number[]): Record<string, unknown> {
  throw new NotImplementedPacketError();
}
