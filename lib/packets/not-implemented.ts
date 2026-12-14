import { NotImplementedPacketError } from "./errors.js";

export { NotImplementedPacketError };

export function buildContent(data: unknown): number[] {
  throw new NotImplementedPacketError();
}

export function parseContent(packet: number[]): Record<string, unknown> {
  throw new NotImplementedPacketError();
}
