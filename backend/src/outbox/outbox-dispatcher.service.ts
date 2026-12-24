import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface ClaimedOutboxEvent {
  id: string;
  eventType: string;
  organizationId: string | null;
  aggregateType: string;
  aggregateId: string;
  dedupeKey: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
}

export interface RescheduleOutboxEventInput {
  dead: boolean;
  delayMs: number;
  error: string;
}

/** Work this process already has in flight, which a new claim must leave alone. */
export interface OutboxClaimSkip {
  eventIds: string[];
  eventTypes: string[];
}

export abstract class OutboxRepositoryPort {
  abstract claimBatch(
    workerId: string,
    limit: number,
    skip?: OutboxClaimSkip,
  ): Promise<ClaimedOutboxEvent[]>;
  abstract renewLease(eventId: string, workerId: string): Promise<boolean>;
  abstract markCompleted(eventId: string, workerId: string): Promise<void>;
  abstract reschedule(
    eventId: string,
    workerId: string,
    input: RescheduleOutboxEventInput,
  ): Promise<void>;
}

const DEFAULT_BATCH_SIZE = 50;
/**
 * An event type with this many events in flight is not claimed again until some finish, so a
 * stalled listener only holds up its own type. Keeps each type below this plus one batch.
 */
const BUSY_EVENT_TYPE_THRESHOLD = 25;
const DEFAULT_POLL_INTERVAL_MS = 1_000;
const BASE_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 15 * 60 * 1_000;
const MAX_ERROR_LENGTH = 4_000;
/** Also how long an event waits for a retry when the backend is killed while delivering it. */
export const OUTBOX_LEASE_MS = 60 * 1_000;
export const OUTBOX_LEASE_HEARTBEAT_INTERVAL_MS = 15 * 1_000;
export const OUTBOX_DISPATCHER_SCHEDULER = Symbol('OUTBOX_DISPATCHER_SCHEDULER');

export interface OutboxIntervalHandle {
  unref?(): void;
}

export interface OutboxDispatcherScheduler {
  setInterval(callback: () => void, intervalMs: number): OutboxIntervalHandle;
  clearInterval(handle: OutboxIntervalHandle): void;
}

interface ActiveLeaseHeartbeat {
  stop(): Promise<Error | undefined>;
}

interface InFlightEvent {
  eventType: string;
  delivery: Promise<void>;
}

const SYSTEM_SCHEDULER: OutboxDispatcherScheduler = {
  setInterval: (callback, intervalMs) => setInterval(callback, intervalMs),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

@Injectable()
export class OutboxDispatcherService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OutboxDispatcherService.name);
  private readonly workerId = randomUUID();
  private readonly scheduler: OutboxDispatcherScheduler;
  private readonly inFlight = new Map<string, InFlightEvent>();
  private activeClaim: Promise<Promise<void>[]> | undefined;
  private timer: OutboxIntervalHandle | undefined;

  constructor(
    private readonly repository: OutboxRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
    @Optional()
    @Inject(OUTBOX_DISPATCHER_SCHEDULER)
    scheduler?: OutboxDispatcherScheduler,
  ) {
    this.scheduler = scheduler ?? SYSTEM_SCHEDULER;
  }

  onApplicationBootstrap(): void {
    this.runScheduledDrain();
    this.timer = this.scheduler.setInterval(
      () => this.runScheduledDrain(),
      DEFAULT_POLL_INTERVAL_MS,
    );
    this.timer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) {
      this.scheduler.clearInterval(this.timer);
      this.timer = undefined;
    }
    // Let listeners finish instead of cutting off work such as a notification mid-send.
    await this.activeClaim?.catch(() => undefined);
    await Promise.allSettled([...this.inFlight.values()].map(({ delivery }) => delivery));
  }

  /** Delivers one batch. Only claims are exclusive, so a slow batch does not delay the next. */
  async drainOnce(batchSize = DEFAULT_BATCH_SIZE): Promise<void> {
    if (this.activeClaim) return;
    this.activeClaim = this.claimAndDeliver(batchSize);

    let deliveries: Promise<void>[];
    try {
      deliveries = await this.activeClaim;
    } finally {
      this.activeClaim = undefined;
    }
    await Promise.all(deliveries);
  }

  private async claimAndDeliver(batchSize: number): Promise<Promise<void>[]> {
    const events = await this.repository.claimBatch(this.workerId, batchSize, this.claimSkip());
    return events.map((event) => {
      const delivery = this.dispatch(event).finally(() => this.inFlight.delete(event.id));
      this.inFlight.set(event.id, { eventType: event.eventType, delivery });
      return delivery;
    });
  }

  private claimSkip(): OutboxClaimSkip {
    const countByType = new Map<string, number>();
    for (const { eventType } of this.inFlight.values()) {
      countByType.set(eventType, (countByType.get(eventType) ?? 0) + 1);
    }
    return {
      // An expired lease does not mean the listener has stopped, so never reclaim a running event.
      eventIds: [...this.inFlight.keys()],
      eventTypes: [...countByType]
        .filter(([, count]) => count >= BUSY_EVENT_TYPE_THRESHOLD)
        .map(([eventType]) => eventType),
    };
  }

  private async dispatch(event: ClaimedOutboxEvent): Promise<void> {
    const heartbeat = this.startLeaseHeartbeat(event.id);
    try {
      await this.notifyListeners(event);
      const heartbeatError = await heartbeat.stop();
      if (heartbeatError) {
        throw heartbeatError;
      }
      await this.repository.markCompleted(event.id, this.workerId);
    } catch (error: unknown) {
      const heartbeatError = await heartbeat.stop();
      const dead = event.attempts >= event.maxAttempts;
      const message = this.errorMessage(heartbeatError ?? error);
      await this.repository.reschedule(event.id, this.workerId, {
        dead,
        delayMs: dead ? 0 : this.retryDelayMs(event.attempts),
        error: message,
      });

      const detail = `event=${event.id} type=${event.eventType} attempt=${event.attempts}/${event.maxAttempts}`;
      if (dead) {
        this.logger.error(`Outbox event dead-lettered ${detail}: ${message}`);
      } else {
        this.logger.warn(`Outbox event rescheduled ${detail}: ${message}`);
      }
    }
  }

  /** Waits for every listener, so a retry never overlaps one that is still running. */
  private async notifyListeners(event: ClaimedOutboxEvent): Promise<void> {
    const listeners = this.eventEmitter.listeners(event.eventType);
    if (listeners.length === 0) {
      throw new Error(`No listener registered for outbox event type ${event.eventType}`);
    }

    const results = await Promise.allSettled(
      listeners.map(async (listener) =>
        listener({
          ...event.payload,
          outbox: {
            eventId: event.id,
            dedupeKey: event.dedupeKey,
            attempt: event.attempts,
          },
        }),
      ),
    );
    const failures = results.filter((result) => result.status === 'rejected');
    if (failures.length > 0) {
      throw new Error(failures.map((failure) => this.errorMessage(failure.reason)).join('; '));
    }
  }

  private startLeaseHeartbeat(eventId: string): ActiveLeaseHeartbeat {
    let stopped = false;
    let failure: Error | undefined;
    let renewal = Promise.resolve();

    const renew = () => {
      if (stopped || failure) return;
      renewal = renewal.then(async () => {
        if (failure) return;
        try {
          const renewed = await this.repository.renewLease(eventId, this.workerId);
          if (!renewed) {
            failure = new Error(`Outbox lease ownership lost for event ${eventId}`);
          }
        } catch (error: unknown) {
          failure = new Error(
            `Outbox lease renewal failed for event ${eventId}: ${this.errorMessage(error)}`,
          );
        }
      });
    };

    const timer = this.scheduler.setInterval(renew, OUTBOX_LEASE_HEARTBEAT_INTERVAL_MS);
    timer.unref?.();

    return {
      stop: async () => {
        if (!stopped) {
          stopped = true;
          this.scheduler.clearInterval(timer);
        }
        await renewal;
        return failure;
      },
    };
  }

  private runScheduledDrain(): void {
    void this.drainOnce().catch((error: unknown) => {
      this.logger.error(
        `Scheduled outbox drain failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  private retryDelayMs(attempt: number): number {
    const exponent = Math.max(0, attempt - 1);
    return Math.min(BASE_RETRY_DELAY_MS * 2 ** exponent, MAX_RETRY_DELAY_MS);
  }

  private errorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    return message.slice(0, MAX_ERROR_LENGTH);
  }
}
