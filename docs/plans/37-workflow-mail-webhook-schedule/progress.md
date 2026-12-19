# Plano 37 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** plano concluído em 2026-12-19 — a F5 (E2E) fechou o plano: `pnpm verify:full` verde nos onze portões (ciclo 10) e `pnpm test:e2e:mobile` 70/70 (ciclo 8)
**Última atualização:** 2026-12-19
**Bloqueios:** nenhum. Dependia do [plano 32](../32-workflow-engine/README.md) e do
[plano 33](../33-workflow-run-exchange/README.md), os dois concluídos; as decisões em aberto foram
respondidas pelo usuário em 2026-12-18 — ver [decisions.md](decisions.md).

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-mail.md) | B-04…B-07 | 4/4 | ✅ |
| [F2](F2-webhook.md) | B-08…B-10 | 3/3 | ✅ |
| [F3](F3-schedule.md) | B-11…B-14 | 4/4 | ✅ |
| [F4](F4-clients.md) | B-15…B-17 | 3/3 | ✅ |
| [F5](F5-e2e.md) | B-18…B-20 | 3/3 | ✅ |
| **Total** | **B-01…B-20** | **20/20** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 127 | 0 | 0 | 127 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 64 | 0 | 0 | 64 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-18 | F0 | — | — | — | ✅ `pnpm verify` verde de primeira (portões 1-7; cobertura: 481 arquivos no limiar, 99,1 % das linhas) |
| 1 | 2026-12-18 | F1 | — | — | — | ✅ `pnpm verify` verde de primeira (portões 1-7; cobertura: 481 arquivos no limiar, 99,1 % das linhas). Antes dele, na pré-checagem: 5 clones do `jscpd` (assinaturas repetidas entre a porta e o adapter das entregas, a posição da "próxima tentativa" em duas remediações, colunas parecidas no schema), resolvidos com `NewDelivery`/`DeliveryEnd`, `nextAttemptOf` e a ordem das colunas; e a lista de tabelas da spec da migration `0041`, que passou a ver `workflow_deliveries` |
| 1 | 2026-12-18 | F2 | — | — | — | ✅ `pnpm verify` verde de primeira (portões 1-7; cobertura: 481 arquivos no limiar, 99,1 % das linhas). Antes dele, na pré-checagem: complexidade 11 no redirecionamento do adapter (dividido em `redirect`/`nextHop`), 2 clones do `jscpd` (a linha da trilha das duas entregas → `deliveredEntry`; as duas refinações do esquema → `refusing`), e os ramos do `webhook-network.ts` em 85,7 % (o `lookup` preso testado nas duas formas) |
| 1 | 2026-12-18 | F3 | 4 · arquitetura | ciclo de import: `workflow-activations.port.ts` trazia o tipo `ScheduleView` de `schedule-triggers.ts`, que importa a porta | os tipos da vista passaram para `ports/workflow-schedules.port.ts`, que não importa nada | ✗ reiniciado do portão 1 |
| 2 | 2026-12-18 | F3 | 7 · cobertura | a spec da migration `0041` lista toda tabela `workflow%`, e passou a ver `workflow_schedules` | a tabela entrou na lista da spec | ✗ reiniciado do portão 1 |
| 3 | 2026-12-18 | F3 | 7 · cobertura | S-84/S-85 da integração nova contava todas as linhas da central, e um `notify` de uma execução do teste anterior chegou depois do `reset`; e `workflow-fixed-answer` S-61 estourou 20 s sob carga | a consulta filtra as chaves `notification.workflow.scheduleMissed*`; o S-61 passou sozinho 3× (instabilidade de carga, sem mudança) | ✗ reiniciado do portão 1 |
| 4 | 2026-12-18 | F3 | — | — | — | ✅ `pnpm verify` verde (portões 1-7; cobertura: 481 arquivos no limiar, 99,1 % das linhas). Antes dele, na pré-checagem: 4 clones do `jscpd` (a busca da chave do gatilho → `runOfKey` da porta das execuções; o `select` do adapter; a assinatura do `changed` → `Parameters<…>`; os imports do job) e o `admit` sem parâmetros |
| 1 | 2026-12-18 | F4 | 7 · cobertura | `files-upload-api` S-305 (backend, upload) não viu o arquivo temporário no `waitFor` sob a carga do portão — fora do que a F4 tocou | nenhuma: passou sozinho 3× (instabilidade de carga) | ✗ reiniciado do portão 1 |
| 2 | 2026-12-18 | F4 | 7 · cobertura | `test/integration/scripts/tunnel.spec.mjs` (o `expect.poll` de 1 s pelo arquivo do pid) estourou sob a carga do portão — outro teste, também fora da F4; o S-305 passou | nenhuma: passou sozinho 3× (instabilidade de carga) | ✗ reiniciado do portão 1 |
| 3 | 2026-12-18 | F4 | — | — | — | ✅ `pnpm verify` verde (portões 1-7; cobertura: 498 arquivos no limiar, 99,1 % das linhas). Antes dele, na pré-checagem: as chaves `mailSettings.*`/`webhookSettings.*` com 2 segmentos (o web exige exatamente 3 → `mail.settings.*`, `mail.help.*`, `webhook.settings.*`, `webhook.help.*`), a complexidade 12 do `ScheduleControl`, e 9 clones do `jscpd` — 6 no Dart novo (o `readBody` em `core/network/wire_body.dart`, o começo do `build` por `screen_context`, o cartão por `ContentColumn`) e 3 no web (o ritmo do teste em `shared/lib/cooldown.ts` e `useCooldown`, o `SectionFrame` das duas seções, [D-60](decisions.md#f4--clientes)) |
| 1 | 2026-12-19 | F5 | 6 · unit | o `test:native` (a build Android do app) parou num item do cache de transformações do Gradle (`…/transforms/faa62e…/jdkImage`) que não existia mais em disco, lembrado pelo daemon 9.1.0 de vida longa que não é desta sessão: o e2e do app desta fase tinha rodado com um `GRADLE_USER_HOME` próprio que apontava por link simbólico para o `~/.gradle/caches`, e o item sumiu nessa janela — a causa provável é a limpeza de cache daquele Gradle, não confirmada | o item refeito por uma build `--no-daemon` (mesma chave, mesmo caminho) e o `test:native` verde pelo daemon; o daemon alheio não foi parado. O e2e final do app passou a usar um `GRADLE_USER_HOME` com cópia do cache de dependências e a limpeza desligada | ✗ reiniciado do portão 1 |
| 2 | 2026-12-19 | F5 | 7 · cobertura | `test/integration/scripts/cli.spec.mjs` roda o `pnpm plan progress` de verdade sobre os planos: com as tarefas da F5 marcadas ✅, a prosa (a "Fase corrente" e a linha do histórico geral) ainda dizia o plano em andamento, e o comando saiu com 1 | a prosa do fechamento escrita antes do portão completo — a "Fase corrente", o índice e a linha "Plano 37 … concluído" do progresso geral | ✗ reiniciado do portão 1 |
| 3 | 2026-12-19 | F5 | — | — | — | ✅ `pnpm verify:full` verde (portões 1-11; cobertura: 498 arquivos no limiar, 99,1 % das linhas; e2e do web 363/363, o `page-never-scrolls` com Email e Webhooks incluído). Antes dele, nas execuções da spec sozinha: o `__WEBHOOK__` do comentário trocado no lugar da URL (`replaceAll`), o `permissions` que faltava no passo de sessão do S-106, o sino da central que só existe na barra de status do workbench, o horário semeado em microssegundos que o job não movia (D-62) e a corrida do primeiro `workflow.watching` no web (D-64); na pré-checagem, 3 clones do `jscpd` (o `ranOnScreen` da spec, o `theRunFromTheList` e o `rowOnScreen` do robô do app) |
| 4 | 2026-12-19 | F5 (`pnpm test:e2e:mobile`) | e2e do app | a suíte inteira parou muda aos 30 min, no último arquivo: o `mobile.mjs` e o `run-e2e-local` tinham o mesmo teto, e a suíte, uma build só, passou dele com os 3 testes do plano 37 | o teto da suíte do aparelho em 45 min e o do runner em 50 ([D-65](decisions.md#f5--e2e)) | ✗ |
| 5 | 2026-12-19 | F5 (`pnpm test:e2e:mobile`) | e2e do app | 69/70: 33·S-152 — a execução importada (data de 2026-11-30) fica no fim da lista, e com a execução a mais do S-113 a linha ficou abaixo da tela, onde a `ListView` não a constrói | o `theRuns` do teste do plano 33 rola até a linha ([D-66](decisions.md#f5--e2e)) | ✗ |
| 6 | 2026-12-19 | F5 (`pnpm test:e2e:mobile`) | e2e do app | 68/70: o S-152 passou (a causa confirmada), mas o `scrollUntilVisible` pede um elemento só, e o S-151/S-153 e o S-154 têm várias execuções com o mesmo nome (`Too many elements`) | o `.first` no alvo | ✗ |
| 7 | 2026-12-19 | F5 (`pnpm test:e2e:mobile`) | e2e do app | 69/70: o `.first` lança enquanto a linha ainda não foi construída (`No element`, no S-152) | o laço de arrastar à mão até a linha existir, e o `ensureVisible` na primeira ([D-66](decisions.md#f5--e2e)) | ✗ |
| 8 | 2026-12-19 | F5 (`pnpm test:e2e:mobile`) | — | — | — | ✅ o e2e do app 70/70 (`All tests passed!`, 26 min), os 3 do plano 37 (S-112…S-114) incluídos. O daemon do Gradle 9.1.0 alheio parou sozinho às 04:46, por 180 min ocioso (o log dele diz), não por estas rodadas; elas usaram um `GRADLE_USER_HOME` próprio com cópia do cache de dependências e a limpeza desligada |
| 9 | 2026-12-19 | F5 | 7 · cobertura | `workflow-remediation-api.spec.ts` (plano 34) › "retryWithGuidance sends the text to one more fix — S-82": o `expect.poll` pelo prompt da correção estourou sob a carga do portão — fora do que a F5 tocou (nenhum fonte do backend mudou na fase) | nenhuma: passou sozinho 3× e o arquivo inteiro 6/6 (instabilidade de carga). Antes, os daemons do Gradle e do Kotlin que o `test:native` deste ciclo abriu foram parados pelos seus pids | ✗ reiniciado do portão 1 |
| 10 | 2026-12-19 | F5 | — | — | — | ✅ `pnpm verify:full` verde (portões 1-11; cobertura: 498 arquivos no limiar, 99,1 % das linhas; e2e do web 363/363), sobre a árvore do e2e do app 70/70 (ciclo 8). **Plano concluído** |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-19 | F5: [D-61](decisions.md#f5--e2e) (os dublês do SMTP e do receptor no processo do backend roteirizado, nas portas que o runner escolhe, alcançados pelas portas `/e2e/mail-double` e `/e2e/webhook-receiver`), [D-62](decisions.md#f5--e2e) (o helper da D-18 é a porta `/e2e/schedules`, a mesma para as duas suítes, gravando em milissegundos), [D-63](decisions.md#f5--e2e) (intervalo de 1 s na stack principal e 5 min na de limites; a allowlist com `webhooks:` antes do boot, sem `SIGHUP`), [D-64](decisions.md#f5--e2e) (bug do web achado pelo e2e: a execução que muda entre a leitura da tela e o primeiro `workflow.watching` ficava como lida — `staleOnOpen` na assinatura dos workflows) | o B-18 não dizia em que processo, o app não alcança o banco, a stack de limites divide o banco, e o S-107 achou a corrida | B-18…B-20, [05](../../architecture/shared/05-websocket-protocol.md) (o primeiro ack), [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) (os dublês), `web/src/shared/api/numbered-stream.ts` |
| 2026-12-18 | F4: [D-52](decisions.md#f4--clientes) (o `to` vira o tipo de campo `recipient`, ao lado do `webhook` da D-26), [D-53](decisions.md#f4--clientes) (a feature `web/src/features/delivery/`), [D-54](decisions.md#f4--clientes) (`?group=` nas Configurações, para o Email levar ao grupo das variáveis), [D-55](decisions.md#f4--clientes) (o que falta dito pelo cliente, sem campo novo), [D-56](decisions.md#f4--clientes) (a coluna Agenda, o fuso do workflow quando o relógio difere, os perdidos num diálogo; o detalhe é o editor), [D-57](decisions.md#f4--clientes) (o texto genérico do `deliveryFailed`, a linha canal: resultado, `ignoreAndContinue` e a consequência dele), [D-58](decisions.md#f4--clientes) (o controle `webhook`), [D-59](decisions.md#f4--clientes) (a tela `/mail` do app, que não tem Configurações; horários no fuso do aparelho), [D-60](decisions.md#f4--clientes) (o ritmo do teste no `shared`, contra a duplicação) | o B-15 nomeava uma pasta que é a casca, o app não tem tela de Configurações, o web não tem detalhe de workflow, e o `to` era texto puro com um conjunto conhecido | contrato (`workflow-action-field`: `webhook`, `recipient`; `x-control` no formato), [web/03](../../architecture/web/03-ui-system.md) (tabela dos tipos, registro das seções), [mobile/04](../../architecture/mobile/04-ui.md) (menu lateral), `page-never-scrolls.json`, B-15…B-17; nota em F5 |
| 2026-12-17 | [D-22](decisions.md#f0--normas-e-contrato): ajuste ao trabalho feito sem plano no mesmo dia — variáveis novas também na tela de configuração (ADR-033, regras 13 e 14), o SMTP editado em "Variáveis de ambiente", nenhuma interface nova de agenda (o editor já tem o construtor de cron e o fuso, ADR-035), os formulários das ações pelo catálogo, as seções novas no `page-never-scrolls` (regra 15); a [D-13](decisions.md#f3--agendamento) passa a recomendar o fuso opcional | pedido do usuário: conferir os planos não executados depois do trabalho sem plano de 2026-12-17, para a próxima execução não refazer nem contradizer | [README](README.md), B-02, B-03, B-11, B-12, B-15, B-16, B-18, B-19; S-04, S-69; S-115…S-117 novos |
| 2026-12-18 | As 13 decisões em aberto respondidas pelo usuário, e a [D-23](decisions.md#f1--email) nova. Contra a recomendação: email em HTML sanitizado com parte em texto e a execução no corpo e anexada (D-08, D-23); um reenvio da entrega incerta com o mesmo `Message-ID`/`Idempotency-Key` (D-16); endereço privado vale se listado, com conexão no IP resolvido e sem o campo `private` (D-10); redirecionamento seguido dentro da allowlist, até 3 saltos (D-11); o corpo completo da resposta como saída, até o teto, como campo de conteúdo (D-12) | pedido do usuário: fechar os gaps do plano em perguntas interativas | [README](README.md) (escopo, R-01, R-03, R-10 e R-11 novos), B-02, B-03, B-05, B-06, B-08, B-09, B-10, B-15, B-18; S-26, S-30, S-41, S-50, S-51, S-53, S-55, S-58, S-63, S-64, S-95, S-105, S-108; S-118…S-127 novos |
| 2026-12-18 | F3: a conferência do gap da [D-14](decisions.md#f3--agendamento) (`croner` MIT, sem dependências, as duas trocas de horário de verão), [D-45](decisions.md#f3--agendamento) (quando um horário passou com o backend desligado; o que o e2e grava), [D-46](decisions.md#f3--agendamento) (a linha avança por `UPDATE` condicional depois da chave, e não na transação dela), [D-47](decisions.md#f3--agendamento) (o dialeto do cron), [D-48](decisions.md#f3--agendamento) (`scheduleWhere`), [D-49](decisions.md#f3--agendamento) (motivos `rate` e `workspaceBusy`, os 20 na linha, central e trilha), [D-50](decisions.md#f3--agendamento) (quando o bloco chega aos clientes), [D-51](decisions.md#f3--agendamento) (o intervalo `runtime`) | o B-13 pedia o avanço na transação da chave e três motivos; a `croner` aceita mais que os 5 campos; o 04 não tinha achado para o `where` | [04](../../architecture/shared/04-errors-and-http.md) (`scheduleWhere`, motivos do `scheduleInvalid`), [05](../../architecture/shared/05-websocket-protocol.md) (o bloco), [03-modules](../../architecture/backend/03-modules.md), contrato (`workflow-schedule-miss`), B-11…B-14; notas em F4 e F5 |
| 2026-12-18 | F2: [D-36](decisions.md#f2--webhook) (o `404` do S-63 segue a norma do 04: `deliveryFailed` `status`), [D-37](decisions.md#f2--webhook) (`users` ausente recusa, `[]` é ninguém), [D-38](decisions.md#f2--webhook) (`node:http`/`node:https` com o `lookup` preso, em vez do `undici`, que não é dependência), [D-39](decisions.md#f2--webhook) (a resposta guardada com a entrega, migration `0058`), [D-40](decisions.md#f2--webhook) (o corpo em JSON: entre aspas texto escapado, fora o valor; `webhookBodyNotJson`), [D-41](decisions.md#f2--webhook) (cabeçalhos: arquivo relativo à allowlist, nomes reservados, arquivo ilegível recusa), [D-42](decisions.md#f2--webhook) (o que lê o `body`, e a cerca no prompt), [D-43](decisions.md#f2--webhook) (tempo da chamada inteira, TLS `unreachable`, chave, faixas recusadas), [D-44](decisions.md#f2--webhook) (onde mora cada peça) | o plano fixava o quê; o S-63 e o 04 divergiam, o B-08 e o S-42 também, e o `undici` do B-09 não estava no backend | [04](../../architecture/shared/04-errors-and-http.md) (`webhookBodyNotJson`), [03-modules](../../architecture/backend/03-modules.md), B-08, B-09, B-10; S-42, S-63; `x-route` de `http/webhook-allowlist` |
| 2026-12-18 | F1: a conferência do gap da [D-06](decisions.md#f1--email) (`nodemailer` MIT-0, sem dependências, `requireTLS`) e da [D-23](decisions.md#f1--email) (cadeia `unified`, MIT, só 5 pacotes novos); [D-29](decisions.md#f1--email) (o `outcome` de cada falha do SMTP), [D-30](decisions.md#f1--email) (`503 mail.error.sendFailed` no email de teste), [D-31](decisions.md#f1--email) (`last_test_at` e o `MailAddressModule` sem ciclo), [D-32](decisions.md#f1--email) (o passo de `email.send` agido de novo no boot, o reenvio único pelo `DeliveryLedger`), [D-33](decisions.md#f1--email) (`ignoreAndContinue` como marca na posição), [D-34](decisions.md#f1--email) (o que é campo de conteúdo), [D-35](decisions.md#f1--email) (o check `mail` e os textos do web e do app que ele pede já na F1) | o plano fixava o quê e não o como; o 04 e o 03 não cobriam a falha do servidor no email de teste nem o `transient` | [04](../../architecture/shared/04-errors-and-http.md) (motivo `HEALTH_MAIL_PASSWORD_UNREADABLE`, `mail.error.sendFailed`), B-04…B-07, `x-route` de `http/mail-status` |
| 2026-12-18 | F0: [D-24](decisions.md#f0--normas-e-contrato) (o que o 32 oferece e como cada fase encaixa), [D-25](decisions.md#f0--normas-e-contrato) (o contrato: `http/` em vez de `responses/`, `x-route` com a rota, cabeçalhos como lista de nomes, o bloco `schedule` opcional com a mudança `rescheduled`, `deliveryFailed` em `params`, `method` `POST`·`PUT`, `includeContent` no `webhook.call`), [D-26](decisions.md#f0--normas-e-contrato) (a `url` do webhook como tipo de campo novo na F4), [D-27](decisions.md#f0--normas-e-contrato) (as variáveis entram já, como `unread`, e cada fase as liga com o consumidor; o intervalo do agendamento no grupo Workflows), [D-28](decisions.md#f1--email) (o idioma do disparo e da ativação, gravados na F1). A ADR-031 estava livre e foi usada | a F0 confere o 32 antes de emendar (R-06), e fixa o contrato e as variáveis para F1, F2 e F3 correrem em paralelo | [README](README.md) (árvore, R-06), B-02, B-03, B-06, B-13, B-16; S-03, S-04; notas em F1…F4 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-06 | Dependência do plano 32 | ✅ mitigado | Conferido em 2026-12-18, na B-01: o registro de ações (`WorkflowActionRegistry`), o disparo idempotente (`WorkflowTriggers.onFact` → `WorkflowAdmission.admit`, chave de `workflow_trigger_keys`) e o gancho de ativação (`WorkflowActivations`) existem; o registro de validadores por ação, a visita no `ActionContext` e o idioma gravado não — [D-24](decisions.md#f0--normas-e-contrato), [D-28](decisions.md#f1--email) |
| R-08 | Idioma do email numa execução sem cliente | ✅ mitigado | A F1 grava o idioma do disparo manual em `workflow_runs.locale` e o da ativação em `workflow_activations.locale` (migration `0057`); a admissão usa o da ativação numa execução sem clique, e o texto do backend sai nele, ou em `en` (S-27, [D-28](decisions.md#f1--email)) |
| R-02 | Email como canal de vazamento | ✅ mitigado | Destinatário só o dono (validado ao salvar e ao executar), conteúdo só com `includeContent`, trilha sem corpo nem endereço (S-20…S-25, S-35) |
| R-11 | HTML do email como superfície de injeção | ✅ mitigado | Markdown sem HTML cru e sanitizador de lista permitida, parte `text/plain` junto (S-118, S-119, [D-23](decisions.md#f1--email)) |
| R-05 | Backend desligado e a rotina não roda sem ninguém saber | ✅ mitigado | A F3 pula e registra o horário de antes do boot, de uma linha não olhada por três intervalos e um minuto, ou vencido junto com outro — na linha (os 20 mais novos), na trilha e na central ([D-45](decisions.md#f3--agendamento), [D-49](decisions.md#f3--agendamento)); a tela que os mostra é da F4 |
| R-01 | SSRF pelo webhook, inclusive por *rebinding* | ✅ mitigado | A F2 casa a `url` com uma entrada do dono (origem exata, caminho normalizado), resolve o nome uma vez e conecta nesse IP pelo `lookup` preso, recusa sempre `0.0.0.0/8`, `::`, multicast e broadcast, aceita `http` só em loopback, refaz tudo a cada salto (3 no máximo) e tira os cabeçalhos numa origem nova (S-48…S-56, S-120…S-122). Aceito: um nome listado cujo DNS aponte para dentro é chamado ([D-10](decisions.md#f2--webhook)) |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).
