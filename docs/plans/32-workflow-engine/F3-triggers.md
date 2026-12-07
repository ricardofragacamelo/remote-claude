# F3 — Gatilhos

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-persistence.md). Das decisões da [F3](decisions.md#f3--gatilhos): D-16…D-18,
e da [F1](decisions.md#f1--o-formato-do-workflow): D-09 (todas ✅).
**Entrega:** a sessão publica os fatos que servem de gatilho no barramento; uma sessão sabe se foi
aberta por workflow; o motor mantém o índice dos workflows ativos, casa o `where` e admite — ou
descarta ou guarda na fila da pausa, com o motivo — cada execução, de forma idempotente. O disparo
manual existe. Uma pasta observada dispara workflows sem nenhuma tela aberta.

A execução criada aqui fica em `queued`; quem a roda é a [F4](F4-engine.md).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-15 — Os fatos da sessão no barramento 🔲

A lacuna 3 do §4 da proposta: hoje turno concluído, sessão encerrada e ferramenta concluída vão
direto para o fan-out do WebSocket. O `session` passa a publicar, por uma porta própria
(`SessionFacts`, no molde de `SessionFileEvents`) e um adapter de `EventEmitter2` no molde de
`adapter/outbound/session/emitter-session-file.events.ts`, com as constantes num
`application/shared/session-facts.ts`:

`session.started` · `session.turnCompleted` · `session.closed` · `session.questionAsked` ·
`session.planProposed` · `tool.completed`.

Cada fato tem `eventId` (uuid), instante e payload **do domínio** — não o frame do WS: a sessão
(id, pasta, título, motor, origem, profundidade), o turno (custo, duração, `structured` quando há),
a `interaction` canônica, o `kind` canônico da ferramenta e o desfecho (S-67, S-70). O
`permission.requested` já está no barramento (`adapter/outbound/permission/emitter-permission.events.ts`).
A publicação nunca lança (S-68), e o `session` continua sem importar `workflow` (S-69).

### B-16 — A origem da sessão 🔲

A sessão aberta por workflow grava, no `SessionOriginRepository`
(`application/session/ports/session-origin.repository.ts`), `origin: workflow`, a execução, o item
e a profundidade da cadeia (colunas da [B-11](F2-persistence.md#b-11--tabelas-e-migration-));
aberta pela tela, `origin: human` (S-71). O `AgentSessionStart` ganha uma origem opcional, preenchida
só pela ponte do workflow ([B-26](F5-actions-and-controls.md#b-26--as-ações-de-sessão-)).
`session.started` e a lista de sessões levam `origin`, `workflowRunId` e `item` (S-72). Linhas
antigas leem como `human` (S-73).

### B-17 — O índice de gatilhos e o disparo manual 🔲

- `application/workflow/trigger-index.ts`: em memória, por tipo de gatilho, a versão **ativa** e
  **válida** de cada workflow (S-75); montado no boot e atualizado pelos casos de uso de ativação,
  desativação e apagar, sem reinício (S-76).
- Um ouvinte por fato do barramento casa o `where` com as condições da
  [B-08](F1-format.md#b-08--condições-) e os atalhos `workspace` (a pasta e as subpastas),
  `session.origin` (padrão `any`, [D-16](decisions.md#f3--gatilhos): reage também a sessões
  abertas por workflow, e o fato leva a profundidade da sessão para a admissão) e `kind` (S-74,
  S-84).
- `permission.requested` como gatilho só leva ações de aviso — nunca responde (§12 da proposta,
  S-80).
- Disparo manual: `POST /workflows/:id/runs { inputs }`, validando os `inputs` contra o que o
  workflow declara (`400 INVALID_INPUT` com cada campo em `details[]`, S-78); workflow inativo é
  `409 WORKFLOW_NOT_ACTIVE` (S-79); sucesso é `202` com o id (S-77).
- O gatilho `workflow.runFinished` é publicado pela [B-24](F4-engine.md#b-24--trilha-log-e-avisos-);
  o ouvinte dele é o mesmo dos outros.

### B-18 — A admissão 🔲

`application/workflow/admission.ts`, entre o casamento e a criação da execução, na ordem:

1. interruptor global do dono ligado → **guarda na fila da pausa** (`workflow_held_triggers`,
   [D-18](decisions.md#f3--gatilhos)), com validade de `RC_WORKFLOW_HELD_TTL` (24 h) e no máximo
   `RC_WORKFLOW_HELD_MAX` (20) por workflow; acima do teto, descarta e conta. O manual também entra
   na fila: `202 { held: true }`, e com a fila cheia `409 WORKFLOW_HELD_QUEUE_FULL` com
   `params.max` (S-86, S-255);
2. profundidade: a do fato + 1 acima do `maxDepth` → descarta, com o motivo logado (S-85);
3. `maxRunsPerHour` → descarta e conta; manual, `429 RATE_LIMITED`
   (`params.scope: 'workflowRuns'`, `retryAfterSeconds`) (S-83);
4. `concurrency` ([D-17](decisions.md#f3--gatilhos)): `skip` descarta (manual,
   `409 WORKFLOW_ALREADY_RUNNING`, S-81), `queue` cria em `queued` atrás da corrente (S-82),
   `parallel` admite até `maxParallel` (padrão 3, teto `RC_WORKFLOW_MAX_PARALLEL`) execuções
   simultâneas e descarta acima (manual, `409 WORKFLOW_ALREADY_RUNNING` com `params.maxParallel`)
   (S-252…S-254). As sessões das execuções paralelas contam no `maxSessions` de cada uma e no teto
   da instalação;
5. cria a execução **na mesma transação** que a chave `(workflowId, eventId)` (S-87).

Um evento que casa dois workflows cria uma execução para cada (S-88). O descarte nunca é
silencioso: é contado e logado em `debug` com o motivo, e o diagnóstico do 18 pode lê-lo
([B-24](F4-engine.md#b-24--trilha-log-e-avisos-)).

**A fila da pausa** (`application/workflow/held-triggers.ts`): despausar esvazia a fila de cada
workflow por ordem de chegada, **passando cada disparo pela admissão de novo** (passos 2 a 5),
com a versão ativa na hora — `concurrency` e `maxRunsPerHour` valem, e o que eles barram é
descartado e contado, nunca guardado outra vez (S-256). Vencidos são descartados no esvaziamento e
por uma varredura (S-255). Workflow desativado ou apagado durante a pausa perde os disparos dele
(S-259). Despausar duas vezes esvazia uma vez (S-257); evento que chega durante o esvaziamento entra
depois dos guardados (S-258).

Testes: unit do casamento e da admissão com relógio e repositório falsos; integration com o
barramento real e o motor de teste abrindo sessões (S-67…S-88, S-252…S-259).

### B-48 — O gatilho `files.changed` 🔲

[D-09](decisions.md#f1--o-formato-do-workflow): o observador de hoje (`workspace.watch`) existe
por conexão e morre com a tela; este é do backend e vive enquanto o workflow está ativo.

- `trigger: { on: files.changed, workspace, paths?, debounce? }`: `workspace` dentro das raízes
  permitidas (a porta do `workspace`), `paths` em glob relativo a ele (padrão: tudo), `debounce`
  padrão 5 s. `.git`, `node_modules` e o que os `.gitignore` ignoram ficam de fora por padrão
  (S-245, S-246).
- Porta `FolderWatchers` em `application/workflow/ports/`, com o adapter sobre o mesmo observador
  que o `workspace` usa (o lugar exato segue o que o módulo `workspace` expõe — o `workflow` não o
  importa direto). `application/workflow/folder-watchers.ts` mantém **um observador por workflow
  ativo**, ligado e desligado pelos casos de uso de ativação, desativação e apagar, e religado no
  boot para os ativos (S-249); nenhum depende de connection WS (S-251).
- O lote do debounce vira **um** fato `files.changed` com `eventId`, `workspace` e `changes[]`
  (`path` relativo, `change`: `created`·`modified`·`deleted`), até 1 000 caminhos — acima, os
  primeiros e `truncated: true` (S-246). O fato passa pela admissão como os outros; a profundidade
  é 0 — a mudança não tem origem —, e o laço da sessão que mexe na pasta que dispara é contido por
  `concurrency` e `maxRunsPerHour` (S-250).
- Teto da instalação `RC_WORKFLOW_MAX_WATCHERS` (20): ativar acima dele é
  `409 WORKFLOW_WATCH_LIMIT` com `params.max` (S-248). Pasta que some com o workflow ativo: o
  observador cai, o dono recebe o aviso `workflowWatchLost`, loga em `warn`, e o workflow continua
  ativo, religando quando a pasta volta, na varredura (S-247).

Testes: unit do agrupamento por debounce e do filtro com relógio falso; integration com pasta real
em diretório temporário (S-245…S-251).

---

## Cenários cobertos

S-67…S-88, S-245…S-259.

---

## Critério de conclusão

```bash
pnpm verify
```
