import { OP_CODES, type IArtNetMessage } from "./definitions.js";
import { splitInt16 } from "./utils/int16.js";

const CHANNELS = 512;
/**
 * Minimal delay between 2 packets of a same universe (~40Hz)
 */
const THROTTLE_DELAY = 25;

export interface IDmxSenderOptions {
  /**
   * Millisecond interval for sending unchanged data
   */
  refresh: number;
  /**
   * Always sends the full DMX universe instead of the channels up to the last changed one
   */
  sendAll: boolean;
  /**
   * Sends a message on the network
   */
  send: (message: IArtNetMessage) => Promise<unknown>;
  /**
   * Receives the errors of the sends in the background (refresh, throttling), which have no caller to reject
   */
  onError: (error: unknown) => void;
}

interface IUniverseState {
  /**
   * The 512 channel values
   */
  data: number[];
  /**
   * The number of channels to send, i.e. the highest changed index + 1. 0 when nothing changed.
   */
  changed: number;
  /**
   * The sequence number of the last packet sent: from 1 to 255
   */
  sequence: number;
  refreshTimer: NodeJS.Timeout | null;
  throttleTimer: NodeJS.Timeout | null;
  /**
   * Whether a packet must be sent at the end of the throttling
   */
  delayed: boolean;
}

/**
 * Keeps the DMX values of each universe and sends them: throttled to ~40Hz and refreshed periodically
 */
export class DmxSender {
  private readonly universeStates = new Map<number, IUniverseState>();

  constructor(private readonly options: IDmxSenderOptions) {}

  /**
   * The universes which received values
   */
  public get universes(): number[] {
    return [...this.universeStates.keys()];
  }

  /**
   * Sets the values starting from the given channel and sends a packet if something changed.
   * A `null` value keeps the matching channel unchanged, the channels out of the universe are ignored.
   */
  public async setValues(
    universe: number,
    channel: number,
    values: (number | null)[],
  ): Promise<void> {
    const state = this.getState(universe);

    values.forEach((value, i) => {
      const index = channel + i;
      // A DMX universe only has 512 channels
      if (!Number.isInteger(index) || index < 0 || index >= CHANNELS) return;
      if (value === null || state.data[index] === value) return;

      state.data[index] = value;
      state.changed = Math.max(state.changed, index + 1);
    });

    if (state.changed) {
      await this.send(universe, state);
    }
  }

  /**
   * Stops the timers and forgets all the values
   */
  public clear(): void {
    for (const state of this.universeStates.values()) {
      if (state.refreshTimer) clearInterval(state.refreshTimer);
      if (state.throttleTimer) clearTimeout(state.throttleTimer);
    }
    this.universeStates.clear();
  }

  private getState(universe: number): IUniverseState {
    let state = this.universeStates.get(universe);
    if (!state) {
      state = {
        data: new Array<number>(CHANNELS).fill(0),
        changed: 0,
        sequence: 0,
        refreshTimer: null,
        throttleTimer: null,
        delayed: false,
      };
      this.universeStates.set(universe, state);
    }
    return state;
  }

  /**
   * Sends the universe, or delays it until the end of the throttling.
   * With refresh, all the 512 channels are sent, otherwise the channels up to the last changed one.
   */
  private async send(
    universe: number,
    state: IUniverseState,
    refresh = false,
  ): Promise<void> {
    state.refreshTimer ??= setInterval(() => {
      this.send(universe, state, true).catch(this.options.onError);
    }, this.options.refresh);

    if (state.throttleTimer) {
      state.delayed = true;
      return;
    }
    this.throttle(universe, state);

    // When nothing changed (e.g. a delayed refresh), send the full universe instead of an empty packet
    let length =
      refresh || this.options.sendAll ? CHANNELS : state.changed || CHANNELS;
    // The DMX data length must be even, between 2 and 512
    length = Math.min(CHANNELS, length + (length % 2));

    // From 1 to 255, 0 means that the sequence is disabled
    state.sequence = (state.sequence % 255) + 1;
    // Reset before sending, so that changes made while sending are not lost
    state.changed = 0;

    const { low: subUni, high: net } = splitInt16(universe);
    await this.options.send({
      type: OP_CODES.DMX,
      data: state.data.slice(0, length),
      sequence: state.sequence,
      physical: 0,
      subUni,
      net,
      universe,
    });
  }

  private throttle(universe: number, state: IUniverseState): void {
    state.throttleTimer = setTimeout(() => {
      state.throttleTimer = null;
      if (state.delayed) {
        state.delayed = false;
        this.send(universe, state).catch(this.options.onError);
      }
    }, THROTTLE_DELAY);
  }
}
