import { OnEvent } from '@nestjs/event-emitter';

/**
 * Handles an outbox event. The dispatcher waits for the handler and retries the event
 * when it throws. Plain `@OnEvent` breaks both: it logs and swallows errors by default,
 * and `async: true` returns before the handler has run.
 */
export const OnOutboxEvent = (eventType: string): MethodDecorator =>
  OnEvent(eventType, { suppressErrors: false });
