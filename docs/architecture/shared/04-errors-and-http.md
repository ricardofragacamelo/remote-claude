# Erros e códigos HTTP

Três regras curtas:

1. **Nunca** devolva `200` com erro no corpo.
2. **Nunca** devolva `500` para erro que o cliente causou.
3. Todo erro tem **código**, **chave de tradução** e **status** — os três.

Voltar para o [índice transversal](README.md).

---

## O envelope de erro

Resposta HTTP de erro e evento WS de erro usam **o mesmo formato**:

```jsonc
{
  "error": {
    "code": "WORKSPACE_NOT_ALLOWED",
    "messageKey": "session.error.workspaceNotAllowed",
    "params": { "path": "/etc" },
    "traceId": "9f2c1e5a-...",
    "details": [                        // opcional — só validação
      { "field": "workspacePath", "rule": "mustBeAbsolute" }
    ]
  }
}
```

- `code` — estável, para **lógica** do cliente. Mudar um `code` é breaking change.
- `messageKey` — para **exibição**. Quem traduz é o cliente. Ver [02-i18n.md](02-i18n.md).
- `traceId` — permite ao usuário reportar o problema e alguém achá-lo no log.
- Nunca inclua `stack`, caminho absoluto de arquivo do servidor ou mensagem do banco.

---

## Como o erro atravessa as camadas

```
domain/       lança erro de domínio puro        WorkspaceNotAllowedError
   ↓          (sem HTTP, sem Nest, sem i18n)
application/  deixa subir, ou traduz para outro erro de domínio
   ↓
adapter/      mapeia domínio → status HTTP / código de erro WS
```

**A camada de domínio não conhece HTTP.** Um `WorkspaceNotAllowedError` não sabe que vira
`403`. Quem sabe é o exception filter no adapter — ponto único de mapeamento. Ver
[backend/01-clean-architecture.md](../backend/01-clean-architecture.md).

Todo erro de domínio herda de uma base que carrega `code`, `messageKey` e `params`. Erro
novo sem esses três campos não compila.

---

## Tabela de status HTTP

### Sucesso

| Status | Quando |
|---|---|
| `200 OK` | Leitura, ou mutação que devolve o recurso |
| `201 Created` | Recurso criado — inclua `Location` (e o `ETag`, quando é um arquivo) |
| `202 Accepted` | Aceito para processamento assíncrono (ex.: sessão subindo) |
| `204 No Content` | Sucesso sem corpo (delete, ack) |
| `206 Partial Content` | `GET` com `Range` de um intervalo — inclua `Content-Range` (a paginação do `raw`, plano 07 · F7) |
| `207 Multi-Status` | Lote processado com **resultado por item**, quando ao menos um item falhou: o corpo diz o de cada um, e o que falhou leva o envelope de erro dele (`code`, `messageKey`, `params`). Lote em que todos passaram é `200`; lote recusado inteiro antes de começar tem o status do motivo — nunca `207` ([07 · F7](../../plans/07-explorer-and-editor/F7-previews-and-transfer.md), o upload) |
| `304 Not Modified` | `GET` com `If-None-Match` que nomeia a versão atual — sem corpo, com o `ETag` |

**O relatório de saúde é `200` com itens em `fail`.** `GET /diagnostics/health` e `POST
/diagnostics/health/run` respondem `200` sempre que a **leitura** deu certo: o relatório é o recurso, e
a falha de um item é o conteúdo dele, dita pelo [motivo do check](#motivos-de-check). "Corrigir" para
`503` quebraria a regra 7 do AGENTS.md pelo outro lado — um `5xx` diz que a resposta falhou, e ela não
falhou. Quem responde `503` é o `GET /health` público, sem autenticação, que é a prova de vida do
script de partida e não muda ([18 · B-05](../../plans/18-logs-and-diagnostics/F0-contract.md#b-05--contrato-http-da-saúde-e-o-registro-de-checks-)).

### Erro do cliente

| Status | Código típico | Quando |
|---|---|---|
| `400` | `INVALID_INPUT` | Payload malformado, tipo errado, JSON inválido |
| `401` | `UNAUTHENTICATED` | Sem credencial, ou token inválido/expirado |
| `403` | `WORKSPACE_NOT_ALLOWED`, `FORBIDDEN`, `PLUGIN_MARKETPLACE_NOT_ALLOWED`, `DECISION_NOT_OWNED` | Autenticado, mas não pode. **Workspace fora da allowlist e recurso de outra pessoa moram aqui.** |
| `404` | `INSTALLATION_SETTING_NOT_FOUND`, `SESSION_NOT_FOUND`, `TOOL_USE_NOT_FOUND`, `QUEUED_PROMPT_NOT_FOUND`, `ATTACHMENT_NOT_FOUND`, `MCP_SERVER_NOT_FOUND`, `PLUGIN_NOT_FOUND`, `DECISION_NOT_FOUND`, `WORKFLOW_NOT_FOUND`, `WORKFLOW_RUN_NOT_FOUND`, `WORKFLOW_TEST_CASE_NOT_FOUND`, `WORKFLOW_STEP_NOT_FOUND`, `WORKFLOW_ITEM_NOT_FOUND`, `WORKFLOW_TEMPLATE_UNKNOWN`, `WORKFLOW_EVIDENCE_NOT_FOUND`, `WORKFLOW_BUILDER_NOT_FOUND` | O recurso **não existe** — um workflow ou uma execução de outra pessoa inclusive, que não se revela |
| `409` | `CONFLICT`, `OPEN_FOLDERS_LIMIT_REACHED`, `FILE_EXISTS`, `DIRECTORY_NOT_EMPTY`, `SESSION_CHANGE_STALE`, `SESSION_FORK_REJECTED`, `TRANSCRIPT_FOLLOW_LIVE_HERE`, `MCP_SERVER_NAME_TAKEN`, `MCP_APPROVAL_STALE`, `ENGINE_CAPABILITY_UNAVAILABLE`, `WORKFLOW_TEST_CASE_NAME_TAKEN`, `WORKFLOW_TEST_CASES_LIMIT`, `PERMISSION_RULE_STATE_CONFLICT`, `DEVICE_NOT_REACHABLE`, `MAIL_NO_ADDRESS`, `DECISION_ALREADY_ANSWERED`, `DECISION_NOT_ANSWERABLE_HERE`, `WORKFLOW_INVALID`, `WORKFLOW_NOT_ACTIVE`, `WORKFLOW_ALREADY_RUNNING`, `WORKFLOW_HELD_QUEUE_FULL`, `WORKFLOW_WATCH_LIMIT`, `WORKFLOW_ACTIVATION_STALE`, `WORKFLOW_RUN_STATE_CONFLICT`, `WORKFLOW_REMEDIATION_STALE`, `WORKFLOW_ITEM_STATE_CONFLICT`, `WORKFLOW_WORKSPACE_BUSY`, `WORKFLOW_RUN_IMPORTED`, `WORKFLOW_RUN_ALREADY_IMPORTED`, `WORKFLOW_BUILDER_BUSY`, `WORKFLOW_BUILDER_ENDED`, `WORKFLOW_BUILDER_ALREADY_BOUND`, `WORKFLOW_BUILDER_RUN_NOT_FAILED` | Conflito com o estado atual — inclusive o teto de abas de pasta, que fechar uma resolve, o destino ocupado de um criar/mover/copiar (com o `ETag` do que está lá), a pasta não vazia que pede a contagem, o trecho calculado sobre um disco que mudou, o ponto de fork que o CLI recusou, a conversa que uma sessão viva do chamador já mostra, e estender ou restaurar uma regra de permissão que não está no estado que a operação exige, e o push de teste para um aparelho que não tem como recebê-lo, e o email de teste para quem ainda não tem endereço; a decisão que outra tela já respondeu, e a decisão projetada de permissão, que se responde por outro caminho — o pedido é válido, o caminho é que é outro, como no `TRANSCRIPT_FOLLOW_LIVE_HERE` |
| `410` | `PERMISSION_REQUEST_EXPIRED`, `PERMISSION_RULE_RESTORE_WINDOW_CLOSED`, `DECISION_GONE` | Existiu, não existe mais, e não volta — inclusive a janela de desfazer uma revogação de regra, passado que o caminho vira criar de novo, e a decisão retirada, cancelada ou vencida |
| `412` | `FILE_CHANGED`, `PERMISSION_RULE_CHANGED`, `WORKFLOW_CHANGED`, `INSTALLATION_SETTING_CHANGED` | A versão que o cliente nomeou em `If-Match` não é a do disco — **inclusive o arquivo apagado**, que nunca é recriado em silêncio. Leva o `ETag` atual no cabeçalho e em `params.currentEtag` ([07 · D-03](../../plans/07-explorer-and-editor/decisions.md#d-03--a-semântica-de-concorrência)). Na regra de permissão, o mesmo para o `If-Match` de `PATCH /permission-rules/:ruleId` |
| `413` | `PAYLOAD_TOO_LARGE`, `FILE_TOO_LARGE` | Prompt, upload ou corpo acima do limite — e o arquivo acima do teto de edição (`params.size`, `params.limit`, `params.measure`), a imagem de um prompt do histórico acima do teto que a rota serve, e o arquivo de importação de regras acima de 500 regras ou 256 KB |
| `415` | `FILE_NOT_TEXT`, `ATTACHMENT_TYPE_UNSUPPORTED`, `UNSUPPORTED_MEDIA_TYPE` | O arquivo não é texto que o servidor decodifique: binário, ou bytes que não são UTF-8 sem encoding pedido (`params.reason`) — nunca um palpite. E o anexo do prompt de tipo que ele não leva, e a imagem do histórico de tipo que a rota não serve |
| `416` | `RANGE_NOT_SATISFIABLE` | `Range` que começa depois do fim do arquivo — inclua `Content-Range: bytes */<tamanho>` |
| `422` | `INSTALLATION_SETTING_FILE_ONLY`, `INSTALLATION_SETTING_INVALID`, `WORKSPACE_NOT_A_DIRECTORY`, `WORKSPACE_DIRECTORY_UNREADABLE`, `FILE_NOT_A_FILE`, `FILE_OPERATION_INVALID`, `FILE_NOT_ENCODABLE`, `FILE_ACCESS_DENIED`, `DIFF_NOT_APPLICABLE`, `MCP_SERVER_CONFIG_INVALID`, `MODEL_NOT_AVAILABLE`, `DEFAULT_MODE_NOT_ALLOWED`, `PLUGIN_PATH_INVALID`, `PERMISSION_RULE_TOO_BROAD`, `PERMISSION_RULE_IMPORT_UNSUPPORTED`, `PERMISSION_RULE_IMPORT_REJECTED`, `DECISION_ANSWER_INVALID`, `WORKFLOW_IMPORT_UNSUPPORTED`, `WORKFLOW_RUN_EXPORT_TOO_LARGE`, `WORKFLOW_RUN_IMPORT_UNSUPPORTED`, `WORKFLOW_RUN_IMPORT_REJECTED`, `WORKFLOW_DRY_RUN_STEP_LIMIT`, `WORKFLOW_DRY_RUN_UNKNOWN_STEP`, `WORKFLOW_SCOPE_UNKNOWN_STEP`, `WORKFLOW_YAML_INVALID`, `WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE`, `WORKFLOW_BUILDER_ATTACHMENTS_TOO_LARGE`, `WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE`, `WORKFLOW_BUILDER_ATTACHMENT_REFUSED`, `WORKFLOW_BUILDER_ATTACHMENT_MISSING`, `WORKFLOW_BUILDER_FOLDER_NEEDED` | Sintaxe válida, semântica impossível — inclusive a pasta liberada, ou o arquivo dela, que o processo do backend não pode ler ou escrever: a autorização passou, é o disco que recusa; o diff pedido de uma chamada que não muda arquivo; e uma regra de permissão larga demais, um arquivo de importação fora do formato, ou um item aceito que não pôde ser criado |
| `423` | `SESSION_LOCKED` | Sessão em uso exclusivo por outra connection, **ou com um turno em execução** — é o que recusa o desfazer no meio de um turno |
| `428` | `PRECONDITION_REQUIRED` | Falta uma condição antes de tocar o disco: o `PUT` sem `If-Match` (ou com `*`, que seria "qualquer versão"), o arquivo que muda a permissão sem a confirmação, o apagar recursivo sem a contagem, o apagar que pediu o histórico e não coube nele (`params.reason`) — e, na regra de permissão, o `PATCH /permission-rules/:ruleId` sem `If-Match` (plano 15, compartilhado com o plano 07, que o propôs primeiro: quem chegar primeiro o acrescenta, o outro reusa) |
| `429` | `RATE_LIMITED`, `WATCH_LIMIT_REACHED`, `TRANSCRIPT_FOLLOW_LIMIT` | Limite nosso **ou** do plano Claude — ou o teto de pastas assistidas por connection, ou de conversas acompanhadas. Inclua `Retry-After`. |

`400` vs `422`: `400` é "não consegui entender"; `422` é "entendi e é impossível".
`"workspacePath": 42` é `400`. `"workspacePath": "/nao/existe"` é `422`.

### Erro do servidor

| Status | Código típico | Quando |
|---|---|---|
| `500` | `INTERNAL_ERROR` | Bug nosso. **Nunca** por causa de input do cliente. |
| `502` | `AGENT_UNAVAILABLE`, `PLUGIN_SOURCE_UNAVAILABLE`, `SEARCH_ENGINE_FAILED`, `PUSH_PROVIDER_FAILED`, `WORKFLOW_BUILDER_OUTPUT_INVALID` | O agente de código falhou ou morreu — ou a fonte de um marketplace declarado não respondeu, o motor de busca caiu, ou o provedor de push não entregou |
| `503` | `SERVICE_UNAVAILABLE`, `WATCH_UNAVAILABLE` | Em shutdown, ou dependência fora — inclusive a trilha que não grava a escrita humana, e o sistema que recusou mais um watch. Inclua `Retry-After`. |
| `504` | `AGENT_TIMEOUT` | O agente de código não respondeu no prazo |
| `507` | `STORAGE_FULL` | O disco (ou a cota) encheu ao escrever: o original fica intacto e nenhum temporário fica para trás |

Falha vinda do Claude é **`502`/`504`, não `500`** — a distinção entre "nosso bug" e
"upstream caiu" é o que permite alertar corretamente.

**Trilha indisponível: `503` na escrita humana, `500` no desfazer — de propósito.** A escrita do
humano pelo `files` é HTTP, e um banco fora é uma dependência fora, que é o que `503` diz: o cliente
espera o `Retry-After` e repete, e **nada** foi ao disco. O desfazer de uma sessão
(`AuditUnavailableError`) responde pelo WebSocket, onde o precedente do plano 04 é `INTERNAL_ERROR`.
Não "corrija" um pelo outro ([07 · D-02](../../plans/07-explorer-and-editor/decisions.md#d-02--a-escrita-humana-na-trilha)).

---

## Catálogo de erros de domínio

Fonte da verdade. Erro novo entra aqui **antes** de existir no código.

| `code` | HTTP | Módulo | Significa |
|---|---|---|---|
| `UNAUTHENTICATED` | 401 | auth | Sem credencial válida |
| `TOKEN_EXPIRED` | 401 | auth | Token expirou — cliente deve renovar |
| `DEVICE_NOT_REGISTERED` | 403 | auth | Aparelho não aprovado — ao decidir uma permissão e, desde o [plano 25](../../plans/25-mobile-file-browser/README.md), em todo `/files/*` com token que não é do web: sem `x-install-id`, desconhecido, de outro usuário ou pendente |
| `DEVICE_REVOKED` | 403 | auth | Aparelho revogado — também em `/files/*`, e ao aprovar um revogado: revogado é terminal |
| `DEVICE_NOT_REACHABLE` | 409 | notification | O push de teste não tem para onde ir — `devices.error.notReachable`, `params.reason`: `notApproved` (pendente ou revogado) · `noPushToken` · `tokenRejected` (o provedor recusou o token; ele foi esquecido, e o aparelho segue aprovado) · `appTooOld` (versão do app anterior ao kind `test`). Estado do aparelho, não falha do provedor ([17 · D-06](../../plans/17-devices/decisions.md#d-06--push-de-teste)) |
| `PUSH_PROVIDER_FAILED` | 502 | notification | O provedor de push falhou ou recusou a mensagem do teste — `devices.error.pushProviderFailed`, `params.delivery`: `failed` · `rejected`. Upstream, não bug nosso: mesma classe do `AGENT_UNAVAILABLE`. Token recusado **não** é este, é `DEVICE_NOT_REACHABLE` ([plano 17](../../plans/17-devices/F0-contract.md#b-04--códigos-de-erro-e-chaves-de-tradução-)) |
| `MAIL_NO_ADDRESS` | 409 | mail | O email de teste de quem ainda não tem endereço registrado — o backend não viu um token dele com `email` verificado desde que passou a guardá-lo — `mail.error.noAddress`. Estado do usuário, não falha do servidor de email; o próximo login resolve ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md), [D-07](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)) |
| `INSUFFICIENT_SCOPE` | 403 | auth | Autenticado, sem o escopo necessário |
| `WORKSPACE_NOT_ALLOWED` | 403 | workspace | Caminho fora da allowlist |
| `WORKSPACE_NOT_FOUND` | 404 | workspace | Caminho não existe |
| `FORBIDDEN` | 403 | workspace, session, auth, audit, diagnostics | Existe, e é de outra pessoa — ou o pedido parte de quem não pode fazê-lo (aparelho aprovando aparelho, ou renomeando um aparelho — [17 · D-03](../../plans/17-devices/decisions.md#d-03--quem-renomeia)). Na trilha: filtrar pela sessão de outra pessoa. Nos logs e diagnóstico, quem não é **operador** ([08 · operador](08-authentication.md#o-operador)) lendo qualquer linha do log do backend — página, facetas, rastreio, exportação, `diag.logs.follow` —, mudando o nível do backend ou disparando a sonda ativa de um motor (`diagnostics.error.operatorRequired`, sem `params`; e, na configuração da instalação, quem grava ou restaura uma variável sem ser operador — `installationSettings.error.operatorRequired`, ADR-033; [plano 18 · D-02](../../plans/18-logs-and-diagnostics/decisions.md#d-02--quem-vê-log-de-backend-o-papel-de-operador)) |
| `WORKSPACE_NOT_A_DIRECTORY` | 422 | workspace | Caminho existe, mas é arquivo |
| `WORKSPACE_DIRECTORY_UNREADABLE` | 422 | workspace | O diretório existe, está liberado, e o **processo do backend** não tem permissão de leitura (`EACCES`/`EPERM`) — `workspace.error.directoryUnreadable`, `params.path`. Não é `403`: a autorização do usuário passou; é o sistema de arquivos que torna o pedido impossível ([06 · B-03](../../plans/06-workbench/F0-contract.md#b-03--backend03-04-errors-and-http-e-o-catálogo-listar-pasta-passa-a-existir-)) |
| `OPEN_FOLDERS_LIMIT_REACHED` | 409 | workspace | Abrir mais uma pasta com o teto de abas já atingido — `workspace.error.openFoldersLimitReached`, `params.limit`. Conflito com o estado atual, não validação ([06 · D-11](../../plans/06-workbench/decisions.md#d-11--o-que-uma-aba-inativa-mantém-vivo-e-o-teto-de-abas)) |
| `CONFLICT` | 409 | workspace, session, engines/claude | Reordenar as abas com um conjunto diferente do aberto — `workspace.error.openFoldersOrderConflict`: outra janela abriu ou fechou uma aba no meio; reler as abertas e reordenar essas resolve. Na sessão, cancelar o prompt da fila que já virou turno (`session.error.queuedPromptStarted`, `params.queueId`) — pará-lo agora é interromper. Na extensão do Claude, a sonda ativa pedida com outra em curso (`engines.claude.diagnostics.probeInProgress`): é uma por vez, porque consome o plano do dono da máquina ([18 · D-14](../../plans/18-logs-and-diagnostics/decisions.md#d-14--a-sonda-do-claude-o-que-ela-faz-e-quem-a-dispara)) |
| `SESSION_NOT_FOUND` | 404 | session | Sessão inexistente |
| `SESSION_LOCKED` | 423 | session | Em uso exclusivo, ou ocupada: um turno em execução, outro desfazer da mesma sessão em curso, ou um prompt que chega enquanto o desfazer devolve os arquivos (`session.error.locked`, `params.reason`) |
| `SESSION_LIMIT_REACHED` | 429 | session | Máximo de sessões simultâneas — derivado da RAM da máquina; `params.limit`, `params.retryAfterSeconds` |
| `SESSION_CHANGE_STALE` | 409 | session | O trecho a rejeitar foi calculado sobre um disco que mudou — ou o arquivo deixou de ser o que a sessão deixou, ou mudou depois da rejeição que se quis desfazer — `session.error.changeStale`, `params.path`; recarregar os trechos e escolher de novo ([08 · D-08](../../plans/08-claude-panel/decisions.md#d-08--rejeitar-por-arquivo-e-por-trecho)) |
| `SESSION_FORK_REJECTED` | 409 | session | O CLI recusou o ponto de fork do editar e reenviar (`resumeDropsTurn`) — `session.error.forkRejected`; a tela oferece a retomada simples ([08 · D-19](../../plans/08-claude-panel/decisions.md#d-19--editar-e-reenviar)) |
| `QUEUED_PROMPT_NOT_FOUND` | 404 | session | Cancelar prompt que a fila não tem — `session.error.queuedPromptNotFound`, `params.queueId`. O que **já começou** é `CONFLICT` (`session.error.queuedPromptStarted`) ([08 · D-14](../../plans/08-claude-panel/decisions.md#d-14--a-fila-de-prompts)) |
| `TOOL_USE_NOT_FOUND` | 404 | session | `toolUseId` que a sessão não tem — `session.error.toolUseNotFound`, `params.toolUseId` |
| `DIFF_NOT_APPLICABLE` | 422 | session | Diff pedido de uma chamada sem `changes` que o diff mostre (`shell`, `file.read`, uma célula de notebook), viva ou pendente — `session.error.diffNotApplicable`, `params.kind` ([28 · B-17](../../plans/28-agent-neutral-core/F2-canonical-tools.md#b-17--o-diff-e-a-prévia-pelo-backend-)) |
| `ATTACHMENT_NOT_FOUND` | 404 | session | `attachmentId` desconhecido, de outra sessão ou expirado — os três respondem igual (`session.error.attachmentNotFound`, `params.attachmentId`) |
| `ATTACHMENT_TYPE_UNSUPPORTED` | 415 | session | Anexo de tipo que o prompt não leva: imagem que o modelo não lê, binário (`session.error.attachmentTypeUnsupported`, `params.mediaType`). O tamanho acima do teto é `PAYLOAD_TOO_LARGE` ([08 · D-02](../../plans/08-claude-panel/decisions.md#d-02--imagem-no-prompt)) |
| `PERMISSION_REQUEST_NOT_FOUND` | 404 | permission | `requestId` desconhecido |
| `PERMISSION_REQUEST_EXPIRED` | 410 | permission | Timeout — foi negado automaticamente |
| `PERMISSION_NOT_OWNED` | 403 | permission | Quem respondeu não é quem podia responder — ou a regra que se quis revogar é de outra pessoa |
| `PERMISSION_RULE_PATTERN_INVALID` | 400 | permission | Padrão fora da gramática de regra |
| `PERMISSION_RULE_EXPIRY_TOO_LONG` | 422 | permission | Validade pedida acima do teto configurado |
| `PERMISSION_RULE_NOT_FOUND` | 404 | permission | `ruleId` que não existe |
| `PERMISSION_ANSWERS_INVALID` | 422 | permission | As respostas não servem para a pergunta publicada — `allow` sem `answers`, `answers` num pedido que não é pergunta ou num `deny`, id inexistente ou repetido, pergunta sem resposta, rótulo que não é opção, duas escolhas numa escolha única, "Outro" vazio, `allow` numa pergunta ilegível (`permission.error.answersInvalid`; `details[]` com a `rule` e o `questionId`, nunca o texto digitado). O pedido continua aberto ([24 · B-05](../../plans/24-structured-questions/F1-backend.md#b-05--validar-a-resposta-)) |
| `DECISION_NOT_FOUND` | 404 | decision | A decisão não existe — `decision.error.notFound`. A de outro usuário existe, e é `DECISION_NOT_OWNED` ([31 · D-08](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)) |
| `DECISION_NOT_OWNED` | 403 | decision | A decisão é de outro usuário — `decision.error.notOwned` ([31 · D-06](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)) |
| `DECISION_ANSWER_INVALID` | 422 | decision | A resposta não serve para a pergunta: escolha única com mais de uma escolha, `multi` vazia, `confirm` fora de `yes`/`no`, texto vazio depois de `trim` ou acima de 20 000, opção que pede texto sem texto, "Outro" sem `allowOther`, pergunta sem resposta, id inexistente (`decision.error.answerInvalid`; `details[]` com a `rule` e o `questionId`, nunca o texto digitado). A decisão continua aberta ([31 · B-04](../../plans/31-workflow-decisions/F1-decision-backend.md#b-04--o-domínio-)) |
| `DECISION_ALREADY_ANSWERED` | 409 | decision | Outra resposta chegou primeiro — `decision.error.alreadyAnswered`, `params`: `answeredBy`, `answeredFrom`, `answeredByDeviceId`, `answeredAt`. O cliente que lê o próprio aparelho trata como sucesso ([31 · D-16](../../plans/31-workflow-decisions/decisions.md#f1--backend)) |
| `DECISION_GONE` | 410 | decision | A decisão foi retirada, cancelada ou venceu — `decision.error.gone`, `params.reason`: `superseded`·`cancelled`·`expired` |
| `DECISION_NOT_ANSWERABLE_HERE` | 409 | decision | Responder pela rota uma decisão projetada de permissão — `decision.error.notAnswerableHere`, `params.route = 'permission.resolve'`: anexe a sessão e responda pelo fluxo de permissão ([31 · D-07](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)) |
| `WORKFLOW_NOT_FOUND` | 404 | workflow | O workflow não existe para quem pede — `workflow.error.notFound`. O de outra pessoa responde o mesmo: não se revela que existe ([plano 32](../../plans/32-workflow-engine/README.md)) |
| `WORKFLOW_RUN_NOT_FOUND` | 404 | workflow | A execução não existe para quem pede — `workflow.error.runNotFound`; a de outra pessoa, idem |
| `WORKFLOW_CHANGED` | 412 | workflow | Outra versão do workflow foi salva depois da que o `If-Match` nomeia — `workflow.error.changed`, `params.currentVersion` e `params.diff` contra a atual ([32 · D-03](../../plans/32-workflow-engine/decisions.md#f0--normas-e-contrato)); sem o cabeçalho, `428 PRECONDITION_REQUIRED`. O editor do plano 36 mostra o diff lado a lado lendo o texto salvo por `GET /workflows/:id/versions/:currentVersion` — o texto não viaja no corpo do erro ([36 · D-18](../../plans/36-workflow-visual-editor/decisions.md#f0--normas-adr-e-contrato)) |
| `INSTALLATION_SETTING_NOT_FOUND` | 404 | installation-settings | A variável não está no catálogo da instalação — `installationSettings.error.notFound`, `params.key` ([ADR-033](00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou)) |
| `INSTALLATION_SETTING_CHANGED` | 412 | installation-settings | Outra troca chegou à variável depois da revisão que o `If-Match` nomeia — `installationSettings.error.changed`, `params.key`, `params.revision`; sem o cabeçalho, `428 PRECONDITION_REQUIRED` (`installationSettings.error.ifMatchRequired`) |
| `INSTALLATION_SETTING_FILE_ONLY` | 422 | installation-settings | A variável é definida só pelo ambiente ou pela linha de comando — `installationSettings.error.fileOnly`, `params.key`, `params.reason` (`database`·`stack`·`authority`·`unread`) |
| `INSTALLATION_SETTING_INVALID` | 422 | installation-settings | A configuração não seria válida com o valor — `installationSettings.error.invalid`, `params.key`, `params.rule` (`format`·`min`·`max`·`option`·`relation`), `params.min`, `params.max`, `params.related` |
| `WORKFLOW_INVALID` | 409 | workflow | Ativar uma versão que não passa na validação — `workflow.error.invalid`, `params.version`, `params.errors`. Inválido é salvo e marcado, nunca ativado ([32 · D-10](../../plans/32-workflow-engine/decisions.md#f1--o-formato-do-workflow)). Também o dry-run de um texto que não se lê como workflow (não parseia ou não passa no schema): não há fluxo a percorrer (plano 36) |
| `WORKFLOW_DRY_RUN_STEP_LIMIT` | 422 | workflow | O dry-run passou do teto de passos simulados sem chegar ao fim — um laço sem saída que o texto salvo inválido deixou passar — `workflow.error.dryRunStepLimit`, `params.limit` ([plano 36, B-20](../../plans/36-workflow-visual-editor/F3-editor-tools.md)) |
| `WORKFLOW_DRY_RUN_UNKNOWN_STEP` | 422 | workflow | O teste pede para começar (`from`) ou falhar (`failures`) num passo que o texto não tem — `workflow.error.dryRunUnknownStep`, `params.step` ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_SCOPE_UNKNOWN_STEP` | 422 | workflow | O escopo de dados de um passo que o texto não tem — `workflow.error.scopeUnknownStep`, `params.step` ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_YAML_INVALID` | 422 | workflow | O texto mandado ao escopo de dados nem se lê como YAML — `workflow.error.yamlInvalid`, `params.line`, `params.column` quando há ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_TEST_CASE_NOT_FOUND` | 404 | workflow | O caso de teste não existe para quem pede — o de outra pessoa responde o mesmo — `workflow.error.testCaseNotFound` ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_TEST_CASE_NAME_TAKEN` | 409 | workflow | Outro caso do mesmo workflow já tem o nome — inclusive o de outra aba criado ao mesmo tempo, pelo único do banco — `workflow.error.testCaseNameTaken`, `params.name` ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_TEST_CASES_LIMIT` | 409 | workflow | O workflow já tem o teto de casos de teste — `workflow.error.testCasesLimit`, `params.limit` (50) ([plano 42](../../plans/42-workflow-data-test-run/README.md)) |
| `WORKFLOW_BUILDER_NOT_FOUND` | 404 | workflow | A conversa com o assistente não existe para quem pede — a de outra pessoa, ou uma que um reinício esqueceu — `workflow.error.builderNotFound` ([plano 38](../../plans/38-workflow-builder-assistant/README.md)) |
| `WORKFLOW_BUILDER_BUSY` | 409 | workflow | Um pedido ao assistente enquanto ele ainda responde o anterior — `workflow.error.builderBusy`; o primeiro segue ([38 · D-12](../../plans/38-workflow-builder-assistant/decisions.md#f0--normas-adr-e-contrato)) |
| `WORKFLOW_BUILDER_ENDED` | 409 | workflow | Um pedido numa conversa cuja sessão terminou — `workflow.error.builderEnded`, `params.reason`: `closed`·`idle`·`failed` |
| `WORKFLOW_BUILDER_OUTPUT_INVALID` | 502 | workflow | A resposta do agente não bateu com o esquema `{reply, yaml}` — nunca sai de uma rota: é o motivo de um turno `failed` da conversa, `workflow.error.builderOutputInvalid` |
| `WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE` · `WORKFLOW_BUILDER_ATTACHMENTS_TOO_LARGE` | 422 | workflow | Um arquivo mencionado passa de 64 KiB, ou os do pedido juntos passam de 192 KiB — `workflow.error.attachmentTooLarge`, `attachmentsTooLarge`; `params.file`, `params.limit` em KiB ([plano 41](../../plans/41-workflow-assistant-modes/README.md)) |
| `WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE` | 422 | workflow | Um arquivo mencionado sai da pasta da conversa: `..`, caminho absoluto, link para fora — `workflow.error.attachmentOutside`, `params.file` |
| `WORKFLOW_BUILDER_ATTACHMENT_REFUSED` | 422 | workflow | Um arquivo mencionado não é texto, ou não se deixa ler — `workflow.error.attachmentRefused`, `params.file`. Um segredo não é recusado pelo nome (41 · D-14) |
| `WORKFLOW_BUILDER_ATTACHMENT_MISSING` | 422 | workflow | Um arquivo mencionado não está mais na pasta — `workflow.error.attachmentMissing`, `params.file` |
| `WORKFLOW_BUILDER_FOLDER_NEEDED` | 422 | workflow | Um diagnóstico de uma execução que não usou pasta nenhuma, sem uma escolhida — `workflow.error.builderFolderNeeded`; o web mostra a escolha (41 · D-18) |
| `WORKFLOW_BUILDER_ALREADY_BOUND` | 409 | workflow | Entregar a um workflow uma conversa que já tem um — `workflow.error.builderAlreadyBound` (41 · D-06) |
| `WORKFLOW_BUILDER_RUN_NOT_FAILED` | 409 | workflow | Um diagnóstico de uma execução que deu certo, ou que ainda anda — `workflow.error.builderRunNotFailed`, `params.status` (41 · D-05) |
| `WORKFLOW_NOT_ACTIVE` | 409 | workflow | Disparar à mão um workflow sem versão ativa — `workflow.error.notActive` |
| `WORKFLOW_ALREADY_RUNNING` | 409 | workflow | O disparo manual que a `concurrency` recusa: `skip` com uma rodando, `parallel` com `maxParallel` rodando — `workflow.error.alreadyRunning`, `params.maxParallel` ([32 · D-17](../../plans/32-workflow-engine/decisions.md#f3--gatilhos)) |
| `WORKFLOW_HELD_QUEUE_FULL` | 409 | workflow | Com o interruptor global ligado, o disparo manual de um workflow cuja fila da pausa está cheia — `workflow.error.heldQueueFull`, `params.max` ([32 · D-18](../../plans/32-workflow-engine/decisions.md#f3--gatilhos)) |
| `WORKFLOW_WATCH_LIMIT` | 409 | workflow | Ativar um workflow `files.changed` acima do teto de pastas observadas da instalação — `workflow.error.watchLimit`, `params.max` ([32 · D-09](../../plans/32-workflow-engine/decisions.md#f1--o-formato-do-workflow)) |
| `WORKFLOW_ACTIVATION_STALE` | 409 | workflow | O `contentHash` mandado para ativar não é o daquela versão: o que foi revisado não é o que rodaria — `workflow.error.activationStale`, `params.version` |
| `WORKFLOW_RUN_STATE_CONFLICT` | 409 | workflow | Um controle que não se aplica ao estado da execução — `workflow.error.runStateConflict`, `params.status`, `params.control`. O mesmo controle repetido no mesmo estado é `202` sem efeito |
| `WORKFLOW_REMEDIATION_STALE` | 409 | workflow | O erro já não está aberto, ou já não oferece a remediação: outra tela remediou antes — `workflow.error.remediationStale`, `params.by`, `params.from`, `params.at` e `params.action` da última remediação do erro (`null` quando não há), para a tela dizer "aplicada por você, no celular, há 10 s" ([plano 34 · S-191](../../plans/34-workflow-chained-work/F7-web.md)) |
| `WORKFLOW_STEP_NOT_FOUND` | 404 | workflow | Retomar (`resumeFrom`, `editAndResume`) num passo que a versão da execução não tem — `workflow.error.stepNotFound`, `params.step` ([plano 34](../../plans/34-workflow-chained-work/F3-errors-and-remediation.md)) |
| `WORKFLOW_ITEM_NOT_FOUND` | 404 | workflow | Um controle ou uma remediação num lote que a execução não tem — `workflow.error.itemNotFound`, `params.index` |
| `WORKFLOW_ITEM_STATE_CONFLICT` | 409 | workflow | Um controle de lote que não vale onde o lote está: pular um que trabalha ou terminou, repetir com a execução andando, devolver um que ninguém assumiu, retomar de um lote feito — `workflow.error.itemStateConflict`, `params.index`, `params.status`, `params.control`. O mesmo controle repetido é `202` sem efeito |
| `WORKFLOW_WORKSPACE_BUSY` | 409 | workflow | Outra execução de trabalho ocupa a pasta e ainda não terminou — ao disparar, ou ao retomar por remediação uma execução falhada — `workflow.error.workspaceBusy`, `params.folder`, `params.runId` da que ocupa. Com `git.worktree`, cada execução tem a sua ([plano 34 · D-19, D-60](../../plans/34-workflow-chained-work/decisions.md)) |
| `WORKFLOW_EVIDENCE_NOT_FOUND` | 404 | workflow | O que a execução não tem para mostrar — `workflow.error.evidenceNotFound`, `params.reason`: `noLog` (um log que ela não guardou), `noGit` (trabalha fora do git), `noCommit` (o lote, ou a execução, não deixou commit) ([plano 34 · F7](../../plans/34-workflow-chained-work/F7-web.md)) |
| `WORKFLOW_TEMPLATE_UNKNOWN` | 404 | workflow | Um modelo do produto que a instalação não tem — `workflow.error.templateUnknown`, `params.template` ([plano 34 · F6](../../plans/34-workflow-chained-work/F6-templates.md)) |
| `WORKFLOW_IMPORT_UNSUPPORTED` | 422 | workflow | O arquivo não se lê como workflow — `workflow.error.importUnsupported`, `params.reason`: `notYaml`·`unknownFormat`·`futureFormat`·`notWorkflow` ([32 · D-04](../../plans/32-workflow-engine/decisions.md#f0--normas-e-contrato)); acima do teto é `413`, tipo errado `415` |
| `WORKFLOW_RUN_IMPORTED` | 409 | workflow | Um controle, uma remediação, um limite ou a resposta a uma decisão numa execução importada, que é histórico e nunca roda — `workflow.error.runImported`; a resposta pela caixa, o `decision` recusa com o mesmo código ([33 · D-35](../../plans/33-workflow-run-exchange/decisions.md#f2--importar)) ([plano 33](../../plans/33-workflow-run-exchange/README.md), [D-23](../../plans/33-workflow-run-exchange/decisions.md#f0--normas-e-contrato)) |
| `WORKFLOW_RUN_ALREADY_IMPORTED` | 409 | workflow | O mesmo pacote — a mesma origem e o mesmo conteúdo — já foi importado por este usuário; nada é gravado — `workflow.error.runAlreadyImported`, `params.runId` da que existe ([D-04](../../plans/33-workflow-run-exchange/decisions.md#f0--normas-e-contrato)) |
| `WORKFLOW_RUN_EXPORT_TOO_LARGE` | 422 | workflow | Exportar várias execuções acima do teto de quantidade ou do tamanho somado, contado antes de um byte sair — `workflow.error.runExportTooLarge`, `params.limit`, `params.count`, `params.bytes`, `params.maxBytes` ([ADR-028](00-decisions.md#adr-028--exportar-e-importar-execuções-o-registro-do-dono-a-importada-inerte-o-pacote-como-entrada-hostil)) |
| `WORKFLOW_RUN_IMPORT_UNSUPPORTED` | 422 | workflow | O registro é de um formato que esta instalação não lê — desconhecido ou de versão futura — `workflow.error.runImportUnsupported`, `params.format`; nunca lido "como der" |
| `WORKFLOW_RUN_IMPORT_REJECTED` | 422 | workflow | O arquivo é um pacote que não se aceita: layout fora do previsto, caminho absoluto ou com `..`, link simbólico, nome repetido, teto do zip, zip corrompido, ou um campo fora do schema — `workflow.error.runImportRejected`, `details[]` com a regra (`rule`) e a entrada ou o caminho do campo (`field`), **nunca o conteúdo** |
| `PERMISSION_RULE_TOOL_INTERACTIVE` | 422 | permission | Regra de **allow** para uma tool que pede resposta, e não permissão (`AskUserQuestion`, `ExitPlanMode`) — `permission.error.ruleToolInteractive`, `params.toolName`. Uma regra de deny continua aceita ([24 · B-07](../../plans/24-structured-questions/F1-backend.md#b-07--regras-não-respondem-perguntas-)) |
| `PERMISSION_RULE_TOO_BROAD` | 422 | permission | O padrão de um **allow** alcança mais do que a largura permite — `unbounded` sempre, `broad` sem `acknowledgeBroad: true` (`permission.error.ruleTooBroad`, `params.breadth`). Vale em toda porta de criação — `POST`, importação, restauração, modelo (plano 15, D-09) |
| `PERMISSION_RULE_STATE_CONFLICT` | 409 | permission | A regra não está no estado que a operação exige: estender uma revogada, expirada ou `disabled`; restaurar uma que não foi revogada (`permission.error.ruleStateConflict`, `params.status`) (plano 15) |
| `PERMISSION_RULE_CHANGED` | 412 | permission | O `If-Match` de `PATCH /permission-rules/:ruleId` não é o da versão atual (`permission.error.ruleChanged`, `params.currentEtag`) (plano 15) |
| `PERMISSION_RULE_RESTORE_WINDOW_CLOSED` | 410 | permission | Passou a janela de desfazer a revogação — o caminho é duplicar pelo assistente, com segundo passo (`permission.error.ruleRestoreWindowClosed`) (plano 15, D-11) |
| `PERMISSION_RULE_IMPORT_UNSUPPORTED` | 422 | permission | O arquivo de importação não é do formato esperado, ou é de uma versão que esta instalação não lê (`permission.error.ruleImportUnsupported`, `params.reason`) (plano 15, D-17) |
| `PERMISSION_RULE_IMPORT_REJECTED` | 422 | permission | Um ou mais itens aceitos da importação não podem ser criados — revalidado por inteiro antes de escrever qualquer um (`permission.error.ruleImportRejected`, `details[]` por índice com o código de cada um) (plano 15, D-17) |
| `FILE_NOT_FOUND` | 404 | files | Nada naquele caminho dentro da pasta aberta (`files.error.notFound`, `params.path` relativo). A **pasta** sumida é `WORKSPACE_NOT_FOUND` |
| `FILE_EXISTS` | 409 | files | Criar, mover ou copiar para cima de algo — nada é sobrescrito (`files.error.exists`, `params.currentEtag` do arquivo que está lá, que é como a web reconhece o próprio reenvio) |
| `DIRECTORY_NOT_EMPTY` | 409 | files | Apagar pasta com conteúdo sem a contagem (`files.error.directoryNotEmpty`, `params.entryCount`, `params.entryCountCapped`); no apagar com `keepInHistory`, também a pasta que não coube no histórico — com `params.notKept`: `tooMany`·`tooLarge`·`unavailable` |
| `FILE_CHANGED` | 412 | files | `If-Match` que não casa — inclusive o arquivo apagado; e o apagar recursivo cuja contagem mudou (`files.error.changed`, `params.currentEtag`, `null` quando nada está lá) |
| `PRECONDITION_REQUIRED` | 428 | files, permission | `PUT` sem `If-Match` ou com `*`; arquivo sensível sem `confirmSensitive`; apagar recursivo sem `expectedEntries`; upload `replace` sem o `If-Match` do existente; apagar com `keepInHistory` de arquivo que não coube no histórico (`files.error.preconditionRequired`, `params.reason`: `ifMatchMissing`·`sensitiveFile`·`expectedEntriesMissing`·`notKept`, e com `notKept` o `params.why`: `tooLarge`·`unavailable`). Compartilhado com `PATCH /permission-rules/:ruleId` sem `If-Match` (`permission.error.ruleIfMatchRequired`, `params.ruleId` — plano 15, B-04, compartilhado com o plano 07 que o propôs primeiro) |
| `FILE_TOO_LARGE` | 413 | files | Acima do teto (`files.error.tooLarge`, `params.size`, `params.limit`, `params.measure`: `bytes`·`entries`) |
| `FILE_NOT_TEXT` | 415 | files | Binário ou encoding que não se decodifica (`files.error.notText`, `params.reason`: `binary`·`encoding`) |
| `FILE_NOT_A_FILE` | 422 | files | Conteúdo pedido de diretório, FIFO, socket ou device (`files.error.notAFile`) |
| `FILE_OPERATION_INVALID` | 422 | files | Mover/copiar para dentro de si, operar na própria pasta aberta, `EXDEV`, laço de symlink (`files.error.operationInvalid`, `params.reason`: `intoItself`·`openFolder`·`crossDevice`·`symlinkLoop`) |
| `FILE_NOT_ENCODABLE` | 422 | files | O conteúdo não cabe no encoding de destino — nunca gravado com `?` (`files.error.notEncodable`, `params.encoding`) |
| `FILE_ACCESS_DENIED` | 422 | files | O sistema operacional recusou ler ou escrever o arquivo (`EACCES`, `EPERM`, `EROFS`) — `files.error.accessDenied`, `params.reason`: `permission`·`readOnlyFileSystem`. Não é `403`, pelo mesmo motivo de `WORKSPACE_DIRECTORY_UNREADABLE` (decisão do usuário de 2026-09-30, que corrigiu S-33, S-58 e S-77 do plano 07) |
| `STORAGE_FULL` | 507 | files | Disco cheio (`ENOSPC`, `EDQUOT`) — `files.error.storageFull` |
| `WATCH_LIMIT_REACHED` | 429 | files | Teto de assinaturas de pasta por connection (`files.error.watchLimitReached`, `params.limit`) |
| `WATCH_UNAVAILABLE` | 503 | files | O sistema recusou mais watches (`files.error.watchUnavailable`, `params.retryAfterSeconds`) |
| `RANGE_NOT_SATISFIABLE` | 416 | files | `Range` que começa depois do fim do arquivo (`files.error.rangeNotSatisfiable`, `params.size`) — com `Content-Range: bytes */<tamanho>` ([07 · B-47](../../plans/07-explorer-and-editor/F7-previews-and-transfer.md#b-47--o-contrato-de-prévia-e-transferência-)) |
| `HISTORY_ENTRY_NOT_FOUND` | 404 | files | Entrada do histórico local que não existe, que a purga levou, ou de pasta que o chamador não alcança **agora** — as três respondem igual, porque dizer qual seria dizer que ela existe (`files.error.historyEntryNotFound`, `params.entryId`) ([07 · B-55](../../plans/07-explorer-and-editor/F8-local-history.md#b-55--o-contrato-do-histórico-e-a-adr-)) |
| `SEARCH_PATTERN_INVALID` | 400 | search | O padrão que o motor não compila: sintaxe (`search.error.patternInvalid`, `params.reason: 'syntax'`, `params.position` quando o motor diz), recurso fora da sintaxe do Rust — *lookaround*, *backreference* (`params.reason: 'unsupported'`) —, ou regex compilada acima do limite de tamanho (`params.reason: 'tooComplex'`) ([11 · D-04](../../plans/11-search/decisions.md#d-04--um-motor-só-para-prévia-e-aplicação)) |
| `SEARCH_ENGINE_FAILED` | 502 | search | O `ripgrep` falhou ou sumiu — mesma classe do `AGENT_UNAVAILABLE`: dependência que caiu, não bug nosso (`search.error.engineFailed`). Antes do primeiro byte do fluxo, sai `502`; depois dele, é a linha final `{type:'error', code: 'SEARCH_ENGINE_FAILED', …}` — ver a exceção ao fim desta seção |
| `TRANSCRIPT_FOLLOW_LIMIT` | 429 | transcript | Teto de conversas acompanhadas: por connection ou no total do servidor (`transcript.error.followLimit`, `params.limit`, `params.scope`: `connection`·`server`). Soltar uma assinatura abre lugar ([22 · D-11](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend)) |
| `DIAG_LOG_FOLLOW_LIMIT` | 429 | diagnostics | Teto de assinaturas do log ao vivo (`diag.logs.follow`): por connection ou no total do servidor (`diagnostics.error.followLimit`, `params.limit`, `params.scope`: `connection`·`server`; `RC_LOG_FOLLOW_MAX_PER_CONNECTION`, `RC_LOG_FOLLOW_MAX`). Soltar uma assinatura abre lugar; a página continua legível sem seguir ([18 · B-04](../../plans/18-logs-and-diagnostics/F0-contract.md#b-04--contrato-http-dos-logs-)) |
| `TRANSCRIPT_FOLLOW_LIVE_HERE` | 409 | transcript | `transcript.follow` de uma conversa que uma sessão viva **do chamador** segura: quem a mostra é a tela da sessão, por `session.attach` (`transcript.error.followLiveHere`, `params.liveSessionId`) |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | transcript | A imagem de um prompt do histórico em tipo que a rota não serve — só `image/png`, `image/jpeg`, `image/gif` e `image/webp`; SVG executa script (`transcript.error.imageTypeUnsupported`, `params.mediaType`). Acima do teto é `PAYLOAD_TOO_LARGE` com `transcript.error.imageTooLarge` (`params.size`, `params.limit`) ([22 · D-10](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)) |
| `MCP_SERVER_NOT_FOUND` | 404 | mcp | Servidor MCP do store que não existe, ou nome que a sessão viva não tem (`mcp.error.serverNotFound`, `params.serverId`) ([plano 13](../../plans/13-claude-settings/README.md)) |
| `MCP_SERVER_NAME_TAKEN` | 409 | mcp | Outro servidor do mesmo usuário, no mesmo escopo, tem o nome — as tools são chamadas por ele (`mcp.error.serverNameTaken`, `params.name`) |
| `MCP_SERVER_CONFIG_INVALID` | 422 | mcp | Configuração entendida e impossível: nome com `__`, URL fora de `http(s)`, variável que muda como o processo carrega, teto passado (`mcp.error.serverConfigInvalid`, `params.rule`, `params.field`) |
| `MCP_APPROVAL_STALE` | 409 | mcp | O `.mcp.json` mudou entre mostrar e aprovar: o digest enviado não é o da entrada de agora (`mcp.error.approvalStale`, `params.folder`, `params.name`) |
| `MODEL_NOT_AVAILABLE` | 422 | agent-settings | Padrão com um modelo que a instalação não oferece, conferido no catálogo ao gravar (`agentSettings.error.modelNotAvailable`, `params.model`) |
| `DEFAULT_MODE_NOT_ALLOWED` | 422 | agent-settings | `bypassPermissions` como padrão (`agentSettings.error.defaultModeNotAllowed`, `params.mode`) |
| `PLUGIN_NOT_FOUND` | 404 | engines/claude | Plugin do store que não existe (`engines.claude.error.pluginNotFound`, `params.pluginId`) |
| `PLUGIN_PATH_INVALID` | 422 | engines/claude | Diretório sem manifesto de plugin, fonte de marketplace de tipo que não buscamos, caminho que sai do repositório (`engines.claude.error.pluginPathInvalid`, `params.reason`) |
| `PLUGIN_MARKETPLACE_NOT_ALLOWED` | 403 | engines/claude | Marketplace fora do arquivo da allowlist: só quem tem acesso ao disco acrescenta fonte (`engines.claude.error.pluginMarketplaceNotAllowed`, `params.marketplace`) |
| `PLUGIN_SOURCE_UNAVAILABLE` | 502 | engines/claude | A fonte de um marketplace declarado não respondeu, ou não tem o commit; nada foi gravado nem ficou pela metade (`engines.claude.error.pluginSourceUnavailable`, `params.marketplace`) |
| `AGENT_UNAVAILABLE` | 502 | session, transcript | O agente falhou ou morreu — o subprocesso, a leitura do histórico ou a lista de slash commands; `params.engine` diz qual (`session.error.agentUnavailable`, `transcript.error.agentUnavailable`) |
| `AGENT_TIMEOUT` | 504 | session, transcript | O agente não respondeu no prazo — inclusive a leitura do histórico e a lista de slash commands; `params.engine` diz qual (`session.error.agentTimeout`, `transcript.error.agentTimeout`) |
| `ENGINE_CAPABILITY_UNAVAILABLE` | 409 | engine | Pediu-se o que o motor da sessão não tem — um `control` ausente, `session.compact` sem `compaction`, `GET /sessions/:id/context` sem `contextUse`; nunca `500` nem `undefined` (`engine.error.capabilityUnavailable`, params `engine`, `capability`) |
| `TERMINAL_DISABLED` | 403 | terminal | O terminal integrado está desligado para este usuário — ausente ou fora de `terminal.users` no arquivo da allowlist (`terminal.error.disabled`, [plano 12](../../plans/12-integrated-terminal/README.md)) |
| `STEP_UP_REQUIRED` | 401 | auth, terminal | Reautenticação recente (`auth_time` dentro da janela) exigida por: abrir ou reanexar um terminal (`terminal.error.stepUpRequired`) e, desde o [plano 17](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar), **aprovar um aparelho** (`devices.error.stepUpRequired`) — só aprovar; revogar, recusar, renomear e testar não. Semântica do RFC 9470. `params.maxAgeSeconds` é a janela que o cliente manda ao provedor como `max_age` — renovar por refresh **não** satisfaz. Cada porta tem a sua janela; o `code` e a regra são os mesmos |
| `TERMINAL_NOT_FOUND` | 404 | terminal | O `terminalId` não existe, ou não é do chamador — as duas respondem igual, para não revelar a existência de um terminal alheio (`terminal.error.notFound`) |
| `TERMINAL_LIMIT_REACHED` | 429 | terminal | Tetos por usuário ou da instalação atingidos. `params.limit` (`terminal.error.limitReached`) |
| `TERMINAL_LOCKED` | 423 | terminal | Uma reanexação de outra connection tomou o terminal; o `input` desta é recusado até reanexar de novo (`terminal.error.locked`) |
| `RATE_LIMITED` | 429 | — | Limite nosso ou do plano Claude. `params: { scope, limit, retryAfterSeconds }` — no WebSocket, `scope` é `frames` ou `attachedSessions`; na busca, `params.scope: 'search'` (duas buscas simultâneas por usuário); no push de teste, `params.scope: 'testPush'` (um a cada 30 s por aparelho); no email de teste, `params.scope: 'testMail'` (um a cada 30 s por usuário — [plano 37](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md)); no "verificar de novo" da saúde, `params.scope: 'health'` (seis por minuto por usuário — [18 · D-16](../../plans/18-logs-and-diagnostics/decisions.md#d-16--cache-e-frequência)); na sonda ativa da extensão do Claude, `params.scope: 'claudeProbe'`, escopo da extensão |
| `PAYLOAD_TOO_LARGE` | 413 | — | Corpo ou frame acima do limite anunciado; o anexo do prompt acima do teto dele é `session.error.attachmentTooLarge` (`params.limit`); no aplicar da busca, acima do teto de arquivos por lote (`params.measure: 'files'`) |
| `USAGE_RANGE_TOO_LONG` | 422 | usage | O período pedido a uma agregação de uso passa do teto (`usage.error.rangeTooLong`, `params.maxDays`). A tela sugere encurtar ou agrupar por semana ([16 · B-09](../../plans/16-usage-and-cost/F1-usage-backend.md#b-09--consultas-agregadas-)) |
| `USAGE_EXPORT_TOO_LARGE` | 422 | usage | O export CSV passaria do teto de linhas — recusado antes do primeiro byte, nunca cortado no meio (`usage.error.exportTooLarge`, `params.limit`). A tela oferece o export por dia ([16 · D-10](../../plans/16-usage-and-cost/decisions.md#d-10--formato-teto-e-trilha-do-export)) |
| `USAGE_BUDGET_NOT_FOUND` | 404 | usage | Orçamento inexistente (`usage.error.budgetNotFound`, `params.budgetId`). O de outra pessoa é `FORBIDDEN` ([16 · B-24](../../plans/16-usage-and-cost/F3-budgets.md#b-24--criar-editar-e-apagar-com-trilha-)) |
| `USAGE_BUDGET_CONFLICT` | 409 | usage | Já existe orçamento vivo para o mesmo escopo e período, com valores diferentes (`usage.error.budgetConflict`, `params.budgetId` do existente). Com os mesmos valores, criar de novo devolve o existente |
| `USAGE_BUDGET_EXCEEDED` | 429 | usage, session | Um orçamento bloqueante chegou a 100 %: o próximo `session.prompt`/`session.start` é recusado até a virada do período (`usage.error.budgetExceeded`, `params`: `budgetId`, `scope`, `folder?`, `period`, `unit` `usd`·`tokens`, `limit`, `spent`, `resetsAt`, `retryAfterSeconds`, com `Retry-After`). "Limite nosso": o turno que cruzou terminou, e o prompt já aceito roda ([16 · D-12](../../plans/16-usage-and-cost/decisions.md#d-12--o-que-acontece-quando-o-orçamento-estoura)) |
| `AUDIT_ENTRY_NOT_FOUND` | 404 | audit | Invocação ou evento da trilha que nunca existiu — ou o par `sessionId`/`toolUseId` que ainda não foi gravado, porque o card é mais rápido que a trilha (`audit.error.entryNotFound`). A tela oferece voltar à trilha e "tentar de novo" ([14 · D-07](../../plans/14-audit-explained/decisions.md#d-07--a-invocação-que-passou-dos-90-dias)) |
| `AUDIT_ENTRY_PURGED` | 410 | audit | Existiu, a retenção de 90 dias o removeu, e não volta: o momento do ULID é anterior ao maior `cutoff` já purgado daquela trilha (`audit.error.entryPurged`). Nunca diz quantas linhas a purga levou ([14 · D-07](../../plans/14-audit-explained/decisions.md#d-07--a-invocação-que-passou-dos-90-dias)) |
| `AUDIT_EXPORT_TOO_LARGE` | 422 | audit | O recorte passa do teto da exportação — recusado antes do primeiro byte (`audit.error.exportTooLarge`, `params.limit`, `params.count`). A tela sugere estreitar o período ou filtrar por pasta ([14 · D-14](../../plans/14-audit-explained/decisions.md#d-14--exportar)) |
| `AUDIT_VIEW_NOT_FOUND` | 404 | audit | Visão salva que não existe — apagada, ou aberta por um link antigo (`audit.error.viewNotFound`). A de outra pessoa é `FORBIDDEN` ([14 · D-10](../../plans/14-audit-explained/decisions.md#d-10--visões-salvas)) |
| `AUDIT_VIEW_NAME_TAKEN` | 409 | audit | Já há uma visão do usuário com esse nome (`audit.error.viewNameTaken`, `params.name`) |
| `AUDIT_VIEW_LIMIT_REACHED` | 422 | audit | Acima do teto de visões por usuário (`audit.error.viewLimitReached`, `params.limit`). A tela sugere apagar uma antes |
| `SERVICE_UNAVAILABLE` | 503 | —, files, notification, mail, diagnostics | Em shutdown, ou dependência fora. No `files`, a trilha que não gravou a escrita humana — e então nada foi ao disco (`files.error.trailUnavailable`, `params.retryAfterSeconds`). No push de teste, a credencial de push ausente — o servidor sobe sem ela, e o teste diz por quê (`devices.error.pushNotConfigured`, com `Retry-After`). No email de teste, o servidor de email não configurado — o mesmo desenho do push (`mail.error.notConfigured`, com `Retry-After`; [ADR-031](00-decisions.md#adr-031--email-por-smtp-genérico-só-para-o-próprio-usuário)) —, ou o servidor que não aceitou o email (`mail.error.sendFailed`, com `params.outcome`: `refused`, `unreachable`, `timeout`, `transient`; [37 · D-30](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)). Nos logs, a trilha que não gravou uma exportação ou uma mudança do nível do backend — e então nada foi exportado, nem o nível mudou (`diagnostics.error.trailUnavailable`, `params.retryAfterSeconds`; [18 · D-29](../../plans/18-logs-and-diagnostics/decisions.md#d-25-a-d-31--decididas-na-execução-da-f1)) |
| `INVALID_INPUT` | 400 | —, transcript, session, files, search | Falha de validação; detalhe em `details[]`. No histórico, também o cursor cuja mensagem sumiu (`transcript.error.cursorStale`). Na sessão, o slash command que a instalação não tem (`session.error.unknownCommand`), o ponto de desfazer que não é da sessão (`session.error.rewindTargetUnknown`), o arquivo a rejeitar que o ponto não alcança (`session.error.rewindPathUnknown`, `params.path`), o ponto de fork que não é um prompt da conversa (`session.error.forkPointUnknown`, `params.messageId`) o esforço que o modelo não aceita (`session.error.effortUnsupported`, `params.level`, `params.model`) e a referência do contexto do prompt que nomeia uma pasta como arquivo ou o contrário (`session.error.referenceKind`, `params.path`, `params.kind` — [08 · B-44](../../plans/08-claude-panel/F5-composer-and-context.md#b-44--backend-referências-de-arquivo-pasta-e-trecho-e-texto-de-provedor-)). Nos aparelhos, o rótulo vazio, acima de 60 caracteres ou com caractere de controle, o lote vazio ou acima de 50 ids, o cursor do histórico malformado, e o registro com `model`, `osVersion` ou `notificationPermission` fora do contrato ([plano 17](../../plans/17-devices/README.md)). No centro de notificações, a chave fora do catálogo ou os parâmetros que não são os dela (`notification.error.rejected`, com cada problema em `details[]` — [06 · D-19](../../plans/06-workbench/decisions.md#d-19--o-catálogo-de-chaves-das-notificações)). No `files`, o caminho que não é relativo, tem NUL ou `\\`, não nomeia uma entrada ou tem segmento acima de 255 bytes (`files.error.invalidPath`, todos os motivos em `details[]`; no upload, também segmento vazio, `..`, nome reservado do Windows e dois itens no mesmo nome), o encoding desconhecido (`files.error.unknownEncoding`), e a parte de um upload que não trouxe os bytes que o manifesto declarou (`files.error.uploadSizeMismatch`, `params.declared`, `params.received` — no resultado daquele item, `207`). Na busca, o glob ou o caminho de `include`/`exclude`/`onlyPaths` que sai da pasta aberta (`search.error.globOutsideFolder`, `search.error.pathOutsideFolder`). Nos logs, o cursor que não decodifica — malformado ou forjado — (`diagnostics.error.invalidCursor`; o cursor de **outra época** do backend não é erro, é `reset`), e o filtro que não passa no schema do `LogFilter` — nível desconhecido, termo de busca acima de 200 caracteres, período que termina antes de começar, `limit` fora de 1 a 1000, nível do `PUT /diagnostics/log-level` fora da lista —, com cada campo em `details[]` ([18 · B-04](../../plans/18-logs-and-diagnostics/F0-contract.md#b-04--contrato-http-dos-logs-)) |
| `FORBIDDEN` | 403 | — | Autenticado, e ainda assim não pode |
| `NOT_FOUND` | 404 | —, auth, transcript, session | Rota ou recurso inexistente, sem dono de módulo. Device de outra pessoa responde este, igual ao que não existe: dizer que um id existe já é dizer que ele existe. Conversa do histórico que o chamador não pode ler também. Na sessão, o arquivo que ela não alterou, pedido às alterações, e a rejeição que não há para desfazer (`session.error.changeNotFound`, `params.path`) |
| `INTERNAL_ERROR` | 500 | —, session | Não previsto. No desfazer, o caminho que não pôde ser restaurado (`session.error.rewindIncomplete`, depois do `session.rewound` que o lista) |

**Códigos que só o cliente gera.** Não vêm do backend, e por isso não têm status: `NETWORK_UNREACHABLE`
(`common.error.offline`; também um `502`, `503` ou `504` **sem o envelope**, que é o proxy falando com o
backend fora do ar) e `RESUME_TIMEOUT` (`session.error.resumeTimeout`) — a retomada que ninguém
respondeu no prazo do cliente ([plano 05 · B-26](../../plans/05-hardening-operations/F0-limits.md)).

**`SESSION_ALREADY_RUNNING` não existe mais.** Um segundo prompt durante um turno é
**enfileirado**, não rejeitado — [R-02, decidido](../../plans/00-bootstrap/progress.md#decisões-tomadas-durante-a-execução).
Ver [backend/03](../backend/03-modules.md#session).

---

O `agent-settings`, o `mcp` e o `engines/claude` reusam ainda `INVALID_INPUT`
(`agentSettings.error.effortUnsupported`, `agentSettings.error.fallbackSameAsModel`,
`engines.claude.error.skillNameInvalid`), `FORBIDDEN` (`agentSettings.error.forbidden` — servidor,
plugin ou sobreposição de outra pessoa, do núcleo e da extensão) e `SERVICE_UNAVAILABLE`
(`mcp.error.secretStoreUnavailable` — sem o arquivo de chave, servidor **com** segredo não é
gravado; o resto funciona).

---

## Motivos de check

Não são status HTTP: são o `reason` de **um item** do relatório de saúde (`GET /diagnostics/health`),
cuja resposta é `200` sempre que a leitura deu certo — ver acima. Cada motivo tem a `messageKey` do que
ele significa e, quando há o que fazer, a `fixKey` do que fazer, as duas traduzidas pelo cliente, como o
`doctor` diz nome, estado, detalhe e como resolver ([18 · D-13](../../plans/18-logs-and-diagnostics/decisions.md#d-13--rodar-o-doctor-no-servidor)).
O catálogo mora em `domain/diagnostics` (`HEALTH_REASONS`) e é **esta tabela, na mesma ordem** — o
teste do domínio compara as duas, e o `i18n:check` falha uma chave que o backend manda e o web não
traduz, `fixKey` incluída ([plano 18 · B-06](../../plans/18-logs-and-diagnostics/F0-contract.md#b-06--catálogo-de-erros-motivos-de-check-e-trilha-)).

| `reason` | `messageKey` · `fixKey` | Quando |
|---|---|---|
| `HEALTH_CHECK_TIMEOUT` | `diagnostics.reason.checkTimeout` · `diagnostics.fix.checkTimeout` | O check estourou o prazo dele (3 s; 10 s o de um motor) — o item é `timeout`, e o relatório sai assim mesmo |
| `HEALTH_CHECK_CRASHED` | `…reason.checkCrashed` · `…fix.checkCrashed` | O check lançou — o item é `fail`, o erro vai para o log, e o relatório sai assim mesmo |
| `HEALTH_DATABASE_UNREACHABLE` | `…reason.databaseUnreachable` · `…fix.databaseUnreachable` | O `SELECT 1` do `DatabaseProbe` não respondeu |
| `HEALTH_MIGRATIONS_PENDING` | `…reason.migrationsPending` · `…fix.migrationsPending` | Há migration no código que o banco não aplicou |
| `HEALTH_MIGRATIONS_AHEAD` | `…reason.migrationsAhead` · `…fix.migrationsAhead` | O banco aplicou migration que este backend não conhece — o backend é mais velho que o banco |
| `HEALTH_ALLOWLIST_INVALID` | `…reason.allowlistInvalid` · `…fix.allowlistInvalid` | O arquivo da allowlist não se lê ou não passa no schema |
| `HEALTH_ALLOWLIST_ROOT_MISSING` | `…reason.allowlistRootMissing` · `…fix.allowlistRootMissing` | Uma raiz da allowlist não existe ou não é diretório; o caminho de raiz alheia só nos `details` do operador ([18 · D-09](../../plans/18-logs-and-diagnostics/decisions.md#d-09--quem-vê-o-quê-na-saúde)) |
| `HEALTH_SESSIONS_AT_LIMIT` | `…reason.sessionsAtLimit` · `…fix.sessionsAtLimit` | As sessões vivas alcançaram o teto derivado da RAM |
| `HEALTH_PUSH_UNCONFIGURED` | `…reason.pushUnconfigured` · `…fix.pushUnconfigured` | Sem credencial de push — o backend sobe sem ela, e o item diz por quê o celular não toca |
| `HEALTH_MAIL_PASSWORD_UNREADABLE` | `…reason.mailPasswordUnreadable` · `…fix.mailPasswordUnreadable` | O servidor de email está definido, mas o arquivo da senha não existe ou não se lê — todo email falha no passo; sem servidor definido, o check `mail` é `skipped`, neutro ([plano 37](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md), B-07) |
| `HEALTH_IDENTITY_UNREACHABLE` | `…reason.identityUnreachable` · `…fix.identityUnreachable` | O discovery do provedor OIDC não respondeu — sem nomear o provedor |
| `HEALTH_LOG_BUFFER_EVICTING` | `…reason.logBufferEvicting` · `…fix.logBufferEvicting` | O buffer de logs guarda menos que o limiar de minutos: as linhas saem depressa |
| `HEALTH_DISK_LOW` | `…reason.diskLow` · `…fix.diskLow` | Pouco espaço livre no disco do store de checkpoint |
| `HEALTH_LOG_LEVEL_ELEVATED` | `…reason.logLevelElevated` · `…fix.logLevelElevated` | O nível do backend está acima do `LOG_LEVEL` há mais de `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES` (padrão 60) — `warn`, com quem e desde quando ([18 · D-06](../../plans/18-logs-and-diagnostics/decisions.md#d-06--mudar-o-nível-do-backend-em-execução)) |
| `HEALTH_AGENT_NOT_INSTALLED` | `…reason.agentNotInstalled` · a `fixKey` é da extensão do motor (`engines.claude.health.fixInstall`) | O `describe()` do motor diz que o CLI não foi encontrado ou não executa; `params.engine` |
| `HEALTH_AGENT_NOT_AUTHENTICATED` | `…reason.agentNotAuthenticated` · a `fixKey` é da extensão (`engines.claude.health.fixLogin`) | O `describe()` do motor diz que não há login; `params.engine` |

Os dois de motor são **neutros**: o núcleo os lê do `describe()` da porta de motor, com o motor em
`params.engine` e o nome dele como `{agent}` no texto. Como instalar ou logar num motor é texto da
extensão dele, que entrega a `fixKey` com o item ([18 · D-17](../../plans/18-logs-and-diagnostics/decisions.md#d-17--ajuste-às-diretivas-do-plano-28)).
Motivo que só um motor tem, se aparecer, é `HEALTH_<MOTOR>_*` e mora no catálogo da extensão, nunca
nesta tabela.

## Motivos de devolução de um workflow

Quando um workflow que respondia uma pergunta ou um plano o devolve à pessoa
([ADR-030](00-decisions.md#adr-030--um-workflow-ativado-responde-pergunta-e-plano-nunca-ferramenta),
[plano 35](../../plans/35-workflow-auto-answers/README.md)), o motivo é um **código fechado** do
evento `permission.handedOver`, traduzido pelo cliente — **não** é erro HTTP, e nenhum código HTTP novo
entra: a resposta de um workflow não passa pela API.

| `reason` | Quando |
|---|---|
| `unsure` | o respondedor disse que não sabe |
| `lowConfidence` | respondeu com confiança abaixo do `minConfidence` do passo — a escolha vai como recomendação |
| `invalidAnswer` | a resposta (fixa, de um passo anterior ou do respondedor) não serve para as perguntas reais |
| `invalidOutput` | a saída do respondedor não valida no schema |
| `timeout` | o `respondWithin` do passo venceu — com o respondedor sem vaga, inclusive (`noCapacity` no registro da execução) |
| `failed` | a sessão respondedora caiu, ou o passo falhou por outro motivo |
| `conflict` | dois workflows quiseram o mesmo pedido, e nenhum responde |

No registro da execução, o passo leva o `kind` de erro de workflow que o
[plano 32](../../plans/32-workflow-engine/README.md) cataloga (`invalidAnswer`, `invalidOutput`,
`timeout`, `sessionFailed`, `noCapacity`), ao lado do motivo da devolução.

---

## Achados da validação de um workflow — email, webhook e agendamento

Não são códigos HTTP: são achados da validação de um workflow — a forma de `workflow-issue`, com
`messageKey` + `params` e o caminho no texto —, que vão em `errors[]` da verificação ao salvar, ao
importar e ao ativar (e em `params.errors` do `409 WORKFLOW_INVALID`). O
[plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md) acrescenta estes, cada um na fase
que o verifica; a validação de um `email.send` e de um `webhook.call` roda **de novo ao executar**, e
o que ela recusa ali vira `deliveryFailed`, sem chamar nada.

| `messageKey` | `params` | Quando | Fase |
|---|---|---|---|
| `workflow.error.recipientNotVerified` | `to` | o `to` de um `email.send` não é `me` nem o endereço verificado do dono ([D-07](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)) | F1 |
| `workflow.error.mailNotConfigured` | — | um `email.send` numa instalação sem servidor de email | F1 |
| `workflow.error.contentWithoutOptIn` | `path`, `field` | um campo de conteúdo (`text`, `lastMessage`, `summary`, `details`, a nota de passagem, o `body` de um `webhook.call`) interpolado num passo sem `includeContent: true` ([D-03](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato), [D-12](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)) | F1, F2 |
| `workflow.error.webhookNotAllowed` | `url` | a `url` de um `webhook.call` não casa com uma entrada da allowlist que o dono pode usar ([D-09](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)) | F2 |
| `workflow.error.webhookBodyNotJson` | — | o `body` de um `webhook.call` não gera JSON válido, com cada expressão entre aspas lida como texto e fora delas como um valor JSON ([D-40](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)) | F2 |
| `workflow.error.scheduleInvalid` | `field` (`cron`·`timezone`), `reason` (`fields`·`syntax`·`range`·`never`·`zone`) | o cron não tem 5 campos válidos — número, lista, faixa ou passo, sem nomes nem `L`/`@daily` —, nomeia uma data que nunca vem (31 de fevereiro), ou o fuso escrito não é IANA ([D-13](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento), [D-47](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento)) | F3 |
| `workflow.error.scheduleTooFrequent` | `perHour`, `limit` | o cron dispara numa hora mais vezes que o `maxRunsPerHour` efetivo do workflow ([D-15](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento)) | F3 |
| `workflow.error.scheduleWhere` | `path` | o `where` de um gatilho `schedule` lê outra coisa que `firedAt` — um atalho de sessão ou de pasta, ou um caminho de sessão: uma agenda não tem sessão ([D-48](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento)) | F3 |

Na execução, a falha de entrega é o `kind` `deliveryFailed` do catálogo de erros de execução, com
`params.channel` (`mail`·`webhook`) e `params.outcome`, e as remediações `retry` e
`ignoreAndContinue` ([D-17](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato)):

| `outcome` | Quando | Tentado de novo sozinho |
|---|---|---|
| `refused` | o servidor de email recusou (`5xx`) | não |
| `unreachable` | sem conexão, ou o nome não resolveu | sim, pela política do push |
| `timeout` | passou do teto de tempo (`RC_WEBHOOK_TIMEOUT_MS` no webhook) | sim |
| `status` | o webhook respondeu `4xx`, ou `5xx` depois das tentativas (com `params.status`). O `3xx` que não pôde ser seguido ([D-11](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)) não falha o passo: é a saída dele, com `ok: false` | `5xx` sim, `4xx` não |
| `unknown` | a entrega ficou incerta duas vezes — uma queda, e outra no reenvio ([D-16](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)) | não |
| `refusedByPolicy` | a validação ao executar recusou: o endereço mudou, o email foi desligado, a entrada da allowlist sumiu | não |
| `responseTooLarge` | a resposta do webhook passou de `RC_WEBHOOK_MAX_RESPONSE_BYTES` — nunca cortada ([D-12](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)) | não |

---

## Avisos de boas práticas de um workflow

Também não são códigos HTTP: são **avisos** da validação ([plano 42](../../plans/42-workflow-data-test-run/README.md),
[D-05](../../plans/42-workflow-data-test-run/decisions.md#f1--backend--teste), [D-17](../../plans/42-workflow-data-test-run/decisions.md#f0--normas-e-contrato)), em `warnings[]`, na mesma forma
dos achados acima. Nunca mudam `valid` nem impedem ativar. Quando a correção é certa, o aviso leva o
`fix` (plano 39), que o editor aplica com **Corrigir**. O passo que ninguém alcança continua o **erro** `workflow.error.unreachable`, que ganha a correção `removeStep` — apagar o passo, com confirmação ([42 · D-20](../../plans/42-workflow-data-test-run/decisions.md#f1--backend--teste)).

| `messageKey` | `params` | Quando | Correção |
|---|---|---|---|
| `workflow.warning.sessionNeverClosed` | `step` | um `session.start` com `closeAfter: false` que algum caminho até o fim percorre sem um `session.close` da mesma sessão | `insertStep` — um `session.close` no fim da lista, quando nenhum passo fecha aquela sessão |
| `workflow.warning.failureUnhandled` | `step` | um passo que pode falhar (sessão, verificação) sem `onError` nem `remediations` | — (o tratamento é escolha da pessoa) |
| `workflow.warning.loopUnbounded` | `step` | um `repeat` sem `maxIterations` escrito — quem limita as voltas ([42 · D-21](../../plans/42-workflow-data-test-run/decisions.md#f1--backend--teste)) | `addField` `maxIterations: 10` |
| `workflow.warning.deliveryUnhandled` | `step` | um `email.send` ou `webhook.call` sem `onError` nem a remediação de `deliveryFailed` | — |
| `workflow.warning.contentLeaving` | `step` | um `webhook.call` com `includeContent: true` — conteúdo de conversa ou do projeto sai para fora | — |
| `workflow.warning.scheduleFrequent` | `perHour` | um `schedule` que dispara mais de 12 vezes numa hora (mais de uma a cada 5 minutos) | — |
| `workflow.warning.scheduledSessionUnbounded` | `step` | um workflow agendado que abre sessão sem `maxCostUsd` nem `timeout` nos limites | — |

---

## Erro no WebSocket

WS não tem status code. O envelope de erro viaja no frame, e o mapeamento HTTP acima
**continua valendo** como campo:

```jsonc
{
  "v": 1, "type": "error", "id": "...", "correlationId": "<id do comando>",
  "payload": { "error": { "code": "SESSION_NOT_FOUND", "httpEquivalent": 404,
                          "messageKey": "session.error.notFound", "traceId": "..." } }
}
```

**Erro de comando não derruba o socket.** Só fecha a conexão o que a torna inútil:
falha de autenticação no handshake (`4401`) ou violação de protocolo (`4400`). Ver
[05-websocket-protocol.md](05-websocket-protocol.md).

---

## Regras de tratamento

- Erro esperado de negócio → `warn`. Inesperado → `error`. Ver [03-logging.md](03-logging.md).
- Nunca capture para devolver `null` silencioso. Ou trata, ou propaga.
- Timeout é erro: toda chamada externa (Agent SDK, banco, push) tem prazo explícito.
- Erro de validação lista **todos** os campos inválidos de uma vez, em `details[]` — não
  devolva o primeiro e pare.
- `Retry-After` é obrigatório em `429` e `503`. Sem ele, o cliente vai martelar. O erro que sabe
  quanto esperar diz em `params.retryAfterSeconds` (`SESSION_LIMIT_REACHED`: 30 s; `RATE_LIMITED`:
  o que o balde pedir); o filtro põe esse valor no cabeçalho, e 1 s quando o erro não disse. No
  WebSocket, que não tem cabeçalho, o cliente lê `params.retryAfterSeconds` do frame.
- Erro do body parser sobre a **requisição** — corpo acima do limite, JSON inválido — vira o `4xx`
  que ele traz (`413` `PAYLOAD_TOO_LARGE`, `400` `INVALID_INPUT`), nunca `500`.
- **`401` vs `403` não é detalhe.** `401` significa "renove a credencial e repita"; `403`
  significa "não adianta insistir". Cliente que trata os dois igual entra em laço de
  renovação. Resposta de `401` nunca revela **qual** validação falhou — isso vai no log.
- **`403` vs `404` também não.** `403` é falha de **autorização**: o requisitante é quem diz ser,
  e ainda assim não pode. `404` é registro que **não está lá**. São perguntas diferentes e têm
  respostas diferentes — inclusive quando o recurso existe e é de outra pessoa, que é `403`.
- **Exceção: fluxo HTTP já aberto.** `POST /search/text` e `POST /search/replace/preview`
  respondem em NDJSON ([11 · D-02](../../plans/11-search/decisions.md#d-02--como-o-resultado-chega)).
  Todo erro detectável **antes do primeiro byte** sai com o status próprio desta tabela, sem abrir
  o fluxo — a regra acima continua valendo até aí. Depois do primeiro byte o status `200` já foi
  escrito e não pode mudar; a falha do motor é a **linha final** do fluxo
  (`{type:'error', code: 'SEARCH_ENGINE_FAILED', messageKey, params}`), e um fluxo que termina sem
  nenhuma linha final — conexão caída — o cliente trata como o mesmo `SEARCH_ENGINE_FAILED`. É a
  única exceção deste documento à regra "nunca `200` com erro no corpo": o motivo é que o protocolo
  HTTP não tem como revogar um status já enviado, e NDJSON progressivo exige decidir o status antes
  de saber se o motor vai terminar bem.

  Uma versão anterior deste documento mandava responder `404` nesse último caso, para não
  confirmar que um id existe. Isso foi revertido em 2026-09-19
  ([01 · D-17](../../plans/01-live-session/decisions.md#d-17--usar-o-código-http-que-cada-coisa-é)):
  é semântica própria, e semântica própria deixa o cliente sem como distinguir "sumiu" de "não é
  seu" — que é exatamente a distinção de que ele precisa para decidir se insiste.
