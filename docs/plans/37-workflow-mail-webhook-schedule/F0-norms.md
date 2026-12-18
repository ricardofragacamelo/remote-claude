# F0 — Normas e contrato

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [plano 32](../32-workflow-engine/README.md) e [plano 33](../33-workflow-run-exchange/README.md)
concluídos, e das decisões da [F0](decisions.md#f0--normas-e-contrato) (todas ✅).
**Entrega:** as normas dizem o que é o canal de email, o webhook e o agendamento; a ADR registra o
SMTP genérico; o contrato gerado carrega os campos novos igual em TypeScript e Dart; as variáveis
novas estão no `.env.example` e no catálogo.

**Por quê primeiro:** as três fases seguintes correm em paralelo entre si, e só podem fazê-lo se o
contrato e os códigos de erro estiverem fixos antes — senão cada uma emenda o mesmo schema do
plano 32 por um lado.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — Normas e ADR ✅

Antes de emendar, conferir o que o [plano 32](../32-workflow-engine/README.md) entregou e onde
(R-06): o registro de validadores por ação, o caminho de disparo com `eventId`, o gancho de
ativação, e onde o idioma do disparo é gravado (D-21). O que faltar vira decisão nova neste plano.
**Conferido em 2026-12-18:** o que existe, onde, e como cada fase encaixa está na
[D-24](decisions.md#f0--normas-e-contrato); o idioma, que o 32 não grava, na [D-28](decisions.md#f1--email).

Emendas, cada uma apontando para a fase que a implementa:

- [backend/03-modules](../../architecture/backend/03-modules.md): o módulo `mail` (porta
  `MailSender`, adapter SMTP, `UserAddressBook`); a porta `WebhookCaller` do `workflow`; o job do
  agendamento; quem chama quem — `workflow` chama `mail` por porta, nunca o contrário.
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): `SERVICE_UNAVAILABLE` para
  email não configurado (o mesmo código do push), `MAIL_NO_ADDRESS` (`409`) para o usuário sem
  endereço registrado, `RATE_LIMITED` com `params.scope: 'testMail'`, e os
  `details[]` novos da validação do workflow (`recipientNotVerified`, `mailNotConfigured`,
  `webhookNotAllowed`, `contentWithoutOptIn`, `scheduleInvalid`, `scheduleTooFrequent`).
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): o bloco `schedule` do
  workflow (próximo, último, perdidos) no `GET` e no `workflow.definitionChanged`; o `kind`
  `deliveryFailed` e a remediação `ignoreAndContinue` ([D-17](decisions.md#f0--normas-e-contrato))
  nos eventos de execução.
- [08-authentication](../../architecture/shared/08-authentication.md): o endereço verificado do token
  passa a ser **guardado**, para um uso só — ser o destinatário do próprio usuário — e o que acontece
  quando o provedor deixa de afirmá-lo ([D-07](decisions.md#f1--email)).
- [00-decisions](../../architecture/shared/00-decisions.md): **ADR-031** (reservada em 2026-12-06 na reconciliação dos planos 31…37, pela ordem de execução: 32 → ADR-027, 33 → ADR-028, 36 → ADR-029, 35 → ADR-030, 37 → ADR-031) — "Email por SMTP genérico, só para o próprio usuário": a escolha (proposta
  D-06), o destinatário restrito, o conteúdo por opção, o corpo em HTML sanitizado com a parte em texto ([D-08](decisions.md#f1--email)), e o que fica fora (API de provedor).
- A proposta de workflow ganha, no §14, um apontamento para este plano.

### B-02 — Contrato ✅

Em `packages/contracts/schema/`:

- respostas novas: `mail-status` (`configured`, `address` — o endereço em uso ou nenhum —,
  `lastTestAt`) e `webhook-allowlist` (rótulo, origem, prefixo de caminho, os **nomes** dos
  cabeçalhos fixos, nunca os valores) — em `http/`, com o `x-route` entrando com a rota
  ([D-25](decisions.md#f0--normas-e-contrato));
- o schema das ações `email.send` e `webhook.call` e do gatilho `schedule` já nasce no 32
  ([32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow)), recusado como
  `actionUnavailable`/`triggerUnavailable` até aqui: esta fase confere a forma contra o que o plano
  implementa e a emenda, de forma aditiva, onde mudar;
- emendas nos schemas do plano 32: o bloco `schedule` no workflow (`cron`, `timezone`,
  `nextFireAt`, `lastFiredAt`, `missed[]` com o horário e o motivo); o `deliveryFailed` no catálogo
  de `kind` de erro, com `details` (`channel`: `mail`·`webhook`; `outcome`: `refused`·`unreachable`·`unknown`·`timeout`·`status`·`refusedByPolicy`·`responseTooLarge`);
  a remediação `ignoreAndContinue`; a saída do `webhook.call` (`status`, `ok`, `body`) e o
  `includeContent` também em `session.start` e `session.prompt` ([D-12](decisions.md#f2--webhook)).

`pnpm contracts:generate`, `pnpm contracts:check` limpo; se algum frame type mudar, o
`test/unit/contracts-guards.spec.mjs` da raiz acompanha. O schema das ações é o que o
[plano 36](../36-workflow-visual-editor/README.md) usa para gerar o formulário do nó — por isso
cada campo leva `description`. Desde 2026-12-17 o formulário é desenhado pelo `type` de cada campo,
que o backend deriva do schema ([ADR-035](../../architecture/shared/00-decisions.md#adr-035--o-formulário-do-editor-de-workflow-é-desenhado-pelo-tipo-de-cada-campo-até-o-fim),
[D-22](decisions.md#f0--normas-e-contrato)): `subject` e `body` levam o `x-control` de texto longo
com template, e a `url` do webhook recebe do catálogo, por campo, as entradas que o usuário pode usar.
Um tipo de campo novo segue a regra 7 de [web/03](../../architecture/web/03-ui-system.md#formulários-do-editor-de-workflow).

### B-03 — Variáveis de ambiente e textos ✅

No `.env.example`, cada uma com o comentário do que faz, e `pnpm env:docs` no mesmo commit (regra 13
do AGENTS.md):

- `RC_MAIL_SMTP_HOST`, `RC_MAIL_SMTP_PORT`, `RC_MAIL_SMTP_SECURITY` (`tls`·`starttls`·`none`, este só
  aceito para `localhost` — o dublê do e2e), `RC_MAIL_SMTP_USER`, `RC_MAIL_SMTP_PASSWORD_FILE`,
  `RC_MAIL_FROM`. Sem `RC_MAIL_SMTP_HOST`, o email está desligado e o boot segue.
- `RC_WEBHOOK_TIMEOUT_MS` e `RC_WEBHOOK_MAX_RESPONSE_BYTES` (padrão 1 MiB; acima dele o passo falha
  com `responseTooLarge`, [D-12](decisions.md#f2--webhook)), com padrão.
- `RC_WORKFLOW_SCHEDULE_TICK_MS`, o intervalo do job (padrão 30 s; o stack de e2e usa um curto), no
  grupo Workflows.

As nove entram já na tela, como `file` com o motivo `unread`, e cada fase que traz o consumidor põe o
esquema e a classe definitiva ([D-27](decisions.md#f0--normas-e-contrato)).

Cada uma também aparece na tela de configuração (regra 14 do AGENTS,
[ADR-033](../../architecture/shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou),
[D-22](decisions.md#f0--normas-e-contrato)), pelo
[checklist da variável nova](../../architecture/shared/14-installation-settings.md#criar-uma-variável-nova):
o grupo próprio "Email e webhooks" no `.env.example` (título e explicação do grupo nos dois idiomas),
a entrada no catálogo do backend na mesma posição, a classe (`restart` para o SMTP; `runtime` para
`RC_WEBHOOK_*` e o intervalo só se cada consumidor ler o valor vivo, com o teste da troca valendo sem
reiniciar), a validação no esquema do `loadConfig` com mínimo, máximo e padrão, e o nome legível, o
"para que serve" e o "o que muda no sistema" em `en` e `pt-BR`. Nenhuma é `secret`: a senha e os
cabeçalhos secretos ficam em arquivo, e o caminho não é segredo — se algum dia uma variável carregar
o segredo em si, ela é `secret` e entra no `NEVER_ON_COMMAND_LINE` de `scripts/lib/backend-settings.mjs`.

As chaves de i18n e ARB são desenhadas aqui e **entram com o código que as usa** (lição do
[plano 24 · D-33](../24-structured-questions/decisions.md#f0--normas-e-contrato)): as do push e da
central na F1/F3, as do web e do app na F4. O `pnpm i18n:check` de cada fase prova que nenhuma ficou
órfã.

---

## Cenários cobertos

S-01…S-04.

---

## Critério de conclusão

```bash
pnpm verify
```
