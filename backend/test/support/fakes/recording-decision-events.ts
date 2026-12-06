import type { DecisionEvents, DecisionView } from '@application/decision';

/** One fact the box published, in order. */
export interface PublishedDecision {
  readonly event: 'opened' | 'answered' | 'superseded' | 'reminded';
  readonly decision: DecisionView;
  readonly step?: number;
}

/** The box's bus, recorded, so a test can say what was published and in which order. */
export class RecordingDecisionEvents implements DecisionEvents {
  readonly published: PublishedDecision[] = [];

  opened(decision: DecisionView): void {
    this.published.push({ event: 'opened', decision });
  }

  answered(decision: DecisionView): void {
    this.published.push({ event: 'answered', decision });
  }

  superseded(decision: DecisionView): void {
    this.published.push({ event: 'superseded', decision });
  }

  reminded(decision: DecisionView, step: number): void {
    this.published.push({ event: 'reminded', decision, step });
  }

  /** The events, in order. The assertion most specs want. */
  get events(): readonly string[] {
    return this.published.map((entry) => entry.event);
  }
}
