# Protocolo WebSocket — o contrato

**Este é o documento mais importante do repositório.** É o contrato entre backend, web e
mobile. Mudança aqui é mudança nas três pontas, na mesma entrega.

Voltar para o [índice transversal](README.md).

---

## Por quê WebSocket

O fluxo central é **iniciado pelo servidor e bloqueante**: o Claude pergunta "posso executar
`rm -rf build/`?" e o loop do agente **para** até um humano responder. Isso é um round-trip
servidor → cliente → servidor, que SSE não faz.

HTTP continua existindo para o que é genuinamente request/response: autenticar, listar
workspaces, listar sessões, buscar transcript histórico. Ver
[ADR-005](00-decisions.md#adr-005--websocket-como-transporte-principal).

---

## Envelope

Todo frame, nos dois sentidos, tem esta forma:

```jsonc
{
  "v": 1,                     // versão do protocolo — obrigatório
  "id": "01J...",             // ULID único deste frame
  "kind": "command",          // command | event | request | response | error | ack
  "type": "session.start",    // o que é, dentro do kind
  "ts": "2026-09-13T12:00:00.000Z",
  "traceId": "9f2c1e5a-...",
  "sessionId": "sess_...",    // quando aplicável
  "correlationId": "01J...",  // id do frame que originou este
  "seq": 1421,                // só em event: monotônica por stream — sessão ou assinatura
  "payload": { }
}
```

### Os seis `kind`

| `kind` | Sentido | Espera resposta? | Uso |
|---|---|---|---|
| `command` | cliente → servidor | não (só `ack` ou `error`) | "inicie a sessão", "interrompa" |
| `event` | servidor → cliente | não | stream do que está acontecendo |
| `request` | **servidor → cliente** | **sim, obrigatório** | "posso usar esta tool?" |
| `response` | cliente → servidor | — | resposta a um `request` |
| `ack` | qualquer sentido | — | recebi e aceitei |
| `error` | — | qualquer sentido | — | ver [04-errors-and-http.md](04-errors-and-http.md) |

O `request` servidor→cliente é o que justifica todo o desenho. Trate-o como cidadão de
primeira classe, não como caso especial.

---

## Handshake

```
Cliente conecta em  wss://<host>/ws?v=1
  → envia  command  connection.authenticate  { token, locale, client: { kind, version, installId? } }
  ← recebe ack      connection.ready         { connectionId, serverVersion, limits }
```

`limits` diz o que o servidor aceita, para o cliente não descobrir apanhando:
`{ maxFrameBytes, maxFramesPerSecond, maxAttachedSessions, replayBufferSize }` — os três primeiros
vêm da configuração da instalação (`RC_WS_MAX_*`). Ver [Limites por connection](#limites-por-connection).

Regras:

- `token` é o **access token OIDC**, no corpo do frame. **Nunca** em query string — query
  string vaza em log de proxy. Ver [autenticação](08-authentication.md).
- Sem `connection.authenticate` em **5 segundos**, o servidor fecha com `4401`.
- Token inválido → fecha com `4401`. Não mande erro e mantenha o socket.
- **Expiração com o socket aberto não derruba a conexão.** O cliente renova e envia
  `connection.reauthenticate { token }`. Sem token válido até o fim do período de graça
  (60 s), fecha com `4401`.
- **`connection.reauthenticate` renova, não troca de usuário.** Token de outro `sub` → fecha com
  `4401`. Antes do `connection.authenticate` → `error` `UNAUTHENTICATED`, e o socket segue com a
  janela de handshake que tinha: aceitá-lo ali seria um handshake sem device, sem `installId` e sem
  locale.
- **`client.installId` identifica o aparelho daquele socket.** Ausente no navegador, que não é
  device; presente no app. É o que permite à revogação fechar **aquele** socket na hora — sem ele,
  um celular revogado continuaria respondendo permissão até o token expirar, ou seja, por até
  quinze minutos a revogação não revogaria nada.
- **O handshake recusa o device que não pode existir.** `installId` que não tem registro, ou que
  está **revogado**, fecha com `4401`. Device **pendente** conecta: observar sessão é permitido a
  quem ainda não decide, e esconder o stream dele transformaria "espere a aprovação" em "o app
  está quebrado". Ver [08-authentication](08-authentication.md#device-e-o-canal-mobile).
- **Revogação alcança socket aberto:** revogar device ou usuário fecha as connections dele
  imediatamente, com `4401`.
- `v` incompatível → fecha com `4426` e `payload.supportedVersions`.
- `locale` define o idioma **daquela connection** (não do usuário).

### Códigos de fechamento

| Código | Significa | Cliente deve |
|---|---|---|
| `1000` | Fechamento normal | não reconectar |
| `1001` | Servidor em shutdown | reconectar com backoff |
| `4400` | Violação de protocolo | **não** reconectar; é bug do cliente |
| `4401` | Falha de autenticação | renovar token e reconectar |
| `4408` | Idle timeout | reconectar |
| `4426` | Versão não suportada | avisar o usuário para atualizar o app |
| `4429` | Rate limit de conexão | reconectar, **não antes** do `retryAfterSeconds` do último `RATE_LIMITED` |

---

## Comandos (cliente → servidor)

| `type` | Payload | Efeito |
|---|---|---|
| `connection.authenticate` | `{ token, locale, client }` | handshake |
| `connection.reauthenticate` | `{ token }` | renova a credencial sem reabrir o socket |
| `diag.ping` | `{ sessionId?, nonce }` | diagnóstico do gateway: atravessa as camadas sem tocar no Agent SDK. Sem `sessionId`, abre uma sessão |
| `session.start` | `{ workspacePath, model?, permissionMode?, effort?, engine?, resumeFrom?, forkAt? }` | abre sessão no motor `engine` (ausente: o padrão do `GET /engines`) — ou continua uma conversa do histórico, com `resumeFrom: { engine, id }` (ver [Retomada](#retomada)); com `forkAt`, continua a partir de **antes** daquele prompt, sempre num id novo — o editar e reenviar ([08 · D-19](../../plans/08-claude-panel/decisions.md#d-19--editar-e-reenviar)) |
| `session.attach` | `{ sessionId }` | observa sessão existente |
| `session.detach` | `{ sessionId }` | para de observar |
| `session.prompt` | `{ sessionId, text, attachments? }` | envia um turno — ver [O contexto do prompt](#o-contexto-do-prompt--attachments) |
| `session.cancelQueuedPrompt` | `{ sessionId, queueId }` | tira da fila um prompt que ainda não começou — ver [A fila de prompts](#a-fila-de-prompts) |
| `session.interrupt` | `{ sessionId }` | `query.interrupt()` |
| `session.compact` | `{ sessionId }` | compacta a conversa: o backend manda o prompt do motor para isso (no Claude, `/compact`) pela fila, com `ack` antes do turno, como um `session.prompt`; `session.compacted` diz quando aconteceu. `ENGINE_CAPABILITY_UNAVAILABLE` (409) num motor sem `compaction`. O `/compact` que a pessoa digita continua indo como prompt ([28 · B-23](../../plans/28-agent-neutral-core/F3-interactions.md#b-23--o-comando-sessioncompact-)) |
| `session.setPermissionMode` | `{ sessionId, mode }` | troca o modo em execução. Os modos são os canônicos ([28 · B-26](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-26--os-modos-canônicos-no-backend-e-no-banco-)): `ask` (tudo que precisa de licença pergunta), `acceptEdits`, `readOnly` (o servidor recusa sozinho, antes das regras, toda escrita de arquivo e todo `shell`, com `via: 'readOnly'`; o modo do motor é a segunda camada) e `allowAll`, o **Permitir tudo**, um modo nosso: o motor roda no modo que pergunta e o servidor aprova sozinho toda tool que nenhuma regra recuse, menos perguntas e planos ([ADR-022](00-decisions.md#adr-022--permitir-tudo-é-um-modo-nosso-não-o-bypasspermissions-do-sdk)). Só os de `capabilities.permissionModes` são oferecidos. Trocar **para** `allowAll` ou `readOnly` resolve os pedidos já abertos da sessão pelas mesmas regras. Na `v1`, `default` e `plan` são lidos como `ask` e `readOnly`; `bypassPermissions` é recusado (`INVALID_INPUT`) |
| `session.toggleMcpServer` | `{ sessionId, name, enabled }` | liga ou desliga um servidor MCP **desta** sessão (`toggleMcpServer` do SDK); só o dono, só servidor que a sessão tem (`MCP_SERVER_NOT_FOUND`), `AGENT_UNAVAILABLE` se o SDK falha. `ack` antes do efeito; o resultado vem em `session.mcpStatusChanged` — e nenhum, quando nada mudou ([plano 13 · B-22](../../plans/13-claude-settings/F2-mcp-servers.md#b-22--status-vivo-e-comandos-da-sessão-)) |
| `session.reconnectMcpServer` | `{ sessionId, name }` | reconecta um servidor MCP desta sessão — o caminho de volta de `failed`; mesmas recusas |
| `session.setModel` | `{ sessionId, model }` | troca o modelo em execução |
| `session.close` | `{ sessionId }` | encerra e libera o subprocesso |
| `session.setLocale` | `{ locale }` | muda o idioma da connection |
| `session.rewindFiles` | `{ sessionId, promptId, paths? }` | devolve os arquivos que a sessão escreveu ao estado de **antes** de um turno — com `paths`, só esses (rejeitar um arquivo) — ver [Desfazer arquivos](#desfazer-arquivos) |
| `session.rejectChange` | `{ sessionId, path, hunkId, revision }` | devolve **um trecho** do que a sessão mudou num arquivo ao estado de antes da sessão — ver [Desfazer arquivos](#desfazer-arquivos) |
| `session.restoreChange` | `{ sessionId, path }` | desfaz a última rejeição de um arquivo (de um trecho ou do arquivo inteiro), enquanto o arquivo ainda é o que a rejeição deixou — ver [Desfazer arquivos](#desfazer-arquivos) |
| `workspace.watch` | `{ workspacePath }` | passa a acompanhar as mudanças no disco de uma pasta aberta — ver [A pasta assistida](#a-pasta-assistida--workspace) |
| `workspace.unwatch` | `{ watchId }` | para de acompanhar; idempotente |
| `transcript.follow` | `{ conversation: { engine, id }, afterMessageId? }` | passa a acompanhar uma conversa do histórico que este backend não opera — ver [Acompanhar um transcript](#acompanhar-um-transcript--transcript) |
| `transcript.unfollow` | `{ followId }` | para de acompanhar; idempotente |
| `diag.logs.follow` | `{ filter?, afterCursor? }` | passa a acompanhar o log do backend, ao vivo — só o operador — ver [Acompanhar o log](#acompanhar-o-log--diaglogs) |
| `diag.logs.unfollow` | `{ followId }` | para de acompanhar o log; idempotente |
| `audit.follow` | `{ after? }` | passa a acompanhar a própria trilha, ao vivo — ver [A trilha ao vivo](#a-trilha-ao-vivo--audit) |
| `audit.unfollow` | `{ followId }` | para de acompanhar a trilha; idempotente |
| `decision.follow` | `{}` | passa a acompanhar a própria caixa de decisões, ao vivo — ver [A caixa de decisões](#a-caixa-de-decisões--decision) |
| `decision.unfollow` | `{ followId }` | para de acompanhar a caixa; idempotente |
| `permission.extend` | `{ requestId }` | estende o prazo do pedido pendente. O cliente **não** escolha o número: incremento e teto vêm da configuração do backend |
| `permission.resolve` | *(é `response`, não command — ver abaixo)* | |

Todo comando recebe `ack` ou `error`. `ack` significa **aceito**, não **concluído** — o
resultado chega como `event`. O ack genérico é `command.accepted { command }`; `session.attach`
responde `session.attached { sessionId, replayed, oldestAvailableSeq, gap, conversation?, resumedFrom? }`
— e `session.start` também, quando retoma uma conversa que **já está viva** para o chamador
(ver [Retomada](#retomada)); `workspace.watch` responde `workspace.watching { watchId, workspacePath }`; `transcript.follow` responde
`transcript.following { followId, conversation, activity }`; `diag.logs.follow` responde
`diag.logs.following { followId }`; `audit.follow` responde `audit.following { followId, head }`;
`decision.follow` responde `decision.following { followId }`.

**Ordem garantida:** o `ack` sai antes de qualquer frame causado pelo comando. Um cliente nunca vê
o resultado antes de saber que o comando foi aceito.

---

## Eventos (servidor → cliente)

Normalizados a partir do `SDKMessage` do Agent SDK. **Nunca emita `SDKMessage` cru** — ver
[ADR-006](00-decisions.md#adr-006--protocolo-próprio-não-sdkmessage-cru).

| `type` | Linha do tempo | Payload | Origem no SDK |
|---|---|---|---|
| `session.started` | calado | `{ sessionId, workspacePath, model, permissionMode, engine, conversation, resumedFrom?, capabilities, effort?, outputStyle?, defaultsFrom?, origin?, workflowRunId?, item?, workflowId? }` — `origin` diz quem a abriu (`human`·`workflow`·`builder`; ausente, uma pessoa), `workflowRunId` e `item` a execução e o lote quando foi um workflow ([plano 32 · B-16](../../plans/32-workflow-engine/F3-triggers.md#b-16--a-origem-da-sessão-)), `workflowId` o workflow quando foi o assistente do editor ([plano 38](../../plans/38-workflow-builder-assistant/README.md)); `engine` é o motor da sessão, `capabilities` o que ela sabe fazer (o cliente esconde o que falta, [12-engines](12-engines.md#capacidades)); `defaultsFrom` diz de onde veio o modelo que a sessão usa: `client`·`folder`·`user`·`installation` ([plano 13 · B-15](../../plans/13-claude-settings/F1-models-and-modes.md#b-15--aplicar-no-sessionstart-)) | `system:init` |
| `session.mcpStatusChanged` | calado | `{ servers: [{ name, status, source, toolCount, error? }] }` — a lista inteira, sempre; `status` `connected`·`failed`·`needs-auth`·`pending`·`disabled`; `source` `ours`·`project`·`plugin`·`other`, lido do `source` do SDK, nunca do nome; `error` redigido. Evento **da sessão**, com o `seq` dela: depois que os servidores compostos chegam ao CLI, depois de cada comando que mudou algo, e quando um servidor é desligado por ter saído do store ou sido desligado lá (apertar vale já) | derivado de `mcpServerStatus()` |
| `session.statusChanged` | calado | `{ status }` — `idle`·`thinking`·`running`·`waitingPermission`·`closed` | derivado |
| `message.delta` | conversa | `{ messageId, delta, blockType?, parentToolUseId? }` — `blockType`: `text`·`thinking` | `stream_event` |
| `message.completed` | conversa | `{ messageId, role, content[], promptedBy?, parentToolUseId? }` | `assistant` / `user` — e o **prompt**, dito pelo backend (ver abaixo) |
| `tool.started` | conversa | `{ toolUseId, kind, label, subject, changes, origin, rawInput, title?, parentToolUseId? }` — a [ferramenta canônica](#ferramenta-canônica) | `assistant` (tool_use) |
| `tool.progress` | conversa | `{ toolUseId, chunk, parentToolUseId? }` — `chunk` é só o tempo decorrido (`3s`), sem o nome da tool: o texto da linha é o `label` do `tool.started` | `tool_progress` |
| `tool.completed` | conversa | `{ toolUseId, status, summary?, parentToolUseId?, taskId?, attachments? }` — `succeeded`·`failed`·`denied`; `taskId` só de `TaskCreate`/`TaskUpdate` (a lista de tarefas, plano 08); `attachments[]` é a mídia que o `summary` não carrega — ver abaixo (plano 27, B-14) | `user` (tool_result) |
| `permission.requested` | — | ver abaixo | `canUseTool` |
| `permission.resolved` | calado | `{ requestId, decision, auto, resolvedBy?, resolvedFrom?, toolUseId?, via? }` — `via` diz por que ninguém foi perguntado: `rule` (uma regra respondeu) ou `allowAll` (a sessão está em Permitir tudo); ausente quando um humano respondeu ou o prazo venceu — `toolUseId` é a chamada de tool do pedido, quando o SDK a nomeou: o que põe a decisão na linha daquela tool, inclusive a de uma regra que respondeu sem perguntar ninguém ([plano 10, B-20](../../plans/10-mobile-chat-layout/F4-inline.md)). A correspondência continua sendo pelo `requestId` | derivado |
| `turn.completed` | conversa | `{ turnId, usage, outcome, costUsd?, durationMs, promptedBy? }` — `usage` com nomes nossos, cada contagem só quando o motor a dá: `{ inputTokens?, outputTokens?, cacheReadTokens?, cacheWriteTokens?, reasoningTokens?, webSearches? }`; `costUsd` ausente num motor sem custo (`capabilities.cost: none`), e zero é `"0.000000"`, nunca ausente ([28 · B-29](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-29--o-usage-canônico-)). `outcome` é `completed`·`limitReached`·`budgetExceeded`·`failed` — nunca o nome do motor para o desfecho (ADR-025); um subtipo que o adaptador não conhece é `failed`. Só `completed` é um turno que rodou até o fim — os outros três ainda carregam o que o motor reporta para eles, que um crash pode deixar zerado. `costUsd` e `usage` são os **do turno**, calculados pelo adaptador do motor — no Claude, a diferença entre os acumulados por modelo (`modelUsage`) de dois `result` consecutivos, com subagentes e compactação, e uma linha de base por conversa que sobrevive ao processo e à retomada in-place ([plano 16, B-07](../../plans/16-usage-and-cost/F1-usage-backend.md#b-07--captura-no-session-e-o-costusd-do-turno-corrigido-), [04a · Uso e custo](../backend/04a-claude.md#uso-e-custo--o-que-o-result-diz)). O primeiro turno de uma conversa continuada sem linha de base conhecida (fork de conversa de fora) não tem custo separável: sai sem `costUsd`. Nem schema nem campo novo: `v` não muda — quem estava errado era o backend, que publicava o acumulado ([plano 27, B-10](../../plans/27-conversation-losses/F3-backend-notices.md)). A `v1` recebe o `usage` nos nomes da Anthropic | `result` |
| `session.closed` | calado | `{ sessionId, reason }` — `closedByUser`·`completed`·`failed`·`auditUnavailable`·`shutdown`·`idleTimeout` | fim do generator · TTL de ociosa (`idleTimeout`) · shutdown |
| `diag.pong` | calado | `{ sessionId, pingedAt, pingCount, nonce }` | resposta do `diag.ping` |
| `permission.extended` | calado | `{ requestId, expiresAt, remainingExtensions }` | derivado do `permission.extend` |
| `session.rewound` | conversa | `{ promptId, reverted[], preserved[], unchanged[], failed[], hunkId? }` | derivado do `session.rewindFiles`, do `session.rejectChange` (com `hunkId`) e do `session.restoreChange` |
| `session.compacted` | conversa | `{ trigger, preTokens?, compactionId? }` — `trigger`: `manual`·`auto`; `compactionId` é o `uuid` do `compact_boundary`, estável ao vivo, no replay e no histórico — o que diferencia duas compactações da mesma conversa (plano 27, B-18) | `system:compact_boundary` |
| `session.commandsChanged` | calado | `{ commands: [{ name, description, argumentHint, aliases, builtin?, suggested, origin, label, shadowed }] }` — a lista inteira, sempre, já ordenada e com o selo do menu, como o `GET /sessions/:sessionId/commands` devolve | `system:commands_changed` — a lista nova, por inteiro, depois de uma skill descoberta durante a sessão (achado ao vivo, plano 28, B-46) |
| `prompt.queued` | calado | `{ queueId, position, promptedBy, preview }` | a fila do backend |
| `prompt.dequeued` | calado | `{ queueId, reason }` — `started`·`cancelled` | a fila do backend |
| `workspace.filesChanged` | calado | `{ watchId, changes[{ path, kind, origin?, engine? }], overflow? }` — `kind`: `created`·`changed`·`deleted`; `origin`: `agent`·`user`·`external` (`claude` até o [28 · B-25](../../plans/28-agent-neutral-core/F3-interactions.md#b-25--a-origem-agent-da-mudança-de-arquivo-), e ainda na `v1`); `engine` ao lado de `agent` | o watcher da pasta assistida |
| `session.tasksChanged` | calado | `{ tasks[{ id, title, activeTitle?, status }], at? }` — a lista inteira de tarefas do agente; `status` `pending`·`inProgress`·`completed` — ver [A lista de tarefas](#a-lista-de-tarefas--sessiontaskschanged) | o adapter, das tools de lista do motor |
| `workspace.watchStopped` | calado | `{ watchId, reason }` — `allowlistChanged`·`folderDeleted`·`systemLimit` | o watcher da pasta assistida |
| `transcript.appended` | calado | `{ followId, conversation, events[], lastMessageId?, activity, working }` | o seguidor do transcript |
| `transcript.reset` | calado | `{ followId, conversation, reason }` — `rewritten`·`gone` | o seguidor do transcript |
| `diag.logs.appended` | calado | `{ followId, entries[], lastCursor, gap? }` — as linhas novas do log do backend que casam com o filtro, já redigidas | o seguidor do log (plano 18) |
| `diag.logs.reset` | calado | `{ followId, reason }` — `restarted`·`disabled` | o seguidor do log (plano 18) |
| `audit.appended` | calado | `{ followId, notices[{ source, seq, change }], head }` — `source`: `entries`·`events`; `change`: `new`·`updated`. Só o aviso, nunca o input | o seguidor da trilha (plano 14) |
| `audit.reset` | calado | `{ followId, reason }` — `gap`: faltou mais do que se reenvia; recarregue | o seguidor da trilha (plano 14) |
| `decision.opened` | calado | `{ followId, decision }` — uma decisão passou a esperar: aberta, ou um pedido de permissão de uma sessão | o seguidor da caixa (plano 31) |
| `decision.answered` | calado | `{ followId, decision }` — respondida por alguém, de qualquer tela, ou pelo prazo | o seguidor da caixa (plano 31) |
| `decision.superseded` | calado | `{ followId, decision }` — deixou de esperar sem resposta: retirada, cancelada, vencida, ou o pedido projetado venceu ou a sessão acabou | o seguidor da caixa (plano 31) |
| `error` | — | envelope de erro | qualquer falha |

**Linha do tempo:** `conversa` muda o que a tela mostra como o que aconteceu na conversa — mensagem,
tool, turno, compactação, undo; `calado` é estado de tela (fila, permissão, pasta assistida,
transcript acompanhado, diagnóstico…), nunca uma linha nova. `—` é para o que não é `event` (`error`,
`permission.requested`). A classe de cada evento é gerada do schema (`x-timeline`,
[plano 27 · F1](../../plans/27-conversation-losses/F1-known-silent.md)) para o TypeScript
(`SILENT_EVENT_TYPES`) e o Dart (`silentEventTypes`) — os dois clientes leem a mesma lista, nunca uma
cópia à mão. Um evento sem `reader` próprio que também não está nessa lista é **desconhecido**: hoje
o cliente o ignora, e a regra muda na [F6](../../plans/27-conversation-losses/F6-clients.md) (D-02).

**`seq` é obrigatório em todo `event`**, monotônico **por stream** — uma sessão, ou uma assinatura
(a pasta assistida; o terminal do [plano 12](../../plans/12-integrated-terminal/README.md) reusa a
regra; o transcript acompanhado também). Numa sessão é o que viabiliza o replay; numa assinatura **não há replay**. Um cliente nunca
mistura dois streams: o `seq` de uma assinatura não move o ponto de retomada de sessão nenhuma
([07 · D-07](../../plans/07-explorer-and-editor/decisions.md#d-07--o-transporte-da-mudança-e-o-seq-do-stream)).

### Dois ids: a sessão viva e a conversa

`sessionId` nomeia a **sessão viva** — um subprocesso e um stream, que morrem com ela.
`conversation` nomeia a **conversa** — `{ engine, id }`, o `ConversationRef` do contrato —, que
sobrevive a toda sessão que a continuou: é por ela que o histórico é lido
(`GET /transcripts/:engine/:id/messages`) e é ela que uma retomada aceita como `resumeFrom`. O `id` é
opaco, na forma do motor; o cliente nunca decide por ele nem pelo `engine`. `resumedFrom` diz qual
conversa a sessão continua, quando é uma retomada — igual a `conversation` quando uma conversa
**nossa** continua no mesmo arquivo, diferente quando uma conversa começada fora é **bifurcada** num id
novo. Ver [backend/04a — Retomada](../backend/04a-claude.md#retomada--fork-fora-in-place-dentro).

`session.attached` repete os dois campos porque um `gap` é justamente quando o buffer já não guarda
o `session.started` que os disse. Ausentes para um stream que não é conversa (o `diag.*`).

### `diag.*` é diagnóstico, não sessão

O par nasceu como fatia vertical do bootstrap e **fica**: é o smoke mais barato do gateway
inteiro, e o único que não exige subprocesso do Claude. Vive fora do namespace de sessão de
propósito — `diag` diz que é diagnóstico, e o nome é o que impede a fatia de virar API pública
sem dono.

Desde o [plano 18](../../plans/18-logs-and-diagnostics/README.md), o namespace ganha o
`diag.logs.*` — o log do backend acompanhado ao vivo, ver [Acompanhar o log](#acompanhar-o-log--diaglogs).
Continua diagnóstico, não sessão: os frames não levam `sessionId`, e o `seq` é da assinatura.

O bootstrap entregou o par como `session.ping`/`session.pong`; a renomeação foi feita na
[B-01 do plano 01](../../plans/01-live-session/F0-contract.md), nas três pontas na mesma entrega.
O nome antigo **não existe mais** no contrato — não há período de convivência, porque nada havia
sido construído em cima dele.

### Estender o prazo é mexer na única proteção que existe

O CLI **não** impõe timeout próprio: medido, uma permissão ficou 150 s pendurada sem que nada
desistisse ([descoberta §8.4](../../discovery/01-descoberta-claude-agent-sdk.md#84--o-cli-não-impõe-timeout-próprio-no-canusetool)).
O nosso é o único que existe, e por isso o contrato carrega **só o comando**:

- **valor e teto vêm da configuração** do backend, nunca do cliente. Web e app mandam
  `permission.extend` e recebem o novo `expiresAt`;
- extensão que chega depois de o pedido ter sido resolvido ou expirado é `error`, não no-op
  silencioso — `PERMISSION_REQUEST_NOT_FOUND` ou `PERMISSION_REQUEST_EXPIRED`;
- teto atingido responde `error`, e a UI mostra que não há mais extensão;
- as duas pontas podem estender o mesmo pedido: a operação é idempotente por `requestId`, e o
  `remainingExtensions` é o que a UI usa para não prometer o que não existe.

### Thinking e subagents

Dois campos opcionais, e nenhum muda o que um cliente antigo entende do resto
([08 · B-02](../../plans/08-claude-panel/F0-contract.md)):

- **`blockType: 'thinking'`** num `message.delta` diz que o fragmento é o raciocínio do modelo, não a
  resposta; ausente é `text`. No `message.completed`, o bloco é `{ type: 'thinking', thinking }` — o
  texto num campo **próprio**, nunca em `text`, para que um cliente que junta o `text` de cada bloco
  nunca o mostre como resposta — e `{ type: 'redactedThinking' }` diz que houve raciocínio sem dizer
  qual. Os tipos de bloco são nossos desde o [28 · B-30](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-30--os-blocos-com-nome-nosso-):
  `text`, `thinking` (só de motor com a capacidade `thinking`), `redactedThinking`, `toolUse`,
  `toolResult` e `image`; um tipo que o cliente não conhece aparece como bloco desconhecido, nunca some, e
  a `v1` recebe os nomes da Anthropic. O web o mostra recolhido ([08 · D-17](../../plans/08-claude-panel/decisions.md#d-17--thinking)),
  e o app também, como entrada própria da conversa, nunca no texto da resposta
  ([10 · B-05](../../plans/10-mobile-chat-layout/F1-session-frame.md)). Um `blockType` que o cliente
  não conhece é ignorado, e o `seq` dele anda do mesmo jeito. No log, só o tamanho.
- **`parentToolUseId`** em `message.*` e `tool.*` diz que o evento vem de um **subagent**: o
  `toolUseId` da chamada de `kind` `agent` que o abriu. O cliente o aninha ali; ausente é a conversa principal
  ([08 · D-15](../../plans/08-claude-panel/decisions.md#d-15--subagents-o-que-encaminhar)).

Um build anterior a estes campos mostraria o fragmento de thinking como texto enquanto ele chega — o
`message.completed` o corrige. Nenhum build publicado é anterior a eles (o
[plano 19](../../plans/19-distribution/README.md) não começou), e os dois clientes deste repositório
passam a lê-los na mesma entrega.

### Ferramenta canônica

Toda chamada de ferramenta chega ao cliente **já interpretada pelo adapter do motor**
([ADR-025](00-decisions.md#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas),
[28 · F2](../../plans/28-agent-neutral-core/F2-canonical-tools.md)). `tool.started` e
`permission.requested` levam os mesmos seis campos, com as definições em
`packages/contracts/schema/definitions/`:

| Campo | O que é | O cliente |
|---|---|---|
| `kind` | o tipo canônico, **aberto**: `file.read` · `file.edit` · `file.write` · `file.delete` · `file.move` · `search` · `shell` · `shell.output` · `web.fetch` · `web.search` · `mcp` · `agent` · `question` · `plan` · `tasks` · `answer` (a resposta estruturada da sessão — [plano 39 · D-12](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)) · `other` | desenha por ele; o que não conhece vira a linha genérica, nunca erro |
| `label` (`tool-label`) | `{ messageKey, params }`: o rótulo da linha, montado pelo backend — `sessions.tool.fileEdit` com `{ path, added, removed }`, `sessions.tool.shell` com `{ command }` | só traduz ([28 · D-02](../../plans/28-agent-neutral-core/decisions.md#f2--ferramentas-canônicas)); chave desconhecida é a linha genérica |
| `subject` (`tool-subject`) | o assunto normalizado, todos opcionais: `paths`, `command`, `pattern`, `url`, `query`, `server`, `tool`, `description`, `window` | o IN de um `shell` é o `subject.command` |
| `changes` (`file-change`) | `{ path, op, to? }[]`: os arquivos que a chamada muda, com caminho absoluto; `op` `edit`·`write`·`delete`·`move` | liga o diff, que vem da rota `GET /sessions/:id/tools/:toolUseId/diff`, nunca de cálculo próprio ([28 · D-28](../../plans/28-agent-neutral-core/decisions.md#f2--ferramentas-canônicas)) |
| `origin` (`engine-origin`) | `{ engine, native }`: o motor e o nome que ele dá à ferramenta | texto opaco, para diagnóstico; nenhum cliente decide por ele |
| `rawInput` | o input exato da chamada | **opaco**: desenhado inteiro na "entrada exata" e exportado, nunca lido campo a campo ([28 · D-04](../../plans/28-agent-neutral-core/decisions.md#f2--ferramentas-canônicas)) |

- O `title` do `permission.requested` é a chave `permission.tool.<kind>`, com os pontos tirados e a
  letra seguinte em maiúscula (`permission.tool.fileEdit`). O cliente sem a chave mostra o `label`.
- O `tool.completed` **não** leva `kind` nem `label`: o `tool.started` do mesmo `toolUseId` sempre
  chegou antes, ao vivo e no histórico.
- O histórico (`transcript.appended`, `GET /transcripts/…/messages`) leva a mesma forma, pelas mesmas
  funções do ao vivo, com os caminhos do `label` relativos à pasta da conversa.
- A rota do diff serve também o pedido de permissão **pendente** (`pending: true`): o disco agora
  contra o disco com a mudança aplicada, com `after.reason` `editMissing` ou `editAmbiguous` quando
  uma substituição não se aplicaria ([28 · B-17](../../plans/28-agent-neutral-core/F2-canonical-tools.md#b-17--o-diff-e-a-prévia-pelo-backend-)).
- A pergunta e o plano chegam na `interaction` (no `tool.started` e no `permission.requested`), e a
  lista de tarefas no `session.tasksChanged` (F3): nenhum cliente lê campo do `rawInput`.
- Na [janela da `v1`](#a-janela-da-v1--plano-28-fechada), uma conexão `v1` recebia `toolName` (o
  `origin.native`) e `input` (o `rawInput`) no lugar dos seis campos, e o `title` por nome; o
  `tool.progress` dela chegava sem o nome. Fechada na F7 ([28 · B-47](../../plans/28-agent-neutral-core/F7-e2e.md)):
  nenhuma conexão fala mais `v1`, e nenhuma resposta REST leva `toolName`/`input` ao lado dos novos.

### A lista de tarefas — `session.tasksChanged`

A lista de tarefas do agente chega **pronta**, num evento da sessão, com `seq` e no replay
([28 · B-22](../../plans/28-agent-neutral-core/F3-interactions.md#b-22--sessiontaskschanged-)): a lista
**inteira**, como está agora, depois de cada chamada da conversa principal que a mudou e terminou bem.
Quem a lê das ferramentas do motor é o adapter dele; o cliente só a desenha e nunca a reconstrói.

- No Claude, o backend abre o SDK com `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`, e o adapter lê o `TodoWrite`
  (a lista inteira) e o `TaskCreate`/`TaskUpdate` (incrementais; o `id` de uma tarefa nova só existe no
  resultado) ([08 · D-25](../../plans/08-claude-panel/decisions.md#d-25--a-lista-de-tarefas-todowrite-ou-task)).
- O passo de cada chamada vale quando ela **termina com sucesso**: uma chamada recusada ou que falhou não
  mudou a lista, e um `update` de tarefa que a lista não tem não muda nada. As chamadas de um subagent não
  contam.
- No histórico (`transcript.appended`, `GET /transcripts/…/messages`), o evento vem logo depois do
  `tool.completed` da chamada, pela mesma função do ao vivo, com o `at` dele.
- O `id` é opaco e estável durante a vida da tarefa; o cliente compara duas listas por ele.
- Sem a capacidade `taskList`, não há faixa. O `taskId` do `tool.completed` fica só para a `v1`, até a F7.

### Identidade do bloco, instante, título e saída

Campos aditivos do [plano 22](../../plans/22-live-history/README.md), opcionais nos schemas — um evento
sem eles continua válido nas três pontas, e nenhum sobe `v`
([22 · D-03](../../plans/22-live-history/decisions.md#f0--normas-e-contrato)):

- **`blockId`** em cada bloco do `message.completed`: `<uuid>:<índice>` — o `uuid` da entrada do
  transcript em que o bloco está, que a mensagem ao vivo **também** carrega (medido nas gravações do
  plano 22), e a posição do bloco nela. O mesmo bloco tem o mesmo id ao vivo e no histórico. O cliente
  guarda **um bloco por id**: dois pensamentos omitidos da mesma resposta são iguais em tipo e texto e
  continuam sendo dois. Sem `blockId` (servidor antigo), a regra antiga: tipo e texto
  ([22 · D-06](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)). A junção do
  histórico com a sessão viva continua por `messageId`.
- **`at`** nos eventos **do histórico** (`message.completed`, `tool.started`, `tool.completed`, e desde
  o plano 27, `session.notice`): o `timestamp` da entrada, que marca o **fim** do que ela guarda. Uma
  duração lida entre dois deles é um limite superior — "Pensou por até N s"
  ([22 · D-14](../../plans/22-live-history/decisions.md#f5--fidelidade-no-web)). Ao vivo não vai: o
  relógio é o `ts` do frame. `session.compacted` não leva `at` — o histórico não dá como recuperar o
  `trigger` de uma compactação antiga (`manual`/`auto`), então o campo fica fora até que o SDK volte a
  guardar isso (plano 27, F5, B-18, nota do como-ficou).
- **`title`** em `tool.started` passa a ser preenchido: a `description` que o modelo deu à chamada,
  quando é texto não vazio ([22 · D-05](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
  Ausente, o cliente mostra só o `label`. Presente, a linha é "nome curto do `kind` · título", com o
  `label` embaixo; em `mcp`, `other` e `kind` desconhecido, o nome curto é o próprio `label` traduzido
  ([28 · B-18](../../plans/28-agent-neutral-core/F2-canonical-tools.md#b-18--o-web-pelo-kind-)).
- **`summary`** em `tool.completed` é **texto** — o resultado em lista de blocos é o texto deles
  junto, nunca JSON — e guarda o **fim**: as últimas 5 linhas, até 400 caracteres, com `…` no começo
  quando cortou ([22 · D-07](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)). A
  saída inteira é da rota `GET /transcripts/:sessionId/tools/:toolUseId/result`.
- **`mediaType`** e **`size`** no bloco `image`: o tipo declarado e os bytes decodificados — **nunca**
  os dados. A imagem é buscada sob demanda, por `GET /transcripts/:engine/:id/images/:blockId`
  ([22 · D-09, D-10](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)). Imagem por
  URL sai sem `size`.
- **`attachments[]`** em `tool.completed`: mídia que o `summary` não carrega — nunca bytes no frame
  (plano 27, B-14). `kind` é **aberto**: `image` (com `blockId`, `mediaType?`, `size?` — a imagem está
  **aninhada** no bloco do `tool_result`, então o `blockId` ganha um terceiro nível,
  `<uuid>:<índice>:<subÍndice>`, buscado pela **mesma** rota `GET /transcripts/:engine/:id/images/:blockId`
  que a imagem de um prompt usa), `link` (com `uri`, `title?` — mostrado como texto; vira link clicável
  só por decisão do cliente, nunca do backend, e `javascript:`/`data:` nunca viram um), ou `unknown`
  (com `type`, o nome do motor para o bloco — nunca um erro). O texto de um `resource`/`resource_link`
  de MCP não é um anexo: o CLI já o achata em texto antes da mensagem chegar aqui, e o texto basta
  ([27 · F0](../../plans/27-conversation-losses/F0-spike.md)).

### O contexto do prompt — `attachments`

`session.prompt.attachments` é uma união por `kind`, com até **20** itens (`maxItems` do schema):

| `kind` | Campos | O que é |
|---|---|---|
| `file` — ou ausente, como era antes | `path`, `range?` `{ startLine, endLine }` | um arquivo, ou linhas dele, **dentro da pasta da sessão** |
| `folder` | `path` | uma pasta dentro da pasta da sessão |
| `upload` | `attachmentId` | o que `POST /sessions/:sessionId/attachments` respondeu: imagem, ou texto arrastado do desktop |
| `text` | `source` (`terminal`), `label` (≤ 200), `content` (≤ 16 384) | o que um provedor do cliente tem e a pessoa já vê — o terminal do [plano 12](../../plans/12-integrated-terminal/README.md) |

- **Arquivo e pasta são referência, nunca conteúdo.** O backend os confere na pasta da sessão — tudo
  ou nada — e compõe a referência num formato delimitado; o Claude os lê pelo `Read`, que o hook
  `PreToolUse` grava na trilha. Conteúdo colado no prompt seria leitura de arquivo que a trilha nunca
  viu ([08 · D-01](../../plans/08-claude-panel/decisions.md#d-01--como-a-menção-chega-ao-claude)).
- **`text` é a exceção declarada**: vai delimitado e rotulado pela origem, com teto — nunca como se a
  pessoa tivesse digitado.
- `range` conta linhas a partir de 1 (`minimum` do schema); `endLine` antes de `startLine` é recusado
  pelo backend com `INVALID_INPUT` — ordem entre dois campos não é limite de um.
- A imagem **não** viaja no frame: o frame tem 64 KB, e um print de tela não cabe
  ([08 · D-02](../../plans/08-claude-panel/decisions.md#d-02--imagem-no-prompt)).
- **O que o Claude recebe** é composto no backend, igual para web e app: o texto digitado, uma linha
  em branco e, na ordem escolhida, uma linha por referência — `<reference path="src/a.ts" />`,
  `<reference path="src/a.ts" lines="10-20" />`, `<reference path="docs" kind="folder" />` (caminho
  relativo à pasta da sessão; a própria pasta é `.`) — e um bloco por texto:
  `<context source="terminal" label="terminal: bash">…</context>` (o texto de um arquivo do desktop vai
  com `source="upload"` e o nome do arquivo como `label`). A imagem vai ao lado, como bloco `image` do
  `SDKUserMessage`.
- **Todo `@` que começa palavra no texto digitado ganha um `WORD JOINER` (U+2060) antes** — o CLI expande
  `@caminho` em conteúdo sem `Read` e sem hook quando o `@` vem no começo ou depois de espaço (lido no CLI
  2.1.277, [descoberta §10.1](../../discovery/01-descoberta-claude-agent-sdk.md#101--caminho-no-streaming-input-é-expandido-pelo-cli-sem-read-d-01-r-10));
  com o caractere invisível antes, o `@` deixa de casar, e o modelo, se quiser o arquivo, o lê pelo
  `Read`. Um `@` dentro de palavra (`a@b.com`) fica como está.
- **Tudo ou nada**: o primeiro item recusado, na ordem escolhida, recusa o prompt inteiro, com o
  `correlationId` — `WORKSPACE_NOT_ALLOWED` (fora da pasta, `..`, absoluto de outra pasta, symlink que
  sai), `FILE_NOT_FOUND`, `FILE_NOT_TEXT` (binário que não é imagem, PDF), `INVALID_INPUT`
  `session.error.referenceKind` (`params.path`, `params.kind`: pasta nomeada como arquivo, ou o
  contrário), `ATTACHMENT_NOT_FOUND`.
- O `content` de um `text` nunca chega ao log — nem no `ws.inbound`, onde é trocado pelo marcador de
  redação, nem no `claude.input`, que leva o texto digitado (cortado) e, do contexto, só tipo, caminho,
  linhas, tamanho e hash.

**`POST /sessions/:sessionId/attachments`** (Bearer) — `multipart/form-data` com um campo `name` (o nome
do arquivo na máquina da pessoa) e uma parte `file`, lida em stream e cortada um byte depois do teto
(`RC_ATTACHMENT_MAX_BYTES`, até 5 MiB). O tipo é o **dos bytes**, nunca o declarado:

```jsonc
// 201
{ "attachmentId": "att_01J…", "kind": "image", "mediaType": "image/png", "name": "print.png", "size": 48213 }
```

| Status | Quando |
|---|---|
| `201` | guardado — ou os mesmos bytes já estavam guardados para a sessão, e é o mesmo id (retry) |
| `400` `INVALID_INPUT` | não é formulário, ou falta a parte `file`; `sessionId` que não é um |
| `403` / `404` | sessão de outra pessoa / sessão que não está viva |
| `413` `PAYLOAD_TOO_LARGE` | acima do teto (`session.error.attachmentTooLarge`, `params.limit`) |
| `415` `ATTACHMENT_TYPE_UNSUPPORTED` | fora de PNG/JPEG/GIF/WebP e texto UTF-8 — SVG, PDF, binário (`params.mediaType`, o tipo dos bytes) |

O anexo fica **em memória**, da sessão: nunca na pasta, na trilha ou no log (o log leva tipo, tamanho e
hash). Some quando a sessão sai do registro, no TTL (`RC_ATTACHMENT_TTL_SECONDS`), ou, passada a memória
de todos juntos (`RC_ATTACHMENT_MEMORY_BYTES`), do mais antigo para o mais novo. Id desconhecido, de
outra sessão ou que já sumiu é o mesmo `ATTACHMENT_NOT_FOUND` no prompt.

### A fila de prompts

O prompt que chega durante um turno fica **no backend** até o turno terminar, e só então vai ao SDK —
um prompt entregue ao SDK não se tira mais ([08 · D-14](../../plans/08-claude-panel/decisions.md#d-14--a-fila-de-prompts)):

```
→ command  session.prompt         { sessionId, text: "e os testes?" }
← ack      command.accepted
← event    prompt.queued          { queueId: "q_01J…", position: 1, promptedBy, preview: "e os testes?" }
   … o turno em curso termina …
← event    prompt.dequeued        { queueId: "q_01J…", reason: "started" }
```

- Todo observador vê a mesma fila, e qualquer um tira um prompt dela com `session.cancelQueuedPrompt`
  (`prompt.dequeued` com `reason: cancelled`). O que já começou é `CONFLICT`
  (`session.error.queuedPromptStarted`); o que a fila não tem é `QUEUED_PROMPT_NOT_FOUND`.
- A ordem é a de chegada; tirar um prompt sobe os de trás uma posição.
- `preview` é o começo do texto (120 caracteres), cortado no backend — o prompt inteiro é do turno,
  quando ele roda. `promptedBy` é o **tipo** de cliente que mandou (`web`·`mobile`), nunca quem: a fila é
  de uma sessão de um dono só.
- Cancelar de novo o que já saiu por cancelamento é `ack` sem efeito; a sessão que fecha leva a fila
  junto, sem `prompt.dequeued`.

---

## O fluxo de permissão

O coração do sistema.

```
Claude quer usar Bash
   │
   ▼
Backend: canUseTool() é chamado — o loop do agente BLOQUEIA
   │
   ├─► event   permission.requested   (para TODAS as connections que observam)
   │
   ├─► push    (para os devices registrados, se ninguém estiver online)
   │
   ▼
Backend aguarda  ─────────► timeout (default 120 s) ──► deny automático
   │
   ◄── response  permission.resolve  { requestId, decision, scope? }
   │
   ├─► event   permission.resolved   (para TODAS as connections — inclusive quem respondeu)
   │
   ▼
canUseTool() retorna { behavior: 'allow' | 'deny' } — o loop destrava
```

Payload de `permission.requested`:

```jsonc
{
  "requestId": "req_...",        // idempotência é por ESTE campo
  "toolUseId": "toolu_...",
  "kind": "shell",                // a ferramenta canônica, como no tool.started
  "label": { "messageKey": "sessions.tool.shell", "params": { "command": "rm -rf build/" } },
  "subject": { "command": "rm -rf build/" },
  "changes": [],
  "origin": { "engine": "claude", "native": "Bash" },   // opaco
  "rawInput": { "command": "rm -rf build/" },          // opaco: só a entrada exata
  "title": "permission.tool.shell",                     // chave por kind
  "description": "rm -rf build/",
  "riskHint": "destructive",      // read | write | destructive — derivado no backend, pelo kind
  "defaultToNo": true,
  "suggestions": [
    { "scope": "once",    "labelKey": "permission.scope.once" },
    { "scope": "session", "labelKey": "permission.scope.session" },
    { "scope": "project", "labelKey": "permission.scope.project",
      "pattern": "shell(rm -rf build/)", "lifetimeMs": 7776000000 },
    { "scope": "always",  "labelKey": "permission.scope.always",
      "pattern": "shell(rm -rf build/)", "lifetimeMs": 7776000000 }
  ],
  "reaches": [                    // os alcances que uma regra deixada por esta resposta pode ter
    { "reach": "exact",  "patterns": ["shell(rm -rf build/)"] },
    { "reach": "prefix", "patterns": ["shell(rm:*)"] }
  ],
  "expiresAt": "2026-09-13T12:02:00.000Z"
}
```

`labelKey` e não `label`: o servidor **nunca** manda prosa, nem dentro de uma sugestão. Ver
[i18n](02-i18n.md).

**`project` e `always` chegam com a regra que deixariam** — `pattern`, o padrão mais estreito que
cobre esta invocação e o mesmo que a resposta grava, e `lifetimeMs`, a validade default da
instalação, contada a partir da resposta. É o que deixa a tela dizer o alcance por extenso antes de
alguém escolher, sem um segundo matcher no cliente nem um "90 dias" escrito à mão
([03 · D-12](../../plans/03-rules-and-audit/decisions.md#d-12--o-alcance-vem-na-pergunta)).
Invocação sem alcance possível não recebe as duas sugestões, e `project` exige workspace.

**`reaches` são os alcances, e o cliente escolhe um, nunca um padrão**
([23 · B-10](../../plans/23-fluid-permissions/F2-rule-reach.md)). `exact` é este input; `prefix` (só
shell) cobre todo comando que começa como cada comando desta linha, um padrão por comando; `tool`
(nunca shell) é toda invocação da tool. O `pattern` das sugestões é o do `exact`, mantido para quem
não lê `reaches`. A resposta leva `reach`; o servidor recalcula os padrões a partir do pedido e recusa
com `INVALID_INPUT` um alcance que não ofereceu, deixando o pedido aberto. O alcance vale para
`session`, `project` e `always`. Ver
[backend/04](../backend/04a-claude.md#o-alcance-de-uma-regra-nascida-no-card).

Resposta:

```jsonc
{ "kind": "response", "type": "permission.resolve", "correlationId": "<id do request>",
  "payload": { "requestId": "req_...", "decision": "allow",
               "scope": "once",         // once | session | project | always
               "reach": "prefix",       // exact (default) | prefix | tool — um dos `reaches`
               "reason": "..." } }      // obrigatório quando decision = deny
```

A obrigatoriedade condicional do `reason` é **do schema**, não de validação espalhada pelo
código — ver [campo obrigatório por condição](#campo-obrigatório-por-condição).

### A pergunta e o plano — `interaction`

Quando o agente pergunta algo (no Claude, `AskUserQuestion`), o pedido **continua sendo um pedido de permissão** — mesmo
`requestId`, mesma idempotência, a primeira resposta vence, o prazo nega, só o dono responde, toda
decisão é auditada — e ganha uma `interaction` do tipo `question`, com as perguntas **já
normalizadas pelo adapter do motor**. O cliente desenha a `interaction` e nunca lê o `rawInput`
([plano 24](../../plans/24-structured-questions/README.md); a definição é a `interaction`, que era a
`question-interaction`, [28 · B-20](../../plans/28-agent-neutral-core/F3-interactions.md#b-20--a-interação-plan-)):

```jsonc
{
  "requestId": "req_…", "toolUseId": "toolu_…", "kind": "question",
  "label": { … }, "subject": {}, "changes": [], "origin": { … }, "rawInput": { … },
  "title": "permission.tool.question",          // sem description: quem desenha é a interaction
  "riskHint": "read", "defaultToNo": false,      // a pergunta não tem efeito colateral
  "suggestions": [], "reaches": [],               // não há "sempre responder assim"
  "expiresAt": "…",                               // RC_QUESTION_TIMEOUT_MS, não o da permissão
  "interaction": {
    "kind": "question",                           // ou "plan" — ver abaixo
    "malformed": false,
    "questions": [
      { "id": "q1", "header": "Avaliação", "prompt": "Qual tipo de avaliação você quer?",
        "multiSelect": false,
        "options": [
          { "label": "Backend (Recommended)", "description": "…", "preview": "```ts\n…\n```" },
          { "label": "Frontend", "description": "…" }   // sem preview: o campo fica ausente
        ] }
    ]
  }
}
```

- **Ids pela posição** (`q1`…`q4`), estáveis dentro do pedido. Textos acima do `maxLength` do schema
  são **truncados** na normalização, e não recusados: o texto é do Claude, e o pedido precisa chegar.
  O "(Recommended)" no rótulo fica intacto — a resposta precisa do rótulo exato.
- **`malformed: true`, com `questions: []`**, para o que não se lê com segurança: nenhuma pergunta ou
  mais de quatro, menos de duas ou mais de quatro opções, opção sem rótulo, pergunta sem opções (o
  modo estendido do CLI), texto de pergunta repetido, rótulo repetido na mesma pergunta. O cliente
  mostra um card **só de recusa**, e o backend recusa um `allow`.
- **O preview é markdown**, desenhado com o markdown seguro; nunca HTML.

A resposta leva as escolhas **por id de pergunta**, com a lista de rótulos e o "Outro" em campo
separado. A string unida por `", "` que o SDK espera só existe no adapter do backend:

```jsonc
{ "kind": "response", "type": "permission.resolve", "correlationId": "<id do request>",
  "payload": { "requestId": "req_…", "decision": "allow",
               "answers": [
                 { "questionId": "q1", "selected": ["Backend (Recommended)"] },
                 { "questionId": "q2", "selected": ["Lint", "Testes"], "other": "e a CI" }
               ] } }
```

- **Toda pergunta é obrigatória**, e o backend valida as respostas contra as perguntas que ele mesmo
  publicou. `allow` sem `answers`, `answers` num pedido que não é pergunta ou num `deny`, id
  inexistente ou repetido, pergunta sem resposta, rótulo que não é opção daquela pergunta, duas
  escolhas numa escolha única, "Outro" vazio depois de `trim` e `allow` num pedido `malformed` são
  `PERMISSION_ANSWERS_INVALID` (422) — e o pedido **continua aberto**. Os `details[]` dizem a regra e
  a pergunta, nunca o texto digitado.
- **`scope` e `reach` são ignorados** numa pergunta: vale `once`, e nenhuma regra nasce.
- **Recusar** é `deny` com `reason`, como em qualquer pedido; o cliente manda a chave padrão de recusa
  quando a pessoa não escreve nada.
- **No vencimento**, o Claude recebe um `deny` que diz o que aconteceu ("The user did not answer in
  time…"), e as conexões recebem `permission.resolved`, como em qualquer pedido.

`permission.resolved` leva as mesmas `answers` quando a decisão foi `allow` numa pergunta — para o
outro cliente trocar o card pela pergunta respondida, para a linha da tool ao vivo, no replay do
`session.attach` e no `GET` de estado. No histórico, as respostas chegam no campo `question` do
`tool.completed`, casadas pelo `toolUseId` com o que o backend gravou; uma sessão respondida fora do
produto não tem registro nosso e mostra as perguntas e o `summary`. O `tool.started` de uma pergunta
leva a mesma `interaction`, para o histórico desenhá-la sem o input cru.

**O plano** (`interaction.kind: 'plan'`, [28 · B-20](../../plans/28-agent-neutral-core/F3-interactions.md#b-20--a-interação-plan-)):
quando o agente apresenta um plano para aprovar (no Claude, `ExitPlanMode`), o pedido leva
`{ kind: 'plan', markdown, path? }` — o texto do plano e o arquivo em que o agente o gravou, quando diz —,
com `defaultToNo: true` e sem `suggestions` nem `reaches`: nenhuma regra aprova um plano. Aprovar é o
mesmo `permission.resolve` com `allow`, e o modo em que a sessão segue é o `session.setPermissionMode` que
o cliente manda depois; recusar é `deny` com o motivo, que volta ao agente. Os dois clientes escolhem o
card do plano por esse `kind`, e não pelo nome da ferramenta. Capacidade `planApproval`.

### Quando um workflow responde — `handledBy`, `answeredBy`, `permission.handedOver`

Uma pergunta ou um plano pode ser respondido por um **workflow que o dono da sessão ativou**
([ADR-030](00-decisions.md#adr-030--um-workflow-ativado-responde-pergunta-e-plano-nunca-ferramenta),
[plano 35](../../plans/35-workflow-auto-answers/README.md)). Nunca uma permissão de ferramenta: só
uma `interaction` de `kind` `question` ou `plan` chega a um workflow.

- **A reivindicação** acontece depois das regras e do modo (um `deny` de regra recusa antes) e antes
  de publicar. Reivindicado, o `permission.requested` sai com `handledBy: { workflowId, workflowName }`
  — o card aparece marcado "sendo respondida pelo workflow «nome»", **ainda respondível**: quem está
  olhando pode responder antes. **Nenhum push** sai enquanto o workflow responde, e o `expiresAt` é o
  prazo do respondedor (`respondWithin` do passo: 3 min por padrão, 10 min no teto), não o humano.
- **A resposta do workflow** é validada como a do humano e liquidada pelo mesmo caminho: a primeira
  vence. `permission.resolved` sai com `auto: true`, `via: 'workflow'`, `resolvedBy` = o dono que
  ativou o workflow (como numa regra — [35 · D-28](../../plans/35-workflow-auto-answers/decisions.md#f1--a-porta-de-resposta)), e com
  `answeredBy: { workflowId, workflowName, runId, step }` — o que a linha da ferramenta diz
  ("respondida pelo workflow «nome»") e o link para a execução.
- **A devolução** é o evento `permission.handedOver`, para todas as conexões da sessão:

  ```jsonc
  { "kind": "event", "type": "permission.handedOver",
    "payload": { "requestId": "req_…", "reason": "lowConfidence",
                 "expiresAt": "…",               // o prazo humano, inteiro, contado daqui
                 "recommendation": { "answers": [ { "questionId": "q1", "selected": ["pnpm"] } ],
                                     "why": "…", "confidence": "low" } } }
  ```

  `reason` é um código fechado — `unsure`, `lowConfidence`, `invalidAnswer`, `invalidOutput`,
  `timeout`, `failed`, `conflict` —, traduzido pelo cliente. A `recommendation` é conferida contra as
  perguntas publicadas antes de sair (nunca um rótulo que não é opção); num plano, leva `decision`
  (`approve`·`reject`). O `why` é texto do agente: mostrado como texto, nunca no push. Em `conflict`
  (dois workflows quiseram o mesmo pedido, e nenhum responde), `conflict[]` lista os dois. O cliente
  aplica a devolução **no mesmo card** (o mesmo `requestId`): tira a marca, mostra a recomendação acima
  das opções, pré-seleciona a recomendada e o novo `expiresAt`. O push que a reivindicação segurou sai
  agora, com a chave da devolução.
- Os campos novos são opcionais: um cliente que não os conhece continua lendo os dois eventos. O replay
  do `session.attach` e o `GET` de estado do pedido carregam `handledBy` enquanto o workflow responde.

### Regras não negociáveis

1. **Idempotência por `requestId`.** Múltiplos clientes observam a mesma sessão, e o cliente
   pode reenviar após reconectar. Segunda resolução do mesmo `requestId` é `ack` silencioso,
   nunca erro, nunca dupla execução.
2. **Primeira resposta vence.** Web e mobile podem responder ao mesmo tempo. A segunda
   recebe `ack` e o evento `permission.resolved` com o `resolvedBy` real.
3. **Timeout nega.** Expirou → `deny` com `PERMISSION_REQUEST_EXPIRED`. Silêncio nunca
   autoriza.
4. **`deny` exige `reason`.** Vai para a auditoria e volta ao Claude como mensagem.
5. **Toda decisão é auditada** — quem, quando, de qual device, qual foi o input exato.

**Saber o estado de um pedido é HTTP, não socket.** Quem chega por um push não espera o replay do
`session.attach` para descobrir se o pedido ainda existe: pergunta em
`GET /sessions/:sessionId/permissions/:requestId`, que responde pendente (com o payload acima),
resolvido (com os campos de `permission.resolved`), `410`, `404` ou `403`. Responder continua
sendo o `permission.resolve` deste contrato. Ver
[backend/03](../backend/03-modules.md#permission) e
[02 · D-22](../../plans/02-mobile-approval/decisions.md#d-22--revalidar-é-perguntar-não-esperar).

---

## Retomada

`session.start` com `resumeFrom: { engine, id }` continua uma conversa do histórico, no motor dela. `workspacePath` é o `cwd`
da conversa — ela é procurada **dentro** desse workspace, e é por ele que o SDK acha o arquivo.

| Situação | Resposta |
|---|---|
| a conversa pode ser continuada | `command.accepted` e depois `session.started` de uma sessão **nova** — `seq` recomeça em 1 —, com `conversation` e `resumedFrom` |
| `forkAt` que não é prompt da conversa | `error` `INVALID_INPUT` (`session.error.forkPointUnknown`) |
| o CLI recusou o ponto de fork | `error` `SESSION_FORK_REJECTED` (`409`) — a tela oferece a retomada simples, sem repetir o fork |
| a conversa já está **viva para o chamador** (em sessão aberta ou retomada por ele) | `session.attached { sessionId, replayed: 0, gap: false, conversation, resumedFrom? }` da sessão viva — **retomar o que está vivo é attach**, nunca um segundo subprocesso. A conexão já fica anexada; a tela que segue faz o próprio `session.attach` para o replay |
| duas retomadas da mesma conversa chegam juntas | uma `query()` só: a primeira abre, a segunda recebe o `session.attached` |
| workspace fora da allowlist | `error` `WORKSPACE_NOT_ALLOWED` (`403`) |
| conversa inexistente, de outro workspace, sem `cwd`, ou aberta aqui por outra pessoa | `error` `SESSION_NOT_FOUND` (`404`) — a mesma resposta, de propósito |
| motor que não está habilitado, ou id que o motor nunca entrega | `error` `INVALID_INPUT` (`transcript.error.invalidSessionId`, `params.engine`) |
| instalação no limite | `error` `SESSION_LIMIT_REACHED` (`params.limit`, `params.retryAfterSeconds`) |
| um orçamento bloqueante do usuário ou da pasta chegou a 100 % | `error` `USAGE_BUDGET_EXCEEDED` (`429`, `params`: `budgetId`, `scope`, `folder?`, `period`, `unit`, `limit`, `spent`, `resetsAt`, `retryAfterSeconds`) antes de subir subprocesso — e o mesmo para um `session.prompt` que chega depois do turno que cruzou o orçamento; o prompt já aceito roda ([plano 16, B-26](../../plans/16-usage-and-cost/F3-budgets.md#b-26--recusa-de-novos-turnos-)). Com o banco de uso fora e orçamento bloqueante, `SERVICE_UNAVAILABLE` (`503`) |

O cliente reconhece a resposta à **sua** retomada por um de três frames: `session.started` ou
`session.attached` cujo `conversation` ou `resumedFrom` é a conversa pedida (mesmo `engine` e `id`), ou `error` cujo
`correlationId` é o `id` do comando. O histórico anterior à retomada vem do transcript (HTTP), nunca
do ring buffer — que só guarda o que esta sessão disse.

**O cliente tem prazo para a resposta: 30 s.** O backend sempre responde — sessão, junção ou
recusa —, então silêncio é resposta perdida com o socket. Passado o prazo, a tela para de esperar,
mostra `RESUME_TIMEOUT` (chave `session.error.resumeTimeout`, gerada no cliente) e deixa tentar de
novo; resposta antes do prazo o cancela ([plano 05 · B-26](../../plans/05-hardening-operations/F0-limits.md)).

---

## Slash commands

O menu vem da **instalação**, nunca de uma lista nossa: `GET /sessions/:sessionId/commands`
(Bearer) pergunta ao `supportedCommands()` da sessão viva. É HTTP e não comando, pela mesma razão
do estado de um pedido de permissão — é uma pergunta com resposta, não um fato do stream.

```jsonc
{ "cliVersion": "2.1.277",          // do binário que o SDK spawnou; null antes do primeiro turno
  "commands": [
    { "name": "init", "description": "…", "argumentHint": "", "aliases": [], "builtin": true,
      "suggested": true, "origin": "builtin", "label": "init", "shadowed": false },
    { "name": "remote-claude-user:notes", "label": "notes", "origin": "user", "shadowed": false, … }
  ] }
```

Desde o plano 08 (F5) cada item diz de onde vem e como aparece:

- `origin` — `builtin` (o marcador `builtin` do SDK: é do próprio Claude Code), `project` (o `.claude/`
  do projeto, ou um plugin que as configurações do projeto ligam), `user` e `system` (as skills que o
  [plano 13](../../plans/13-claude-settings/README.md) traz pelos plugins locais `remote-claude-user` e
  `remote-claude-system`). Lido pelo marcador e pelo prefixo do nome qualificado, nunca por lista nossa;
- `label` — o nome sem o prefixo do plugin, o que a pessoa lê. O que se insere é **`name`**, o que o CLI
  roda;
- `shadowed` — dois itens podem ter o mesmo nome, e os dois aparecem. Entre um `builtin` e um sem
  marcador, `/nome` roda o `builtin` **qualquer que seja a ordem** em que o SDK os listou (é o que o
  `sdk.d.ts` documenta), e o sem marcador vem com `shadowed: true`. Um nome qualificado nunca é encoberto.

**Antes da sessão — `GET /catalog?workspacePath=`** (Bearer). O rascunho não tem sessão
([08 · D-07](../../plans/08-claude-panel/decisions.md#d-07--a-sessão-nasce-no-primeiro-prompt)), e o menu,
o seletor de modelo e o conjunto de contexto precisam da instalação. Responde do catálogo que as sessões
preenchem, por versão do CLI e pasta; sem nada para a pasta, abre **uma** `query()` que só pergunta — não
recebe prompt, não custa cota, conta no teto de sessões enquanto vive — e a fecha. Duas conversas pedindo
juntas fazem uma chamada ([08 · D-13](../../plans/08-claude-panel/decisions.md#d-13--o-catálogo-antes-da-sessão)).

```jsonc
{ "cliVersion": "2.1.277",
  "commands": [ /* como acima */ ],
  "models": [ /* como GET /sessions/:sessionId/models */ ],
  "limits": { "attachmentMaxBytes": 5242880, "attachmentImageTypes": ["image/png", "…"],
              "contextWarnFraction": 0.25, "draftWindowTokens": 200000, "contextMaxBytes": 8388608 } }
```

| Status | Quando |
|---|---|
| `200` | o catálogo |
| `400` / `403` / `404` / `422` | a pasta, como `GET /sessions` a recusa |
| `429` `SESSION_LIMIT_REACHED` | sem vaga para a consulta |
| `502` / `504` | o CLI falhou ou não respondeu — o composer segue, e `/nome` digitado vai como texto |

| Status | Quando |
|---|---|
| `200` | a lista, **sem** os internos (`__`) e os mortos (`(removed)`, `Renamed to`) — filtrados por metadado, no backend, uma vez; os sugeridos primeiro, na ordem do ranking, e os demais por nome |
| `400` `INVALID_INPUT` | `sessionId` que não é um |
| `403` / `404` | sessão de outra pessoa / sessão que não está viva |
| `502` `AGENT_UNAVAILABLE` / `504` `AGENT_TIMEOUT` | o SDK falhou ou não respondeu no prazo — **a caixa de prompt continua utilizável**: o menu é descoberta, não fronteira |

Disparar o comando é mandar o texto como prompt (`session.prompt { text: "/init" }`), e ele passa
pelo fluxo normal de permissão. Comando que **não existe** na instalação — nem como nome nem como
alias, incluídos os que o menu esconde — é recusado antes de chegar ao Claude:
`error` `INVALID_INPUT` (`session.error.unknownCommand`, `params.command`), com `correlationId` do
`session.prompt`. Lista indisponível não recusa nada: o prompt segue. Ver
[backend/04 — Slash commands](../backend/04a-claude.md#slash-commands-init-gerar-readme-e-agentsmd).

---

## Desfazer arquivos

Dois passos, porque confirmação sem lista é confirmação sem informação.

**1. O alcance — `GET /sessions/:sessionId/checkpoints`** (Bearer). Os pontos de desfazer da
sessão viva (e, numa retomada in-place, das sessões anteriores da mesma conversa), mais novo
primeiro, cada um com o que aconteceria **agora** a cada arquivo — diff nosso entre o snapshot, o
que a sessão deixou e o que está no disco:

```jsonc
{ "checkpoints": [
  { "promptId": "…", "label": "refatore o parser",   // o prompt do turno; null se não houve
    "at": "2026-09-26T12:00:00.000Z",
    "files": [
      { "path": "/…/a.ts", "outcome": "revert",   "action": "restore" },   // ou "delete"
      { "path": "/…/b.ts", "outcome": "preserve", "reason": "modifiedOutside" },
      { "path": "/…/c.ts", "outcome": "unchanged" }
    ] } ] }
```

`400` para id malformado, `403`/`404` como acima.

**2. O desfazer — `session.rewindFiles { sessionId, promptId }`.** Os arquivos voltam ao estado
de **antes** do turno `promptId`: todo caminho que esse turno **ou um posterior** tocou, cada um
ao snapshot do primeiro desses turnos que o tocou.

| Situação | Resposta |
|---|---|
| desfez | `command.accepted` e depois `session.rewound` para todos que observam, com `reverted`, `preserved` (com motivo), `unchanged` e `failed` |
| algum arquivo não pôde ser restaurado | o mesmo `session.rewound`, com o caminho em `failed`, seguido de `error` `INTERNAL_ERROR` (`session.error.rewindIncomplete`, `params.failed`) — nenhum arquivo fica pela metade |
| um turno está em execução, ou outro desfazer da mesma sessão está em curso | `error` `SESSION_LOCKED` (`session.error.locked`, `params.reason`: `turnRunning`·`rewindRunning`) |
| sessão encerrada ou inexistente | `error` `SESSION_NOT_FOUND` |
| `promptId` que não é ponto de desfazer desta sessão | `error` `INVALID_INPUT` (`session.error.rewindTargetUnknown`) |
| trilha indisponível | `error` `INTERNAL_ERROR` — **nada** foi tocado: desfazer sem rastro não acontece |

**A trava vale nos dois sentidos.** Enquanto um desfazer devolve os arquivos, `session.prompt` é
recusado com `SESSION_LOCKED` (`reason: rewindRunning`) — um turno que começasse ali leria um disco
pela metade ([plano 05 · B-27](../../plans/05-hardening-operations/F0-limits.md)).

**Rejeitar um arquivo é o desfazer com `paths`.** `session.rewindFiles { sessionId, promptId, paths }`
faz o mesmo cálculo, só para os caminhos pedidos — o `UndoPlanner` já decide cada um sozinho, então
filtrar é reusar o mesmo cálculo, com as mesmas garantias; caminho que o desfazer não alcança
simplesmente não é tocado ([08 · D-08](../../plans/08-claude-panel/decisions.md#d-08--rejeitar-por-arquivo-e-por-trecho)).

**Rejeitar um trecho é `session.rejectChange { sessionId, path, hunkId, revision }`.** Os trechos são
calculados no backend entre o snapshot de antes da sessão e o disco **agora**
(`GET /sessions/:sessionId/changes/file`), e só quando o disco ainda tem o que a sessão deixou — senão o
arquivo é `modifiedOutside` e só se rejeita inteiro, preservando-o. `revision` é o hash do disco no
cálculo: mudou, `SESSION_CHANGE_STALE` (`409`). O resultado é o mesmo `session.rewound`, com `hunkId`,
e as mesmas travas (`SESSION_LOCKED`) e a mesma trilha antes do disco. O mesmo trecho reenviado com a
mesma `revision`, já aplicado, responde `unchanged` e não escreve de novo. Rejeitar o último trecho de um
arquivo que a sessão criou o apaga. A rejeição passa a ser a linha de base da sessão — o arquivo continua
"como a sessão deixou", e outros trechos dele ainda se rejeitam.

**Desfazer uma rejeição é `session.restoreChange { sessionId, path }`** — o "desfazer em vez de
confirmar" da [08 · D-08](../../plans/08-claude-panel/decisions.md#d-08--rejeitar-por-arquivo-e-por-trecho).
A rejeição (de trecho ou de arquivo, pelo `session.rewindFiles` com `paths`) guarda em memória, com a
sessão viva, o conteúdo que substituiu; desfazer o devolve, byte a byte, enquanto o arquivo ainda tem o
hash que a rejeição deixou — senão `SESSION_CHANGE_STALE`; sem rejeição a desfazer, `NOT_FOUND`
(`session.error.changeNotFound`). Mesmas travas, trilha antes do disco (`session.filesRewound` com
`details.restoredRejection`), e o resultado é um `session.rewound` com o arquivo em `reverted`.

Os caminhos das alterações são **absolutos**, como os do desfazer: é o que o `session.rewindFiles` com
`paths`, o `session.rejectChange` e o `session.restoreChange` recebem, e o que
`GET /sessions/:sessionId/changes` devolve. Caminho de `paths` que o ponto não alcança é recusado com
`INVALID_INPUT` (`session.error.rewindPathUnknown`) — nunca ignorado em silêncio.

Motivos de `preserved`: `modifiedOutside` (alguém alterou depois da sessão), `notRestorable`
(grande demais ou ilegível para snapshot), `unsafePath` (virou link, deixou de ser arquivo regular,
ou o diretório deixou de resolver) e `noBaseline` (nada registra como a sessão o deixou). Ver
[backend/04 — Desfazer arquivos](../backend/04a-claude.md#desfazer-arquivos--o-store-é-nosso).

---

## A pasta assistida — `workspace.*`

O explorer e o editor precisam saber quando o disco muda — o Claude escreve o tempo todo. A mudança
chega por **assinatura** no socket que já existe ([07 · D-07](../../plans/07-explorer-and-editor/decisions.md#d-07--o-transporte-da-mudança-e-o-seq-do-stream)):

```
→ command  workspace.watch     { workspacePath: "/srv/projects/app" }
← ack      workspace.watching  { watchId: "w_01J…", workspacePath: "/srv/projects/app" }
← event    workspace.filesChanged  seq 1  { watchId, changes: [{ path: "src/a.ts", kind: "changed", origin: "agent", engine: "claude" }] }
← event    workspace.filesChanged  seq 2  { … }
```

- **`seq` é do `watchId`**, começa em 1 e não tem relação com sessão nenhuma. O frame não leva
  `sessionId`. O `workspace.watchStopped` é o último frame do stream e leva o `seq` seguinte.
- **O `ack` vem antes de tudo.** Nada do `watchId` chega antes do `workspace.watching`; o que mudou
  antes dele o cliente vê ao carregar a árvore.
- **Mesmo cliente, mesma pasta:** um segundo `workspace.watch` da mesma connection para a mesma pasta
  (pelo caminho real) devolve o **mesmo** `watchId` — um único `unwatch` o encerra.
- **Sem replay.** O que importa depois de uma queda é o disco **agora**, que uma recarga dá melhor
  que mil eventos reencaminhados: a reconexão refaz o `workspace.watch` (novo `watchId`, `seq` do 1)
  e recarrega a árvore por HTTP.
- **`origin` rotula, não decide**: é o que o servidor consegue dizer de quem mudou — uma escrita do
  Claude (ouvida pelo barramento interno, `session.fileStateRecorded`), da pessoa pelas rotas de
  `files`, ou outra coisa. Ausente quando não sabe.
- **`overflow: true`** é "mudou mais do que o evento carrega": o cliente recarrega em vez de remendar.
  Também é o que recebe uma connection que ficou para trás (o socket acumulou demais): as mudanças
  que não couberam viram um `overflow` só, quando ela alcança.
- **Cliente que nunca pede, ignora.** O app Flutter não tem explorer nem editor; recebe os tipos
  gerados e, se um frame `workspace.*` chegar, o descarta sem deixar o `seq` dele tocar o ponto de
  retomada da sessão aberta (plano 07, B-05).
- Os limites do [plano 05](../../plans/05-hardening-operations/README.md) valem para os comandos
  novos; o teto de assinaturas por connection é `WATCH_LIMIT_REACHED`, e o sistema que recusa mais
  watches é `WATCH_UNAVAILABLE` com `retryAfterSeconds`.

O comportamento do watcher — o que é assistido, a coalescência, a liberação garantida — é da
[F3 do plano 07](../../plans/07-explorer-and-editor/F3-file-watch.md); este é o contrato.

---

## Acompanhar um transcript — `transcript.*`

Uma conversa começada no editor ou no terminal continua sendo escrita lá enquanto o leitor do
histórico a mostra. O leitor a **assina** no socket que já existe, no molde da pasta assistida
([22 · D-02](../../plans/22-live-history/decisions.md#f0--normas-e-contrato)):

```
GET /transcripts/:id/messages                 → página + lastMessageId: "u-41"
→ command  transcript.follow     { conversation: { engine, id }, afterMessageId: "u-41" }
← ack      transcript.following  { followId: "t_01J…", conversation, activity: "activeElsewhere" }
← event    transcript.appended   seq 1  { followId, conversation, events: […], lastMessageId: "u-44", activity, working: true }
← event    transcript.appended   seq 2  { …, events: [], working: false }
← event    transcript.reset      seq 3  { followId, conversation, reason: "rewritten" }
```

- **Sem lacuna entre a página e a assinatura.** A página de `GET /transcripts/:id/messages` diz o
  `lastMessageId`, e o `transcript.follow` o manda como `afterMessageId`. O primeiro
  `transcript.appended` é **tudo** o que veio depois dele, mesmo o gravado entre a resposta HTTP e a
  assinatura. Conversa vazia: sem `afterMessageId`, e tudo é novo.
- **O `ack` vem antes de tudo.** Nada do `followId` chega antes do `transcript.following`.
- **`seq` é do `followId`**, começa em 1, e o frame não leva `sessionId`. Buraco no `seq` é frame
  perdido: o cliente relê a página e reassina, nunca remenda.
- **Sem replay. Reconexão é reassinar** com o último `lastMessageId` que o cliente tem — o item
  acima garante que nada se perde. Assinar duas vezes com o mesmo `afterMessageId` dá as mesmas
  entradas.
- **`events` tem a forma do histórico**: os `{ type, payload }` da página, com `at` e `blockId`, na
  ordem da cadeia do SDK e **nunca** do relógio — o prompt enfileirado tem `timestamp` anterior ao do
  resultado que o precede, e é depois dele que o modelo o leu. O cliente os dobra com o **mesmo**
  redutor da página. Um `appended` sem `events` diz só que `activity` ou `working` mudou.
- **Cadeia reescrita é reset.** Rewind, compactação ou fork que tiram da cadeia a entrada que o
  cliente tinha: `transcript.reset { reason: 'rewritten' }`, e a assinatura acaba — o cliente relê a
  página 1 e reassina. Conversa que some do store: `reason: 'gone'`. O reset leva o `seq` seguinte e é
  o último frame do `followId`.
- **`working`** é inferência, dita como tal na tela: `true` só com `activity = 'activeElsewhere'` e a
  última entrada deixando o turno aberto — `tool_use` sem resultado, pensamento, prompt sem resposta
  ([22 · D-12](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend)). O transcript não
  grava o estado do turno.
- **O mesmo cercado da leitura.** Conversa que o chamador não lê é `NOT_FOUND`, igual a um id que não
  existe. **Só a cadeia principal**: subagente continua carregado ao abrir o card
  ([22 · D-13](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend)).
- **Sessão viva deste backend não é acompanhada por aqui**: `activity = 'liveHere'` é recusado com
  `TRANSCRIPT_FOLLOW_LIVE_HERE`, e quem mostra a conversa é a tela da sessão, por `session.attach`.
- **Tetos.** Assinaturas por connection e conversas acompanhadas no total, configurados
  (`RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION`, `RC_TRANSCRIPT_FOLLOW_MAX`); passar de um é
  `TRANSCRIPT_FOLLOW_LIMIT` com `params.limit` e `params.scope` (`connection`·`server`), nunca uma
  degradação silenciosa. A connection que cai solta todas as suas assinaturas.
- **Cliente que nunca pede, ignora** — como `workspace.*`: um frame `transcript.*` sem assinatura
  dele é descartado, e o `seq` dele não toca o ponto de retomada de sessão nenhuma.

Como o backend descobre o que mudou — uma sondagem barata por conversa, compartilhada por todos os
assinantes, e nenhum `fs.watch` — é do [backend/03 §transcript](../backend/03-modules.md#transcript).

---

## Acompanhar o log — `diag.logs.*`

O operador ([08 · O operador](08-authentication.md#o-operador)) acompanha o log do backend ao vivo no
socket que já existe, no molde do `transcript.*` acima
([18 · D-04](../../plans/18-logs-and-diagnostics/decisions.md#d-04--seguir-ao-vivo-long-poll-http-stream-no-websocket-ou-sse)).
A consulta, as facetas, o rastreio e a exportação são HTTP (`/diagnostics/logs*`,
[backend/03](../backend/03-modules.md#diagnostics)); só o seguir é frame:

```text
GET /diagnostics/logs?…                  → página + lastCursor: "e7.4120"
→ command  diag.logs.follow     { filter: { level: "warn" }, afterCursor: "e7.4120" }
← ack      diag.logs.following  { followId: "l_01J…" }
← event    diag.logs.appended   seq 1  { followId, entries: […], lastCursor: "e7.4133" }
← event    diag.logs.appended   seq 2  { followId, entries: […], lastCursor: "e7.4190", gap: 12 }
← event    diag.logs.reset      seq 3  { followId, reason: "restarted" }
→ command  diag.logs.unfollow   { followId }
```

- **Só o operador.** Quem não é recebe `error` `FORBIDDEN` (`diagnostics.error.operatorRequired`)
  **antes** de qualquer `ack` — nenhum frame de linha chega a ele.
- **O mesmo filtro e a mesma redação da página.** `filter` é o `LogFilter` do contrato, validado pelo
  mesmo schema da consulta HTTP; filtro ou cursor inválido é `INVALID_INPUT` com cada campo em
  `details[]` (o cursor que não decodifica, `diagnostics.error.invalidCursor`). As `entries` passam
  pela mesma redação por forma de texto da página ([03-logging](03-logging.md#leitura-pelo-produto)).
- **Sem lacuna entre a página e a assinatura.** A página de `GET /diagnostics/logs` diz o
  `lastCursor` do buffer, e o `diag.logs.follow` o manda como `afterCursor`. O primeiro
  `diag.logs.appended` é **tudo** o que casa depois dele, mesmo o escrito entre a resposta HTTP e a
  assinatura. Sem `afterCursor`, só o que for escrito daí em diante.
- **O `ack` vem antes de tudo.** Nada do `followId` chega antes do `diag.logs.following`.
- **`seq` é do `followId`**, começa em 1, e o frame não leva `sessionId`. Buraco no `seq` é frame
  perdido: o cliente relê a página e reassina, nunca remenda.
- **Sem replay. Reconexão é reassinar** com o último `lastCursor` que o cliente tem. Assinar duas vezes
  com o mesmo `afterCursor` dá as mesmas linhas, enquanto elas estiverem no buffer.
- **Cursor de outra época.** O buffer some no reinício; um `afterCursor` da execução anterior não é
  erro: a assinatura responde `diag.logs.reset { reason: 'restarted' }` e **segue** da linha mais
  antiga que o buffer tem agora — o cliente desenha um divisor. Buffer desligado nesta instalação
  (`RC_LOG_BUFFER_BYTES=0`): `diag.logs.reset { reason: 'disabled' }`, e a assinatura acaba.
- **Em lotes, com teto — nunca fila.** Cada assinatura envia no máximo um teto de linhas por frame e
  de frames por segundo. O que não cabe, o que saiu do buffer antes de ser enviado, ou o que a
  connection não drena — o `bufferedAmount` do socket acima do limiar — vira `gap` com a contagem no
  próximo `diag.logs.appended`, e a assinatura deixa de enfileirar até a connection drenar. Uma rajada
  de log **nunca** atrasa um frame de sessão ou de permissão da mesma connection
  ([18 · R-08](../../plans/18-logs-and-diagnostics/README.md#riscos-e-decisões-em-aberto)).
- **Tetos.** Assinaturas por connection e no total do servidor, configurados
  (`RC_LOG_FOLLOW_MAX_PER_CONNECTION`, `RC_LOG_FOLLOW_MAX`); passar de um é `DIAG_LOG_FOLLOW_LIMIT` com
  `params.limit` e `params.scope` (`connection`·`server`). A connection que cai solta todas as suas
  assinaturas.
- **O handler não loga as linhas.** O `ws.outbound` de `diag.logs.appended` loga o `followId`, a
  contagem e o `gap` — a exceção declarada da [regra do I/O em `debug`](03-logging.md#a-regra-do-io-em-debug),
  sem a qual o log cresceria lendo a si mesmo.
- **Cliente que nunca pede, ignora** — como `workspace.*` e `transcript.*`: um frame `diag.logs.*` sem
  assinatura dele é descartado, e o `seq` dele não toca o ponto de retomada de sessão nenhuma.

Nas três pontas na mesma entrega: o schema em `packages/contracts/schema/` (`commands/diag-logs-*`,
`acks/diag-logs-following`, `events/diag-logs-*`, `definitions/log-entry` e `log-filter`), os tipos
TypeScript e Dart gerados, e a lista de frames do `contracts-guards.spec.mjs`
([18 · S-132](../../plans/18-logs-and-diagnostics/scenarios.md)).

---

## A trilha ao vivo — `audit.*`

A tela de auditoria aberta fica sabendo das entradas novas pelo socket que já existe, fora das sessões
([14 · D-12](../../plans/14-audit-explained/decisions.md#d-12--entradas-novas-com-a-tela-aberta)). A
lista continua sendo HTTP (`GET /audit/timeline`, [backend/03](../backend/03-modules.md#audit)); o
frame só **avisa**:

```text
GET /audit/timeline?…                      → página + head: "a.4120.380"
→ command  audit.follow      { after: "a.4120.380" }
← ack      audit.following   { followId: "f_01J…", head: "a.4120.380" }
← event    audit.appended    seq 1  { followId, notices: [{ source: "entries", seq: 4121, change: "new" }], head: "a.4121.380" }
← event    audit.appended    seq 2  { followId, notices: [{ source: "entries", seq: 4123, change: "updated" }], head: "a.4123.380" }
← event    audit.reset       seq 3  { followId, reason: "gap" }
→ command  audit.unfollow    { followId }
```

- **Escopada pelo usuário do token.** Só chegam avisos das entradas e dos eventos **dele** — a mesma
  regra de toda leitura da trilha; não há assinatura que aponte para a trilha de outro.
- **Só o aviso, nunca o conteúdo.** O quadro diz a tabela (`entries`·`events`), o `seq` da linha e se
  ela abre uma invocação (`new`) ou muda uma que já existe (`updated` — a decisão, o desfecho). Nenhum
  input, comando ou caminho: a tela busca pela rota da lista, que aplica o escopo e a lista de permissão.
- **`head` é opaco**, o mesmo que a página da linha do tempo devolve: o ponto até onde o cliente já viu,
  nas duas tabelas. `after` ausente é "daqui em diante".
- **Sem lacuna, sem duplicata.** A assinatura com `after` reenvia, primeiro, o que foi gravado depois dele
  — lido do banco, não de um buffer —, e só então segue ao vivo. Mais do que 500 linhas para reenviar é
  `audit.reset { reason: 'gap' }`: o cliente recarrega a lista e reassina do `head` novo. Reconexão é
  reassinar com o último `head` recebido.
- **`seq` é do `followId`**, começa em 1, e o frame não leva `sessionId`. O `ack` vem antes de tudo.
- **Tetos.** Assinaturas por connection (4); passar é `RATE_LIMITED` com `params.scope: 'auditFollow'`. A
  connection que cai solta as suas.
- **O handler não loga input**: o `ws.outbound` de `audit.appended` loga o `followId` e a contagem.
- **Cliente que nunca pede, ignora** — como `diag.logs.*`: o app decodifica os quadros (o contrato é
  gerado nas três pontas) e não os usa, porque não tem a tela.

Nas três pontas na mesma entrega: `commands/audit-follow`, `commands/audit-unfollow`,
`acks/audit-following`, `events/audit-appended`, `events/audit-reset`, os tipos TypeScript e Dart
gerados, e a lista de frames do `contracts-guards.spec.mjs`.

---

## A caixa de decisões — `decision.*`

As telas da caixa de decisões ([plano 31](../../plans/31-workflow-decisions/README.md)) — a lista e o
contador da navegação — ficam sabendo do que passa a esperar, do que é respondido e do que é retirado
pelo socket que já existe, fora das sessões. O protocolo **não** tem difusão por usuário, só por sessão
e por assinatura ([31 · D-03](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)): quem
não segue relê pelo REST (`GET /decisions`, [backend/03](../backend/03-modules.md#decision)) no foco e na
reconexão, como a central de notificações.

```text
GET /decisions?status=open                    → a caixa
→ command  decision.follow      {}
← ack      decision.following   { followId: "d_01J…" }
← event    decision.opened      seq 1  { followId, decision: { id: "01J…", status: "open", … } }
← event    decision.answered    seq 2  { followId, decision: { id: "01J…", status: "answered", answeredFrom: "mobile", … } }
← event    decision.superseded  seq 3  { followId, decision: { id: "permission:r_…", status: "superseded", … } }
→ command  decision.unfollow    { followId }
```

- **Escopada pelo usuário do token.** Só chegam as decisões **dele**; nenhum frame nomeia a caixa de outro.
- **A decisão inteira viaja** — a connection é autenticada e é do dono. Uma decisão **projetada** de
  permissão traz `session`, `permissionRequestId` e o payload do `permission.requested` em `request`,
  e **se responde pelo `permission.resolve`**, com a sessão anexada — só no momento de responder, e
  desanexada depois ([31 · D-02, D-26](../../plans/31-workflow-decisions/decisions.md)). Seguir a caixa
  **não** é observar a sessão: não silencia o push de permissão dela.
- **Sem reenvio.** O que aconteceu antes da assinatura vem do REST. `seq` é do `followId`, começa em 1,
  e um buraco nele é o cliente relendo a lista; reconexão é reler e reassinar.
- **Tetos.** Assinaturas por connection (4); passar é `RATE_LIMITED` com `params.scope: 'decisionFollow'`.
  A connection que cai solta as suas.
- **O handler não loga conteúdo**: o `ws.outbound` dos três eventos loga o `followId`, o id e o estado.

Nas três pontas na mesma entrega: `commands/decision-follow`, `commands/decision-unfollow`,
`acks/decision-following`, `events/decision-opened`, `events/decision-answered`,
`events/decision-superseded`, as definições `decision`, `decision-question` e `decision-answer`, os
tipos TypeScript e Dart gerados, e a lista de frames do `contracts-guards.spec.mjs`.

---

## O workflow — `workflow.*`

As telas de workflows e execuções ([plano 32](../../plans/32-workflow-engine/README.md)) acompanham uma
execução — ou todas as do usuário, e as mudanças dos workflows dele — por **assinatura**, no socket que
já existe, no molde da trilha ao vivo. Quem não assina relê pelo REST (`GET /workflow-runs/:id`,
[backend/03](../backend/03-modules.md#workflow)) no foco e na reconexão.

```text
GET /workflow-runs/run_01J…                     → o registro, na forma do run@1
→ command  workflow.watch               { runId: "run_01J…" }
← ack      workflow.watching            { watchId: "w_01J…" }
← event    workflow.stepUpdated         seq 1  { watchId, runId, step: { seq: 3, step: "review", status: "running", … } }
← event    workflow.runUpdated          seq 2  { watchId, run: { id, status: "waiting", position: { step: "ask", … }, … } }
← event    workflow.errorRaised         seq 3  { watchId, runId, seq: 4, error: { kind: "invalidOutput", … } }
← event    workflow.remediationApplied  seq 4  { watchId, runId, remediation: { action: "retry", by, from: "web", … } }
← event    workflow.itemUpdated         seq 5  { watchId, runId, item: { loop: "each-batch", index: 1, status: "verifying", … } }
→ command  workflow.unwatch             { watchId }
```

- **Com `runId`, uma execução; sem, todas do usuário**, e também `workflow.definitionChanged` (versão
  salva ou importada, ativada, desativada, workflow apagado, interruptor global). A execução de outra
  pessoa é `FORBIDDEN`.
- **Cada evento leva o trecho do registro na forma do `run@1`** — a linha do tempo, o erro, a
  remediação, o cabeçalho da execução —, para o cliente aplicar sem reler.
- **A cada transição**: `runUpdated` (o resumo), `stepUpdated` de cada entrada que ela escreveu,
  `errorRaised` das que ficaram com erro aberto, `remediationApplied` quando aplicou um controle ou
  uma remediação, e `itemUpdated` de cada lote que ela criou ou moveu
  ([plano 34](../../plans/34-workflow-chained-work/README.md)) — o lote inteiro, na forma do `items[]`
  do `run@1`: o rótulo com a origem (`user`·`agent`), o estado (`pending`, `running`, `verifying`,
  `fixing`, `blocked`, `done`, `skipped`, `failed`), as tentativas e as visitas, a nota de passagem, a
  verificação e o commit. Um registro sem lotes não tem `items`, e os campos `handoff`,
  `verification` e `commit` da entrada da linha do tempo são opcionais — o `run@1` de antes continua
  válido. O `workflowId` de `definitionChanged` é `null` para o interruptor global.
- **Sem reenvio.** `seq` é da connection — uma numeração para todas as assinaturas de workflow dela —,
  começa em 1; um buraco é o cliente relendo pelo REST. Até 8 assinaturas por connection
  (`RATE_LIMITED` além). `workflow.unwatch` é idempotente; a connection que cai solta as suas
  ([32 · D-56](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
- **Uma execução importada** ([plano 33](../../plans/33-workflow-run-exchange/README.md)) chega como
  `workflow.runImported` `{ watchId, run }` — o resumo dela, com `origin: "imported"` — às assinaturas
  **sem `runId`** do dono; sem replay, como os outros. Ela nunca gera `runUpdated` depois: é inerte.
- **O agendamento** ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md), B-14): um
  workflow cuja versão ativa tem o gatilho `schedule` leva o bloco `schedule` — `cron`, `timezone` em
  vigor, `nextFireAt` (`null` enquanto o interruptor global do dono está ligado), `lastFiredAt` e
  `missed[]` (até 20, o mais novo primeiro: `at`, `reason`
  `backendDown`·`concurrency`·`paused`·`rate`·`workspaceBusy`, e `skipped`, quantos outros horários do
  mesmo trecho foram pulados com ele) — no `GET /workflows`, no `GET /workflows/:id`, na resposta da
  ativação e no `workflow.definitionChanged`. Gravar o horário na ativação, disparar ou perder um
  horário é a mudança `rescheduled`, com o bloco como ficou; as outras mudanças não levam o bloco (o
  cliente relê). O bloco é opcional e anulável: `null` para outro gatilho ou sem versão ativa, ausente
  num backend de antes do plano 37 ([37 · D-49, D-50](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento)).
- **A falha de entrega** de um `email.send` ou de um `webhook.call` é o `kind` `deliveryFailed` do erro
  da execução, com `params.channel` (`mail`·`webhook`) e `params.outcome`
  ([04-errors-and-http](04-errors-and-http.md#achados-da-validação-de-um-workflow--email-webhook-e-agendamento)),
  e a remediação nova `ignoreAndContinue` — o passo vira `skipped` com o motivo e a execução segue pelo
  `next` dele ([37 · D-17](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato)).
  O `kind` e a ação são abertos: um cliente antigo os desenha genericamente.
- **O handler não loga conteúdo**: ids, estados e o `watchId`.
- A sessão de um passo (`step.session`) leva `workspace`, a pasta em que roda — o painel abre a
  sessão nela; ausente ou `null` quando não se sabe ([32 · D-63](../../plans/32-workflow-engine/decisions.md#f7--web)).
- **O web assina uma vez só, sem `runId`**, para o app inteiro: uma assinatura por connection é o
  que faz de um buraco no `seq` um frame perdido. Parar antes do `workflow.watching` espera o ack para
  mandar o `workflow.unwatch` — nenhuma assinatura órfã fica no servidor
  ([32 · D-65](../../plans/32-workflow-engine/decisions.md#f7--web)). **Sem replay, o primeiro
  `workflow.watching` também marca como velho o que a tela leu pela rota**: o que mudou entre a
  leitura e o ack não tem frame, e o web lê de novo — senão uma execução que falhou nesse intervalo
  fica "executando" ([37 · D-64](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f5--e2e)).

Nas três pontas na mesma entrega: `commands/workflow-watch`, `commands/workflow-unwatch`,
`acks/workflow-watching`, os cinco `events/workflow-*` (seis com o `workflow-run-imported` do plano 33, sete com o `workflow-item-updated` do plano 34), as definições `workflow-run-*` (e `workflow-schedule`, `workflow-schedule-miss` do plano 37), o formato
`formats/run.schema.json`, os tipos TypeScript e Dart gerados, e a lista de frames do
`contracts-guards.spec.mjs`.

---


### Email e webhooks (REST, plano 37)

Sem evento próprio: o estado do email e a lista de webhooks mudam pela configuração da instalação e
pelo arquivo de allowlist, e a tela os relê ao abrir.

```
GET  /mail/status          → 200 MailStatus        { configured, address, lastTestAt }
POST /mail/test            → 202                   (ao próprio chamador; 409 MAIL_NO_ADDRESS, 429 RATE_LIMITED, 503 SERVICE_UNAVAILABLE)
GET  /webhooks/allowlist   → 200 WebhookAllowlist  { entries: [{ label, origin, pathPrefix, headers }] }
```

`address` é o do chamador, e de mais ninguém. `headers` são só os **nomes** dos cabeçalhos fixos de
uma entrada: o valor — segredo ou não — nunca sai do backend
([37 · D-09](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)). O `x-route` de
cada schema entra com a rota, na fase que a registra (F1 e F2).

### O desenho do fluxo (REST, plano 36)

O editor visual e a aba **Fluxo** ([plano 36](../../plans/36-workflow-visual-editor/README.md),
[ADR-029](00-decisions.md#adr-029--editor-visual-de-workflow-o-texto-é-a-fonte-o-backend-projeta-e-posiciona))
**não têm evento novo**. O grafo — nós, arestas, grupos, posições e pontos de dobra, calculados no
backend — chega pelo REST:

```
GET  /workflows/:id                       → 200 WorkflowDetail        (+ graph da última versão)
GET  /workflows/:id/versions/:n           → 200 WorkflowVersionDetail (+ graph daquela versão)
POST /workflows/validate                  → 200 WorkflowValidation    (+ graph do texto, quando se lê)
GET  /workflow-actions                    → 200 WorkflowActionCatalog
GET  /workflow-patterns                   → 200 WorkflowPatternCatalog
POST /workflows/:id/dry-run               → 200 WorkflowDryRun
POST /workflows/scope                     → 200 WorkflowScope            (plano 42)
GET  /workflows/:id/test-cases            → 200 WorkflowTestCaseList     (plano 42; POST, PATCH, DELETE)
POST /workflows/:id/test-cases/run        → 200 WorkflowTestCaseRun      (plano 42)
GET  /workflows/:id/step-stats            → 200 WorkflowStepStats        (plano 42)
GET  /workflows/:id/activations           → 200 WorkflowActivationList   (plano 42)
GET  /workflow-runs/:id/graph[?item=n]    → 200 WorkflowRunGraph
```

- **O desenho de uma execução se atualiza pelos eventos `workflow.*` da assinatura que já existe**:
  cada `stepUpdated`, `runUpdated`, `errorRaised`, `remediationApplied` ou `itemUpdated` da execução
  aberta dispara uma releitura de `GET /workflow-runs/:id/graph`, com debounce, e a resposta mais
  velha que chega depois de uma nova é descartada pelo número do pedido. O estado de um nó nunca é
  calculado no cliente.
- **Reconectar relê**: um buraco no `seq` ou uma connection nova relê o grafo pelo REST, como relê o
  registro.
- **O editor ouve `workflow.definitionChanged`** do workflow aberto: uma versão salva noutra tela
  avisa na hora, antes de a pessoa tentar salvar.
- O `graph` é **acréscimo** às respostas do plano 32: um cliente que não o lê continua válido.
- **O plano 42 não cria evento novo**: o modo Execução do editor e a linha do tempo leem a execução
  pela mesma assinatura `workflow.watch` e pelo mesmo `GET /workflow-runs/:id/graph`; o dry-run ganha
  `from`, `failures` e as escolhas de valor, e o passo do resultado `simulated` e `remediation`, todos
  opcionais — um cliente antigo segue válido.

### O assistente de construção (plano 38 e plano 39)

O assistente do editor ([plano 38](../../plans/38-workflow-builder-assistant/README.md),
[ADR-032](00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica)).
A conversa vive em memória; o web a abre e manda os pedidos pelo REST:

```
POST   /workflow-builder/conversations           → 201 WorkflowBuilderConversation  (abre a sessão)
POST   /workflow-builder/conversations/:id/turns → 202 WorkflowBuilderConversation  (o pedido, com o texto atual)
GET    /workflow-builder/conversations/:id       → 200 WorkflowBuilderConversation
PATCH  /workflow-builder/conversations/:id       → 200 WorkflowBuilderConversation  (passa a um workflow)
DELETE /workflow-builder/conversations/:id       → 204                              (idempotente)
```

- **Abrir** leva `{ purpose?, workflowId, workspace, engine?, model?, effort?, locale, runId? }` ([plano 41](../../plans/41-workflow-assistant-modes/README.md); o agente — `engine`, `model`, `effort`, cada um `null` para o padrão configurado daquele agente — pela [ADR-034](00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)); a conversa devolve `engine` e `effort` ao lado do `model`.
  `purpose` ausente é `build`. `create` vai com `workflowId: null`; `diagnose`, com `runId` e, se a
  pessoa não escolheu uma, `workspace: null` — a pasta do passo que falhou.
- **O pedido** leva `{ prompt, yaml, intent?, focus?, attachments? }`. `intent`: `build`·`explain`·
  `review`·`describe`; `focus`, o nome de um passo; `attachments`, até 5 caminhos relativos à pasta.
  Cada turno devolve os três e `findings[{ severity, step, text }]` — os achados de um `review`, vazio
  nos outros; `severity`: `high`·`medium`·`low`, e uma desconhecida se desenha como `low`.
- **`PATCH { workflowId }`** entrega a conversa `create` ao workflow criado do que ela propôs: a mesma
  sessão, o mesmo *watch*, e um `changed` com o `workflowId` novo. A segunda vez é `409`.

- **O andamento é pelo WebSocket** ([plano 39](../../plans/39-workflow-editor-redesign/README.md), que
  trocou o polling do 38): o trabalho do agente pelo `session.attach` da sessão da conversa, como
  qualquer sessão; o estado da conversa por um *watch* próprio, no molde do `workflow.watch`:

  ```text
  → command  workflowBuilder.watch     { conversationId: "c_01J…" }
  ← ack      workflowBuilder.watching  { watchId: "wb_01J…", conversation: { state: "thinking", … } }
  ← event    workflowBuilder.changed   { watchId, conversation: { state: "fixing", round: 1, … } }
  ← event    workflowBuilder.changed   { watchId, conversation: { state: "ready", turns: [ …, { proposal, sent: 2 } ] } }
  → command  workflowBuilder.unwatch   { watchId }
  ```

  O `watch` aceita só uma conversa de quem pede; a de outra pessoa, ou uma que acabou (o backend
  reiniciou), é `WORKFLOW_BUILDER_NOT_FOUND`, sem dizer qual. Cada `changed` leva a conversa inteira, e
  o cliente troca o que tinha. Não há *replay*: quem reconecta assiste de novo e lê o `GET`. O `unwatch`
  é idempotente, e a conexão que cai leva os *watches* dela. `sent`, em cada turno, conta os prompts que
  o turno mandou à sessão — o pedido e uma correção por rodada —, e é com ele que o web troca cada
  prompt montado pelo backend pelo pedido da pessoa ou pela linha da correção.
- A sessão do assistente sai em `session.started` com `origin: 'builder'` e o `workflowId`, e entra na
  lista de sessões ao vivo como qualquer outra — mas não dispara gatilho de workflow.

### Os modelos do produto (REST, plano 34 · F6)

Os modelos não têm evento próprio: uma execução de modelo é uma execução como outra, assistida pelo
mesmo `workflow.watch`. As rotas:

```
GET  /workflow-templates                    → 200 WorkflowTemplateList
POST /workflow-templates/:id/runs           → 202 WorkflowRunStarted    (Idempotency-Key opcional)
     { inputs, workspace, autonomy, engine?, budgetUsd?, timeout?, commit? }
POST /workflow-templates/:id/customize      → 201 WorkflowDetail
     { workspace, autonomy, engine?, budgetUsd?, timeout?, commit?, texts }
```

`titleKey`, `descriptionKey` e o `labelKey` de cada input são chaves que o cliente traduz (D-28);
`texts` do "Personalizar" leva as traduções das chaves, no idioma de quem pede (D-76). Erros:
`404 WORKFLOW_TEMPLATE_UNKNOWN`, `409 ENGINE_CAPABILITY_UNAVAILABLE`, `403 WORKSPACE_NOT_ALLOWED`,
`400 INVALID_INPUT` (orçamento, tempo, spec fora da pasta), `409 WORKFLOW_WORKSPACE_BUSY`.

### O que o painel lê de uma execução (REST, plano 34 · F7)

O painel e a caixa de decisões leem a evidência de um erro ou de um lote por duas rotas de leitura,
sem evento próprio — a evidência não muda depois de escrita:

```
GET /workflow-runs/:id/logs/:name   → 200 WorkflowRunLog   { name, text, truncated, size }
GET /workflow-runs/:id/diff         → 200 WorkflowRunDiff  { text, truncated, from, to }   (o branch)
GET /workflow-runs/:id/diff?item=N  → 200 WorkflowRunDiff                                   (o lote N)
```

`:name` é o que o erro (`log`), a verificação do lote (`verification.log`) e a evidência
`verification` de uma decisão nomeiam; a evidência `diff` de uma decisão leva o índice do lote em
`ref`. `404 WORKFLOW_EVIDENCE_NOT_FOUND` (`params.reason`: `noLog`·`noGit`·`noCommit`) quando não há o
que mostrar. Na mesma fase, a opção de uma decisão aberta pelo motor ganha `consequenceKey` (a
consequência como chave, `consequence` é a chave de novo), a decisão de uma execução em `run@1` ganha
`titleKey`/`titleParams`, e o `409 WORKFLOW_REMEDIATION_STALE` diz `by`, `from`, `at` e `action` da
última remediação. O `workflow.itemUpdated`, que o web passa a ouvir, é o da F1.

## O terminal integrado — `terminal.*`

Um shell de verdade na pasta aberta, fora do `canUseTool`, da allowlist e da trilha por comando —
a exceção que a [ADR-017](00-decisions.md#adr-017--existe-um-terminal-fora-do-modelo-de-permissão-com-travas)
assina. O contrato é do [plano 12](../../plans/12-integrated-terminal/README.md); o que o shell faz
depois de nascer é dele, não deste documento.

```
→ command  terminal.open      { folder: "/srv/projects/app", cols: 80, rows: 24 }
← ack      terminal.opened    { terminalId: "tm_01J…", folder, profile: "zsh", shell: "/bin/zsh", cols, rows, startedAt }
← event    terminal.output    seq 1  { terminalId, data: "$ " }
→ command  terminal.input     { terminalId, data: "ls\n" }
← event    terminal.output    seq 2  { terminalId, data: "ls\nREADME.md\n$ " }
→ command  terminal.resize    { terminalId, cols: 120, rows: 30 }
← ack      command.accepted   { command: "terminal.resize" }
→ command  terminal.close     { terminalId }
← ack      command.accepted   { command: "terminal.close" }
← event    terminal.exited    seq 3  { terminalId, code: null, reason: "closedByUser" }
```

- **`seq` é do `terminalId`**, começa em 1 e não tem relação com sessão nenhuma — o terminal reusa a
  mesma regra de stream da pasta assistida e do transcript acompanhado (acima). O frame não leva
  `sessionId`.
- **O `ack` vem antes de tudo**, como em toda assinatura: nada de `terminal.output` chega antes de
  `terminal.opened`.
- **Abrir e reanexar exigem reautenticação recente** (`auth_time` dentro de
  `RC_TERMINAL_STEP_UP_WINDOW_MS`) — recusados com `STEP_UP_REQUIRED` e `params.maxAgeSeconds`;
  nunca a vida de um shell já aberto ([08 · Reautenticação recente](08-authentication.md#reautenticação-recente-step-up)).
  Recusado também quando o terminal está desligado para o usuário (`TERMINAL_DISABLED`) ou quando o
  pedido não vem do web (`FORBIDDEN`, `terminal.error.webOnly`).
- **`terminal.input`/`terminal.output` são texto UTF-8**, nunca bytes crus — um decodificador com
  estado no servidor junta um caractere partido entre dois chunks, e um byte inválido vira U+FFFD.
  Nenhum dos dois é logado além do tamanho ([03-logging](03-logging.md#redação-o-que-nunca-vai-para-o-log)).
- **Uma connection vê um terminal de cada vez.** Reanexar de outra connection (`terminal.attach`)
  **toma** o terminal: a anterior recebe `terminal.detached { reason: 'attachedElsewhere' }`, e o seu
  `terminal.input` passa a ser recusado com `TERMINAL_LOCKED` até ela mesma reanexar.
- **`terminal.detach { terminalId }`** — esta connection deixa de ver um terminal que continua
  rodando: é o que a aba de pasta manda ao fechar com a página aberta. Sem ninguém vendo, a carência
  (`RC_TERMINAL_DETACH_GRACE_MS`) o encerra com `viewerGone`, como quando a connection inteira cai.
  Idempotente e nunca toma o terminal de outra janela; terminal alheio ou desconhecido é
  `TERMINAL_NOT_FOUND`. Responde `command.accepted`.
- **Reconexão não é replay — é reanexar com scrollback.** Não há ring buffer de eventos aqui: o
  servidor mantém um terminal "headless" (`@xterm/headless`) com o mesmo histórico do PTY, e
  `terminal.attached` devolve o estado serializado (`@xterm/addon-serialize`, teto
  `RC_TERMINAL_SCROLLBACK_LINES`) e o `seq` a partir do qual a saída viva continua. Sem o terminal
  nem o processo: `TERMINAL_NOT_FOUND`.
- **Controle de fluxo é do PTY, não só da connection.** Uma enxurrada (`yes`, `cat` de um arquivo
  grande) é coalescida numa janela curta antes de sair como `terminal.output`; acima da marca alta
  do `bufferedAmount` do socket o PTY é **pausado**, e retomado abaixo da baixa — o objetivo é que a
  sessão do Claude na mesma connection nunca seja derrubada por causa do terminal
  ([backend/06 · Fan-out](../backend/06-realtime.md#fan-out)).
- **`terminal.exited.reason`**: `processExited` (o programa terminou sozinho) · `closedByUser`
  (`terminal.close`) · `idleTimeout` (sem entrada humana pelo TTL configurado — saída sozinha não
  conta) · `viewerGone` (nenhuma connection reanexou dentro da carência) · `disabled` (uma recarga da
  allowlist tirou o usuário) · `shutdown`.
- **Tetos.** Terminais por usuário e da instalação (`RC_TERMINAL_MAX_PER_USER`,
  `RC_TERMINAL_MAX_CONCURRENT`) — passar de um é `TERMINAL_LIMIT_REACHED` com `params.limit`.
  Frames de terminal contam no `maxFramesPerSecond` da connection como qualquer frame, e **não** em
  `maxAttachedSessions` — um terminal não é uma sessão.
- **Cliente que nunca pede, ignora** — o app Flutter ganha só os tipos gerados; não abre terminal
  nenhum, e um frame `terminal.*` nunca toca o ponto de retomada de uma sessão.
- **`GET /terminals?folder=`** (Bearer) lista os terminais vivos do chamador naquela pasta, com
  `enabled`, a janela de step-up (`satisfiedUntil`, calculado do token da requisição) e os limites —
  o que o painel pergunta ao reabrir uma aba, sem precisar de um `terminal.attach` por tentativa.

- **`GET|PUT /terminals/profiles`** (Bearer) — os perfis de shell do chamador (o da conta, os
  detectados, os personalizados), o padrão e se a shell integration está ligada. `terminal.open` sem
  `profile` usa o padrão; com um nome que não é de nenhum perfil, `INVALID_INPUT`
  (`terminal.error.unknownProfile`).
- **Shell integration**: com ela ligada, bash, zsh e fish emitem sequências OSC 633 (`A`, `B`, `C`,
  `D;<código>`, `E;<linha>`, `P;Cwd=<pasta>`) **dentro** do `terminal.output`, como qualquer byte. O
  backend não as interpreta; o cliente as lê para marcas de comando e para resolver caminhos
  relativos. São cooperativas — nunca trilha, nunca decisão.

O que acontece dentro do shell — o ambiente, os perfis, a trilha de abrir/reanexar/fechar — é do
módulo `terminal` ([backend/03](../backend/03-modules.md#terminal)); este é o contrato.

---

## Reconexão e replay

O backend mantém um **ring buffer dos últimos 1000 eventos por sessão**.

```
Cliente reconecta
  → command  session.attach  { sessionId, resumeFromSeq: 1420 }
  ← ack      { replayed: 12, oldestAvailableSeq: 900, gap: false }
  ← event    seq 1421, 1422, …
```

- **A tela que abre uma sessão manda `resumeFromSeq: 0`**, nunca o campo ausente: é o maior `seq`
  que ela tem, e zero traz tudo o que o buffer guarda — ou o `gap` que a manda ao transcript, quando
  o buffer já perdeu o começo. **Sem o campo, o backend não reenvia nada**: é observar daqui em
  diante. Uma tela que omitisse o zero abriria a sessão começada no navegador mostrando só o que
  veio depois (plano 04, S-88).
- `resumeFromSeq` menor que `oldestAvailableSeq` → `gap: true`. O cliente **descarta o
  estado local e recarrega o transcript por HTTP** — da conversa que o ack nomeia em
  `conversation`. Não tente costurar buraco. A página recarregada é **posta por baixo** do que o
  stream trouxer enquanto ela carrega, casando por `messageId` e `toolUseId`, com o stream por
  cima: recarregar com o stream chegando não duplica mensagem, e o histórico não entra na
  numeração de `seq`.
- Ao reatar, o backend republica os permission requests ainda pendentes a partir do registro
  do módulo `permission` — a `Promise` do `canUseTool` nunca foi perdida, só ficou sem quem
  respondesse. Ver [ADR-012](00-decisions.md#adr-012--reconexão-não-usa-reinitialize-o-registro-de-pendentes-é-nosso).
- Backoff de reconexão: exponencial com jitter, de 1 s a 30 s. Nunca reconecte em loop apertado.
- **O buffer sobrevive ao encerramento da sessão** — até o restart do processo, ou até o ring
  reciclar. Abrir uma sessão já encerrada mostra o estado terminal (motivo, hora) **e** o replay
  do que ainda houver, que o cliente **rotula como parcial**. Sem o rótulo, ausência de conteúdo
  é lida como ausência de atividade, o que é pior do que não mostrar nada. Os dois ramos são
  reais: buffer presente e buffer perdido — o segundo é o que acontece depois de todo restart do
  backend. Histórico de verdade é transcript, não replay.

---

## Heartbeat

- Servidor envia `ping` a cada **30 s**; sem `pong` em **10 s**, fecha com `4408`.
- O cliente **não** implementa ping próprio — usa o do protocolo WebSocket.
- Mobile em background: o socket cai, e é esperado. É por isso que existe push notification.
- O heartbeat se mantém com o cliente mandando frames sem parar — heartbeat que atrasa sob carga
  derruba conexão saudável ([plano 05 · S-60](../../plans/05-hardening-operations/scenarios.md)).

## Limites por connection

Anunciados no `connection.ready.limits`; configurados por instalação.

| Limite | Estourou | Reincidiu |
|---|---|---|
| `maxFramesPerSecond` — frames que o cliente manda por segundo, contados antes de decodificar | `error` `RATE_LIMITED`, `params: { scope: 'frames', limit, retryAfterSeconds }`; o socket fica | outro frame dentro de `retryAfterSeconds` → fecha com `4429` |
| `maxFrameBytes` — tamanho do frame | `error` `PAYLOAD_TOO_LARGE`; o socket fica | — |
| `maxAttachedSessions` — sessões que a connection observa | `session.attach`/`session.start` recusado com `error` `RATE_LIMITED` (`scope: 'attachedSessions'`) **antes** de qualquer subprocesso; reanexar uma sessão já anexada passa | — |

`retryAfterSeconds` viaja nos `params` porque frame WebSocket não tem cabeçalho — é o `Retry-After`
do WebSocket. Os clientes o guardam e, fechados com `4429`, não voltam antes dele — e, enquanto
esperam, a conexão fica num estado próprio, **`throttled`**, com o motivo dito na tela: "a rede
caiu" e "isto foi mandado rápido demais" são coisas diferentes para quem olha
([plano 05 · S-43, S-81](../../plans/05-hardening-operations/scenarios.md)).

---

## Multi-cliente na mesma sessão

N connections podem observar 1 sessão. Todas recebem **todos** os eventos.

| Ação | Quem pode |
|---|---|
| Observar eventos | toda connection com `session.attach` |
| Enviar prompt | qualquer uma — um prompt que chega durante um turno é **enfileirado** e roda em seguida, como faz a UI do Claude Code ([R-02](../../plans/00-bootstrap/progress.md#decisões-tomadas-durante-a-execução)); a fila é do backend, e todas veem a mesma ([A fila de prompts](#a-fila-de-prompts)) |
| Tirar prompt da fila | qualquer uma — `session.cancelQueuedPrompt` |
| Responder permissão | qualquer uma — vale a primeira |
| Interromper | qualquer uma |
| Fechar sessão | apenas o dono da sessão |

`resolvedBy` e `promptedBy` identificam o autor, para a UI mostrar "aprovado no celular por você
há 2 min". Eles viajam **no evento resultante**, não no comando: `promptedBy` em
`message.completed` (papel `user`) e em `turn.completed`; `resolvedBy` em `permission.resolved`,
ao lado de `resolvedFrom`, que diz de qual cliente veio a resposta.

**O prompt é dito pelo backend.** O CLI não ecoa o prompt do streaming input (medido em toda
gravação, menos a do `/compact`), então é o backend que publica, no momento em que entrega o prompt
ao Claude — na hora, ou quando ele sai da fila (depois do `prompt.dequeued`) —, um
`message.completed { messageId, role: 'user', content, promptedBy }` (plano 08, F6, S-273):

- `messageId` é o `uuid` com que o prompt vai no `SDKUserMessage`, e é sob ele que o CLI o guarda na
  conversa — o histórico lido depois e o stream são **uma** mensagem, e o editar-e-reenviar bifurca
  a partir dele (`forkAt`, D-19);
- `content` é o texto que a pessoa **digitou** (mais um bloco `image`, sem bytes, por imagem), nunca
  o prompt composto: o texto de um provedor de contexto (a saída do terminal) iria para o log de
  todo frame de saída (S-204). O histórico guarda o composto, que é o que o Claude leu.

A exceção é a decisão automática — prazo vencido, ou regra de escopo `session` que já valia.
Nela não há autor, e é por isso que `resolvedBy` é obrigatório **apenas quando `auto` é
`false`**. Turno sem autor visível é pior do que turno com autor "sistema": some a informação de
que ninguém decidiu aquilo.

---

## Versionamento e geração de tipos

- `v` é **inteiro**. Muda quando quebra compatibilidade.
- Adicionar campo opcional ou evento novo **não** incrementa `v`. O cliente nunca quebra por campo
  ou evento desconhecido — mas, desde o plano 27 (F6 · B-24), "ignorar" não é mais "não mudar nada
  na tela": um evento sem leitor que **não** está na lista de calados da F1 (o `silentEventTypes`
  gerado, [12-engines](12-engines.md#o-kind-e-as-convenções-canônicas)) é da conversa, e por isso
  ganha a linha genérica — uma por tipo por sessão (`sessions.notice.reasonUnknownEvent` no web,
  `sessionNoticeReasonUnknownEvent` no app) —, nunca um card que muda sozinho nem uma falha. Um
  evento da lista de calados continua sem linha nenhuma, como sempre foi.
- Remover campo, renomear `type` ou mudar semântica **incrementa `v`**.
- O servidor suportou `v` atual e `v-1` durante a janela de depreciação do plano 28 (o app publicado
  na loja não atualiza sozinho); fechada na F7, só a `v` atual é aceita — ver abaixo.

O mesmo gerador cobre o REST: toda rota tem schema em `packages/contracts/schema/http/`, sem
envelope nem versionamento de `v` — ver [shared/07](07-repository-layout.md#engines-nas-três-pontas-e-o-rest-no-contrato)
(plano 28, B-48).

### A janela da `v1` — plano 28, fechada

A `v2` nasceu na F1 do [plano 28](../../plans/28-agent-neutral-core/F1-engine-port.md)
([D-08](../../plans/28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)): a conversa passou
a ser `{ engine, id }`, e o `session.started` ganhou `engine` e `capabilities`. A `v` atual é o
`x-protocol-version` do schema do envelope, de onde o gerador tira o `PROTOCOL_VERSION`. Da F1 à F7 o
servidor também falava `v1`, o formato de antes do plano, para o app publicado que ainda não tinha
atualizado — fechada na F7 ([B-47](../../plans/28-agent-neutral-core/F7-e2e.md)), o que segue é
histórico.

- **Cada conexão falava a versão do último frame que mandou**, e recebia tudo nela: um cliente em
  `v1` e outro em `v2` na mesma sessão recebiam cada um a sua forma.
- **O núcleo só emitia a forma atual.** A tradução era da borda, em
  `backend/src/infrastructure/websocket/protocol-window.ts`: para a `v1`, `conversation` virava
  `claudeSessionId`, `resumedFrom` virava o id sozinho, e `engine`/`capabilities` saíam; nos
  `transcript.*`, `conversation` virava `conversationId`. No sentido contrário, o `session.start` da
  `v1` com `resumeSessionId` e o `transcript.follow` com `conversationId` viravam os da `v2`, no único
  motor que a `v1` conhecia.
- **No REST**, as rotas da `v1` (`/transcripts/:sessionId/…`, `/claude/account`,
  `/claude/installation`, `/claude/diagnostics/model-check`, `/claude/models`, `/claude/defaults…`)
  respondiam o mesmo que as novas, e as respostas lidas pelo app publicado guardavam os campos da `v1`
  ao lado dos novos (`sessionId` ao lado de `conversation`; `claudeSessionId` e `resumedFrom` ao lado
  de `conversation` e `resumedFromConversation` em `GET /sessions`; `agentSdk`/`claudeCli` ao lado de
  `engines[]` em `GET /diag/versions`).
- **A janela fechou na F7**: `protocol-window.ts` e `previous-tool-fields.ts` saíram inteiros,
  `SUPPORTED_VERSIONS` só tem a `v` atual (um cliente em `v1` fecha com `4426`), as rotas acima saíram,
  e uma migration (`0026`) derrubou `claude_session_id`, a última coluna que o núcleo ainda guardava
  com o nome de antes, das três tabelas que a copiavam para `(engine, conversation_id)` desde a F1.

### Campo obrigatório por condição

Duas regras do contrato não são "este campo é obrigatório", e sim "este campo é obrigatório
**quando**":

| Onde | Regra | Por quê |
|---|---|---|
| envelope | `seq` é obrigatório quando `kind` é `event` | replay é construído sobre `seq`; evento sem ele é um buraco que ninguém detecta depois |
| `permission.resolve` | `reason` é obrigatório quando `decision` é `deny` | a razão vai para a auditoria e volta ao Claude como mensagem |
| `permission.resolved` | calado | `resolvedBy` é obrigatório quando `auto` é `false` | decisão que um humano tomou tem autor; só a negação automática não tem |
| `session.prompt.attachments[]` | `path` quando `kind` é `file`, `folder` **ou ausente**; `attachmentId` quando é `upload`; `source`, `label` e `content` quando é `text` | cada tipo de contexto se nomeia de um jeito; o ausente é o anexo de arquivo que existia antes dos tipos |
| `session.start` | `resumeFrom` é obrigatório quando `forkAt` está **presente** | um ponto de fork é uma mensagem de uma conversa, e só a retomada tem uma |

Elas vivem **no schema**, na extensão `x-required-when`, e o gerador as emite nos dois alvos — em
TypeScript como uma cláusula dentro do guard, em Dart como um predicado ao lado da classe:

```jsonc
"x-required-when": [
  { "field": "reason",
    "when": { "field": "decision", "equals": "deny" },
    "because": "a razão vai para a auditoria e volta ao Claude como mensagem" }
]
```

O gatilho é `equals` (um valor), `absent: true` (o campo que decide está ausente) ou
`present: true` (está presente) — um dos três, nunca dois. O `because` é obrigatório: regra que
ninguém consegue revisar é regra que ninguém mantém.

**A exceção explicada: `answers` de uma pergunta.** "`answers` é obrigatório quando o pedido é uma
pergunta" **não** cabe no `x-required-when`, porque o payload da resposta não tem o `toolName` — o
que decide está no pedido, e não na resposta. A regra é **semântica**: mora no domínio do backend
(`validateAnswers`), e devolve `PERMISSION_ANSWERS_INVALID` com o pedido aberto. Os limites das
`answers` (`maxItems`, `maxLength`) continuam no schema.

### Limites de campo

Quatro limites também vivem no schema, pelo mesmo motivo — `maxItems` e `minItems` (lista),
`maxLength` (texto) e `minimum` (inteiro) — e o gerador recusa um limite que o tipo não honraria (`maxLength` num inteiro) ou
que nenhum guard conferiria (um limite nos itens de uma lista de escalares). Em TypeScript, cada um é
uma cláusula do guard (`withinMaxItems`, `withMinItems`, `withinMaxLength`, `atLeast`) e uma constante exportada
(`SESSION_PROMPT_PAYLOAD_LIMITS`, …) que o validador do backend lê em vez de repetir o número; em Dart,
um predicado `…LimitsHold` ao lado da classe. Campo ausente passa: se ele pode faltar é pergunta do
obrigatório e do condicional.

### Definições compartilhadas — `$ref`

Uma forma que mais de uma mensagem carrega é escrita **uma vez**, em
`packages/contracts/schema/definitions/`, e nomeada por `$ref` (`"../definitions/question-answer.schema.json"`):
as respostas a uma pergunta viajam na resposta, no evento que a liquida e no histórico
([24 · D-28](../../plans/24-structured-questions/decisions.md#f0--normas-e-contrato)). Cada definição
vira **um** tipo, com o nome do seu `title` (`QuestionAnswer`, `QuestionInteraction`), nas duas pontas.
Ao lado do `$ref` só cabe `description`: um `type` ou um limite irmão seria lido aqui e contradiria a
definição em silêncio. O gerador recusa a referência a um arquivo que não é definição, a definição sem
`title` PascalCase ou que não é objeto, e duas definições com o mesmo `title`.

**Por que não validar isso em cada ponta.** Uma regra escrita à mão em três linguagens é uma
regra que vale em duas delas — e a que fica para trás é sempre a que ninguém compila junto. O
gerador recusa uma condição sobre campo não declarado, sobre campo já obrigatório (nunca
dispararia) e sem `because`.

---

**Fonte da verdade:** `packages/contracts/`, em JSON Schema.
TypeScript (backend + web) importa o pacote; **Dart é gerado** a partir do mesmo schema.
Ver [ADR-007](00-decisions.md#adr-007--pnpm-workspaces-com-o-flutter-fora) e
[07-repository-layout.md](07-repository-layout.md).

Contrato alterado sem regenerar o Dart = build do mobile quebrado no CI. Por desenho.
