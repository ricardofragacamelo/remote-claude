# F3 — Agendamento

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F3](decisions.md#f3--agendamento): D-13, D-14 e
D-15, além da [D-05](decisions.md#f0--normas-e-contrato) (✅).
**Entrega:** um workflow ativo com `trigger: { on: schedule, cron, timezone }` dispara sozinho no
horário, uma vez por horário, respeitando `concurrency` e `maxRunsPerHour`; o horário perdido com o
backend desligado é pulado, registrado e avisado.

**Desde a F0 (2026-12-18):** o bloco `schedule` e a mudança `rescheduled` já estão no contrato
([D-25](decisions.md#f0--normas-e-contrato)); o disparo é o `WorkflowTriggers.onFact` com `workflowId`,
no molde do `FolderTriggers.emit()`, e o `triggerMatches` ganha o caso `schedule`; a `ScheduleTriggers`
entra na lista do `Activations` ([D-24](decisions.md#f0--normas-e-contrato)); o idioma vem da F1
([D-28](decisions.md#f1--email)); `RC_WORKFLOW_SCHEDULE_TICK_MS` sai do `unread` com o esquema e a
classe `runtime` ([D-27](decisions.md#f0--normas-e-contrato)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-11 — O horário, puro 🔲

Em `domain/workflow/services/schedule.ts`, sem framework, com a biblioteca da
[D-14](decisions.md#f3--agendamento) atrás de uma função injetada:

- `parseSchedule(cron, timezone)`: cron de 5 campos e fuso IANA, **opcional** — vazio é o fuso do
  servidor, como o editor já diz ([D-13](decisions.md#f3--agendamento), revista pela
  [D-22](decisions.md#f0--normas-e-contrato)); recusa com `scheduleInvalid` e o campo. O construtor
  de agenda e o controle de fuso do editor já existem (ADR-035): esta task é o cálculo do backend, e
  a leitura por extenso do editor (`web/src/features/workflow-editor/lib/cron.ts`) e o
  `nextFireAfter` têm de concordar nos modos que o construtor grava.
- `nextFireAfter(schedule, instant)`: o próximo instante, em UTC.
- **Horário de verão**: a hora que não existe (adianta) dispara no primeiro instante válido depois;
  a hora que se repete (atrasa) dispara **uma** vez, na primeira.
- `maxFiresPerHour(schedule)`: a maior quantidade numa janela de uma hora; acima do `maxRunsPerHour`
  efetivo do workflow é `scheduleTooFrequent` ([D-15](decisions.md#f3--agendamento)).
- O gatilho `schedule` não aceita `where` de sessão; aceita `where` sobre `firedAt`.

Unit de cada caso, com instantes fixos — nenhum teste depende do relógio da máquina.

### B-12 — Horários gravados e a ativação 🔲

- Migration `workflow_schedules`: `workflow_id`, `version`, `cron`, `timezone`, `next_fire_at`,
  `last_fired_at`, `last_evaluated_at`.
- No gancho de ativação do [plano 32](../32-workflow-engine/README.md): ativar uma versão com
  `schedule` grava a linha com o próximo horário a partir de **agora** (ativar às 9h05 não dispara a
  das 9h), e com o fuso efetivo — o escrito, ou o do servidor naquele momento quando vazio (D-13);
  desativar ou apagar o workflow remove a linha; ativar outra versão a refaz.
- Uma versão sem `schedule` ativada por cima de uma com remove a linha.
- O interruptor global (pausar tudo, do 32) **não** apaga as linhas: o job consulta o interruptor e
  pula, registrando como perdido por pausa.

Unit da reação a cada evento de ativação; integração com o banco.

### B-13 — O job 🔲

`infrastructure/jobs/workflow-schedule.job.ts`, um `PeriodicJob` com o intervalo
`RC_WORKFLOW_SCHEDULE_TICK_MS`:

- a cada passo, lê as linhas com `next_fire_at <= agora`; para cada uma, dispara pelo caminho de
  gatilho do 32 com `eventId = schedule:<workflowId>:<next_fire_at ISO>` — a chave
  `(workflowId, eventId)` de `workflow_trigger_keys` é o que impede o disparo duplo num reinício no
  meio do passo; depois avança `next_fire_at` e grava `last_fired_at`, na mesma transação da chave;
- `concurrency: skip` com uma execução em andamento: não dispara, e registra o horário como perdido
  (`reason: concurrency`); `queue` enfileira, como no 32;
- **no boot** (e em qualquer passo que encontre mais de um horário vencido), os horários entre
  `last_evaluated_at` e agora que não dispararam são **pulados** ([D-05](decisions.md#f0--normas-e-contrato));
  o mais recente é registrado como perdido (`reason: backendDown`), com a contagem dos outros — um
  registro, não um por horário;
- todo perdido gera uma entrada na central (`workflow.scheduleMissed`, prioridade baixa, sem push) e
  uma linha na trilha;
- a execução disparada tem `trigger.on: schedule`, `firedAt`, e o idioma da ativação (D-21);
- o job loga a própria falha e segue, como todo `PeriodicJob`.

Unit da decisão de disparar/pular; integração com o banco e o motor do 32 com o relógio injetado.

### B-14 — O horário nos clientes 🔲

- O bloco `schedule` (B-02) sai no `GET /workflows`, no `GET /workflows/:id` e no
  `workflow.definitionChanged` quando muda (ativar, disparar, perder).
- Os perdidos guardados são os 20 mais recentes por workflow; os mais antigos saem pela retenção da
  instalação.
- Chaves de i18n da central (`workflow.scheduleMissed`, com `reason`) entram aqui.

Integração da rota e do evento.

---

## Cenários cobertos

S-68…S-92, S-115.

---

## Critério de conclusão

```bash
pnpm verify
```
