# Plano 37 — Email, webhook e agendamento

**Objetivo:** um workflow manda o resumo de uma execução para o email do próprio usuário, chama um
webhook de uma lista permitida pela instalação e dispara sozinho num horário — sem que nenhuma das
três coisas vire canal de vazamento, de SSRF ou de execução que ninguém viu.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```

**Depende de:** [plano 32 — Motor e persistência](../32-workflow-engine/README.md) (o módulo
`workflow`, os gatilhos, a validação semântica, o catálogo de erros e remediações, a ativação por
versão, a chave de idempotência do disparo) e [plano 33 — Exportar e importar execuções](../33-workflow-run-exchange/README.md)
(a renderização em Markdown da execução, que o `email.send` com `includeContent` anexa, e a decisão
de i18n do backend para texto gerado). Reaproveita, sem mudar, o despacho de push com retry do
[plano 05](../05-hardening-operations/README.md), a saúde da instalação do
[plano 18](../18-logs-and-diagnostics/README.md) e o arquivo de allowlist do
[plano 01](../01-live-session/README.md) (com as seções do [12](../12-integrated-terminal/README.md)
e do [29](../29-marketplace-external-sources/README.md)).

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §6.4
(gatilho `schedule`), §6.5 (ações `email.send` e `webhook.call`), §6.10 (validação semântica),
§11.3 (erro `deliveryFailed`), §14 (notificações e email), §15.2 (destinos verificados), §17.3 (o
Markdown da execução) e as decisões D-03, D-06, D-11 e D-13 de lá. A proposta é o **porquê**; este
plano é o contrato. Onde os dois divergem, vale o plano, e a divergência está em
[decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

Os planos 31 a 36 deixam o trabalho rodar sozinho e avisar pelo push e pela central. Faltam três
saídas e uma entrada que a proposta pede desde o primeiro dia: o **resumo por email** ao fim de um
trabalho longo (UC-09), a **chamada a um sistema de fora** (CI, chat da equipe) e a **rotina
agendada** (UC-11). As três têm em comum o que as torna perigosas: são o primeiro ponto em que o
produto fala, por conta própria, com o mundo fora da máquina — ou age sem que ninguém tenha clicado.

O que já existe e decide a forma do plano:

| O que existe | Onde | Efeito neste plano |
|---|---|---|
| O token só entra com `email` e `email_verified: true` ([08-authentication](../../architecture/shared/08-authentication.md)) | `backend/src/adapter/outbound/identity/oidc-token-verifier.adapter.ts` (`requireVerifiedEmail`) | o endereço que o provedor de identidade verificou já chega a cada requisição — mas **não é guardado** (o `Principal` não o carrega). Guardá-lo é o que define "destinatário verificado" sem inventar um fluxo de verificação ([D-07](decisions.md#f1--email)) |
| Retry do push: 3 tentativas, exponencial com jitter, `Retry-After` manda | `backend/src/application/notification/push-dispatcher.ts` (`PUSH_RETRY`, `retryDelayMs`) | email e webhook usam a **mesma** política, extraída para `application/shared`, em vez de uma terceira fórmula |
| Push sem configuração não derruba o boot e responde `SERVICE_UNAVAILABLE` | `push-not-configured.error.ts`, `runtime.checks.ts` (check `push`) | o email segue o mesmo desenho: falta de SMTP é estado, não erro de boot, e aparece na saúde |
| Push de teste limitado (`RATE_LIMITED`, `scope: 'testPush'`) | `test-push-throttle.ts` | o email de teste é limitado do mesmo jeito (`scope: 'testMail'`) |
| Arquivo de allowlist com seções (`roots`, `terminal`, `marketplaces`), recarregado só por pedido explícito | `infra/workspace-allowlist*.yaml`, `backend/src/infrastructure/config/workspace-allowlist.ts` | os destinos de webhook ficam numa seção nova desse arquivo: mudar exige acesso à máquina, e os segredos dos cabeçalhos ficam em arquivos ao lado, nunca no workflow ([D-09](decisions.md#f2--webhook)) |
| `PeriodicJob` re-armado pelo `Scheduler` | `backend/src/infrastructure/jobs/periodic-job.ts` | o agendamento é um job desses, sobre horários gravados no banco — não um timer por workflow |
| Um dublê do provedor de push no stack de e2e | `scripts/lib/stack.mjs` (`pushProviderDouble`) | o e2e ganha um dublê de SMTP e um receptor de webhook no mesmo lugar |

Quatro escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **O destinatário é sempre o próprio usuário** | o email é o canal de saída de conteúdo do projeto. Restrito ao endereço que o provedor de identidade verificou, uma injeção de prompt que convença uma sessão a "mandar o diff para fulano" não tem para onde mandar ([proposta §15.2](../../discovery/02-workflow-de-sessoes.md)) |
| **O webhook só alcança o que a instalação lista**, e o segredo dele mora no servidor | o workflow é texto que se exporta, importa e compartilha ([plano 32](../32-workflow-engine/README.md)); um token de API dentro dele vazaria na primeira exportação. A URL no workflow é só uma referência à entrada da allowlist |
| **Conteúdo só sai com `includeContent: true`** | a regra D-03 da proposta, verificada na validação: interpolar campo de conteúdo (`text`, `lastMessage`, `summary`, `details`) em `email.send` ou `webhook.call` sem a opção é workflow inválido |
| **Horário perdido é pulado e registrado** (proposta D-11) | executar de uma vez, ao religar, três rotinas atrasadas que ninguém esperava é o pior momento para o trabalho sair sozinho |

---

## Escopo

### Entra

| | |
|---|---|
| Normas (03-modules, 04-errors-and-http, 05-websocket-protocol, 08-authentication, 13-environment-variables), a ADR do canal de email, o contrato e as variáveis novas | F0 |
| O endereço verificado guardado; a porta `MailSender` com o adapter SMTP genérico; a ação `email.send` com validação, renderização em HTML sanitizado com a parte em texto, idempotência, um reenvio da entrega incerta, retry e `deliveryFailed`; email de teste, estado e saúde | F1 |
| A seção `webhooks:` da allowlist, com segredos em arquivo; a porta `WebhookCaller` com HTTPS, conexão no IP resolvido, redirecionamento só dentro da allowlist (3 saltos), teto de tempo e de resposta; a ação `webhook.call`, que devolve o corpo como conteúdo | F2 |
| O gatilho `schedule`: cron e fuso validados, próximo horário gravado na ativação, o job que dispara, horário perdido registrado e avisado, a frequência presa ao `maxRunsPerHour` | F3 |
| Web e app: o email em Configurações, a lista de webhooks permitidos, o próximo horário e os perdidos na tela do workflow, as remediações de `deliveryFailed` | F4 |
| E2E com dublê de SMTP, receptor de webhook e horário semeado no banco, no web e no app | F5 |

### Não entra

- **Destinatário que não é o próprio usuário**, lista de endereços extras verificados por código, ou
  email para um grupo ([D-07](decisions.md#f1--email)).
- **API de provedor de email** (fora o SMTP genérico) — proposta D-06.
- **Webhook de entrada** e email recebido como gatilho — dependem do backend exposto, que é do
  [plano 20](../20-dev-public/README.md) (proposta §23).
- **Assinatura HMAC do corpo do webhook** e cabeçalhos montados pelo workflow — só os cabeçalhos
  fixos da entrada da allowlist.
- **O corpo da resposta do webhook acima do teto** `RC_WEBHOOK_MAX_RESPONSE_BYTES` — falha, nunca é truncado ([D-12](decisions.md#f2--webhook)).
- **Catch-up de horários perdidos** (proposta D-11) e agendamento com segundos ([D-13](decisions.md#f3--agendamento)).
- **Editar a allowlist de webhooks pela UI** — a tela só lista; mudar é no arquivo ([D-09](decisions.md#f2--webhook)).
- O **formulário visual** de `email.send`, `webhook.call` e `schedule` no canvas — nasce sozinho do
  catálogo que o backend deriva do schema das ações daqui
  ([ADR-035](../../architecture/shared/00-decisions.md#adr-035--o-formulário-do-editor-de-workflow-é-desenhado-pelo-tipo-de-cada-campo-até-o-fim)),
  e o gatilho `schedule` já tem, desde 2026-12-17, o construtor de agenda e o fuso no editor. Este
  plano só acrescenta os valores por campo e o próximo horário calculado (B-16, [D-22](decisions.md#f0--normas-e-contrato)).
- Um **formulário de SMTP** nas Configurações — as variáveis dele se editam na seção "Variáveis de
  ambiente" ([ADR-033](../../architecture/shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou)).

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: **F1, F2 e F3** dependem só da F0, e podem correr em qualquer ordem
entre si; a F4 depende das três.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | normas emendadas, ADR do email, schemas e tipos gerados, variáveis documentadas | B-01…B-03 | ✅ |
| F1 | [Email](F1-mail.md) | endereço verificado, `MailSender` SMTP, `email.send`, entregas idempotentes, email de teste, saúde | B-04…B-07 | ✅ |
| F2 | [Webhook](F2-webhook.md) | allowlist com segredos, `WebhookCaller` endurecido, `webhook.call` | B-08…B-10 | ✅ |
| F3 | [Agendamento](F3-schedule.md) | cron e fuso, horários gravados, o job, horário perdido | B-11…B-14 | ✅ |
| F4 | [Clientes](F4-clients.md) | Configurações → Email e Webhooks, horário na tela do workflow, remediações, no web e no app | B-15…B-17 | ✅ |
| F5 | [E2E](F5-e2e.md) | dublês no stack, e tudo acima pela porta do usuário, no web e no app | B-18…B-20 | 🔲 |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| As normas dizem o que é o canal de email, o webhook e o agendamento, e o contrato os carrega igual nas três pontas | B-01, B-02 | [03-modules](../../architecture/backend/03-modules.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) · [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [00-decisions](../../architecture/shared/00-decisions.md) | S-01…S-03 |
| Toda variável nova é documentada nos dois lugares e aparece na tela de configuração (regras 13 e 14) | B-03 | [13-environment-variables](../../architecture/shared/13-environment-variables.md) · [14-installation-settings](../../architecture/shared/14-installation-settings.md) | S-04 |
| O endereço verificado pelo provedor é guardado e é o único destinatário | B-04 | [08-authentication](../../architecture/shared/08-authentication.md) · [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-05…S-10 |
| O SMTP genérico manda, sem derrubar o boot quando falta | B-05 | [03-modules](../../architecture/backend/03-modules.md) · [shared/03-logging](../../architecture/shared/03-logging.md) | S-11…S-18 |
| `email.send` valida, renderiza, entrega uma vez e falha com remediação | B-06 | [proposta §14](../../discovery/02-workflow-de-sessoes.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-19…S-35 |
| Email de teste, estado e saúde | B-07 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-36…S-40 |
| A allowlist de webhooks com segredos que nunca saem | B-08 | [08-authentication](../../architecture/shared/08-authentication.md) | S-41…S-47 |
| O chamador HTTP não vira SSRF | B-09 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-48…S-58 |
| `webhook.call` valida, chama uma vez e falha com remediação | B-10 | [proposta §6.5](../../discovery/02-workflow-de-sessoes.md) | S-59…S-67 |
| O cron e o fuso viram horários certos, inclusive na troca de horário de verão | B-11 | [proposta §6.4](../../discovery/02-workflow-de-sessoes.md) | S-68…S-75, S-115 |
| Ativar grava o próximo horário; desativar e versão nova o refazem | B-12 | [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-76…S-80 |
| O job dispara uma vez por horário, e o horário perdido é registrado e avisado | B-13 | [proposta §8.4, §8.5](../../discovery/02-workflow-de-sessoes.md) | S-81…S-90 |
| O horário e os perdidos chegam aos clientes | B-14 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-91, S-92 |
| O web mostra email, webhooks, horário e remediações | B-15, B-16 | [web/03-ui-system](../../architecture/web/03-ui-system.md) · [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-93…S-99, S-116 |
| O app mostra horário, perdidos, email e remediações | B-17 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-100…S-103 |
| Tudo pela porta do usuário, nas duas pontas | B-18…B-20 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-104…S-114, S-117 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
packages/contracts/schema/
├── http/mail-status.schema.json                  endereço em uso, configurado ou não
├── http/webhook-allowlist.schema.json            as entradas, sem segredo (D-25)
├── definitions/workflow-schedule*.schema.json    o bloco schedule e um horário perdido
└── (emendas nos schemas do plano 32)             schedule no workflow; deliveryFailed e as remediações
backend/src/
├── domain/workflow/services/schedule.ts           próximo horário, fuso, frequência (puro)
├── domain/workflow/services/delivery-content.ts   a regra do includeContent (pura)
├── application/shared/retry-policy.ts             a política do push, extraída
├── application/mail/                              MailSender (porta), status, email de teste, UserAddressBook
├── application/workflow/actions/                  email-send, webhook-call
├── application/workflow/ports/webhook-caller.port.ts
├── adapter/outbound/mail/smtp-mail.adapter.ts
├── adapter/outbound/webhook/http-webhook.adapter.ts
├── adapter/outbound/health/runtime.checks.ts      + check `mail`
├── infrastructure/config/workspace-allowlist.ts   + seção `webhooks:`
├── infrastructure/jobs/workflow-schedule.job.ts
└── infrastructure/database/migrations/            user_mail_addresses, workflow_deliveries, workflow_schedules
web/src/features/settings/                        Email e Webhooks
web/src/features/workflow/                        horário, perdidos, remediação de entrega
mobile/lib/features/workflow/                     os mesmos, no app
scripts/lib/stack.mjs                             mailProviderDouble, webhookReceiverDouble
e2e/specs/workflow-mail-webhook-schedule.spec.ts
```

Os caminhos dentro de `workflow/` seguem a estrutura que o [plano 32](../32-workflow-engine/README.md)
criar; onde ele fixar outro nome, vale o dele.

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **SSRF pelo webhook**, inclusive por DNS que muda entre a validação e a chamada (*rebinding*). Mitigação: allowlist por origem e prefixo de caminho, resolução feita uma vez e conexão no IP resolvido, a checagem refeita a cada salto de redirecionamento, no máximo 3 ([D-10](decisions.md#f2--webhook), [D-11](decisions.md#f2--webhook)), com cenários (S-50…S-55, S-120…S-122). Aceito em 2026-12-18: endereço privado é alcançável quando a entrada o lista — o nome listado cujo DNS aponte para dentro é chamado. Mitigado em 2026-12-18 (F2): o `lookup` preso ao endereço checado, a checagem a cada salto e os cabeçalhos só na origem da entrada (S-48…S-56, S-120…S-122) | **mitigado** |
| R-02 | **Email como canal de vazamento** de conteúdo do projeto. Mitigação: destinatário só o próprio usuário ([D-07](decisions.md#f1--email)), conteúdo só com `includeContent` (S-24, S-25), auditoria de todo envio sem o corpo. Mitigado em 2026-12-18 (F1): `to` só `me` ou o endereço do dono, validado ao salvar e de novo ao executar; o conteúdo só com `includeContent`; a trilha `workflow.delivered` sem corpo nem endereço (S-20…S-25, S-35) | **mitigado** |
| R-03 | **Envio incerto**: o backend cai entre o SMTP aceitar e a entrega ser gravada, e o retry duplica o email. Mitigação: grava `sending` antes, com o `Message-ID`/`Idempotency-Key`; na volta reenvia **uma** vez com a mesma chave e, se ficar incerto de novo, para em `deliveryFailed` ([D-16](decisions.md#f1--email)). Aceito em 2026-12-18: o email pode chegar duas vezes | **aberto** |
| R-04 | **Horário de verão e fuso** disparando duas vezes ou nenhuma. Mitigação: cálculo puro com fuso IANA, cenários das duas trocas (S-71, S-72) | **aberto** |
| R-05 | **Backend desligado** e a rotina das 9h não roda sem ninguém saber. Mitigação: o perdido é registrado, aparece na tela e gera aviso na central (S-84, S-85). Mitigado em 2026-12-18 (F3, [D-45](decisions.md#f3--agendamento), [D-49](decisions.md#f3--agendamento)): o horário de antes do boot, de uma linha que o job não olhou, ou vencido junto com outro é pulado e registrado na linha (os 20 mais novos), na trilha e na central; a tela é da F4 | **mitigado** |
| R-06 | **Dependência do plano 32** em três pontos que ele precisa oferecer: o registro de validadores por ação, o caminho de disparo com `eventId` idempotente e o gancho de ativação. Mitigação: a F0 confere o que o 32 entregou antes de começar; o que faltar vira decisão aqui, não remendo no 32. Conferido em 2026-12-18: o registro de ações, o disparo e a ativação existem; o registro de validadores por ação e o idioma gravado não — como cada fase encaixa, na [D-24](decisions.md#f0--normas-e-contrato) e na [D-28](decisions.md#f1--email) | **mitigado** |
| R-07 | **Segredo de cabeçalho em log, em erro ou na exportação.** Mitigação: o segredo só existe no adapter; o log diz o nome do cabeçalho; a rota da allowlist não o devolve (S-45, S-46) | **aberto** |
| R-08 | **Idioma do email gerado** numa execução sem cliente (agendada). Depende de o 32 gravar o idioma no disparo e na ativação ([D-21](decisions.md#f1--email)). Mitigado em 2026-12-18 (F1, [D-28](decisions.md#f1--email)): o disparo manual grava o idioma do pedido em `workflow_runs.locale`, a ativação grava o seu em `workflow_activations.locale`, e a admissão usa o da ativação numa execução sem clique (S-27) | **mitigado** |
| R-09 | **Fixtures com forma de segredo** (senha SMTP do dublê, token de webhook) reprovando o gitleaks do portão 7. Mitigação: valores fake na allowlist do gitleaks, na mesma mudança (B-18) | **aberto** |
| R-10 | **Corpo de resposta de webhook como injeção de prompt** ([D-12](decisions.md#f2--webhook)): um terceiro escreve o texto que o workflow pode levar a uma sessão. Mitigação: o corpo é campo de conteúdo (só com `includeContent: true` no passo que o usa) e entra no prompt cercado e rotulado como dado externo (S-123…S-125) | **aberto** |
| R-11 | **HTML do email como superfície de injeção** ([D-08](decisions.md#f1--email)): texto de uma sessão vira HTML num cliente de email. Mitigação: Markdown sem HTML cru, sanitizador de lista permitida, sem imagem remota, parte `text/plain` junto (S-118, S-119). Mitigado em 2026-12-18 (F1, [D-23](decisions.md#f1--email)): `remark-rehype` sem `allowDangerousHtml` e `rehype-sanitize` com o esquema estreitado; provado contra script, imagem, estilo, evento, iframe, formulário e link `javascript:` (S-118, S-119) | **mitigado** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.
