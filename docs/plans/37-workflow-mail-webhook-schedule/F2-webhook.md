# F2 — Webhook

Plano: [37 — Email, webhook e agendamento](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F2](decisions.md#f2--webhook): D-09, D-10, D-11
e D-12 (todas ✅ em 2026-12-18). A B-10 reusa a regra de conteúdo e a tabela de entregas da [F1](F1-mail.md) (B-06); se a F2
correr antes, ela as cria, e a F1 as usa.
**Entrega:** um workflow chama, com `webhook.call`, um endereço que a instalação listou, com os
cabeçalhos secretos que só o servidor conhece, seguindo redirecionamento só dentro da lista e
conectando no IP que checou, uma vez por passo e visita, e devolve o corpo da resposta como conteúdo.

**Desde a F0 (2026-12-18):** o `method` já é `POST`·`PUT` no schema e o `webhook.call`, o
`session.start` e o `session.prompt` já têm `includeContent` ([D-25](decisions.md#f0--normas-e-contrato));
o `x-route` de `http/webhook-allowlist` entra com a rota; as `RC_WEBHOOK_*` saem do `unread` com o
esquema e a classe `runtime`, e o teste "keeps runtime to…" do catálogo ganha a família `RC_WEBHOOK_`
([D-27](decisions.md#f0--normas-e-contrato)). A validação encaixa como na F1 ([D-24](decisions.md#f0--normas-e-contrato)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — A allowlist de webhooks ✅

Uma seção `webhooks:` no arquivo de allowlist ([D-09](decisions.md#f2--webhook)), lida em
`backend/src/infrastructure/config/workspace-allowlist.ts` ao lado de `roots`, `terminal` e
`marketplaces`, e recarregada pelo mesmo pedido explícito (`reloadable-workspace-allowlist.ts`) —
nunca por watcher. Cada entrada:

- `label`, `origin` (esquema + host + porta; `https` obrigatório, `http` só para loopback),
  `pathPrefix`, `users` (subjects OIDC que podem usá-la — `users: []` é ninguém; ausente recusa o
  arquivo, [D-37](decisions.md#f2--webhook))
  e `headers` — sem campo `private`: listar o destino basta ([D-10](decisions.md#f2--webhook)); cada valor de cabeçalho é literal **ou**
  `{ file: <caminho> }`, lido do disco na hora da chamada.
- Entrada malformada recusa o arquivo inteiro com o motivo, como as outras seções.
- `GET /webhooks/allowlist` devolve as entradas que o usuário pode usar, **sem valores de
  cabeçalho** — só os nomes.
- O comentário do `infra/workspace-allowlist.yaml` e do `.local.yaml` explica a seção, com um
  exemplo comentado.

Unit do parser (cada campo, cada recusa); integração da rota e do recarregamento.

### B-09 — `WebhookCaller` ✅

Porta `application/workflow/ports/webhook-caller.port.ts`; adapter
`adapter/outbound/webhook/http-webhook.adapter.ts` com o `node:http`/`node:https` do próprio Node —
o `undici` não é dependência do backend ([D-38](decisions.md#f2--webhook)). O
adapter é o lugar do endurecimento, e cada ponto tem cenário:

- casa a URL com uma entrada (origem exata, caminho dentro do prefixo, depois de normalizar `..` e
  codificação) — sem entrada, recusa sem abrir conexão;
- **resolve o nome uma vez** e **conecta no IP resolvido** (com o `Host` e o SNI do nome), sem
  segunda resolução — é o que fecha o *rebinding* (R-01). IP privado, loopback e link-local são
  aceitos porque a entrada os lista ([D-10](decisions.md#f2--webhook)); `0.0.0.0`, `::`, multicast e
  broadcast são recusados sempre;
- **segue redirecionamento só para destino da allowlist** ([D-11](decisions.md#f2--webhook)), com o
  casamento e a resolução refeitos a cada salto, no máximo 3; o que não pode seguir volta como
  resposta (`3xx`, `ok: false`, o `Location`); cabeçalhos da entrada só na mesma origem; `301`/`302`/`303`
  viram `GET` sem corpo, `307`/`308` mantêm método e corpo;
- teto de tempo (`RC_WEBHOOK_TIMEOUT_MS`) e de bytes lidos da resposta
  (`RC_WEBHOOK_MAX_RESPONSE_BYTES`, padrão 1 MiB) — o corpo é devolvido inteiro até o teto; passou
  dele, a leitura para e o resultado é `responseTooLarge` ([D-12](decisions.md#f2--webhook));
- envia `Idempotency-Key: <execução>-<item>-<passo>-<visita>` e os cabeçalhos da entrada;
- devolve `status` e `body`, ou um resultado tipado (`unreachable`, `timeout`, `refusedByPolicy`,
  `responseTooLarge`).

Log `debug`: entrada usada (rótulo), status, duração, bytes; nunca valor de cabeçalho nem corpo.

Unit com o resolvedor e o transporte dublados (cada classe de IP, *rebinding*, cada regra de
redirecionamento, tempo, tamanho); integração contra um servidor HTTP local listado na allowlist.

### B-10 — A ação `webhook.call` ✅

- **Validação semântica**: a `url` casa com uma entrada que o dono do workflow pode usar
  (`webhookNotAllowed` se não); `method` é `POST` ou `PUT`; `body` é um template que gera JSON
  válido; a regra de conteúdo da B-06 vale para o `body`. Roda ao salvar, ao importar, ao ativar e
  **de novo ao executar** — a allowlist pode ter encolhido desde a ativação; nesse caso o passo falha
  com `deliveryFailed` (`outcome: refusedByPolicy`), sem chamar nada.
- **Entrega**: a mesma tabela `workflow_deliveries` e a mesma regra de "gravado antes, um reenvio só
  da entrega incerta" da B-06, com `channel: webhook` e o mesmo `Idempotency-Key` no reenvio
  ([D-16](decisions.md#f1--email)).
- **Retry**: rede, tempo e `5xx` pela política compartilhada; `4xx`, `3xx` e `responseTooLarge`
  não repetem.
- **Falha**: `deliveryFailed` com `retry` e `ignoreAndContinue`.
- **Saída**: `status`, `ok` e `body` ([D-12](decisions.md#f2--webhook)). O `body` é **campo de
  conteúdo** em `delivery-content.ts`: interpolá-lo exige `includeContent: true` no passo que o
  usa (`email.send`, `webhook.call`, `session.start`, `session.prompt`), e num prompt de sessão ele
  entra cercado e rotulado como dado externo, não instrução.
- **Trilha**: toda chamada, com a entrada usada, status e resultado.

Unit da validação e da decisão de retry; integração do caminho completo.

---

## Cenários cobertos

S-41…S-67 e S-120…S-125.

---

## Critério de conclusão

```bash
pnpm verify
```
