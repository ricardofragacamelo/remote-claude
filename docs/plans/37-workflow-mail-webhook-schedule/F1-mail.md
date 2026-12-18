# F1 — Email

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F1](decisions.md#f1--email): D-06, D-07, D-08,
D-16, D-21 e D-23 (todas ✅ em 2026-12-18).
**Entrega:** um workflow com `email.send` manda ao próprio usuário um email em HTML sanitizado, com a
parte em texto junto — e, quando pede `includeContent`, o Markdown da execução no corpo e anexado —,
uma vez por passo e visita (com um reenvio só da entrega incerta), com retry nas
falhas passageiras e um `deliveryFailed` remediável nas outras. Sem SMTP configurado, nada quebra:
o workflow que usa email é inválido, e a saúde diz por quê.

**Desde a F0 (2026-12-18):** a validação encaixa por helper do domínio e campos novos do
`InstallationSnapshot`, e a ação entra no `WORKFLOW_AVAILABILITY` junto com o executor; o `ActionContext`
ganha a visita; `ignoreAndContinue` entra em `run-error.value-object.ts` ([D-24](decisions.md#f0--normas-e-contrato)).
O idioma do disparo e o da ativação são gravados aqui ([D-28](decisions.md#f1--email)). As `RC_MAIL_*`
saem do `unread` com o esquema e a classe `restart` ([D-27](decisions.md#f0--normas-e-contrato)); o
`x-route` de `http/mail-status` entra com a rota ([D-25](decisions.md#f0--normas-e-contrato)); o motivo
do check `mail` entra na tabela de motivos do [04](../../architecture/shared/04-errors-and-http.md#motivos-de-check)
junto com o `HEALTH_REASONS`.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-04 — O endereço verificado do usuário ✅

O backend já recusa token sem `email` ou com `email_verified` diferente de `true`
(`requireVerifiedEmail`, em `backend/src/adapter/outbound/identity/oidc-token-verifier.adapter.ts`),
mas o endereço não passa daquela linha: o `Principal` não o carrega e nada o guarda.

- O verificador passa o endereço adiante (no resultado da verificação, não no `Principal`, que é
  do terminal).
- Porta `UserAddressBook` em `application/mail/ports/`, com `record(userId, address, at)` e
  `current(userId)`; adapter no banco, migration nova (`user_mail_addresses`: `user_id` chave,
  `address`, `verified_by` = `identity-provider`, `first_seen_at`, `last_seen_at`).
- Grava **só quando muda**, com uma leitura em memória por usuário — não um `UPDATE` por requisição.
- O endereço que o provedor deixou de afirmar deixa de valer: `current` é sempre o do token mais
  recente ([D-07](decisions.md#f1--email)). Log `debug` do registro com o `userId` e um hash curto do
  endereço, nunca o endereço.

Teste unit do "só quando muda" e da troca de endereço; integração com o banco.

### B-05 — `MailSender` e o adapter SMTP ✅

- Porta `MailSender` em `application/mail/ports/`: `send(message)`, com `message` = de, para,
  `Message-ID` (gerado por quem chama, para o reenvio da [D-16](decisions.md#f1--email) repetir o
  mesmo), assunto, corpo em texto e em HTML (`multipart/alternative`) e anexos (nome, tipo, bytes); devolve `accepted` ou um resultado tipado
  (`refused` para `5xx`, `unreachable`/`timeout`/`transient` para conexão e `4xx`).
- Primeiro, a conferência do gap da [D-06](decisions.md#f1--email) (licença, dependências, tamanho,
  `STARTTLS`); depois o adapter `adapter/outbound/mail/smtp-mail.adapter.ts` com `nodemailer`; configuração lida e validada em
  `infrastructure/config/environment.ts` (as variáveis da B-03), a senha lida do arquivo na
  primeira utilização, como a credencial do push (`push-credentials.ts`). `none` como segurança só
  para `localhost`.
- **Sem configuração, o boot segue**: o módulo registra um `MailSender` que responde
  `SERVICE_UNAVAILABLE`, como o push faz.
- O assunto é saneado (sem `\r`/`\n` — injeção de cabeçalho) e todo tamanho tem teto (assunto,
  corpo, anexo).
- A política de retry do push (`PUSH_RETRY`, `retryDelayMs` em
  `backend/src/application/notification/push-dispatcher.ts`) é **extraída** para
  `application/shared/retry-policy.ts` e usada pelos dois, sem mudar o comportamento do push
  (os testes do push continuam verdes sem edição de expectativa).
- Log `debug` da borda: destino em hash, tamanho, código de resposta, duração; nunca assunto ou
  corpo ([shared/03-logging](../../architecture/shared/03-logging.md)).

Unit com o transporte dublado; integração contra um servidor SMTP de teste em processo.

### B-06 — A ação `email.send` ✅

No módulo `workflow`, no ponto de extensão de ações e de validação que o
[plano 32](../32-workflow-engine/README.md) oferece:

- **Validação semântica** (proposta §6.10): `to` é `me` (padrão) ou o endereço atual do usuário
  dono do workflow — outro qualquer é `recipientNotVerified`; email desligado é `mailNotConfigured`;
  interpolar campo de conteúdo (`text`, `lastMessage`, `summary`, `details`, a nota de passagem) sem
  `includeContent: true` é `contentWithoutOptIn` ([D-03](decisions.md#f0--normas-e-contrato)) — a
  regra é uma função pura em `domain/workflow/services/delivery-content.ts`, que o `webhook.call`
  reusa. A validação roda ao salvar, ao importar e **de novo ao executar** (o endereço pode ter
  mudado entre a ativação e o horário).
- **Renderização**: `subject` e `body` pelo motor de templates do 32; o `body` é Markdown, e a
  porta `MailBodyRenderer` ([D-23](decisions.md#f1--email): unified, `rehype-sanitize`) o devolve
  como HTML sanitizado pela lista permitida da [D-08](decisions.md#f1--email) — sem HTML cru, sem
  `<img>`, sem `style`, link só `http`/`https`/`mailto` — e como texto, para a parte `text/plain`.
  Com `includeContent`, o Markdown da execução, gerado pelo [plano 33](../33-workflow-run-exchange/README.md),
  entra no corpo (nas duas partes) **e** vai anexado como `.md`; o texto que o backend escreve (rodapé "enviado pelo
  workflow «nome», execução «id»") vem do catálogo `i18next` no idioma da [D-21](decisions.md#f1--email).
- **Entrega idempotente**: tabela `workflow_deliveries` (compartilhada com o webhook) com chave única
  `(run_id, item, step, visit, channel)` — a chave da proposta §20. Gravada `sending` **antes** da
  chamada; o mesmo passo reexecutado depois de um reinício encontra a entrega e não manda de novo.
  A linha guarda o `Message-ID` antes da chamada. Uma entrega achada em `sending` no boot é
  reenviada **uma vez**, com o mesmo `Message-ID`, e conta `resend_count`; se o reenvio falhar ou
  ficar incerto de novo, vira `deliveryFailed` com `outcome: unknown` — nunca um segundo reenvio
  automático ([D-16](decisions.md#f1--email)).
- **Retry**: falhas passageiras pela política da B-05; esgotadas, ou `refused`, o passo falha com
  `deliveryFailed` (forma do §11.3: `kind`, `message`, `details` com `channel` e `outcome`) e as
  remediações `retry` e `ignoreAndContinue` ([D-17](decisions.md#f0--normas-e-contrato)).
- **Trilha**: todo envio, com quem, workflow, execução, destino em hash, tamanho e resultado; nunca o
  corpo.
- Saída do passo: `messageId`.

Unit da validação (cada caso), da renderização e da chave; integração do caminho completo com o
SMTP de teste.

### B-07 — Email de teste, estado e saúde ✅

- `GET /mail/status`: configurado ou não, e o endereço em uso do usuário (o dele, e de mais
  ninguém).
- `POST /mail/test`: manda ao próprio usuário um email de texto traduzido; limitado a um a cada
  30 s por usuário (`RATE_LIMITED`, `params.scope: 'testMail'`), no molde do
  `test-push-throttle.ts`; `503` sem configuração; `409` (`MAIL_NO_ADDRESS`) quando o usuário ainda
  não tem endereço registrado; trilha.
- Saúde: check `mail` em `backend/src/adapter/outbound/health/runtime.checks.ts`, ao lado do `push`
  — configurado, o arquivo da senha existe e se lê, sem conectar ao servidor a cada leitura (o
  "verificar de novo" do [plano 18](../18-logs-and-diagnostics/README.md) é que tenta).
- Chaves de i18n do backend (assunto e corpo do teste, rodapé) entram aqui, em `en` e `pt-BR`.

Unit do limite; integração das duas rotas; e2e na F5.

---

## Cenários cobertos

S-05…S-40, S-118, S-119, S-126 e S-127.

---

## Critério de conclusão

```bash
pnpm verify
```
