# F3 — Gatilhos

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-persistence.md). Das decisões da [F3](decisions.md#f3--gatilhos): D-16…D-18
(todas ✅).
**Entrega:** a sessão publica os fatos que servem de gatilho no barramento; uma sessão sabe se foi
aberta por workflow; o motor mantém o índice dos workflows ativos, casa o `where` e admite — ou
descarta, com o motivo — cada execução, de forma idempotente. O disparo manual existe.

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
  `session.origin` (padrão `human`, [D-16](decisions.md#f3--gatilhos)) e `kind` (S-74).
- `permission.requested` como gatilho só leva ações de aviso — nunca responde (§12 da proposta,
  S-80).
- Disparo manual: `POST /workflows/:id/runs { inputs }`, validando os `inputs` contra o que o
  workflow declara (`400 INVALID_INPUT` com cada campo em `details[]`, S-78); workflow inativo é
  `409 WORKFLOW_NOT_ACTIVE` (S-79); sucesso é `202` com o id (S-77).
- O gatilho `workflow.runFinished` é publicado pela [B-24](F4-engine.md#b-24--trilha-log-e-avisos-);
  o ouvinte dele é o mesmo dos outros.

### B-18 — A admissão 🔲

`application/workflow/admission.ts`, entre o casamento e a criação da execução, na ordem:

1. interruptor global do dono ligado → descarta ([D-18](decisions.md#f3--gatilhos)); manual,
   `409 WORKFLOW_PAUSED` (S-86);
2. profundidade: a do fato + 1 acima do `maxDepth` → descarta, com o motivo logado (S-85);
3. `maxRunsPerHour` → descarta e conta; manual, `429 RATE_LIMITED`
   (`params.scope: 'workflowRuns'`, `retryAfterSeconds`) (S-83);
4. `concurrency`: `skip` descarta (manual, `409 WORKFLOW_ALREADY_RUNNING`, S-81), `queue` cria em
   `queued` atrás da corrente (S-82) ([D-17](decisions.md#f3--gatilhos));
5. cria a execução **na mesma transação** que a chave `(workflowId, eventId)` (S-87).

Um evento que casa dois workflows cria uma execução para cada (S-88). O descarte nunca é
silencioso: é contado e logado em `debug` com o motivo, e o diagnóstico do 18 pode lê-lo
([B-24](F4-engine.md#b-24--trilha-log-e-avisos-)).

Testes: unit do casamento e da admissão com relógio e repositório falsos; integration com o
barramento real e o motor de teste abrindo sessões (S-67…S-88).

---

## Cenários cobertos

S-67…S-88.

---

## Critério de conclusão

```bash
pnpm verify
```
