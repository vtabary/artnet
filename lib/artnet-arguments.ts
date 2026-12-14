/**
 * One value, or the values of consecutive channels. In an array, a `null` value keeps the matching channel unchanged.
 */
export type IDmxValues = number | (number | null)[];

export interface ISetOptions {
  /**
   * @default 0
   */
  universe?: number;
  /**
   * The first channel, from 0
   * @default 0
   */
  channel?: number;
  values: IDmxValues;
}

/**
 * The forms accepted by `ArtNet.set()`
 */
export type ISetArguments =
  | [options: ISetOptions]
  | [values: IDmxValues]
  | [channel: number, values: IDmxValues]
  | [universe: number, channel: number, values: IDmxValues];

export interface ITriggerOptions {
  /**
   * uint16, the OEM code of the devices which must respond
   * @default 0xffff, all the devices
   */
  oem?: number;
  /**
   * uint8
   * @default 0
   */
  subKey?: number;
  /**
   * uint8
   */
  key: number;
}

/**
 * The forms accepted by `ArtNet.trigger()`
 */
export type ITriggerArguments =
  | [options: ITriggerOptions]
  | [key: number]
  | [subKey: number, key: number]
  | [oem: number, subKey: number, key: number];

/**
 * Most devices respond to the OEM code 0xFFFF, which is considered a triggered broadcast
 */
const TRIGGER_ALL_OEM = 0xffff;

function isOptions<T extends object>(value: unknown): value is T {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads the arguments of `ArtNet.set()`
 * @returns undefined without arguments (only possible from JavaScript)
 */
export function parseSetArguments(
  args: ISetArguments | [],
):
  { universe: number; channel: number; values: (number | null)[] } | undefined {
  let options: ISetOptions;

  if (args.length === 0) return undefined;
  if (args.length === 3) {
    options = { universe: args[0], channel: args[1], values: args[2] };
  } else if (args.length === 2) {
    options = { channel: args[0], values: args[1] };
  } else if (isOptions<ISetOptions>(args[0])) {
    options = args[0];
  } else {
    options = { values: args[0] };
  }

  return {
    universe: options.universe ?? 0,
    channel: options.channel ?? 0,
    values: Array.isArray(options.values) ? options.values : [options.values],
  };
}

/**
 * Reads the arguments of `ArtNet.trigger()`
 * @returns undefined without arguments (only possible from JavaScript)
 */
export function parseTriggerArguments(
  args: ITriggerArguments | [],
): Required<ITriggerOptions> | undefined {
  let options: ITriggerOptions;

  if (args.length === 0) return undefined;
  if (args.length === 3) {
    options = { oem: args[0], subKey: args[1], key: args[2] };
  } else if (args.length === 2) {
    options = { subKey: args[0], key: args[1] };
  } else if (isOptions<ITriggerOptions>(args[0])) {
    options = args[0];
  } else {
    options = { key: args[0] };
  }

  return {
    oem: options.oem ?? TRIGGER_ALL_OEM,
    subKey: options.subKey ?? 0,
    key: options.key,
  };
}
