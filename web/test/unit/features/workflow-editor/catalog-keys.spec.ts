import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';

import format from '@remote-claude/contracts/formats/workflow.schema.json';
import en from '@/shared/i18n/locales/en.json';
import ptBR from '@/shared/i18n/locales/pt-BR.json';
import { catalogText } from '@/features/workflow-editor/lib/catalog-text';
import { translator } from '../../../support/render';

type Node = Record<string, unknown>;

const defs = (format as unknown as { $defs: Record<string, Node> }).$defs;
const deref = (ref: unknown) => defs[String(ref).replace('#/$defs/', '')] as Node;

/** Every action of the format, and every field an action or every step takes. */
function namesOfTheFormat(): { actions: string[]; fields: string[] } {
  const actions: string[] = [];
  const fields = new Set(Object.keys((defs['stepCommon'] as { properties: Node }).properties));
  for (const branch of (defs['step'] as { oneOf: Node[] }).oneOf) {
    const properties = (deref(branch['$ref']) as { properties: Record<string, Node> }).properties;
    actions.push(String(properties['action']?.['const']));
    for (const name of Object.keys(properties).filter((each) => each !== 'action')) {
      fields.add(name);
    }
  }
  return { actions, fields: [...fields] };
}

const segment = (action: string) =>
  action.replace(/\.([a-z])/g, (_, letter: string) => letter.toUpperCase());

describe('the words of the catalogue of actions — plan 36, S-29', () => {
  it('has the label and the help of every action and every field, in en and pt-BR', () => {
    const { actions, fields } = namesOfTheFormat();
    const catalogues = [en, ptBR] as unknown as {
      workflowAction: Record<string, { label?: string; help?: string }>;
      workflowField: Record<string, { label?: string; help?: string }>;
    }[];

    for (const catalogue of catalogues) {
      for (const action of actions) {
        expect(catalogue.workflowAction[segment(action)], action).toEqual({
          label: expect.any(String),
          help: expect.any(String),
        });
      }
      for (const field of fields) {
        expect(catalogue.workflowField[field], field).toEqual({
          label: expect.any(String),
          help: expect.any(String),
        });
      }
    }
  });

  it('translates a key of an action and of a field the backend names', () => {
    const t = translator('pt-BR') as unknown as TFunction;
    expect(catalogText(t, 'workflowAction.sessionStart.label')).toBe('Abrir sessão');
    expect(catalogText(t, 'workflowField.prompt.label')).toBe('Prompt');
  });
});
