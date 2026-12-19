# F4 — Clientes

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-mail.md), [F2](F2-webhook.md) e [F3](F3-schedule.md). Sem decisão em aberto
([decisions.md](decisions.md#f4--clientes)).
**Entrega:** o web e o app mostram o que o usuário precisa para confiar no que sai sozinho: para
onde vai o email (e um teste), quais webhooks a instalação permite, quando o workflow roda de novo,
o que foi perdido e por quê, e como remediar uma entrega que falhou.

**Desde a F0 (2026-12-18):** a `url` do webhook no editor é um tipo de campo novo, `webhook`, com as
opções de `GET /webhooks/allowlist` — o catálogo de ações continua o mesmo para todos
([D-26](decisions.md#f0--normas-e-contrato)).

**Desde a F3 (2026-12-18):** o bloco `schedule` (`WorkflowSchedule` gerado em TS e Dart) chega no
`GET /workflows` (cada item), no `GET /workflows/:id`, na resposta de `POST /workflows/:id/activation`
e no `workflow.definitionChanged` com `change: rescheduled` (gravar na ativação, disparar, perder) —
`null` sem agenda; `nextFireAt` `null` com o interruptor global ligado; `missed[]` até 20, o mais novo
primeiro, `reason` `backendDown`·`concurrency`·`paused`·`rate`·`workspaceBusy` (aberto: outro motivo
se desenha genericamente) e `skipped`. Os dois clientes já relêem a lista em qualquer
`definitionChanged`. Os textos da central (`notification.workflow.scheduleMissed*`), o tipo da trilha
(`audit.eventKind.workflowScheduleMissed`) e os achados `workflow.error.scheduleInvalid`,
`scheduleTooFrequent` e `scheduleWhere` já existem no web; **faltam**: os rótulos de cada `reason` na
tela do workflow (web e app — o app não tem nenhum texto de agendamento ainda), o "e mais N" do
`skipped`, o próximo e o último horário com o fuso, e a exibição dos três achados no campo do editor
([D-49](decisions.md#f3--agendamento), [D-50](decisions.md#f3--agendamento)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-15 — Web: Configurações → Email e Webhooks ✅

Em `web/src/features/settings/`, pelo caminho Component → Hook → Service → api
([web/01](../../architecture/web/01-architecture.md)):

- **Email**: configurado ou não (com o que falta, por `messageKey`), o endereço em uso — o que o
  provedor de identidade verificou, com a frase "é o único destino possível" —, e "Enviar email de
  teste", com o retorno do `429` ("de novo em {seconds} s") e do `503`.
- **Webhooks**: a lista somente leitura das entradas que o usuário pode usar (rótulo, origem,
  prefixo), com a ajuda "a lista vem do arquivo de allowlist da instalação"
  ([D-09](decisions.md#f2--webhook)); nenhum valor de cabeçalho, porque o backend não os manda.
- Ajuda na tela (o `(?)` das outras seções), i18n `en` e `pt-BR`, sem string fixa.
- O SMTP **não** ganha formulário aqui: as variáveis dele se editam na seção "Variáveis de ambiente"
  (ADR-033), e a seção Email diz o que falta e leva até o grupo "Email e webhooks" dela
  ([D-22](decisions.md#f0--normas-e-contrato)).
- As duas seções seguem a [qualidade de interface](../../architecture/web/03-ui-system.md#qualidade-de-interface--nunca-a-tela-simples)
  (regra 15 do AGENTS: componentes do design system, estado visível na linha, dica em cada item, os
  quatro estados) e os caminhos delas entram em `e2e/scenarios/page-never-scrolls.json`.

Testes de componente e de hook; axe na seção.

### B-16 — Web: o horário e a entrega na tela do workflow ✅

Em `web/src/features/workflow/` (a estrutura do [plano 32](../32-workflow-engine/README.md)):

- na lista e no detalhe de um workflow com `schedule`: "próxima execução" no fuso de quem olha, com
  o fuso do workflow ao lado quando difere; a última; os perdidos, com o motivo (`backendDown`,
  `concurrency`, `paused`) e a contagem;
- no painel da execução, o erro `deliveryFailed` com o canal e o resultado (`refused`, `unknown`,
  `timeout`, `status 500`…) e as remediações `retry` e `ignoreAndContinue` como botões, no
  componente de erro que o 32 já desenha — só o texto e os ícones são novos;
- a validação do workflow mostra os `details[]` novos (destinatário, email desligado, webhook fora da
  lista, conteúdo sem opção, cron inválido ou frequente demais) no mesmo lugar dos outros, e no campo
  do formulário do passo quando o erro é de um campo (regra 4 de web/03);
- no editor, **nada de interface nova de agenda**: o gatilho `schedule` já tem o construtor de agenda
  e o fuso (ADR-035, [D-22](decisions.md#f0--normas-e-contrato)). O que entra é o que só o backend
  sabe — o próximo horário calculado, ao lado da leitura por extenso, quando o workflow está ativo;
- os formulários de `email.send` e `webhook.call` aparecem sozinhos pelo catálogo; esta task só
  acrescenta o que o catálogo dá por campo: as entradas permitidas como sugestões da `url` (pelo
  `GET` da allowlist) e o padrão visível de `to` ("eu — {address}"). Um tipo de campo novo segue a
  regra 7 de [web/03](../../architecture/web/03-ui-system.md#formulários-do-editor-de-workflow).

Testes de componente; e2e na F5.

### B-17 — App ✅

Em `mobile/lib/features/workflow/` e nas Configurações do app:

- o próximo horário e os perdidos na lista e no detalhe de workflow;
- `deliveryFailed` com as duas remediações como botões, no painel vertical da execução;
- em Configurações, o estado do email e o endereço em uso, somente leitura, e o email de teste;
- ARB `en`/`pt`, chaves no mapa compartilhado (`pnpm i18n:check`).

Testes de widget; e2e na F5.

---

## Cenários cobertos

S-93…S-103, S-116.

---

## Critério de conclusão

```bash
pnpm verify
```
