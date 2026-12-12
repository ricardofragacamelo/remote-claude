# F0 — Normas e contrato

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [plano 32](../32-workflow-engine/README.md) concluído (o módulo `workflow`, o formato
e os gatilhos existem), e das decisões da [F0](decisions.md#f0--normas-e-contrato): D-01, D-02 e
D-03 (todas ✅).
**Entrega:** a exceção "um workflow ativado responde pergunta e plano, nunca ferramenta" escrita
numa ADR e nas normas; o contrato com `handledBy`, `via: 'workflow'`, `answeredBy` e o evento
`permission.handedOver`, gerado em TypeScript e Dart; as chaves de texto desenhadas.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — A ADR e as normas ✅

- **ADR-030** (reservada em 2026-12-06 na reconciliação dos planos 31…37, pela ordem de execução: 32 → ADR-027, 33 → ADR-028, 36 → ADR-029, 35 → ADR-030, 37 → ADR-031) em [00-decisions](../../architecture/shared/00-decisions.md)
  ([D-03](decisions.md#f0--normas-e-contrato)): o que muda (uma `interaction` de `kind` `question`
  ou `plan` pode ser respondida por um workflow ativado), o que **não** muda (regra de `allow` e
  Permitir tudo continuam sem responder esses `kind`; permissão de ferramenta nunca é respondida
  por workflow; `deny` de regra continua valendo primeiro), e as consequências: a validação das
  respostas é a mesma do humano, o humano pode responder antes, e quem não sabe devolve.
- [05-websocket-protocol §O fluxo de permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão):
  a reivindicação, o `handledBy`, o prazo do respondedor e o prazo humano a partir da devolução
  ([D-04](decisions.md#f1--a-porta-de-resposta)), o silêncio do push enquanto o workflow responde
  ([D-05](decisions.md#f1--a-porta-de-resposta)), a resolução com `via: 'workflow'` e
  `answeredBy`, e o evento `permission.handedOver`.
- [backend/03-modules](../../architecture/backend/03-modules.md): a porta `QuestionResponder`
  declarada pelo `permission` e implementada pelo `workflow` num adapter, e a regra que evita o
  ciclo (`workflow` nunca chama `permission` de volta para responder: devolve pelo caso de uso
  próprio de resposta — ver B-06). A regra entra no `dependency-cruiser` na F1.
- [12-engines](../../architecture/shared/12-engines.md): as ações dependem das capacidades
  `questions`, `planApproval` e `structuredOutput` (esta do 32), e o núcleo fala de
  `interaction.kind`, nunca do nome da ferramenta do motor.
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): nenhum código HTTP novo —
  a resposta do workflow não passa pela API. Os motivos da devolução (`unsure`, `lowConfidence`,
  `invalidAnswer`, `invalidOutput`, `timeout`, `failed`, `conflict`) entram como vocabulário fechado
  do evento, ao lado dos `kind` de erro de workflow que o 32 cataloga.

### B-02 — O contrato ✅

Em `packages/contracts/schema/`:

- `events/permission-requested.schema.json` ganha `handledBy` opcional
  `{ workflowId, workflowName }` — ausente quando ninguém reivindicou;
- `events/permission-resolved.schema.json`: `via` ganha `workflow`, e `answeredBy` opcional
  `{ workflowId, workflowName, runId, step }` ([D-01](decisions.md#f0--normas-e-contrato));
- `events/permission-handed-over.schema.json`, novo ([D-02](decisions.md#f0--normas-e-contrato)):
  `requestId`, `reason` (enum fechado), `recommendation` opcional — para pergunta,
  `{ answers: QuestionAnswer[], why, confidence }`; para plano, `{ decision, reason, confidence }`.
  `why` e `reason` com `maxLength`.

`pnpm contracts:generate`, e o tipo novo de frame entra na lista de
`test/unit/contracts-guards.spec.mjs` (raiz) na mesma mudança. O replay do `session.attach` e o
`GET` de estado do pedido carregam os campos novos.

### B-03 — As chaves de texto ✅

Desenhadas aqui, **criadas com o código que as usa** (lição do plano 24 · D-33: chave sem uso é
órfã e o `i18n:check` recusa): o rótulo "sendo respondida pelo workflow {workflow}", "respondida
pelo workflow {workflow}", "recomendado pelo workflow", os sete motivos de devolução, a confiança,
o conflito de dois workflows, as chaves de push da devolução (backend, `push.*`) e os textos dos
passos `question.answer`/`plan.decide` no painel da execução. Nenhuma com nome de motor
(`{agent}`, ADR-025). Lista fechada nesta task; cada fase cria as suas.

A lista fechada (2026-12-12). Web com no máximo três segmentos por chave; o app usa os mesmos textos
pela ponte `i18n-shared.json` quando o web e o app mostram o mesmo:

| Chave | Ponta | Texto (`en`) | Fase |
|---|---|---|---|
| `permission.workflow.handling` | web, app | Being answered by the workflow {workflow} | F5 |
| `permission.workflow.answered` | web, app | Answered by the workflow {workflow} | F5 |
| `permission.workflow.recommended` | web, app | Recommended by the workflow | F5 |
| `permission.workflow.openRun` | web, app | Open the run | F5 |
| `permission.handedOver.{unsure,lowConfidence,invalidAnswer,invalidOutput,timeout,failed,conflict}` | web, app | o porquê de cada motivo, sem nome de motor | F5 |
| `permission.confidence.{low,medium,high}` | web, app | Low / Medium / High confidence | F5 |
| `push.question.handedOver` | backend | The workflow could not answer. Open to answer. | F1 |
| `workflow.answer.{fixed,responder,reviewer,humanFirst}` | web, app | quem respondeu o passo no painel da execução | F5 |
| `workflow.conflict.badge` · `workflow.conflict.help` | web, app | o selo "em conflito com {other}" e a explicação | F5 |

Nenhuma com nome de motor: onde o agente aparece, é `{agent}` (ADR-025).

---

## Cenários cobertos

S-01…S-05.

---

## Critério de conclusão

```bash
pnpm verify
```
