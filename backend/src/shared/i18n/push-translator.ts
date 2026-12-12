import i18next from 'i18next';
import type { i18n } from 'i18next';

import type { DeviceLocaleValue } from '@domain/auth';
import { DEVICE_LOCALES, FALLBACK_DEVICE_LOCALE } from '@domain/auth';
import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

/**
 * The backend's catalogue, which exists for **one** thing.
 *
 * The rule of this product is that the backend never sends prose: it sends a `code`, a
 * `messageKey` and `params`, and whoever has a screen translates. A push is the single exception,
 * and it is an exception of fact rather than of taste — the payload is rendered by the operating
 * system of the phone, which has no catalogue of ours and no way to be given one
 * (docs/architecture/shared/02-i18n.md#a-única-exceção).
 *
 * The language is the **device's**, recorded when it registered, not the connection's: there is no
 * connection when this is sent. That is the whole point.
 */
export interface PushText {
  readonly title: string;
  readonly body: string;
}

/** Interpolation values. Never a path, never an output — see `PushMessage`. */
export type PushTextParams = Readonly<Record<string, string>>;

/**
 * Renders the two sentences of a push.
 *
 * Built once and reused: `i18next` compiles its interpolation, and a fresh instance per
 * notification would do that work again for every device of every request.
 */
/** The sentence of each notice of a run (plan 32, B-24) — written out, as every key of push. */
const WORKFLOW_BODIES: Readonly<Record<string, string>> = {
  runStarted: 'push.workflow.runStarted',
  runPaused: 'push.workflow.runPaused',
  runStopped: 'push.workflow.runStopped',
  runFinished: 'push.workflow.runFinished',
  runFailed: 'push.workflow.runFailed',
  budget80: 'push.workflow.budget80',
};

/** The words of a notice of a batch (plan 34, B-09): by its label, by its number, or folded (S-40). */
const ITEM_BODIES: Readonly<Record<string, { label: string; number: string; many: string }>> = {
  itemDone: {
    label: 'push.workflow.itemDone',
    number: 'push.workflow.itemDoneNumber',
    many: 'push.workflow.itemDoneMany',
  },
  itemFailed: {
    label: 'push.workflow.itemFailed',
    number: 'push.workflow.itemFailedNumber',
    many: 'push.workflow.itemFailedMany',
  },
};

/** One batch, by its label or its number, or the several the push folds. */
function itemBody(notice: string, item: string, count: number): { key: string; values: object } {
  // Only these two notices carry a batch.
  const bodies = (ITEM_BODIES[notice] ?? ITEM_BODIES['itemDone']) as {
    label: string;
    number: string;
    many: string;
  };
  if (count > 1) {
    return { key: bodies.many, values: { count } };
  }
  return item.startsWith('#')
    ? { key: bodies.number, values: { number: item.slice(1) } }
    : { key: bodies.label, values: { label: item } };
}

export class PushTranslator {
  private readonly instance: i18n;

  constructor(instance: i18n = createPushI18n()) {
    this.instance = instance;
  }

  /**
   * The title and the body, in `locale`.
   *
   * A language this build does not speak falls back to `en` rather than to the key or to an empty
   * string: a notification with no words is worse than one in the wrong language, and it is what
   * the person actually receives (S-18).
   */
  permission(locale: string, params: PushTextParams): PushText {
    return this.words(locale, params, 'push.permission.title', 'push.permission.body');
  }

  /** The agent asked something (plan 24, D-22) — words of ours, never the question's. */
  question(locale: string, params: PushTextParams): PushText {
    return this.words(locale, params, 'push.question.title', 'push.question.body');
  }

  /**
   * A question a workflow was answering comes back to the person (plan 35, B-07) — words of ours,
   * never the question's nor the workflow's.
   */
  handedOver(locale: string, params: PushTextParams): PushText {
    return this.words(locale, params, 'push.question.title', 'push.question.handedOver');
  }

  /** A title and a body by their keys, in the language of [locale] — `en` when it is not spoken. */
  private words(locale: string, params: PushTextParams, title: string, body: string): PushText {
    const language = languageOf(locale);

    return {
      title: this.instance.t(title, { lng: language, ...params }),
      body: this.instance.t(body, { lng: language, ...params }),
    };
  }

  /**
   * Does a notification reach this phone? (plan 17, D-06) — words of ours, in its language, with the
   * same fallback; nothing about any session, request or command.
   */
  test(locale: string): PushText {
    const language = languageOf(locale);

    return {
      title: this.instance.t('push.test.title', { lng: language }),
      body: this.instance.t('push.test.body', { lng: language }),
    };
  }

  /** A threshold of a usage budget crossed (plan 16, B-25): the threshold, by period. */
  budgetAlert(locale: string, params: Readonly<Record<string, string>>): PushText {
    const language = languageOf(locale);
    const values = { lng: language, threshold: params['threshold'] ?? '' };
    return params['period'] === 'month'
      ? {
          title: this.instance.t('push.budget.title', values),
          body: this.instance.t('push.budget.month', values),
        }
      : {
          title: this.instance.t('push.budget.title', values),
          body: this.instance.t('push.budget.day', values),
        };
  }

  /**
   * A run of a workflow reached what its `notifyOn` asked for (plan 32, B-24): the workflow's name
   * and the count of steps, in words of ours.
   */
  workflowRun(locale: string, params: Readonly<Record<string, string>>): PushText {
    const values = {
      lng: languageOf(locale),
      workflow: params['workflow'] ?? '',
      steps: params['steps'] ?? '0',
    };
    const title = this.instance.t('push.workflow.title', values);
    const message = params['message'];
    if (message !== undefined) {
      // A `notify` step: the owner's own words, which they chose to send to the phone (B-28).
      return { title, body: this.instance.t('push.workflow.notify', { ...values, message }) };
    }
    const item = params['item'];
    if (item !== undefined) {
      const body = itemBody(params['notice'] ?? 'itemDone', item, Number(params['count'] ?? '1'));
      return { title, body: this.instance.t(body.key, { ...values, ...body.values }) };
    }
    const body = WORKFLOW_BODIES[params['notice'] ?? ''] ?? 'push.workflow.runFinished';
    return { title, body: this.instance.t(body, values) };
  }

  /**
   * A decision of the box waits (plan 31, D-05) — words of ours, never the decision's; a reminder
   * says it is still waiting (D-10).
   */
  decision(locale: string, reminder: boolean): PushText {
    const language = languageOf(locale);

    return {
      title: this.instance.t('push.decision.title', { lng: language }),
      body: reminder
        ? this.instance.t('push.decision.reminder', { lng: language })
        : this.instance.t('push.decision.body', { lng: language }),
    };
  }

  /** The phone may decide now (plan 17, F3) — in its language, with the same fallback. */
  deviceApproved(locale: string): PushText {
    const language = languageOf(locale);

    return {
      title: this.instance.t('push.device.approved.title', { lng: language }),
      body: this.instance.t('push.device.approved.body', { lng: language }),
    };
  }
}

/** A language this build speaks, or the fallback. */
function languageOf(locale: string): DeviceLocaleValue {
  return (DEVICE_LOCALES as readonly string[]).includes(locale)
    ? (locale as DeviceLocaleValue)
    : FALLBACK_DEVICE_LOCALE;
}

/**
 * The instance, with the two catalogues.
 *
 * Interpolation is **named** (`{{param}}`), never positional: word order changes between
 * languages, and a positional placeholder cannot survive that.
 */
export function createPushI18n(): i18n {
  const instance = i18next.createInstance();

  void instance.init({
    resources: { en: { translation: en }, 'pt-BR': { translation: ptBR } },
    lng: FALLBACK_DEVICE_LOCALE,
    fallbackLng: FALLBACK_DEVICE_LOCALE,
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  return instance;
}
