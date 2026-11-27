import type {
  PushAudience,
  PushDelivery,
  PushDeliveryOutcome,
  PushOutcome,
  PushOutcomes,
  PushSender,
  PushTokenRegistry,
  RefusedPushToken,
} from '@application/notification';
import type { PushMessage } from '@domain/notification';
import type { Device } from '@domain/auth';

/** The provider, answering what the test set and keeping every message it was handed. */
export class RecordingPushSender implements PushSender {
  readonly sent: PushMessage[] = [];

  /**
   * What `send` answers. A function so a test can answer differently per device, or per attempt —
   * a bare delivery, or an outcome carrying the provider's `Retry-After`.
   */
  answer: (message: PushMessage, attempt: number) => PushDelivery | PushOutcome = () => 'delivered';

  /** When set, `send` waits on it before answering — a request still on the wire. */
  held: Promise<void> | null = null;

  async send(message: PushMessage): Promise<PushOutcome> {
    this.sent.push(message);
    const attempt = this.sent.length;

    await this.held;

    const answer = this.answer(message, attempt);
    return typeof answer === 'string' ? { delivery: answer, retryAfterMs: null } : answer;
  }

  /** The devices that were reached, in order. The assertion most specs actually want. */
  get deviceIds(): string[] {
    return this.sent.map((message) => message.target.deviceId);
  }

  /** The kinds sent, in order — a question and its withdrawal are different facts. */
  get kinds(): string[] {
    return this.sent.map((message) => message.kind);
  }
}

/** Who can be reached, and whether anybody is looking, both fixed by the test. */
export class StubPushAudience implements PushAudience {
  constructor(
    private readonly devices: readonly Device[] = [],
    private readonly watching = false,
  ) {}

  /** How many times the devices were asked for, so a test can see a second lookup. */
  lookups = 0;

  // The parameters are left off rather than named and ignored: a stub that takes an argument it
  // does not read is a stub somebody reads as filtering by it.
  approvedDevices(): Promise<readonly Device[]> {
    this.lookups += 1;
    return Promise.resolve(this.devices);
  }

  isWatching(): boolean {
    return this.watching;
  }
}

/** What was forgotten — which device, and which token — so a test can say the refused one went. */
export class RecordingPushTokens implements PushTokenRegistry {
  readonly forgotten: RefusedPushToken[] = [];

  forget(refused: RefusedPushToken): Promise<void> {
    this.forgotten.push(refused);
    return Promise.resolve();
  }

  /** The devices whose token was forgotten, in order. */
  get deviceIds(): string[] {
    return this.forgotten.map((refused) => refused.deviceId);
  }
}

/** Every outcome handed back, in order — what the device's row would have been told. */
export class RecordingPushOutcomes implements PushOutcomes {
  readonly recorded: PushDeliveryOutcome[] = [];

  record(outcome: PushDeliveryOutcome): Promise<void> {
    this.recorded.push(outcome);
    return Promise.resolve();
  }
}
