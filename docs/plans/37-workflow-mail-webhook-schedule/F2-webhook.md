# F2 — Webhook

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F2](decisions.md#f2--webhook): D-09, D-10, D-11
e D-12. A B-10 reusa a regra de conteúdo e a tabela de entregas da [F1](F1-mail.md) (B-06); se a F2
correr antes, ela as cria, e a F1 as usa.
**Entrega:** um workflow chama, com `webhook.call`, um endereço que a instalação listou, com os
cabeçalhos secretos que só o servidor conhece, sem seguir redirecionamento nem alcançar a rede
interna, uma vez só por passo e visita.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — A allowlist de webhooks 🔲

Uma seção `webhooks:` no arquivo de allowlist ([D-09](decisions.md#f2--webhook)), lida em
`backend/src/infrastructure/config/workspace-allowlist.ts` ao lado de `roots`, `terminal` e
`marketplaces`, e recarregada pelo mesmo pedido explícito (`reloadable-workspace-allowlist.ts`) —
nunca por watcher. Cada entrada:

- `label`, `origin` (esquema + host + porta; `https` obrigatório, `http` só para loopback declarado),
  `pathPrefix`, `users` (subjects OIDC que podem usá-la — ausente é ninguém, como no `terminal`),
  `private` ([D-10](decisions.md#f2--webhook)) e `headers` — cada valor literal **ou**
  `{ file: <caminho> }`, lido do disco na hora da chamada.
- Entrada malformada recusa o arquivo inteiro com o motivo, como as outras seções.
- `GET /webhooks/allowlist` devolve as entradas que o usuário pode usar, **sem valores de
  cabeçalho** — só os nomes.
- O comentário do `infra/workspace-allowlist.yaml` e do `.local.yaml` explica a seção, com um
  exemplo comentado.

Unit do parser (cada campo, cada recusa); integração da rota e do recarregamento.

### B-09 — `WebhookCaller` 🔲

Porta `application/workflow/ports/webhook-caller.port.ts`; adapter
`adapter/outbound/webhook/http-webhook.adapter.ts` com o `undici` que o repositório já usa. O
adapter é o lugar do endurecimento, e cada ponto tem cenário:

- casa a URL com uma entrada (origem exata, caminho dentro do prefixo, depois de normalizar `..` e
  codificação) — sem entrada, recusa sem abrir conexão;
- **resolve o nome uma vez**, recusa IP privado, loopback, link-local, `0.0.0.0` e os de IPv6
  equivalentes, salvo `private: true`, e **conecta no IP resolvido** (com o `Host` e o SNI do nome) —
  é o que fecha o *rebinding* (R-01);
- **não segue redirecionamento** ([D-11](decisions.md#f2--webhook)); `3xx` volta como resposta;
- teto de tempo (`RC_WEBHOOK_TIMEOUT_MS`) e de bytes lidos da resposta
  (`RC_WEBHOOK_MAX_RESPONSE_BYTES`) — o corpo é lido até o teto e descartado;
- envia `Idempotency-Key: <execução>-<item>-<passo>-<visita>` e os cabeçalhos da entrada;
- devolve `status`, ou um resultado tipado (`unreachable`, `timeout`, `refusedByPolicy`).

Log `debug`: entrada usada (rótulo), status, duração, bytes; nunca valor de cabeçalho nem corpo.

Unit com o resolvedor e o transporte dublados (cada classe de IP, *rebinding*, redirecionamento,
tempo, tamanho); integração contra um servidor HTTP local declarado `private: true`.

### B-10 — A ação `webhook.call` 🔲

- **Validação semântica**: a `url` casa com uma entrada que o dono do workflow pode usar
  (`webhookNotAllowed` se não); `method` é `POST` ou `PUT`; `body` é um template que gera JSON
  válido; a regra de conteúdo da B-06 vale para o `body`. Roda ao salvar, ao importar, ao ativar e
  **de novo ao executar** — a allowlist pode ter encolhido desde a ativação; nesse caso o passo falha
  com `deliveryFailed` (`outcome: refusedByPolicy`), sem chamar nada.
- **Entrega**: a mesma tabela `workflow_deliveries` e a mesma regra de "gravado antes, não reenviado
  sozinho" da B-06, com `channel: webhook`.
- **Retry**: rede, tempo e `5xx` pela política compartilhada; `4xx` e `3xx` não repetem.
- **Falha**: `deliveryFailed` com `retry` e `ignoreAndContinue`.
- **Saída**: `status` e `ok` ([D-12](decisions.md#f2--webhook)).
- **Trilha**: toda chamada, com a entrada usada, status e resultado.

Unit da validação e da decisão de retry; integração do caminho completo.

---

## Cenários cobertos

S-41…S-67.

---

## Critério de conclusão

```bash
pnpm verify
```
