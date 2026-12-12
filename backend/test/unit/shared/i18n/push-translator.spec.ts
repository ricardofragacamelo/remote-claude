import { describe, expect, it } from 'vitest';

import { PushTranslator } from '@shared/i18n/push-translator';

const translator = new PushTranslator();

describe('the push catalogue', () => {
  // S-17: the payload goes out already rendered, in the language the device registered.
  it('answers in the language the device registered — S-17', () => {
    const english = translator.permission('en', { agent: 'Claude', toolName: 'Bash' });
    const portuguese = translator.permission('pt-BR', { agent: 'Claude', toolName: 'Bash' });

    expect(english.title).not.toBe(portuguese.title);
    expect(english.body).toContain('Bash');
    expect(portuguese.body).toContain('Bash');
  });

  // S-18: a notification with no words is worse than one in the wrong language.
  it.each(['fr', 'pt', 'en-GB', ''])('falls back to en for %s, never to a key — S-18', (locale) => {
    const text = translator.permission(locale, { agent: 'Claude', toolName: 'Bash' });

    expect(text).toEqual(translator.permission('en', { agent: 'Claude', toolName: 'Bash' }));
    expect(text.title).not.toContain('push.');
    expect(text.title).not.toBe('');
    expect(text.body).not.toBe('');
  });

  it('interpolates by name, so word order can differ between languages', () => {
    expect(translator.permission('pt-BR', { agent: 'Claude', toolName: 'Write' }).body).toContain(
      'Write',
    );
  });

  // A hole where a value should have been is the nastiest failure this catalogue can have.
  it('leaves no placeholder unfilled when the value is given', () => {
    const text = translator.permission('en', { agent: 'Claude', toolName: 'Bash' });

    expect(text.body).not.toContain('{{');
    expect(text.title).not.toContain('{{');
  });

  it('names the agent the request is of, never a word of its own', () => {
    expect(translator.permission('en', { agent: 'Claude', toolName: 'Bash' }).title).toBe(
      'Claude is waiting for you',
    );
  });

  it('says the same thing twice — the instance is reused, not rebuilt', () => {
    expect(translator.permission('en', { agent: 'Claude', toolName: 'Bash' })).toEqual(
      translator.permission('en', { agent: 'Claude', toolName: 'Bash' }),
    );
  });
});

describe('a question of the agent — plan 24, D-22', () => {
  it('has words of its own, in the language of the device, and falls back to en — S-52', () => {
    const english = translator.question('en', { agent: 'Claude' });
    const portuguese = translator.question('pt-BR', { agent: 'Claude' });

    expect(english).toEqual({ title: 'Claude has a question for you', body: 'Open to answer.' });
    expect(portuguese).toEqual({
      title: 'Claude tem uma pergunta para você',
      body: 'Abra para responder.',
    });
    expect(translator.question('fr', { agent: 'Claude' })).toEqual(english);
  });
});

describe('a question a workflow handed back — plan 35, B-07', () => {
  it('says the workflow could not answer, in the language of the device', () => {
    const english = translator.handedOver('en', { agent: 'Claude' });

    expect(english).toEqual({
      title: 'Claude has a question for you',
      body: 'The workflow could not answer it. Open to answer.',
    });
    expect(translator.handedOver('pt-BR', { agent: 'Claude' }).body).toBe(
      'O workflow não soube responder. Abra para responder.',
    );
    expect(translator.handedOver('fr', { agent: 'Claude' })).toEqual(english);
  });
});

describe('the approval of a device — plan 17, F3', () => {
  // S-120 · in the device's language, with the same fallback as a question.
  it('answers in the language of the device, and falls back to en', () => {
    const english = translator.deviceApproved('en');
    const portuguese = translator.deviceApproved('pt-BR');

    expect(english.title).not.toBe(portuguese.title);
    expect(translator.deviceApproved('fr')).toEqual(english);
    for (const text of [english, portuguese]) {
      expect(text.title).not.toContain('push.');
      expect(text.body).not.toBe('');
    }
  });
});

// Plan 17, B-12 · S-48: the test notification, in the device's language.
describe('the test notification', () => {
  const translator = new PushTranslator();

  it('answers in the language of the device, falls back to en, and names no engine — S-48', () => {
    const english = translator.test('en');
    const portuguese = translator.test('pt-BR');

    expect(english).toEqual({
      title: 'Test notification',
      body: 'Notifications reach this phone.',
    });
    expect(portuguese.title).toBe('Notificação de teste');
    expect(translator.test('fr')).toEqual(english);
    for (const text of [english, portuguese]) {
      expect(`${text.title} ${text.body}`).not.toMatch(/claude/i);
    }
  });
});

// Plan 16, B-25 · S-108: the alert of a budget, in the device's language, with nothing but the
// threshold and the period.
describe('the alert of a budget', () => {
  it('says the threshold of a daily and of a monthly budget, in the language of the device — S-108', () => {
    expect(translator.budgetAlert('en', { threshold: '80', period: 'day' })).toEqual({
      title: 'Usage budget: 80 %',
      body: 'Your daily usage budget reached 80 % of its limit.',
    });
    expect(translator.budgetAlert('pt-BR', { threshold: '100', period: 'month' })).toEqual({
      title: 'Orçamento de uso: 100 %',
      body: 'Seu orçamento mensal de uso chegou a 100 % do limite.',
    });
  });

  it('falls back to en and to a daily budget, and leaves no placeholder unfilled', () => {
    const text = translator.budgetAlert('fr', {});

    expect(text).toEqual({
      title: 'Usage budget:  %',
      body: 'Your daily usage budget reached  % of its limit.',
    });
    expect(`${text.title} ${text.body}`).not.toContain('{{');
    expect(`${text.title} ${text.body}`).not.toMatch(/claude|\$/i);
  });
});

describe('the words of a notice of a run — plan 32, B-24', () => {
  const translator = new PushTranslator();

  it('says the workflow and the count, for every notice, in both languages — S-120', () => {
    expect(
      translator.workflowRun('en', { notice: 'runFailed', workflow: 'Revisar', steps: '2' }),
    ).toEqual({
      title: 'Workflow: Revisar',
      body: 'A run failed after 2 steps. Open it to choose what to do.',
    });
    for (const notice of [
      'runStarted',
      'runPaused',
      'runStopped',
      'runFinished',
      'runFailed',
      'budget80',
    ]) {
      for (const locale of ['en', 'pt-BR']) {
        const text = translator.workflowRun(locale, { notice, workflow: 'W', steps: '1' });
        expect(`${text.title} ${text.body}`).not.toContain('{{');
        expect(text.body).not.toBe(`push.workflow.${notice}`);
      }
    }
  });

  it('falls back to the end of a run, and to no name, without a placeholder left', () => {
    const text = translator.workflowRun('fr', {});
    expect(text).toEqual({ title: 'Workflow: ', body: 'A run finished: 0 steps.' });
  });

  it('says the owner’s own words of a notify step, as written — plan 32, B-28', () => {
    for (const locale of ['en', 'pt-BR']) {
      expect(
        translator.workflowRun(locale, {
          notice: 'notify-3',
          workflow: 'Revisar',
          steps: '0',
          message: 'pronto <b>agora</b> & já',
        }).body,
      ).toBe('pronto <b>agora</b> & já');
    }
  });
});

describe('the words of a batch — plan 34, B-09', () => {
  const words = (params: Record<string, string>, locale = 'pt-BR') =>
    translator.workflowRun(locale, { workflow: 'Spec', steps: '4', ...params }).body;

  it('names a batch by the label a person wrote, or by its number — S-38, S-39', () => {
    expect(words({ notice: 'itemDone', item: 'fase 1 e 2' })).toBe(
      'O lote “fase 1 e 2” foi concluído.',
    );
    expect(words({ notice: 'itemDone', item: '#3' })).toBe('O lote 3 foi concluído.');
    expect(words({ notice: 'itemFailed', item: '#2' }, 'en')).toBe('Batch 2 failed.');
    expect(words({ notice: 'itemFailed', item: 'x' }, 'en')).toBe('Batch “x” failed.');
  });

  it('says how many batches a folded push stands for — S-40', () => {
    expect(words({ notice: 'itemDone', item: 'c', count: '3' })).toBe('3 lotes foram concluídos.');
    expect(words({ notice: 'itemFailed', item: '#1', count: '2' }, 'en')).toBe('2 batches failed.');
    expect(words({ item: 'a' }, 'en')).toBe('Batch “a” is done.');
    expect(words({ notice: 'other', item: 'a' }, 'en')).toBe('Batch “a” is done.');
  });
});
