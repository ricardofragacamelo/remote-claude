# F1 — Nota de passagem e lotes

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-spike-parking.md), e das decisões da
[F1](decisions.md#f1--nota-de-passagem-e-lotes): D-04…D-08 (todas ✅).
**Entrega:** um workflow roda um trabalho em lotes — por lista, até concluir ou pelo planejador com
a lista aprovada pelo humano —, cada lote numa sessão nova que devolve uma nota de passagem de
forma fixa; o lote tem estado próprio, aparece no contrato e avisa quando conclui.

**Antes de começar:** reler os planos [31](../31-workflow-decisions/README.md) e
[32](../32-workflow-engine/README.md) fechados e conferir as suposições escritas aqui (R-07): o
`OpenDecision` e as fontes `batchList`/`handoff` do 31; a capacidade `structuredOutput`, o
`output.schema`, a linguagem de template e o codec `run@1` do 32.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — Contrato e normas dos itens 🔲

O lote passa a existir no contrato:

- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): o evento
  `workflow.itemUpdated` (dentro da assinatura `workflow.watch` do 32), com o trecho do registro do
  lote na forma do formato da execução; os campos de item do `run@1` (`item`, `attempt`, `visit`,
  `handoff`, `verification`, `commit`) documentados como **opcionais** — um registro sem lotes
  continua válido (S-06).
- schemas em `packages/contracts/schema/events/`, `pnpm contracts:generate`, e o
  `test/unit/contracts-guards.spec.mjs` da raiz com o frame type novo.
- [backend/03-modules](../../architecture/backend/03-modules.md): a seção do módulo `workflow`
  ganha o lote, a nota de passagem e as portas desta fase e das seguintes (`CommandRunner`,
  `GitPort`).
- Chaves i18n e ARB entram com o código que as usa, fase a fase (lição do
  [plano 24, D-33](../24-structured-questions/decisions.md)); nenhuma com nome de motor.

### B-04 — A nota de passagem 🔲

Em `domain/workflow`, sem framework:

- o value object `Handoff`, com a forma da [D-06](decisions.md#f1--nota-de-passagem-e-lotes) e os
  tetos de tamanho por campo (texto truncado, não recusado — é texto do agente, e a nota precisa
  chegar; S-15);
- `output: handoff` vira, no passo `session.start` do 32, o schema da nota em JSON Schema, passado
  ao motor pela capacidade `structuredOutput`. A validação semântica recusa `output: handoff` num
  motor sem a capacidade (S-14);
- nota que não valida falha o passo com o `kind` **`invalidOutput`**, guardando a saída crua para
  a tela mostrar (S-11). O erro tem a forma do §11.3 que o 32 entrega; as remediações dele chegam
  na F3;
- o caminho `run.handoffs` e o filtro `summaries` na linguagem de template do 32 (se o 32 os
  reservou sem implementar, a implementação é daqui): a lista das notas dos lotes anteriores, e só
  os resumos. O texto entra delimitado (`<<< >>>`), como dado ([proposta §15.2](../../discovery/02-workflow-de-sessoes.md)).

Testes: unit do value object, do schema e do filtro; integration do passo com o fake devolvendo
nota válida e inválida (as fixtures da B-37 nascem aqui, mínimas, e crescem na F9).

### B-05 — O lote e o seu estado 🔲

- `WorkItem` em `domain/workflow`: índice, rótulo com a origem (`user`·`agent`, a
  [D-07](decisions.md#f1--nota-de-passagem-e-lotes)), estado e transições do §8.3
  (`pending`, `running`, `verifying`, `fixing`, `blocked`, `done`, `skipped`, `failed`), tentativas
  e visitas. Transição inválida é erro de domínio, logado (S-17).
- persistência: os lotes são linhas da execução no banco do 32 — uma migration nova (tabela de
  itens ou colunas em `workflow_run_steps`, o que o 32 tiver deixado para isso), com o mapper. O
  estado sobrevive ao reinício (S-18), e a retomada da execução `interrupted` é a do 32.
- `item` e `item.index` nos templates, válidos só dentro de `foreach`/`repeat` (S-20).

### B-06 — Lista explícita: `foreach` 🔲

A ação `foreach` (`items`, `as`, `steps`, `onItemFailure`), sequencial
([proposta D-10](../../discovery/02-workflow-de-sessoes.md)):

- `items` da lista do YAML, dos `inputs` ou da saída de um passo; texto ou objeto que não é lista
  falha o passo (S-26);
- o sub-fluxo roda uma vez por lote, com o lote no contexto, e uma sessão nova por lote
  ([D-04](decisions.md#f1--nota-de-passagem-e-lotes));
- `onItemFailure`: `skip`, `stop` e `escalate` (que, até a F3, abre uma decisão `source: error`
  simples, sem diagnóstico);
- teto de itens da instalação (50) no disparo e na validação (S-23); lista vazia termina com
  sucesso (S-22);
- o executor do 32 acordado duas vezes pelo mesmo evento não roda o lote duas vezes (S-27).

### B-07 — Até concluir: `repeat` 🔲

A ação `repeat` (`steps`, `until`, `maxIterations`): `until` é a linguagem de condição do 32;
`maxIterations` padrão 10, teto 50; estourar é `limitExceeded`, com `raiseLimitAndContinue` (do 32)
seguindo da próxima iteração (S-30). `repeat` sem `until` é recusado na validação semântica.
`iteration` fica disponível no template. A detecção de `remaining` que não diminui é da B-14.

### B-08 — Planejador 🔲

O terceiro jeito de dizer os lotes (§9.2), sem ação nova: um passo `session.start` com saída
estruturada `{ batches: [texto] }` seguido de um `decision.request` do tipo lista — no modelo
"Executar work item" da F6, e escrevível por qualquer workflow:

- a decisão abre pelo `OpenDecision` do 31 com `source: batchList` e uma pergunta do tipo `list`
  (a [D-31](decisions.md#f7--web) diz quem a desenha); a resposta é a lista aprovada, editada ou
  não;
- a lista proposta e a aprovada ficam no registro (S-34); rejeitar para a execução (S-35);
- lista vazia ou acima do teto vira decisão com o aviso, nunca roda direto (S-36); em todo perfil
  passa pelo humano ([D-08](decisions.md#f1--nota-de-passagem-e-lotes));
- os rótulos aprovados têm origem `agent` — mesmo editados pelo humano, nasceram do agente, e não
  vão no push.

### B-09 — Aviso e evento de lote 🔲

- toda transição de lote publica `workflow.itemUpdated` para quem assiste;
- `itemDone` em `notifyOn` gera, pelo módulo de notificação, a chave
  `workflow.itemDone` (push de prioridade baixa, agrupável) com o nome do workflow e o rótulo só se
  a origem for `user` (S-39); o agrupamento e o "silêncio quando alguém está olhando" são os do
  [plano 31](../31-workflow-decisions/README.md) e da regra do módulo de notificação
  ([backend/03 §notification](../../architecture/backend/03-modules.md#notification)).

---

## Cenários cobertos

S-05…S-41.

---

## Critério de conclusão

```bash
pnpm verify
```
