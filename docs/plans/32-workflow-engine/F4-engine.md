# F4 — O motor

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-triggers.md). Das decisões da [F4](decisions.md#f4--o-motor): D-19…D-22
(todas ✅).
**Entrega:** o executor tira a execução da fila e a percorre pelos estados do §8.3 da proposta,
gravando cada transição antes de agir; espera sem ocupar thread; para nos limites sem apagar
trabalho; sobrevive ao reinício do backend; todo erro tem a mesma forma, e as remediações
genéricas funcionam. Tudo fica na trilha, no log e nos avisos.

As ações que o executor chama são da [F5](F5-actions-and-controls.md); aqui ele roda com um
registro de ações onde os testes põem ações falsas. É esse registro que o 34, o 35 e o 37 estendem.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-19 — O executor e a máquina de estados ✅

- No domínio, `domain/workflow/services/run-state.ts`: as transições permitidas da execução
  (`queued`, `running`, `waiting`, `paused`, `succeeded`, `failed`, `stopped`, `interrupted`) e do
  passo (`pending`, `running`, `waiting`, `succeeded`, `failed`, `skipped`, `cancelled`); transição
  fora da tabela é exceção de programação, testada.
- Em `application/workflow/run-executor.ts`: um `ActionHandler` por `action`, num registro
  (`WorkflowActionRegistry`) — o ponto de extensão dos planos 34, 35 e 37. O executor resolve o
  próximo passo pelo `next` (B-08), conta visitas, aplica `maxVisits`/`onExhausted` e `onError`
  (S-89…S-94), e **grava a transição antes de agir** (S-96).
- Um executor por execução: advisory lock por `run_id`
  (`adapter/outbound/persistence/advisory-lock.ts`) (S-97).

### B-20 — Esperas e prazos ✅

`waiting` vira uma linha em `workflow_waits` e nenhum timer pendurado além do do prazo (S-98); o fato
esperado (turno, fechamento, decisão, vaga, execução filha) acorda a execução no passo certo
(S-99). Prazos pelo `Scheduler` (`application/shared/scheduler.port.ts`), testados no instante
(S-100); fato e prazo no mesmo instante: só um vence, pela transição com `row_version` (S-101).

### B-21 — Limites e custo ✅

- Custo: cada turno de uma sessão da execução soma, pela unidade do motor, no passo e na execução
  (§8.6 da proposta) (S-102). O total também alimenta o uso do plano 16 — sem nada novo: as sessões
  de workflow são sessões, e o turno já é registrado por elas.
- 80 % do `maxCostUsd`: aviso uma vez (S-103); 100 %: interrompe a sessão corrente e para a execução
  `failed` com `limitExceeded` (S-104).
- `timeout` da execução e `maxSessions` (S-105, S-106).
- Estourar um teto **não apaga trabalho** (§6.9 da proposta): a remediação `raiseLimitAndContinue`
  é a da [B-23](#b-23--erros-e-remediações-genéricas-).

### B-22 — Reinício do backend ✅

`application/workflow/boot-recovery.ts`, no ciclo de vida do backend
(`backend/src/infrastructure/lifecycle/`):

- execuções esperando decisão, tempo, vaga ou execução filha **continuam esperando**, com o prazo
  recalculado do que restava (S-107);
- execuções cuja sessão morreu com o processo ficam `interrupted`, com o erro `interrupted` e as
  remediações `resumeConversation` (só se o motor tem `resume`, S-109), `retry` e `stop` (S-108).
  Nada retoma sozinho ([D-21](decisions.md#f4--o-motor));
- a recuperação é idempotente (S-110).

### B-23 — Erros e remediações genéricas ✅

- No domínio, o erro com a forma do §11.3 da proposta (`kind`, `messageKey` + `params`, `details`,
  `remediations`) e o catálogo deste plano: `sessionFailed`, `invalidOutput`, `permissionDenied`,
  `limitExceeded`, `timeout`, `interrupted`, `noCapacity`, `deliveryFailed`, `definitionChanged`.
  As remediações oferecidas por padrão saem de uma tabela do domínio; o 34 acrescenta as dele
  (`verificationFailed`, `noProgress` e os verbos de trabalho).
- Remediações deste plano: `retry`, `stop`, `raiseLimitAndContinue` (dentro do teto da instalação,
  S-113), `resumeConversation` (S-114), `resumeWithOldVersion` (para `definitionChanged`).
- `POST /workflow-runs/:id/remediations { error, action, text?, from? }`: aplica numa transação que
  confere que o erro ainda está aberto e oferece a ação; senão, `409 WORKFLOW_REMEDIATION_STALE` com
  quem remediou (S-116, S-117). A execução volta a `running` no mesmo registro (S-112).

### B-24 — Trilha, log e avisos ✅

- **Trilha** (porta para o `audit`, como os outros módulos): ativação, disparo (quem, de onde),
  controles, remediações (S-118). Os tipos de evento novos entram no catálogo do `audit`.
- **Log** `debug` em cada borda nova — evento recebido, casamento, admissão e descarte, transição,
  chamada a cada porta —, com ids, estados e tamanhos, **sem conteúdo** (S-119; asserção sobre o log
  capturado, como nos planos anteriores).
- **Avisos** (`notifyOn`): `runStarted`, `runPaused`, `runStopped`, `runFinished`, `runFailed`,
  `budget80` — chaves novas no catálogo fechado do módulo de notificação
  (`backend/src/domain/notification/services/notification-catalogue.ts`), com parâmetros de
  metadado; push pelo `PushDispatcher`, central, e o silêncio quando uma tela do dono está olhando
  (S-120, S-121). Textos do push no catálogo `i18next` do backend, nos dois idiomas.
- **`workflow.runFinished`** no barramento, uma vez por execução (S-122).
- O diagnóstico do plano 18 ganha as execuções ativas e os descartes recentes de admissão.

Testes: unit para a máquina de estados e o catálogo; integration com o banco, o barramento, o
scheduler falso e o motor de teste (S-89…S-122).

---

## Cenários cobertos

S-89…S-122.

---

## Critério de conclusão

```bash
pnpm verify
```
