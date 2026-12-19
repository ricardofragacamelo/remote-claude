# F5 — E2E

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-clients.md), e da [D-18](decisions.md#f5--e2e).
**Entrega:** email, webhook e agendamento provados pela porta do usuário — o web e o app —, contra
dublês do SMTP e do receptor de webhook no stack de e2e, sem rede de fora e sem esperar o relógio.

**Desde a F3 (2026-12-18):** a tabela é `workflow_schedules` (migration `0059`), uma linha por
workflow com agenda ativa (`workflow_id` é a chave). O job lê `next_fire_at <= now()` a cada
`RC_WORKFLOW_SCHEDULE_TICK_MS` (de 1 000 a 300 000 ms; `runtime`, vai por `--set`). Para **disparar**:
`UPDATE workflow_schedules SET next_fire_at = now() - interval '1 second'` — com o `last_evaluated_at`
que o job já mantém (ele o regrava a cada passo só nas linhas não vencidas) ou um recente; use um cron
cujo horário seguinte esteja longe (`0 9 * * *`), porque dois horários vencidos de uma vez são
perdidos. Para **perder** (`backendDown`): grave também `last_evaluated_at = now() - interval '1 hour'`
(mais que três intervalos e um minuto). Um horário de antes do boot do backend também é perdido. A
execução disparada tem `trigger.on: schedule` e `trigger.data.firedAt` = o `next_fire_at` gravado;
o mesmo `next_fire_at` gravado de novo não dispara de novo (a chave `schedule:<workflow>:<horário>`)
— grave outro instante ([D-45](decisions.md#f3--agendamento), [D-46](decisions.md#f3--agendamento)).

**Desde a F4 (2026-12-18):** as telas e o que o e2e pega nelas ([D-52…D-59](decisions.md#f4--clientes)).
**Web** — `/settings/mail` e `/settings/webhooks` (já no `page-never-scrolls.json`): o estado
"Ligado"/"Desligado", o endereço, "Último teste", o botão **Enviar email de teste** (`role=button`,
nome `mail.settings.testSend`; depois `mail.settings.testWait` com `{seconds}`), o retorno em
`role=status` (`mail.settings.testSent`) ou `role=alert`; o link `mail.settings.openVariables` leva a
`/settings/environment?group=emailAndWebhooks`. Webhooks: a lista `role=list` com o nome
`webhook.settings.caption`, cada entrada `data-testid="webhook-entry"`. Lista de workflows: a coluna
`workflow.list.schedule` (aparece com a lista larga, `@3xl`), a próxima `data-testid="schedule-next"`,
o botão "Perdidos: N" (`workflow.schedule.missed`) abre um diálogo `workflow.schedule.missedTitle`.
Editor: o campo `url` de um `webhook.call` é um `combobox` com os botões `workflowEditor.webhook.use`;
o `to` de um `email.send` é um `combobox` "Eu — {endereço}"; o cron do gatilho mostra
`data-testid="schedule-next"` ("Próxima execução: …") com o workflow ativo. Painel da execução, aba
Erros: `data-testid="delivery-failure"` ("{canal}: {resultado}") e os botões
`workflow.remediation.retry` e `workflow.remediation.ignoreAndContinue`. **App** — a tela `/mail`
(menu lateral das Pastas, "Email e webhooks"): `ValueKey('mail-state')`, `'mail-address'`,
`'mail-last-test'`, `'mail-test-send'`, `'mail-test-result'`, `'webhooks-read-only'`,
`'webhooks-list'`, `'webhook-<i>'`; a lista de workflows: `'workflow-schedule-next-<id>'`,
`'workflow-schedule-missed-<id>'`; o detalhe (tocar no nome): `'workflow-schedule'`,
`'workflow-missed-list'`, `'workflow-miss-<i>'`; o painel da execução: `'run-delivery-<seq>'`,
`'remedy-retry'`, `'remedy-ignoreAndContinue'`. O app mostra os horários no fuso do aparelho
([D-59](decisions.md#f4--clientes)).

**Na execução (2026-12-19):** os dublês vivem no processo do backend roteirizado, ligados pelas portas
que o runner escolhe ([D-61](decisions.md#f5--e2e)); o helper da D-18 é a porta `/e2e/schedules`, a
mesma para as duas suítes, gravando o horário em milissegundos ([D-62](decisions.md#f5--e2e)); o
intervalo é 1 s na stack principal e 5 min na de limites, e a allowlist ganha `webhooks:` antes do boot,
sem `SIGHUP` ([D-63](decisions.md#f5--e2e)). O e2e achou um bug do web — a execução que muda entre a
leitura da tela e o primeiro `workflow.watching` ficava como lida —, corrigido ([D-64](decisions.md#f5--e2e)).
Arquivos: `backend/test/e2e/{mail-provider-double,webhook-receiver-double,schedules-door}.ts`,
`e2e/fixtures/delivery.ts`, `e2e/specs/workflow-mail-webhook-schedule.spec.ts`,
`mobile/integration_test/mail_webhook_schedule_test.dart` e `support/delivery_door.dart`.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-18 — Dublês no stack ✅

Em `scripts/lib/stack.mjs`, ao lado do `pushProviderDouble`:

- `mailProviderDouble`: um servidor SMTP em processo, em `localhost`, que guarda as mensagens
  recebidas e as expõe ao teste; um modo que recusa (`550`) e um que não atende, para os cenários de
  falha;
- `webhookReceiverDouble`: um servidor HTTP em `127.0.0.1` que guarda as chamadas (método, caminho,
  cabeçalhos, corpo) e responde o que o teste mandar (`200`, `500`, `302`, demora);
- a allowlist do stack ganha uma entrada `webhooks:` para o receptor (`http` em loopback, sem
  campo `private` — [D-10](decisions.md#f2--webhook)) com um cabeçalho secreto lido de arquivo;
- o helper da [D-18](decisions.md#f5--e2e), que grava `next_fire_at` (e, para o perdido,
  `last_evaluated_at`) no passado, e o `RC_WORKFLOW_SCHEDULE_TICK_MS` curto do stack;
- o que o runner calcula para o stack (o host e a porta do dublê de SMTP, o intervalo curto) chega ao
  backend por `--set`, pelo `computedSettings` de `scripts/lib/backend-settings.mjs`, para um valor
  guardado na tela nunca vencer o que o teste precisa (ADR-033, [D-22](decisions.md#f0--normas-e-contrato));
  a senha do dublê vai em arquivo, nunca na linha de comando;
- senha do SMTP e segredo do webhook do dublê na allowlist do gitleaks, no mesmo commit (R-09).

### B-19 — E2E do web ✅

`e2e/specs/workflow-mail-webhook-schedule.spec.ts`, importando os workflows pelo caminho do
[plano 32](../32-workflow-engine/README.md) (sem editor):

- email de teste em Configurações chega ao dublê com o endereço do usuário do realm; o segundo
  clique em menos de 30 s mostra o aviso de espera;
- workflow `manual` com `email.send` e `includeContent: true` → o dublê recebe texto com o anexo
  `.md`; o mesmo sem `includeContent` interpolando `summary` → importação marca inválido com o
  motivo;
- dublê recusando → a execução mostra `deliveryFailed` com `retry`; dublê volta, `retry` entrega;
  `ignoreAndContinue` segue para o próximo passo;
- `webhook.call` → o receptor recebe o corpo, o cabeçalho secreto e o `Idempotency-Key`; o `302` do
  receptor não é seguido; URL fora da lista → inválido na importação;
- agendamento: horário semeado no passado → a execução aparece, uma só, com `trigger: schedule`;
  semeado com o backend "desligado" (`last_evaluated_at` antigo) → um perdido, com o motivo, na tela
  e na central;
- Configurações → Webhooks lista a entrada sem valor de cabeçalho;
- as seções Email e Webhooks entram no cenário `e2e/scenarios/page-never-scrolls.json` e a página não
  rola com elas abertas (regra 15 do AGENTS).

### B-20 — E2E do app ✅

No e2e do app (`pnpm test:e2e:mobile`):

- o próximo horário e o perdido aparecem na lista de workflows;
- uma execução com `deliveryFailed` mostra as duas remediações, e `retry` com o dublê de volta
  conclui;
- Configurações mostra o endereço em uso e manda o email de teste.

---

## Cenários cobertos

S-104…S-114, S-117.

---

## Critério de conclusão

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```
