# F0 — Normas e contrato

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** nada dentro do plano. Das decisões da [F0](decisions.md#f0--normas-e-contrato):
D-01…D-04 (todas ✅).
**Entrega:** a escolha registrada em ADR; o módulo `workflow` e as tabelas nas normas do backend;
os códigos de erro no catálogo; os schemas dos formatos e o contrato REST e WS gerados em TS e
Dart; a capacidade `structuredOutput` na norma do núcleo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — A ADR e as normas do backend 🔲

- **ADR-027** (reservada em 2026-12-06 na reconciliação dos planos 31…37, pela ordem de execução: 32 → ADR-027, 33 → ADR-028, 36 → ADR-029, 35 → ADR-030, 37 → ADR-031) em [00-decisions](../../architecture/shared/00-decisions.md):
  workflow e execução no banco, o texto YAML guardado inteiro em versões imutáveis, arquivos só na
  importação e exportação ([D-01](decisions.md#f0--normas-e-contrato)). Cita a decisão do usuário
  (proposta D-04, D-31) e o que ela descartou (o diretório no projeto, a escrita atômica do arquivo
  da execução, o índice reconstruído a partir dos arquivos). A mesma ADR registra a outra escolha de
  fronteira do plano, também do usuário e divergente da proposta D-01: o perfil `auto` e a lista
  `allow` ([D-08](decisions.md#f1--o-formato-do-workflow), [D-23](decisions.md#f5--ações-e-controles))
  — o único jeito de um workflow aprovar ferramenta, avaliado pelo `permission` antes de o pedido
  existir, por `kind` canônico e escopo, com cada aprovação na trilha.
- [backend/03-modules](../../architecture/backend/03-modules.md): o módulo `workflow` no catálogo, as
  fronteiras do §8.1 da proposta (escuta o barramento; chama `session`, `notification`, `decision`,
  `audit` por portas próprias em `application/workflow/ports/`; `session` e `permission` não
  importam `workflow`) e as regras novas do `backend/dependency-cruiser.config.mjs` previstas.
- [backend/05-persistence](../../architecture/backend/05-persistence.md): as tabelas da
  [B-11](F2-persistence.md#b-11--tabelas-e-migration-), com a regra de que uma transição de
  execução é uma transação e de que versão de workflow não se altera.
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): os códigos de S-05, com o
  status de [D-03](decisions.md#f0--normas-e-contrato) e [D-04](decisions.md#f0--normas-e-contrato),
  e o `RATE_LIMITED` com `params.scope: 'workflowRuns'`.
- [12-engines](../../architecture/shared/12-engines.md): a lista `allow` casa o `kind` canônico e o
  **alvo canônico** do pedido (o caminho de um `file.*`, o comando de um `shell`) que o adapter do
  motor já extrai para as regras; um `kind` cujo alvo o motor não extrai não pode ter escopo, e a
  validação o recusa.

### B-02 — Os schemas dos formatos 🔲

Em `packages/contracts/schema/formats/` ([D-02](decisions.md#f0--normas-e-contrato)):
`workflow.schema.json` (`remote-claude/workflow@1`) e `run.schema.json` (`remote-claude/run@1`),
pelo gerador de sempre (`pnpm contracts:generate`). O `workflow@1` **nasce inteiro**
([D-07](decisions.md#f1--o-formato-do-workflow)): os campos de topo do §6.3 da proposta, `engine`
opcional no topo e no passo, **todos** os gatilhos do §6.4 (`files.changed` e `schedule`
inclusive) e **todas** as ações do §6.5 — as que este plano executa e as do 34 (`foreach`,
`repeat`, `verify`, `preflight`, `diagnose` e o resto do trabalho encadeado), do 35
(`question.answer`, `plan.decide`) e do 37 (`email.send`, `webhook.call`) —, `permissions` com os
cinco valores de [D-08](decisions.md#f1--o-formato-do-workflow), `allow` no `session.start`,
`concurrency` com `parallel` e `maxParallel` ([D-17](decisions.md#f3--gatilhos)). Cada ação e
campo leva `description`, que o catálogo do [plano 36](../36-workflow-visual-editor/README.md) usa.
O schema diz **o que existe**; o que esta instalação executa é a outra metade, e vem do registro de
ações da [B-19](F4-engine.md#b-19--o-executor-e-a-máquina-de-estados-) (a validação da
[B-06](F1-format.md#b-06--o-schema-e-os-erros-com-posição-)). O `run@1` segue o §7.1 da
proposta, com `conversation { engine, id }` em vez do id de conversa do motor e o custo com a
unidade (`cost: { amount, unit }`), como pede o §10.13 da proposta de múltiplos motores.

O gerador talvez não tenha o que o schema do workflow precisa (mapa ordenado de passos, recursão
de `all`/`any`/`not`); o que faltar entra no gerador, com teste, como o `minItems` do plano 24
(24 · D-28).

### B-03 — O contrato REST e WS 🔲

- REST, em `packages/contracts/schema/http/`: as rotas da F2, F3, F5 e F6 (o §18 da proposta, sem as
  de execução importada, que são do 33), com a forma de cada resposta. `GET /workflow-runs/:id`
  responde a forma do `run@1` em JSON (referência por `$ref` ao schema do formato).
- WS, em `packages/contracts/schema/commands/` e `events/`: `workflow.watch`, `workflow.unwatch`;
  `workflow.runUpdated`, `workflow.stepUpdated`, `workflow.errorRaised`,
  `workflow.remediationApplied`, `workflow.definitionChanged`. `session.started` e a lista de sessões
  ganham `origin`, `workflowRunId?` e `item?`.
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): uma seção
  "O workflow — `workflow.*`" no molde da de `audit.*` (assinatura, sem replay, `seq` próprio).
- Os frames novos entram no `test/unit/contracts-guards.spec.mjs` da raiz, e o root vitest roda
  antes do `pnpm verify`.

### B-04 — A capacidade `structuredOutput` 🔲

[12-engines](../../architecture/shared/12-engines.md) e a tabela de capacidades: o agente devolve,
ao fim do turno, um objeto validado contra um schema dado no início da sessão
([D-25](decisions.md#f5--ações-e-controles)). O [anexo do Claude](../../architecture/backend/04a-claude.md)
diz como (`outputFormat` do `query()`, `structured_output` no resultado). A capacidade entra em
`EngineCapabilities` (`backend/src/domain/engine/value-objects/engine-capabilities.value-object.ts`),
no contrato do `GET /engines` e do `session.started`, e no motor de teste
(`backend/test/fakes/engine/test-capabilities.ts`). O uso é da [B-25](F5-actions-and-controls.md#b-25--saída-estruturada-pela-porta-de-motor-).

As chaves i18n das telas **não** entram aqui: entram com o código que as usa (lição do plano 24,
24 · D-33), e o `pnpm i18n:check` do fim de cada fase prova que nenhuma ficou órfã.

---

## Cenários cobertos

S-01…S-06.

---

## Critério de conclusão

```bash
pnpm verify
```
