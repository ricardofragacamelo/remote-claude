# Módulos de domínio

Um módulo = um domínio. Ele **não** é uma pasta única: é uma fatia vertical que atravessa as
quatro camadas — `domain/<x>/`, `application/<x>/`, `adapter/*/<x>/`,
`infrastructure/modules/<x>.module.ts`. Ver
[02-folder-structure.md](02-folder-structure.md).

Voltar para o [índice do backend](README.md).

---

## O catálogo

| Módulo | Responsabilidade | Não é responsável por |
|---|---|---|
| `auth` | Identidade: validação de token OIDC, usuário local, device | Emitir credencial (quem emite é o provedor) · autorizar tool (é `permission`) |
| `workspace` | Diretórios: allowlist, validação, listagem, metadados de git | Rodar nada dentro deles · ler ou escrever arquivo (é `files`) |
| `files` | Os arquivos da pasta aberta: árvore, conteúdo com `ETag`, e a escrita da pessoa — salvar, criar, mover, copiar, apagar —, na trilha antes do disco | Decidir a fronteira (pergunta ao `workspace`) · a escrita do Claude (é `session`, sob `canUseTool`) |
| `search` | Localizar arquivos e texto dentro de uma pasta liberada, e substituir em lote com prévia — pelo `ripgrep`, por subprocesso ([ADR-016](../shared/00-decisions.md#adr-016--o-ripgrep-roda-por-subprocesso-com-disciplina-fixa-e-um-único-adapter)) | Escrever arquivo (é `files`, que o substituir usa) · decidir se a pasta pode ser aberta (é `workspace`) |
| `session` | Ciclo de vida da sessão do Claude: start, prompt, interrupt, close, streaming | Persistir transcript histórico |
| `permission` | Requests de permissão, regras persistidas, resolução, timeout | Executar a tool · registrar a trilha (é `audit`) |
| `transcript` | Histórico: listar sessões, carregar mensagens, retomar | Sessão viva |
| `notification` | Push para device quando ninguém está online | Decidir se algo merece notificação (quem decide é `permission`, e o `decision`) |
| `mail` | O email da instalação ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md), [ADR-031](../shared/00-decisions.md#adr-031--email-por-smtp-genérico-só-para-o-próprio-usuário)): o endereço verificado de cada usuário (`UserAddressBook`), a porta `MailSender` com o adapter SMTP genérico, o corpo em HTML sanitizado com a parte em texto (`MailBodyRenderer`), o estado e o email de teste | Decidir quando mandar, nem o quê (é quem chama — o `workflow`, pela ação `email.send`) · escolher o destinatário (é sempre o próprio usuário) · o push (é `notification`) |
| `decision` | A caixa de decisões: tudo o que espera o usuário decidir — a decisão aberta por quem precisa da resposta (`OpenDecisionUseCase`), guardada em `decisions`, e os pedidos de permissão pendentes das sessões **projetados** na mesma forma, lidos do registro na hora; responder, lote, "vista", lembretes, prazo e retenção ([plano 31](../../plans/31-workflow-decisions/README.md)) | Responder um pedido de permissão (é `permission`, pelo `permission.resolve` — [31 · D-02](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)) · saber quem a abriu ou o que fazer com a resposta (é de quem abriu, pela porta `DecisionEvents`) · o push (é `notification`, pelo barramento) |
| `workflow` | Workflows de sessões e as execuções deles ([plano 32](../../plans/32-workflow-engine/README.md), [ADR-027](../shared/00-decisions.md#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto)): o texto YAML de cada versão, imutável, a validação, a ativação por versão, os gatilhos (fatos do barramento, pasta observada, manual), a admissão, o motor que percorre os passos gravando cada transição, os controles, as remediações, a troca (importar e exportar) e a assinatura `workflow.watch` | Abrir, conduzir ou fechar sessão (é `session`, por porta) · responder um pedido de permissão publicado (ninguém de fora responde; a lista `allow` do perfil `auto` é avaliada pelo `permission`, antes do pedido existir) · a caixa de decisões (é `decision`, pela `OpenDecisionUseCase`) · o push (é `notification`) |
| `diag` | O ping de ponta a ponta (`diag.ping`), a fatia vertical do bootstrap, e as versões da instalação para a tela "Sobre" | Prova de vida para o script de partida (é `health`) · o log do backend e a saúde da instalação (é `diagnostics`) |
| `health` | `GET /health`, sem autenticação: a prova de vida que o script de partida e quem publica o serviço consultam — `{ status, database }`, `503` com `Retry-After` quando o banco não responde | O relatório detalhado da instalação (é `diagnostics`, autenticado e filtrado por papel) · autorizar nada |
| `diagnostics` | O backend lendo o próprio log: guardar em memória as linhas do `pino` e consultá-las com redação na leitura, rastreio por `traceId`, o seguir ao vivo (`diag.logs.*`), exportação e o nível em execução — só para o **operador**; e a saúde da instalação, item por item, pelo registro de checks ([plano 18](../../plans/18-logs-and-diagnostics/README.md)) | O log do web e do app, que fica em cada cliente ([03-logging](../shared/03-logging.md#por-quê-o-mesmo-schema-nas-três-pontas)) · a prova de vida pública (é `health`) · o ping (é `diag`) · decidir quem é operador (é `auth`) |
| `agent-settings` | Os padrões da sessão por motor (modelo, modo, esforço, thinking, reserva) e a capacidade `mcp` (servidores com segredo cifrado, aprovação do `.mcp.json`) — o que toda sessão usa, qualquer que seja o motor ([plano 13](../../plans/13-claude-settings/README.md), [plano 28 · F6](../../plans/28-agent-neutral-core/F6-engine-extensions.md)) | Sessão viva (é `session`, que pergunta por porta) · regra de permissão (é `permission`, que revoga por porta) · o que é de **um** motor só — conta, instalação, teste de modelo, plugins, skills, output style, `.claude/` do projeto (é a extensão `engines/<motor>/`, hoje só `engines/claude/`; ver [12-engines](../shared/12-engines.md)) |
| `usage` | Uso e custo por turno — tokens nas categorias canônicas, custo quando o motor o informa —, os agregados por dia, pasta, sessão, conversa e modelo no fuso do usuário, o export CSV, os orçamentos e seus alertas ([plano 16](../../plans/16-usage-and-cost/README.md)) | Decidir se uma tool roda (é `permission`) · o custo de sessão externa (VS Code, terminal — nunca passa por aqui, [16 · D-08](../../plans/16-usage-and-cost/decisions.md#d-08--o-que-se-mostra-das-sessões-externas)) · a semântica do acumulado de cada motor (é o adapter do motor, que entrega o delta canônico) · os limites da conta do Claude (é a extensão `engines/claude/`) |
| `audit` | Trilha imutável de **toda** invocação de tool, via hook `PreToolUse`, e dos fatos de conta do mesmo peso (registro, aprovação e revogação de device) | Autorizar |
| `terminal` | O shell de verdade na pasta aberta — PTY, ambiente sem segredo do backend, perfis, reconexão com scrollback, nenhum shell sem dono. Fora do `canUseTool`, da allowlist e da trilha por comando, por decisão ([ADR-017](../shared/00-decisions.md#adr-017--existe-um-terminal-fora-do-modelo-de-permissão-com-travas), [plano 12](../../plans/12-integrated-terminal/README.md)) | Decidir **onde** um shell nasce (pergunta ao `workspace`) · tool do Claude (é `session`, sob `canUseTool`) · registrar o que foi digitado (a trilha deste módulo é só abrir/reanexar/fechar) |
| `installation-settings` | A configuração da instalação na tela ([ADR-033](../shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou)): o catálogo de todas as variáveis de ambiente, a tabela do que a tela trocou, gravar e restaurar com `If-Match`, aplicar na hora as `runtime` e ler a tabela na subida, sob a linha de comando (`--set`, `--env-only`) | Validar cada variável (é o `loadConfig` de sempre, reusado) · decidir quem é operador (é `auth`) · os textos de cada variável (são do cliente, por id) |

### Por que `permission` é módulo separado de `session`

Tentador juntar — a permissão nasce dentro de uma sessão. Mas:

- O ciclo de vida é diferente: uma **regra** de permissão sobrevive à sessão, e vale para
  todas as sessões futuras daquele projeto.
- A resolução vem de **outro canal** (push no celular), não do canal da sessão.
- É a fronteira de segurança do sistema. Fronteira de segurança misturada com orquestração
  é onde bug de segurança nasce.

### Por que `audit` é separado

Auditoria precisa ser **append-only e independente**. Se morasse dentro de `session`, um bug
na sessão poderia impedir o registro do que foi autorizado. Dado que o sistema executa
comando arbitrário na máquina do usuário, a trilha precisa sobreviver à falha do resto.

---

## Fronteiras — quem pode falar com quem

```
   auth ◄──────────── (todos consultam identidade)
     │
     ▼
 workspace ◄──── session ────► permission ────► notification
     ▲ ▲            │              │
     │ │            ▼              ▼
   files│       transcript       audit ◄──── (todos escrevem)
     ▲  │                             ▲
     │  └── search ──────────────────-┘
     │      (search → workspace, search → files)
     │
     └─ session.fileStateRecorded     └──── files e search escrevem
        workspace.allowlistReloaded
        (barramento, sem import)
```

`agent-settings` (e a extensão de cada motor acima dele) é consultado pelo `session` (porta
`SessionConfigurationSource`, declarada no `session`) e consulta, por portas declaradas nele, o
registro de sessões vivas (`SessionRegistryModule`), o `workspace` (resolver a pasta) e o `permission`
(revogar as `allow` de `mcp(servidor:*)`); escreve em `audit`. O domínio, a aplicação e os controllers
de `agent-settings`, `mcp` e de toda extensão **não** importam a aplicação do `session` — a regra
`settings-never-reach-session` do `dependency-cruiser` o recusa, porque o `SessionModule` importa os
módulos deles e o contrário fecharia o ciclo. Os tipos puros do domínio do `session` (um modelo, um
modo, um nível de esforço) não são módulo e podem ser usados; os adaptadores de saída que implementam
as portas acima são o acoplamento inteiro. A fábrica de `query()` de cada motor e a versão do seu
binário vêm do próprio adapter da extensão (`engines/<motor>/`, ver [12-engines](../shared/12-engines.md)),
nunca de `agent-settings`.

`files` **não tem seta para `session`** nem para `transcript` — a regra `files-never-reaches-session`
do `dependency-cruiser` a recusa: o que o Claude escreveu chega pelo barramento interno, e a trava
por caminho que os dois usam vem da plataforma por porta (`PATH_LOCK`).

`permission` ganha três arestas de saída, nenhuma delas fechando ciclo
([15 · B-01](../../plans/15-rules-management/F0-contract.md#b-01--backend03-modulesmd-a-superfície-nova-do-módulo-permission-)):

- **`permission → workspace`** — criar uma regra `project` fora do card, testar um comando numa pasta
  e remapear pasta na importação resolvem o caminho pelo `ResolveWorkspaceUseCase`, por uma porta
  declarada em `application/permission/ports/` (`RuleFolderResolver`), nunca normalizando o caminho
  cru como o controller faz hoje;
- **`permission → audit` (leitura)** — uso, invocações, história de uma regra e simulação leem pelo
  `AuditTrailReader`, a porta que o `AuditQueryModule` já exporta para leitura. A regra 4 abaixo
  ("ninguém lê a trilha de dentro do fluxo") continua de pé: é a `PermissionRuleBook` — a decisão de
  permitir ou negar — que nunca lê a trilha; só as rotas de consulta da tela de regras o fazem, fora
  do caminho de uma invocação. A pasta de uma invocação já gravada, que a simulação precisa, vem de
  `session_origins` por **duas leituras separadas** dentro do próprio `AuditTrailReader`
  (`decided()`) — a trilha primeiro, depois `session_origins` só pelos `sessionId`s que apareceram —,
  nunca um `JOIN` entre as tabelas de dois módulos;
- **`permission → session`** (`SessionRegistry`, leitura) — testar um comando (`EvaluatePermissionUseCase`,
  [15 · B-14](../../plans/15-rules-management/F1-rules-backend.md#b-14--testar-um-comando-)) lê o modo e
  a pasta de uma sessão **viva** do chamador, para testar "nesta sessão" e não só "em geral". Nunca o
  módulo `session` inteiro: só o `SessionRegistryModule`, o mesmo que `agent-settings` já consulta
  (acima) para o registro de sessões vivas, sem reabrir o ciclo que
  `session` importar `permission` de volta criaria.

Uma quarta aresta — `permission → RuleDialect`, implementado pelo adapter de cada motor só para
traduzir a regra canônica — já existe desde a F5 do [plano 28](../../plans/28-agent-neutral-core/F5-permission-dialect.md);
este plano só a usa, não a cria.

`diagnostics` ([plano 18](../../plans/18-logs-and-diagnostics/README.md)) só **consulta**, e ninguém
depende dele: pergunta ao **`auth`** se o chamador é operador (porta `OperatorPolicy`) e lê o estado de
`session`, `workspace`, `notification` e `audit` **por portas próprias** — declaradas em
`application/diagnostics/ports/`, como qualquer consumidor —, para os checks da saúde. Escreve em
`audit` (`diagnostics.logLevelChanged`, `diagnostics.logsExported`). Os checks que outros módulos e as
extensões de motor oferecem entram pelo registro (`HealthCheck`, `ResourceGauge`) que ele declara, e
não por import do interior deles. O buffer de linhas é alimentado pela infraestrutura de log (o tee do
destino do `pino`), não por módulo nenhum.

A **leitura** de `audit` ([plano 14](../../plans/14-audit-explained/README.md), B-02) ganha duas
arestas, as duas só de consulta e só no `AuditQueryModule`: **`audit → transcript`**
(`ConversationTitleLookup`, o título da conversa lido na hora, com o cache e a coalescência que o
`transcript` já tem — nunca gravado) e **`audit → session`** (`LiveSessionLookup`, se a sessão de uma
invocação está viva e se há pergunta pendente sobre ela, pelo `SessionRegistryModule`). A escrita do
desfecho é o caminho de sempre: o adapter do motor chama o `ToolOutcomeRecorder` de `session`, que grava
pela escrita de `audit`. Nenhum módulo que escreve na trilha recebe um leitor.

`terminal` ([plano 12](../../plans/12-integrated-terminal/README.md)) ganha três arestas, nenhuma
fechando ciclo: **`terminal → auth`** (o principal — `azp`, `installId`, `auth_time` — para a
`TerminalPolicy`); **`terminal → workspace`** (`ResolveWorkspaceUseCase`, a mesma porta que `session`
e `files` já usam, para o shell nascer na pasta aberta e só nela); **`terminal → audit` (escrita)** —
abrir, reanexar, fechar, nunca as teclas (D-03). Ele não fala com `session`: a aba Saída do painel lê
`tool.progress` pelo `kind: 'shell'` do contrato canônico, do lado do cliente, não por import.

`decision` ([plano 31](../../plans/31-workflow-decisions/README.md)) é do **núcleo**, não do workflow
([31 · D-01](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)): a caixa serve às
sessões sem workflow nenhum, e quem abre decisões (o `workflow` dos planos 32 e 34) chama o
`OpenDecisionUseCase` — a seta vai **para** o `decision`, nunca sai dele para quem o usa. Dele saem:
**`decision → permission`** (só leitura, porta `PendingPermissions`: os pedidos pendentes do usuário,
pelo `PermissionRegistry`, já no formato do `permission.requested` — a projeção da D-02), **`decision →
auth`** (porta `DecisionDeviceFence`: a mesma cerca do aparelho do `permission.resolve`, D-06) e
**`decision → audit`** (escrita: `decision.answered`). O `notification` fica sabendo de uma decisão
**pelo barramento** (`decision.opened`, `decision.answered`, `decision.superseded`), sem import; os pedidos de permissão chegam ao
`decision` também pelo barramento (`permission.requested`, `permission.resolved`), que o adapter dele
escuta para avisar as telas. Nenhum módulo do núcleo importa o `decision`: a regra
`nobody-reaches-decision` do `dependency-cruiser` o recusa.

`usage` ([plano 16](../../plans/16-usage-and-cost/README.md)) fica **a jusante** do `session`:
**`session → usage`** por duas portas que o `session` declara em `application/session/ports/` —
`UsageRecorder` (a sessão entrega o turno terminado, com o uso canônico que o adapter do motor
calculou, e pede a linha de base opaca de uma conversa retomada in-place) e `TurnAdmission` (a sessão
pergunta se um prompt pode entrar, antes de entregá-lo ao motor ou de subir o subprocesso) —,
implementadas por um adapter de saída fora de `usage` (`adapter/outbound/usage/`). `usage` nunca
importa `session`, nem pelo barril: a regra `usage-never-reaches-session` do `dependency-cruiser` o
recusa (S-01). De `usage` saem **`usage → workspace`** (validar a pasta de um orçamento, pelo
`ResolveWorkspaceUseCase`), **`usage → notification`** (o push do alerta de orçamento, porta
`BudgetAlertNotifier`), **`usage → audit`** (escrita: `usage.budgetCreated`/`Updated`/`Deleted`, antes
de valer) e **`usage → transcript`** (só leitura, porta `ConversationTitles`: o título de uma conversa
para exibir). Uso **não** é fronteira de segurança como a trilha: falha ao gravar um turno é `error`
no log e a sessão segue — exceto na admissão, que falha **fechada** quando há orçamento bloqueante
([16 · D-12](../../plans/16-usage-and-cost/decisions.md#d-12--o-que-acontece-quando-o-orçamento-estoura)).

Regras:

1. **Comunicação entre módulos é por porta**, declarada em `application/<consumidor>/ports/`,
   implementada por um adapter que chama o módulo dono.
2. **Nunca importe o interior de outro módulo.** Só o barril: `@domain/x` ou `@application/x`.
3. **Sem ciclo.** Se A precisa de B e B precisa de A, ou falta um módulo, ou são um só.
4. `audit` é **write-only** para os outros: todo mundo escreve, ninguém lê de dentro do fluxo.

`mail` ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md)) tem três arestas, nenhuma
fechando ciclo: **`mail → auth`** — o endereço verificado de cada token chega do verificador por uma
porta que o `auth` declara e o `mail` implementa, então o `auth` não importa o `mail`; **`workflow →
mail`** — a ação `email.send` manda pela porta `WorkflowMail`, declarada em
`application/workflow/ports/` e implementada sobre os casos de uso do `mail`, e o `mail` **nunca**
importa o `workflow`; **`mail → audit`** (escrita) — o email de teste. O `diagnostics` lê o estado do
email por uma porta sua, como lê o do push (o check `mail`).

### Comunicação assíncrona

Quando A precisa reagir a um fato de B sem acoplar, use evento de domínio interno
(`EventEmitter2` do Nest), não chamada direta:

```
permission.resolved  ──► audit grava
                     ──► notification cancela push pendente
                     ──► session destrava o loop do Agent SDK
                     ──► decision avisa as telas que seguem a caixa
decision.opened      ──► notification manda o push da decisão; o seguidor da caixa avisa as telas
decision.answered    ──► notification retira o push; quem abriu fica sabendo da resposta
decision.superseded  ──► notification retira o push
session.turnCompleted, session.started, session.closed, session.questionAsked,
session.planProposed, tool.completed, permission.requested
                     ──► workflow casa os gatilhos dos workflows ativos
decision.answered    ──► workflow acorda a execução que esperava a decisão
workflow.runFinished ──► workflow casa o gatilho de quem espera outro workflow
```

Evento de domínio é `<módulo>.<fato no passado>`, igual ao evento WS. Ver
[nomenclatura](../shared/01-language-and-naming.md).

---

## Detalhe de cada módulo

### `auth`

O backend é **Resource Server** OIDC: valida token, nunca emite. Não existe senha aqui.

- **Entidades:** `User` (ancorado no `sub` do provedor), `Device`
- **Regras:**
  - identidade local é provisionada just-in-time no primeiro login, a partir das claims
  - **`sub` é a chave**, nunca o e-mail — e-mail muda e pode ser reusado
  - `email_verified: false` não entra
  - device precisa de **aprovação explícita** antes do primeiro uso; token prova *quem*,
    registro de device prova *de onde*
  - revogar device fecha as connections WS dele **na hora**, recusa o próximo handshake daquele
    `installId` e faz toda ação que decide responder `DEVICE_REVOKED`. **Não** encerra a sessão do
    usuário no provedor nem invalida refresh token nenhum: o backend é Resource Server e nunca vê o
    refresh token do app — quem renova é o app, direto contra o provedor —, e o access token daquele
    aparelho continua válido **para o provedor** até expirar, sem abrir nada aqui. Encerrar no provedor
    é o logout ([02 · D-18](../../plans/02-mobile-approval/decisions.md#d-18--o-que-a-revogação-consegue-prometer))
  - revogado é terminal **no banco**: aprovar e revogar são `UPDATE` condicional, e as escritas que
    não são transição (reabrir o app, esquecer token, último acesso, desfecho do push, rótulo) nunca
    tocam `status` ([05-persistence](05-persistence.md#o-device-do-celular))
  - aprovar exige **login recente** (`auth_time` dentro de `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS`);
    revogar, recusar, o lote, renomear e o push de teste, não
    ([17 · D-12](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar))
  - autorização é **nossa**, local — não usamos role vinda do provedor
  - **o operador** ([plano 18 · D-02](../../plans/18-logs-and-diagnostics/decisions.md#d-02--quem-vê-log-de-backend-o-papel-de-operador)):
    quem opera a instalação — lê o log do backend, muda o nível dele, vê os detalhes de máquina da
    saúde e dispara a sonda ativa de um motor. É a lista de `sub` de `RC_OPERATOR_SUBS`, validada
    pelo schema do ambiente e lida no boot, **vazia por padrão** (ninguém); nunca claim do provedor,
    nunca concedido por requisição. O `auth` a expõe pela porta `OperatorPolicy` (`isOperator(userId)`),
    que o `diagnostics` consome; quem não é recebe `403` `FORBIDDEN`
    (`diagnostics.error.operatorRequired`). Ver [08 · O operador](../shared/08-authentication.md#o-operador)
- **Erros:** `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `STEP_UP_REQUIRED`, `DEVICE_NOT_REGISTERED`,
  `DEVICE_REVOKED`, `INSUFFICIENT_SCOPE`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_INPUT` — e, no push de
  teste, `DEVICE_NOT_REACHABLE` e `PUSH_PROVIDER_FAILED`, que são do `notification`
- **Nota:** `Device.locale` é o que decide o idioma do push. Ver [i18n](../shared/02-i18n.md).

#### As rotas HTTP de `devices`

Todas com Bearer; o cabeçalho `x-install-id` diz **qual** aparelho do usuário pede — não é
autenticação, e a ausência dele é o que diz que quem pede é um navegador. Aparelho de outra pessoa
responde **igual** ao inexistente (`404 NOT_FOUND`): dizer que um id existe já é dizer que ele existe.
Nenhuma resposta traz o push token nem o `installId` inteiro. Os schemas ficam em
`packages/contracts/schema/http/` (`device`, `device-list`) e o corpo do registro em
`commands/device-register`; o formato enriquecido de cada rota entra no schema na mesma entrega que a
implementa ([plano 17 · F1](../../plans/17-devices/F1-devices-backend.md)).

| Rota | O que faz | Status |
|---|---|---|
| `POST /devices` | o app dizendo qual instalação é, a cada abertura e renovação de token — idempotente por `(userId, installId)`. Corpo: `installId`, `name`, `platform`, `appVersion`, e opcionais `pushToken`, `locale`, `model` (≤ 100), `osVersion` (≤ 50) e `notificationPermission` (`granted` · `denied` · `notAsked` · `unavailable`) — o app sem os três últimos continua registrando | `201` com o aparelho e o `verificationCode` — também na segunda chamada, que atualiza a linha; nunca muda o `status` (um revogado continua revogado). `400 INVALID_INPUT` |
| `GET /devices` | os aparelhos do chamador, **pendentes primeiro**, depois por último acesso; revogados incluídos (o filtro padrão é da tela); pendente vencido nunca, mesmo antes da varredura | `200` `{ devices[], pushConfigured }` |
| `GET /devices/:id` | um aparelho, no mesmo formato de um item da lista | `200`, `404 NOT_FOUND` |
| `PATCH /devices/:id` | `{ label: string \| null }` — só o rótulo do dono: 1 a 60 caracteres depois de `trim`, sem caractere de controle; `null` limpa e volta ao nome informado. O mesmo rótulo de novo não grava nem audita | `200` com o aparelho, `400 INVALID_INPUT`, `403 FORBIDDEN` (o chamador é um aparelho), `404` |
| `POST /devices/:id/approval` | aprovar — só pelo navegador, com login recente | `200` com o aparelho (aprovar de novo é no-op), `401 STEP_UP_REQUIRED` (`params.maxAgeSeconds`; o aparelho continua pendente), `403 FORBIDDEN` (o chamador é um aparelho — `auth.error.deviceApprovalForbidden`), `403 DEVICE_REVOKED` (revogado é terminal), `404` (inexistente, de outro, ou pendente vencido) |
| `DELETE /devices/:id/approval` | revogar o aprovado, ou **recusar** o pendente — é a mesma revogação. Não exige login recente. A linha fica | `200` com o aparelho (revogar de novo é no-op, e fecha os sockets assim mesmo), `404` |
| `POST /devices/revocations` | `{ deviceIds: string[] }`, de 1 a 50 — revoga ou recusa cada um, **por item** sobre a mesma revogação: ids repetidos contam uma vez, e o que foi revogado fica revogado mesmo que um item adiante falhe | `200` `{ results[{ deviceId, outcome }] }` quando todo item é `revoked` ou `unchanged`; **`207`** quando algum é `notFound` (de outro ou inexistente, sem distinguir) ou `failed` (a trilha não gravou — `INTERNAL_ERROR`), com o `error` (`code`, `messageKey`, `params`) naquele item, como o upload do `files`. `400 INVALID_INPUT` (vazio, acima de 50, id que não é texto) — recusado inteiro, antes de revogar qualquer um |
| `POST /devices/:id/test-push` | manda **uma** notificação de teste e espera a primeira tentativa — sem as novas tentativas do push de permissão; só aparelho aprovado, com token, em versão do app que reconhece o kind `test`. Auditado como `device.pushTested` | `200` `{ outcome: 'delivered', at }`, `409 DEVICE_NOT_REACHABLE` (`params.reason`: `notApproved` · `noPushToken` · `tokenRejected` · `appTooOld`), `502 PUSH_PROVIDER_FAILED` (`params.delivery`: `failed` · `rejected`), `503 SERVICE_UNAVAILABLE` (credencial de push ausente — `devices.error.pushNotConfigured`, com `Retry-After`), `429 RATE_LIMITED` (1 a cada 30 s por aparelho, `params.scope: 'testPush'`, com `Retry-After`), `404` |
| `GET /devices/:id/history?cursor=&limit=` | os fatos daquele aparelho na trilha (registrado, aprovado, renomeado, teste, revogado — completos e do mais antigo ao mais novo, porque são poucos; passando de mil, os mil mais novos) e as respostas de permissão dadas **por ele**, paginadas por cursor keyset sobre `seq` (`limit` de 1 a 100, default 50); resposta anterior à coluna que atribui o aparelho não é atribuída a ninguém | `200` `{ events[], answers[], nextCursor }`, `400 INVALID_INPUT` (cursor ou `limit` fora do formato), `404` (também o pendente vencido, cuja linha sumiu — os fatos dele continuam na trilha) |

O aparelho da lista e do detalhe carrega: `id`, `displayName` (o rótulo, senão o nome informado),
`label`, `reportedName`, `model`, `osVersion`, `platform`, `appVersion`, `locale`, `status`,
`verificationCode` (`K7M-2QX`: os 6 caracteres em dois grupos de 3, com o hífen — clientes mostram
como vem), `connected` (da memória, nunca persistido), `lastSeenAt`, `registeredAt`,
`approvedAt`, `revokedAt`, `pendingExpiresAt` (registro + 7 dias, só no pendente), `inactive` e
`push { tokenPresent, osPermission, lastDelivery { at, outcome } | null }` — o desfecho é um enum
(`delivered` · `tokenRejected` · `rejected` · `failed`) e um instante, **nunca** título, corpo nem
pedido. Toda rota que responde **um** aparelho (o `201` do registro, o detalhe, o `PATCH`, aprovar e
revogar) responde esse mesmo formato. `name` e `pushEnabled` continuam na resposta, repetindo
`reportedName` e `push.tokenPresent`: o app já publicado os lê como obrigatórios, e tirá-los quebraria
o registro dele ([17 · progresso](../../plans/17-devices/progress.md#decisões-tomadas-durante-a-execução)).

**Quem serve cada rota.** Todas vivem sob `/devices`, onde a tela está, mas não no mesmo módulo: o push
de teste é servido pelo `notification` (`DeviceTestPushController`, sobre o `SendTestPushUseCase`) —
o `auth` não pode importar o `notification`, a seta já aponta ao contrário —, e o histórico pelo
`AuditQueryModule` (`DeviceHistoryController`, sobre o `QueryDeviceHistoryUseCase`), o único que lê a
trilha. Os dois perguntam ao `auth` pelo `GetDeviceUseCase` se o aparelho é do chamador. O lote loga
cada item `failed` em `error`, com a causa; o envelope do item nunca leva o texto do banco.

**Não existe `200` com falha no corpo.** Provedor que falhou é `502`, token recusado é `409`
([04-errors-and-http](../shared/04-errors-and-http.md)). O lote é a única resposta com desfecho por
item, e segue a regra do `207` do catálogo: o pedido foi processado, e cada item diz o que aconteceu
com ele.
- **O adapter do provedor** (discovery, cache de JWKS, validação) mora em
  `adapter/outbound/identity/`. É o único lugar do backend que conhece OIDC — e nem ele
  conhece "Auth0". Ver [autenticação](../shared/08-authentication.md).

### `workspace`

- **Entidades:** `Workspace`, `WorkspacePath` (VO)
- **Regras:** **allowlist de raízes permitidas** — o caminho é normalizado e precisa estar
  dentro de uma raiz configurada. Bloqueia `..`, symlink que escapa, e caminho relativo.
  - A allowlist vem de **arquivo de configuração**, não de variável de ambiente nem de tabela
    administrável pela UI: mudá-la exige acesso ao disco da máquina, e a lista fica legível e
    comentável quando crescer. Arquivo ausente, ilegível ou fora do schema **derruba o boot**, e
    a recarga é **explícita** — nunca um watch silencioso, porque allowlist que encolhe debaixo
    de uma sessão aberta move a fronteira de segurança sem ninguém decidir isso.
  - **Cada raiz declara quem a usa** (o `sub` do OIDC). Com multiusuário, allowlist global
    significaria que qualquer pessoa autenticada alcança toda raiz — o escopo existiria na
    trilha e na permissão, mas não no acesso, que é onde importa.
  - **A seção `terminal: { users: [<sub>…] }`, no mesmo arquivo, é o interruptor do terminal
    integrado** ([plano 12](../../plans/12-integrated-terminal/README.md), ADR-017). Ausente, ou
    `users: []`, é desligado para todos — o padrão de toda instalação que nunca editou esta seção;
    presente e fora do schema derruba o boot, como uma raiz malformada. Ao contrário de uma raiz,
    **não limita nenhum caminho**: ligar o terminal para um `sub` é a conta inteira do sistema que
    roda o backend, não uma raiz ([12 · D-08](../../plans/12-integrated-terminal/decisions.md#d-08--onde-mora-o-interruptor)).
    A recarga explícita que tira alguém desta lista encerra os terminais dessa pessoa na hora —
    diferente de uma raiz removida, cujas sessões abertas a recarga **não** toca.
  - Raiz que **existe e não é do usuário** responde `FORBIDDEN` (403): o requisitante é quem diz
    ser, e ainda assim não pode. `404` fica para o caminho que **não existe**
    ([01 · D-17](../../plans/01-live-session/decisions.md#d-17--usar-o-código-http-que-cada-coisa-é)).
- **O seletor "Abrir pasta" navega só dentro das raízes**
  ([06 · D-03](../../plans/06-workbench/decisions.md#d-03--alcance-do-seletor-dentro-das-raízes-ou-a-máquina-inteira),
  decisão do usuário de 2026-09-26). Liberar "a máquina toda" é declarar o `$HOME` como raiz no
  arquivo — nunca um seletor que sobe acima dela.
- **Listar subpastas é ler o disco — e só nestes termos.** `GET /workspaces` lê a allowlist e não
  toca o disco; `resolve` toca um caminho só. A listagem do seletor
  ([ADR-014](../shared/00-decisions.md#adr-014--o-web-vira-um-workbench-construído-em-react)) é a
  primeira rota que lê um diretório, e a regra "não varre disco" passa a valer **com esta exceção,
  e só com ela**:
  - **um nível**, **sob demanda** — um pedido, um diretório. Nunca recursivo, nunca a árvore;
  - **só diretórios** — arquivo, socket, fifo e dispositivo ficam fora;
  - **dentro da allowlist**, na mesma ordem do `ResolveWorkspaceUseCase`: regra pura → existência →
    contenção **de novo no realpath** → é diretório → lista. A allowlist é lida a cada uso;
  - **symlink** para diretório dentro da **mesma raiz** é listado e marcado; para fora, quebrado ou em
    ciclo é **omitido** — marcar o que escapa já diria o que existe fora da fronteira
    ([06 · D-04](../../plans/06-workbench/decisions.md#d-04--ocultas-pastas-pesadas-e-symlinks-no-seletor));
  - **ocultas** (nome começado por `.`) só com `hidden=true`; nenhuma lista mágica de pastas
    "pesadas" — o teto é o que protege o custo;
  - **teto de 1000 entradas** por pedido, com `truncated` e o filtro `prefix=` para alcançar o que
    o teto cortou ([06 · D-05](../../plans/06-workbench/decisions.md#d-05--teto-de-entradas-por-listagem));
    o adapter **para de ler em teto + 1**, e o custo não cresce com o tamanho do diretório;
  - o log de I/O diz caminho, contagem, `truncated` e duração — **nunca** os nomes listados.
- **Raízes locais de desenvolvimento.** O default versionado (`infra/workspace-allowlist.yaml`)
  continua **sem caminho da máquina de ninguém** — só a raiz de rascunho. Liberar uma pasta de
  verdade é `pnpm allowlist add <caminho>`, que escreve numa cópia **ignorada pelo git**
  (`infra/workspace-allowlist.local.yaml`), validada **pelo mesmo schema** do boot (que passa a morar
  em `packages/config`), recusando `/` e pedindo confirmação para o `$HOME`. O `pnpm dev` usa a
  cópia quando ela existe e `RC_WORKSPACE_ALLOWLIST_FILE` não foi definido à mão; e2e e teste nunca
  a leem ([06 · D-09](../../plans/06-workbench/decisions.md#d-09--onde-mora-a-cópia-local-da-allowlist-e-como-o-boot-a-escolhe)).
  A recarga explícita ganha o gatilho que faltava: **`SIGHUP` chama `reload()`**, sem reiniciar o
  processo e sem watch do arquivo; recarga que falha mantém a lista anterior
  ([06 · D-15](../../plans/06-workbench/decisions.md#d-15--como-o-backend-em-execução-recebe-a-allowlist-nova)).
  O handler (`AllowlistReloadSignal`) vive na infraestrutura e loga em `info` o arquivo e as raízes
  que entraram e saíram; o `enableShutdownHooks` do Nest **não** escuta `SIGHUP` (`SHUTDOWN_SIGNALS`
  em `bootstrap.ts`), ou o sinal fecharia a aplicação. O boot loga qual arquivo carregou
  (`allowlist.loaded`). O `pnpm allowlist` acha o processo pelo pid que o **próprio app** grava em
  `RC_PID_FILE` — sob o `pnpm dev` o backend roda debaixo de um watcher, e o pid que o script
  disparou é o do watcher ([06 · D-20](../../plans/06-workbench/decisions.md#d-20--como-o-pnpm-allowlist-acha-o-processo-do-app)).
- **Pastas recentes e pastas abertas** são uma tabela **por pasta** (não por raiz — a `workspaces`
  não muda): `user_id`, `path` real, `root_path`, `last_opened_at`, `pinned` e `tab_position`, nula
  quando a aba está fechada ([06 · D-14](../../plans/06-workbench/decisions.md#d-14--onde-gravar-recentes-e-pastas-abertas)).
  O conjunto e a ordem das abas seguem o usuário, no servidor
  ([06 · D-10](../../plans/06-workbench/decisions.md#d-10--onde-persiste-o-conjunto-de-abas-abertas)).
  Fechar uma pasta **não** encerra sessão: este módulo nem a conhece. O teto de abas é **8**
  (`OPEN_FOLDERS_LIMIT`) e o de recentes **não fixados** é **20** (`RECENT_FOLDERS_LIMIT`), podados
  ao abrir; fixada e aberta nunca saem pelo teto
  ([06 · D-21](../../plans/06-workbench/decisions.md#d-21--o-teto-de-recentes-e-o-recente-de-uma-aba-aberta)).
  Tirar dos recentes uma pasta com a aba aberta mantém a aba e a tira da lista; fechar a aba de uma
  pasta que já saiu da lista a esquece de vez.
- **Uma subpasta aberta é uma fronteira mais estreita que a raiz.** Aberta numa aba, ela é o limite
  de tudo o que o `files` lê e escreve ali: um caminho que sobe acima dela é recusado com `403`,
  mesmo que caia dentro da mesma raiz da allowlist ([07 · D-11](../../plans/07-explorer-and-editor/decisions.md#d-11--a-raiz-do-explorer-é-a-pasta-aberta)).
  O `workspace` resolve a pasta; quem aplica a fronteira mais estreita é o `files`.
- **Erros:** `WORKSPACE_NOT_ALLOWED`, `WORKSPACE_NOT_FOUND`, `WORKSPACE_NOT_A_DIRECTORY`,
  `WORKSPACE_DIRECTORY_UNREADABLE`, `OPEN_FOLDERS_LIMIT_REACHED`, `FORBIDDEN`, `CONFLICT`
- **Nota:** esta é a primeira linha de defesa do sistema. A regra é pura, sem I/O, e tem
  cobertura mínima de 90 %. Ver [01-clean-architecture.md](01-clean-architecture.md).

#### As rotas HTTP do `workspace`

O contrato, espelhado nos DTOs Zod do controller (`adapter/inbound/http/workspace/workspace.dto.ts`)
e nos tipos do web (`features/workspace/types/`). Todo caminho viaja como **search ou corpo, nunca
como segmento de path** — um proxy que normaliza `%2F` mudaria o valor que a allowlist vai checar —
e é recusado com `400` `INVALID_INPUT` **antes** do caso de uso quando ausente, vazio, relativo, com
NUL ou com um segmento `..`: o seletor sobe pelo `parent` que a listagem devolve, nunca editando o
caminho.

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /workspaces` | `{ workspaces[{ path, label, lastUsedAt }] }` — as raízes do chamador | `401` |
| `GET /workspaces/resolve?path=` | `{ path, root }` | `400`, `401`, `403` `WORKSPACE_NOT_ALLOWED`/`FORBIDDEN`, `404` `WORKSPACE_NOT_FOUND`, `422` `WORKSPACE_NOT_A_DIRECTORY` |
| `GET /workspaces/directories?path=&hidden=&prefix=` | `{ path, root, parent, entries[{ name, path, hidden, symlink }], truncated }` — `parent` é `null` na raiz; `entries[].path` é o caminho **listado** (do link, num symlink); `hidden` é `true`/`false` literal, e `prefix` é um nome, nunca um caminho | as de `resolve`, mais `422` `WORKSPACE_DIRECTORY_UNREADABLE` |
| `GET /workspaces/recent` | `{ folders[{ path, rootLabel, lastOpenedAt, pinned, available }] }` — fixadas primeiro, depois por `lastOpenedAt` desc; `available: false` para a que saiu da allowlist ou sumiu, **em vez de sumir** da lista; `rootLabel` é `null` quando ela não vive mais sob raiz nenhuma do usuário, como na aba | `401` |
| `PUT /workspaces/recent/pin` `{ path, pinned }` | `204`; fixar o que já está fixado não muda nada | `400`, `401` |
| `DELETE /workspaces/recent?path=` | `204`, **também** quando não existia | `400`, `401` |
| `GET /workspaces/open-folders` | `{ folders[{ path, rootLabel, state }] }`, em ordem; `state` é `available`, `notAllowed` ou `missing`, revalidado na leitura | `401` |
| `POST /workspaces/open-folders` `{ path }` | `201` com a aba ao abrir; `200` com a existente se já aberta — idempotente. Abrir **grava o recente** | as de `resolve` (e então **nada** é gravado), `409` `OPEN_FOLDERS_LIMIT_REACHED` (`params.limit`) |
| `DELETE /workspaces/open-folders?path=` | `204`, também quando não estava aberta | `400`, `401` |
| `PUT /workspaces/open-folders/order` `{ paths }` | `204` | `400`, `401`, `409` `CONFLICT` se o conjunto não é o aberto |

`WORKSPACE_DIRECTORY_UNREADABLE` é `422` e não `403`: a autorização do usuário passou, e é o sistema
de arquivos que torna o pedido impossível. `OPEN_FOLDERS_LIMIT_REACHED` é `409`: conflito com o
estado atual, que fechar uma aba resolve. Os endpoints novos entram sob os limites HTTP do
[plano 05](../../plans/05-hardening-operations/README.md) quando ele os estender ao HTTP.

### `files`

O explorer e o editor do [plano 07](../../plans/07-explorer-and-editor/README.md), e o ator novo que
eles trazem: **a pessoa escrevendo no disco pela web** ([ADR-015](../shared/00-decisions.md#adr-015--o-humano-escreve-no-disco-pela-web)).
Módulo próprio, e não extensão do `workspace`: conteúdo, versão, escrita atômica, criar, remover e
observar são linguagem e invariantes próprias, e a primeira linha de defesa continua pequena e pura
([07 · D-01](../../plans/07-explorer-and-editor/decisions.md#d-01--módulo-novo-ou-extensão-do-workspace)).

- **Valor:** `FilePath` — a pasta aberta (já resolvida pelo `workspace`) e um caminho relativo
  POSIX; `''` é a própria pasta. Recusa **antes de qualquer I/O** caminho absoluto, NUL e `\`
  (`400`, todos os motivos em `details[]`) e `..` que escapa (`403`). `Etag` — sha256 dos bytes,
  forte; `If-Match` compara forte (`W/…` nunca casa), `If-None-Match` compara fraco.
- **A fronteira no disco, a cada operação:** a pasta passa pelo `ResolveWorkspaceUseCase` a cada
  pedido (porta `FolderResolver`), nunca em cache; o `realpath` do que se toca — ou da pasta
  existente mais próxima, para o que ainda não existe — precisa ficar dentro da pasta aberta; o que
  se abre é aberto com `O_NOFOLLOW` e conferido **no descritor** (`/proc/self/fd/<fd>`), o que pega a
  troca de um diretório intermediário por symlink entre checar e abrir. Symlink só é seguido quando
  o alvo fica dentro; laço é `422` `symlinkLoop`. A conferência no descritor é Linux-only; sem `/proc`
  resta a do `realpath` (gap do [plano 19](../../plans/19-distribution/README.md)).
- **Leitura:** do **mesmo descritor**, até o teto mais um byte — nunca `stat` e depois leitura;
  binário por NUL nos primeiros 8 KB; encoding só pelo que é certo (BOM, UTF-8 válido) ou pelo que o
  cliente pede ("reabrir com encoding"), nunca um palpite; FIFO aberto com `O_NONBLOCK` e recusado.
- **Escrita atômica:** temporário `.<nome>.rc-<ulid>.tmp` no **mesmo diretório** do alvo real,
  `fsync`, modo do original preservado, descritor do temporário conferido, versão conferida de novo
  logo antes do `rename`. Temporário órfão sai na próxima escrita naquele diretório. Arquivo com
  hard link (`nlink > 1`) é escrito **no lugar**, de uma cópia ao lado, para não quebrar o link em
  silêncio. O servidor não normaliza fim de linha.
- **Mover sem sobrescrever:** arquivo por `link` + `unlink` (o `link` falha se o nome existe,
  atomicamente); pasta por conferência + `rename` sob a trava dos dois caminhos; `EXDEV` é `422`
  `crossDevice`, nunca cópia + remoção implícita ([07 · D-12](../../plans/07-explorer-and-editor/decisions.md#d-12--mover-sem-sobrescrever)).
- **A trilha antes do disco** (`FileTrail`): `file.created`, `file.written`, `file.moved`,
  `file.copied`, `file.deleted` em `audit_events`, com caminho real (sujeito) e relativo (rótulo),
  tamanhos, hashes, origem e destino, contagem, `sensitive` — nunca conteúdo. Trilha fora → `503`
  com `Retry-After` e nada no disco; disco que recusa depois → `file.failed` apontando o fato.
  Leitura fica fora da trilha e dentro do log.
- **A trava por caminho real** (`PathLock`, da plataforma): o salvar, o criar, o mover, o copiar e o
  apagar da pessoa e a restauração do desfazer de uma sessão escrevem sob ela, e se serializam.
- **A origem `agent`:** o gancho depois da ferramenta publica `session.fileStateRecorded { path, hash,
  at, engine }` no barramento, e o `files` guarda as escritas recentes (`AgentWrites`) para o watcher
  rotular a mudança, com o motor ao lado — sem importar `session` ([28 · B-25](../../plans/28-agent-neutral-core/F3-interactions.md#b-25--a-origem-agent-da-mudança-de-arquivo-)).
- **A pasta assistida** ([07 · F3](../../plans/07-explorer-and-editor/F3-file-watch.md)): porta
  `FolderWatcher`, adapter sobre `chokidar` ([07 · D-08](../../plans/07-explorer-and-editor/decisions.md#d-08--a-implementação-do-watcher),
  escolhido pela medida). `.git` e os não assistidos da D-10 (`UNWATCHED_PATHS`, constante do
  domínio) ficam de fora **antes** de gastar watch, e os arquivos laterais do save atômico não são
  mudança. O limite do sistema é dito: na subida, `WATCH_UNAVAILABLE` com `retryAfterSeconds` e nada
  retido; depois dela, `workspace.watchStopped { reason: systemLimit }`.
  - **`FolderWatches`** (o registro): **um watcher por `realpath`** com contagem de assinaturas; uma
    subpasta de pasta já assistida pega carona no watcher dela, com os caminhos relativos a si — a
    não ser que esteja sob um não assistido da mãe (`node_modules/x` aberto como aba), que ganha o
    seu. Autoriza pelo `FolderResolver`; teto por connection (`WATCH_LIMIT_REACHED`); `watch`
    repetido na mesma connection devolve o mesmo `watchId`; `unwatch` desconhecido é `ack`.
  - **Liberar é por toda saída**, na mesma rotina que fecha o watcher com a última assinatura:
    `unwatch`; a connection que sai do `ConnectionRegistry` por qualquer motivo — queda, heartbeat,
    revogação do device (`4401`), envio que falhou (`onRemoved`, ouvido por `ConnectionWatchRelease`,
    sem ramo no gateway); o shutdown (`GracefulShutdown`, junto dos sockets); a recarga da allowlist
    (`workspace.allowlistReloaded` no barramento → `revalidate()` pelo `FolderResolver` →
    `allowlistChanged`); a pasta apagada (`folderDeleted`). `openWatchers` é a contagem que a tela de
    saúde do [plano 18](../../plans/18-logs-and-diagnostics/README.md) lê.
  - **A janela** (`RC_FILES_WATCH_WINDOW_MS`): as mudanças cruas se dobram no domínio
    (`foldInto`) — rajada num arquivo é um `changed`, criado e apagado é nada, apagado e recriado é
    `changed`, rename é `deleted` + `created` — e saem por assinatura, cortadas no teto por evento
    (`RC_FILES_WATCH_MAX_CHANGES`, `overflow: true`). Uma janela entrega depois da anterior.
  - **Quem mudou** (`ChangeOrigins`, regras puras `originOf` e `writerOf`): o caminho casa com uma
    marca recente de `AgentWrites` ou de `UserWrites` — alimentada pelos use cases de escrita da pessoa depois do
    disco (salvar, criar, mover, copiar, apagar, com o que cada um deixou) — e vale o **hash final**,
    lido só quando há marca com conteúdo para comparar; nada casa → `external`. Rótulo, nunca decisão.
- **Exporta** o `SaveFileUseCase` — o substituir em lote do [plano 11](../../plans/11-search/README.md)
  e a edição de `CLAUDE.md` do [plano 13](../../plans/13-claude-settings/README.md) escrevem por ele,
  e herdam `ETag`, trilha e atomicidade — e o `FolderWatches`, que o gateway (`workspace.watch` e
  `workspace.unwatch`, em `adapter/inbound/ws/files/`) e o shutdown usam.
- **Tetos configurados** (`RC_FILES_*`): entradas por nível da árvore (5 000), limiar do modo leve
  (1 MB), teto de edição (10 MB), entradas e bytes de uma cópia, e até onde a contagem de um apagar
  vai; do watcher, a janela (200 ms), mudanças por evento (500), pastas por connection (16) e quantos
  bytes um socket acumula antes de as mudanças virarem um `overflow` devido (1 MB). O corpo das rotas `/files` tem parser próprio, com o dobro do teto de edição — o resto da API
  continua no limite global. O `multipart` do upload não passa por parser nenhum: é lido em stream.
- **Prévia e transferência** ([07 · F7](../../plans/07-explorer-and-editor/F7-previews-and-transfer.md),
  [D-16](../../plans/07-explorer-and-editor/decisions.md#d-16--download-sem-token-na-url-e-os-tetos),
  [D-18](../../plans/07-explorer-and-editor/decisions.md#d-18--servir-conteúdo-do-usuário-para-prévia)):
  - **`raw`** passa pela mesma contenção da leitura (realpath + descritor). O `ETag` é o mesmo sha256
    do `content`, do que o descritor tem — guardado num cache em memória pela identidade do arquivo
    (`dev`, `ino`, tamanho, `mtime` e `ctime` em nanossegundos), para a paginação não reler o
    arquivo inteiro a cada página — limitado (o menos usado sai primeiro), e sem guardar o hash de
    um arquivo cujo `ctime` tem menos de 2 s, porque duas escritas no mesmo tique do relógio do
    sistema de arquivos deixam a mesma identidade com bytes diferentes (o "racy git"). O `Content-Type` vem **do conteúdo**, nunca da extensão: assinatura
    dos primeiros bytes (PNG, JPEG, GIF, WebP, BMP, ICO, PDF), `<svg` num texto, texto UTF-8 sem NUL
    → `text/plain; charset=utf-8`, o resto `application/octet-stream` — **nunca** `text/html`.
    `X-Content-Type-Options: nosniff` e `Content-Security-Policy: sandbox` **sempre**;
    `Content-Disposition: inline` só para a lista de prévia (imagem raster, SVG, PDF, texto), e
    `attachment` para o resto e para todo `download=true`. Um intervalo em `Range` → `206`; mais de
    um é ignorado (RFC 9110 permite) e vale o corpo inteiro; o que começa depois do fim → `416` com
    `Content-Range: bytes */<tamanho>`; `If-Match` que não casa → `412` — é como a paginação percebe
    o arquivo mudando entre páginas. Corpo sem `Range`, ou intervalo, acima do teto de download →
    `413`. Prévia e página são **leitura**: fora da trilha, no log. `download=true` é **baixar**:
    `file.downloaded` antes do primeiro byte (`details`: bytes, hash, o intervalo, `archive: false`),
    e trilha fora → `503`, nada sai.
  - **`archive`** é um zip em stream de um ou mais `path` (a seleção), com os nomes relativos à pasta
    comum mais funda deles. O percurso nunca segue link para pasta, deixa de fora link para fora da
    pasta ou quebrado, FIFO, socket, device, nome que não é UTF-8 e, abaixo do que foi selecionado,
    os escondidos da [D-10](../../plans/07-explorer-and-editor/decisions.md#d-10--exclusões-padrão-e-teto-da-árvore);
    link para arquivo dentro da pasta entra com o conteúdo do alvo. Entradas e bytes são medidos
    **antes do primeiro byte** (`413`, `params.measure`), e cada item selecionado grava o seu
    `file.downloaded` antes dele. Cliente que aborta destrói o stream e fecha os descritores; falha
    depois do primeiro byte corta a conexão — o zip fica inválido, nunca um zip válido incompleto.
  - **`upload`** é `multipart` lido em stream (`busboy`), nunca o corpo inteiro em memória: primeiro os
    campos (`folder`, `directory`, `manifest`, `confirmSensitive`), depois as partes `file` na ordem
    do manifesto. O manifesto (`[{ path, size, onConflict, ifMatch? }]`, `path` relativo a
    `directory`) é validado **inteiro antes do primeiro byte gravado**: cada segmento pela regra do
    nome (`FilePath.naming`, e mais o nome reservado do Windows — `CON`, `PRN`, `AUX`, `NUL`,
    `COM1`…`COM9`, `LPT1`…`LPT9` —, `400` com todos os motivos de todos os itens), e os tetos por
    arquivo, por itens e pela soma (`413`). Cada arquivo vai por um temporário e `link` (`O_EXCL`),
    como o criar: conexão que cai no meio não deixa arquivo parcial; parte com mais bytes que os
    declarados é cortada e recusada. O conflito é por item — `fail` (aquele `409`, os outros
    seguem), `replace` com o `If-Match` do existente (`428` sem, `412` diferente; pela escrita
    atômica), `keepBoth` (`nome copy.ext`, `nome copy 2.ext`…, cada tentativa com `O_EXCL`). As
    subpastas de uma pasta enviada são criadas pela fronteira, uma a uma. Cada item grava
    `file.created` (ou `file.written`, no `replace`) com `source: upload` antes do disco: os bytes
    esperam num temporário nosso — ao lado do destino, ou na pasta existente mais próxima acima dele,
    para as subpastas só nascerem depois da trilha —, e o fato leva o hash deles. Trilha fora antes
    de qualquer item gravado → `503` inteiro; depois, os itens que faltam falham com ela, sem
    tentar. Parte que não traz os bytes declarados — a mais, cortada; a menos, a conexão que caiu —
    é `400` `INVALID_INPUT` daquele item (`files.error.uploadSizeMismatch`, `params.declared`,
    `params.received`), e nada dela fica. Os `path` da resposta (e do `preflight`) são relativos à
    pasta aberta, como em toda rota, e vêm na ordem do manifesto. Um symlink não chega pelo
    navegador: o que chega é arquivo comum.
  - **`limits`** diz ao cliente os tetos antes de ele começar: editar, baixar, compactar, enviar e
    guardar no histórico.
- **Histórico local** ([07 · F8](../../plans/07-explorer-and-editor/F8-local-history.md),
  [D-17](../../plans/07-explorer-and-editor/decisions.md#d-17--o-histórico-local),
  [ADR-015](../shared/00-decisions.md#adr-015--o-humano-escreve-no-disco-pela-web)):
  - **O que entra:** a versão que uma escrita da pessoa vai perder, **antes** dela — salvar (`save`),
    apagar com `keepInHistory` (`delete`: cada arquivo e cada pasta de um apagamento, sob o mesmo
    `batchId`), restaurar (`restore`) e upload com substituição (`upload`). Escrita do Claude não
    entra: ela tem o store do desfazer da sessão. Mover nunca sobrescreve
    ([D-12](../../plans/07-explorer-and-editor/decisions.md#d-12--mover-sem-sobrescrever)), então não
    há versão perdida por mover; o histórico é **por caminho**, e não segue um arquivo renomeado.
  - **Onde:** metadado em `file_history_entries` ([backend/05](05-persistence.md#o-histórico-local)),
    conteúdo em blob **endereçado por sha256** no disco do backend (`RC_FILES_HISTORY_DIR`,
    `<2 primeiros hex>/<sha256>`, escrito por temporário + `rename` e nunca reescrito) — o mesmo
    conteúdo guardado dez vezes é um blob. Acima do teto de snapshot a entrada existe, com
    `kept: tooLarge` e sem blob, e diz por quê.
  - **Teto e purga:** por arquivo (entradas), total (bytes dos blobs distintos) e por idade, por um
    job no molde do `SnapshotPurgeJob`, sob advisory lock **exclusivo** — duas purgas não perdem
    nem duplicam; guardar toma o mesmo lock **compartilhado** enquanto grava o blob e a linha, para a
    varredura nunca apagar um blob recém-escrito que a linha ainda vai citar.
  - **Falha** do histórico não impede salvar (`warn` no log, e a resposta diz
    `history.kept: false`), mas impede o apagar com `keepInHistory`: nada é apagado, e o cliente
    volta ao segundo passo definitivo da [D-06](../../plans/07-explorer-and-editor/decisions.md#d-06--apagar-definitivo-ou-lixeira).
  - **Quem vê:** quem alcança, **agora**, a pasta em que a entrada está — revalidada a cada pedido. A
    entrada de fora da pasta pedida é `404` `HISTORY_ENTRY_NOT_FOUND`, igual à que não existe. O
    autor vai com a entrada (`author.self`, `author.id`): o servidor só conhece o `sub` de quem
    escreveu.
  - **Restaurar** é uma escrita comum: com `If-Match` substitui o atual (`412` se ele mudou —
    inclusive pelo Claude), sem ele recria o apagado (`409` se o caminho foi ocupado); guarda antes
    o atual; `file.restored` antes do disco; restaurar o que o disco já tem é `200` sem escrita.
  - **Detalhes da implementação** (B-56…B-58): o cursor das páginas é o `seq` da tabela; `GET
    /files/history` sem `path` lista tudo sob a pasta; o `hash` de cada entrada vai na forma de
    `ETag` (`"<sha256>"`), para o cliente comparar direto com o do arquivo atual. O apagar com
    `keepInHistory` percorre a pasta pelo `FolderDisk` (nunca por link) e **não guarda** — logo não
    apaga — o que não saberia recriar: link, FIFO/device, nome que não é UTF-8 ou com `\`
    (`notKept: unavailable`; num link apagado sozinho, `428` com `why: unavailable`); depois de
    guardar, confere de novo (o hash do arquivo, ou tipo·caminho·tamanho·`mtime` de cada entrada da
    pasta) e, se mudou, esquece o lote e responde `412`; trilha fora (`503`) também esquece o lote.
    O `file.deleted` desse apagar leva `keptBatchId`; o `file.restored` leva `entryId`, `entryKind`,
    `reason`, `sizeBytes`, `hashBefore`, `hashAfter`, `replaced` e `sensitive`. Na restauração,
    `If-Match: *` vale como ausente (nunca sobrescreve às cegas), uma entrada de pasta ignora o
    `If-Match` e responde `etag` e `size` `null`. A purga (`FileHistoryPurgeJob`) roda um minuto
    depois da subida e a cada dez, na ordem idade → por caminho → total → varredura dos blobs que
    nenhuma linha nomeia (e dos temporários que sobraram).

#### As rotas HTTP do `files`

Toda rota nomeia a **pasta da aba** (`folder`, absoluta, mesma regra das rotas do `workspace`) e um
caminho **relativo** a ela; caminho viaja em search ou corpo, nunca como segmento. Bearer em todas.

**Aparelho aprovado em todas** ([plano 25 · B-32](../../plans/25-mobile-file-browser/F1-norms.md#b-32--aparelho-aprovado-para-ler-a-pasta-)):
depois do `BearerAuthGuard`, o `ApprovedDeviceGuard` pergunta ao `AuthorizeFolderReadUseCase` do
`auth`. O token do cliente web (`azp` = `OIDC_CLIENT_ID_WEB`) passa como sempre; qualquer outro precisa
do `x-install-id` de um aparelho aprovado do mesmo usuário — senão `403 DEVICE_NOT_REGISTERED`, ou
`403 DEVICE_REVOKED`. A recusa sai em `debug` com o `installId` e a rota, nunca com o token. Por isso
toda rota abaixo também recusa com esses dois códigos.

**Quem consome:** o web, tudo; o **app**, só leitura — `tree`, `content`, `raw` (com `Range` e
`download=true`) e `limits` ([plano 25](../../plans/25-mobile-file-browser/README.md)). A ausência de
escrita no app é provada por teste de arquitetura, não pelo servidor.

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /files/tree?folder=&path=` | `{ folder, path, entries[{ name, path, kind, size, mtime, hidden, unreadableName, outside, targetKind }], truncated }` — um nível; pastas primeiro, depois nome sem caixa e com números em ordem natural; `kind` é `file`·`directory`·`symlink`·`other`; `hidden` **marca** o que a [D-10](../../plans/07-explorer-and-editor/decisions.md#d-10--exclusões-padrão-e-teto-da-árvore) esconde, não omite; `outside: true` no link que sai da pasta (e `targetKind: null`), `targetKind: missing` no quebrado | `400`, `401`, `403`, `404` `FILE_NOT_FOUND`/`WORKSPACE_NOT_FOUND`, `422` `WORKSPACE_NOT_A_DIRECTORY`/`WORKSPACE_DIRECTORY_UNREADABLE`/`FILE_OPERATION_INVALID` |
| `GET /files/content?folder=&path=&encoding=` | `{ path, content, etag, encoding, bom, eol, size, mtime, largeFile }` e o `ETag` no cabeçalho; `If-None-Match` com a versão atual → `304` sem corpo | `400`, `401`, `403`, `404`, `413` `FILE_TOO_LARGE`, `415` `FILE_NOT_TEXT`, `422` `FILE_NOT_A_FILE`/`FILE_ACCESS_DENIED`/`FILE_OPERATION_INVALID` |
| `PUT /files/content` `{ folder, path, content, encoding?, bom?, confirmSensitive? }` + `If-Match` | `200` `{ path, etag, size, history }` e o `ETag`; `history` é `{ kept: true, entryId }`, `{ kept: false, reason: tooLarge·unavailable }`, ou `null` quando nada foi escrito — o reenvio do que o disco já tem é `200` sem escrita | `400`, `401`, `403`, `412` `FILE_CHANGED` (com o `ETag` atual), `413` `FILE_TOO_LARGE`/`PAYLOAD_TOO_LARGE`, `422` `FILE_NOT_A_FILE`/`FILE_NOT_ENCODABLE`/`FILE_ACCESS_DENIED`, `428` `PRECONDITION_REQUIRED`, `503`, `507` |
| `POST /files` `{ folder, path, kind, content?, encoding?, bom?, confirmSensitive? }` | `201` `{ path, etag }` com `Location` e, num arquivo, o `ETag`; cria as pastas acima que faltam | `400`, `401`, `403`, `409` `FILE_EXISTS` (com o `ETag` do existente), `413`, `422`, `428`, `503`, `507` |
| `POST /files/move` `{ folder, from, to, ifMatch?, confirmSensitive? }` | `200` `{ path, etag }` | `400`, `401`, `403`, `404`, `409` `FILE_EXISTS`, `412`, `422` `FILE_OPERATION_INVALID` (`intoItself`·`openFolder`·`crossDevice`), `428`, `503` |
| `POST /files/copy` `{ folder, from, to }` | `201` `{ path, etag }` com `Location`; link copiado como link | as de mover, e `413` acima do teto de cópia (`params.measure`: `entries`·`bytes`), `507` |
| `DELETE /files?folder=&path=&recursive=&expectedEntries=&confirmSensitive=` + `If-Match` opcional | `204` | `400`, `401`, `403`, `404`, `409` `DIRECTORY_NOT_EMPTY` (`params.entryCount`, `params.entryCountCapped`), `412` (contagem mudou, ou `If-Match`), `422` `openFolder`, `428` (`expectedEntriesMissing`, `sensitiveFile`), `503` |
| `DELETE /files?…&keepInHistory=true` | `200` `{ kept: { batchId, entries[{ id, path, entryKind }] } }` — o que saiu está no histórico, e o cliente oferece **Desfazer** em vez de confirmar; a pasta inteira vai sem a contagem | as de cima, e: o que não cabe no histórico não é apagado — arquivo `428` (`params.reason: notKept`, `params.why: tooLarge·unavailable`), pasta `409` `DIRECTORY_NOT_EMPTY` com a contagem **e** `params.notKept` (`tooMany`·`tooLarge`·`unavailable`); o cliente volta ao segundo passo definitivo (a rota de cima) |
| `GET /files/limits` | `{ maxEditBytes, largeFileBytes, downloadMaxBytes, archiveMaxEntries, uploadMaxBytes, uploadMaxEntries, uploadMaxTotalBytes, historyMaxFileBytes }` | `401` |
| `GET /files/raw?folder=&path=&download=` + `Range` e `If-Match` opcionais | `200` com os bytes, ou `206` com `Content-Range`; `ETag`, `Accept-Ranges: bytes`, `Content-Type` pelo conteúdo, `nosniff`, `CSP: sandbox`, `Content-Disposition` | `400`, `401`, `403`, `404`, `412` `FILE_CHANGED` (a versão mudou entre páginas), `413` `FILE_TOO_LARGE` (acima do teto de download), `416` `RANGE_NOT_SATISFIABLE`, `422` `FILE_NOT_A_FILE`/`FILE_ACCESS_DENIED`, `503` (só com `download=true`) |
| `GET /files/archive?folder=&path=…` (`path` repetido: a seleção) | `200` `application/zip` em stream, `Content-Disposition: attachment` | `400`, `401`, `403`, `404`, `413` `FILE_TOO_LARGE` (`params.measure`: `entries`·`bytes`, antes do primeiro byte), `422`, `503` |
| `POST /files/upload/preflight` `{ folder, directory, items[{ path, size }] }` | `200` `{ items[{ path, existing: { kind, etag } \| null }] }` — o conflito de cada item **antes** de enviar | `400` (todos os motivos de todos os itens), `401`, `403`, `404`, `413`, `422` |
| `POST /files/upload` `multipart`: `folder`, `directory`, `manifest`, `confirmSensitive`, e as partes `file` | `200` `{ items[{ path, status: created·replaced·renamed, etag }] }` — o `replaced` leva também `history`, como o salvar (`{ kept: true, entryId }` ou `{ kept: false, reason: tooLarge·unavailable }`): a versão substituída vai para o histórico local antes da trilha, e a falha dele não impede a substituição; **`207`** quando algum item falhou — aquele com `{ path, status: failed, error: { code, messageKey, params } }`, os outros como acima | `400` (manifesto, nome), `401`, `403`, `404`, `413` (por arquivo, por itens, pela soma — antes do primeiro byte), `422`, `428` (`sensitiveFile`), `503` |
| `GET /files/history?folder=&path=&reason=&cursor=&limit=` | `{ entries[{ id, path, entryKind, reason, kept, sizeBytes, hash, author: { self, id }, at, batchId }], nextCursor }`, mais novas primeiro; sem `path`, tudo sob a pasta; `path` relativo à pasta pedida e `hash` na forma de `ETag`; `reason`: `save`·`delete`·`restore`·`upload`; `kept`: `yes`·`tooLarge` | `400`, `401`, `403`, `404` `WORKSPACE_NOT_FOUND` |
| `GET /files/history?folder=&deleted=true&cursor=&limit=` | as mesmas entradas: a última `delete` de cada caminho da pasta que **não existe mais** — os apagados recentemente | as mesmas |
| `GET /files/history/:entryId/content?folder=&encoding=` | o corpo de `GET /files/content`, com a versão guardada | `401`, `403`, `404` `HISTORY_ENTRY_NOT_FOUND`, `415` `FILE_NOT_TEXT`, `422` `FILE_NOT_A_FILE` (entrada de pasta) |
| `POST /files/history/:entryId/restore` `{ folder, confirmSensitive? }` + `If-Match` opcional | `200` `{ path, etag, size, written, history }` — `etag` `null` numa pasta | `400`, `401`, `403`, `404` `HISTORY_ENTRY_NOT_FOUND`, `409` `FILE_EXISTS` (sem `If-Match`, caminho ocupado), `412` `FILE_CHANGED`, `428` (`sensitiveFile`), `503`, `507` |

O `If-Match` é **obrigatório** só no salvar; mover e apagar o aceitam opcional, porque a árvore não
carrega hash ([07 · D-03](../../plans/07-explorer-and-editor/decisions.md#d-03--a-semântica-de-concorrência)).
No `raw` ele é o que a paginação manda a partir da segunda página; no restaurar, a presença dele
diz se o atual é substituído ou se o apagado é recriado.
Os limites de taxa do [plano 05](../../plans/05-hardening-operations/README.md) valem quando ele os
estender ao HTTP.

- **Erros:** `FILE_NOT_FOUND`, `FILE_EXISTS`, `DIRECTORY_NOT_EMPTY`, `FILE_CHANGED`,
  `PRECONDITION_REQUIRED`, `FILE_TOO_LARGE`, `FILE_NOT_TEXT`, `FILE_NOT_A_FILE`,
  `FILE_OPERATION_INVALID`, `FILE_NOT_ENCODABLE`, `FILE_ACCESS_DENIED`, `STORAGE_FULL`,
  `WATCH_LIMIT_REACHED`, `WATCH_UNAVAILABLE`, `RANGE_NOT_SATISFIABLE`, `HISTORY_ENTRY_NOT_FOUND`, e os reusados `WORKSPACE_NOT_ALLOWED`, `FORBIDDEN`,
  `WORKSPACE_NOT_FOUND`, `WORKSPACE_NOT_A_DIRECTORY`, `WORKSPACE_DIRECTORY_UNREADABLE`,
  `INVALID_INPUT`, `SERVICE_UNAVAILABLE` — ver o [catálogo](../shared/04-errors-and-http.md#catálogo-de-erros-de-domínio).

### `search`

O [plano 11](../../plans/11-search/README.md): achar qualquer coisa na pasta aberta — Quick Open,
busca em texto com regex e filtros — e substituir em lote com prévia. O motor é o `ripgrep`, por
subprocesso, com a disciplina fixa do [ADR-016](../shared/00-decisions.md#adr-016--o-ripgrep-roda-por-subprocesso-com-disciplina-fixa-e-um-único-adapter).
Módulo próprio, não extensão de `files` nem de `workspace`: a linguagem (consulta, casamento,
prévia, truncamento, lote) e o risco (primeiro programa, além do Claude, executado com entrada do
usuário) são próprios.

- **`search → workspace`**, por porta (`FolderResolver`, a mesma implementação do `files`): resolve
  e contém a pasta da aba **antes** de qualquer processo.
- **`search → files`**, por porta: o substituir em lote escreve pelo `SaveFileUseCase` do `files` —
  herda `ETag`, trilha antes do disco e atomicidade; este módulo não cria um segundo jeito de
  escrever arquivo. Sem ciclo: `files` não conhece `search`.
- **Executor de subprocesso** em `adapter/outbound/process/` — técnico, sem regra de negócio do
  domínio `search`. É um dos dois únicos lugares do backend que importam `node:child_process`
  (`dependency-cruiser`, regra `child-process-is-isolated`); o outro é `shared/process/`
  (`execFileText`, já existente desde o [plano 13](../../plans/13-claude-settings/README.md)), para
  a chamada curta e só-leitura de um CLI — a versão de um motor, `git`. O da busca é de vida longa
  e em fluxo, com a disciplina própria do [ADR-016](../shared/00-decisions.md#adr-016--o-ripgrep-roda-por-subprocesso-com-disciplina-fixa-e-um-único-adapter).
- **O localizador tem dois consumidores:** o Quick Open deste plano e o `@` do composer do
  [plano 08](../../plans/08-claude-panel/README.md), que autocompleta arquivos e pastas da pasta
  aberta para o contexto do prompt. Mesma rota, mesmo orçamento de latência (p95 < 150 ms com a
  lista em cache).
- **Entrada hostil é dado, nunca opção:** padrão, glob, caminho e texto de substituição que começam
  com `-` ou carregam `$(…)` viajam como elemento próprio do argv, nunca concatenados; ver ADR-016.
- **Erros:** `SEARCH_PATTERN_INVALID`, `SEARCH_ENGINE_FAILED`, e os reusados
  `WORKSPACE_NOT_ALLOWED`, `FORBIDDEN`, `WORKSPACE_NOT_FOUND`, `WORKSPACE_NOT_A_DIRECTORY`,
  `INVALID_INPUT`, `RATE_LIMITED`, `PAYLOAD_TOO_LARGE`, `PRECONDITION_REQUIRED` — ver o
  [catálogo](../shared/04-errors-and-http.md#catálogo-de-erros-de-domínio).

#### As rotas HTTP do `search`

Toda rota nomeia a pasta da **aba** (`folder`, absoluta, mesma regra das rotas do `workspace`), e é
resolvida pelo `workspace` antes de qualquer processo. Caminhos de resultado são relativos à pasta,
com `/`; colunas em unidades UTF-16 — o que o editor do [07](../../plans/07-explorer-and-editor/README.md)
conta. `POST` para leitura porque a consulta tem corpo estruturado; é seguro e sem efeito colateral
(os dois primeiros `POST` não escrevem nada).

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /search/files?folder=&query=&kinds=&prefer=&limit=&includeIgnored=` | `{ entries[{ path, kind, positions[] }], truncated: null \| { reason: 'limit'\|'timeout' } }` — localizador de caminhos: arquivos e/ou pastas (`kinds=file,dir`) pontuados pela consulta, com as posições casadas para destaque; `prefer` (repetível ou separado por vírgula, teto de 50) sobe caminhos recentes e abertos da aba na ordem; corpo único JSON, orçamento p95 < 150 ms com a lista em cache (D-07) | `400`, `401`, `403` `WORKSPACE_NOT_ALLOWED`/`FORBIDDEN`, `404` `WORKSPACE_NOT_FOUND`, `422` `WORKSPACE_NOT_A_DIRECTORY`, `429` `RATE_LIMITED` |
| `POST /search/text` `{ folder, pattern, isRegex, caseSensitive, wholeWord, include[], exclude[], useIgnoreFiles, onlyPaths[], contextLines }` (`multiline` nunca é um campo do pedido — liga sozinho quando `pattern` tem `\n`, como no VS Code) | fluxo NDJSON (`Content-Type: application/x-ndjson`, `Cache-Control: no-transform`, `X-Accel-Buffering: no`): uma linha `{type:'file', path, matches[]}` por arquivo, fechado por `{type:'end', truncated, skipped}` ou `{type:'error', code, messageKey, params}` | antes do primeiro byte: `400` `SEARCH_PATTERN_INVALID`/`INVALID_INPUT`, `401`, `403`, `404`, `422`, `429` `RATE_LIMITED`, `413` `PAYLOAD_TOO_LARGE`; depois do primeiro byte: a linha `error` com `SEARCH_ENGINE_FAILED` |
| `POST /search/replace/preview` a mesma consulta + `replacement`, `preserveCase` | o mesmo fluxo NDJSON, cada casamento com antes/depois e o `ETag` do conteúdo lido por arquivo | as mesmas de `/search/text` |
| `POST /search/replace` a mesma consulta + `replacement` + `files[{path, etag}]` | `200` `{ report: { applied[], changed[], missing[], skipped[] } }` — corpo único, por arquivo, conforme [D-05](../../plans/11-search/decisions.md#d-05--o-aplicar-em-lote) | `400`, `401`, `403`, `404`, `413` `PAYLOAD_TOO_LARGE` (`params.measure: 'files'`), `428` `PRECONDITION_REQUIRED` (algum arquivo sem `ETag` — nada é escrito), `500` `INTERNAL_ERROR` (falha de escrita no meio, com `params.applied`) |

Fluxo sem linha final (conexão caída) ou com linha malformada é `SEARCH_ENGINE_FAILED`, tratado pelo
cliente — exceção explícita à regra "nunca `200` com erro no corpo"
([04-errors-and-http](../shared/04-errors-and-http.md#catálogo-de-erros-de-domínio)), porque o
status HTTP (`200`) já saiu antes do motor falhar. A ordem das linhas não é garantida — o `rg` roda
em paralelo —, e quem ordena é o cliente; com truncamento, o conjunto devolvido pode variar. As
exclusões padrão seguem a [D-03](../../plans/11-search/decisions.md#d-03--o-que-se-pula-sem-pedir).
O cliente cancela a consulta anterior a cada tecla e descarta resposta velha; o servidor mata o que
ainda estiver rodando para a consulta abortada. Os limites de taxa por usuário do
[plano 05](../../plans/05-hardening-operations/README.md) se somam ao teto de concorrência deste
módulo (duas buscas simultâneas por usuário).

### `session`

- **Entidades:** `Session`, `Turn`
- **Estados:** `starting → idle → thinking → running → waitingPermission → idle → closed`
- **Regras:** limite de sessões simultâneas **configurado, com default de 10** (~222 MB por
  sessão e exatamente 1 processo por sessão, medidos em spike — o default assume máquina alvo
  folgada). Derivar o limite da RAM disponível é trabalho posterior; enquanto não existe, o
  número é explícito e não teórico, e a **recusa da sessão além do teto** é caminho obrigatório:
  `SESSION_LIMIT_REACHED` traduzido, e **nenhum subprocesso órfão**.
  `close()` sempre executa, mesmo em erro — subprocesso vazado é vazamento de recurso real
- **Prompt concorrente — enfileira**
  ([R-02, decidido](../../plans/00-bootstrap/progress.md#decisões-tomadas-durante-a-execução)):
  um prompt que chega durante um turno entra na fila e roda em seguida, como turno próprio. É o
  que o SDK já faz nativamente, medido em spike, e é o comportamento da UI do Claude Code —
  rejeitar com `409` era política nossa, e era a errada. Ver
  [descoberta §8.6](../../discovery/01-descoberta-claude-agent-sdk.md#86--segundo-prompt-durante-um-turno-é-enfileirado-pelo-sdk)
- **Retomada** (`session.start` com `resumeSessionId`,
  [plano 04 · F2](../../plans/04-transcript-and-resume/F2-resume.md)): a conversa é procurada
  **dentro** do workspace pedido, que passa pela allowlist antes de qualquer pergunta ao store. A
  origem decide como (`resumeStrategyFor`, domínio puro): nossa → `resume` in-place; nunca aberta
  aqui → `resume` + `forkSession` num id nosso, gravado antes do `query()`; aberta aqui por outra
  pessoa, sem `cwd` ou de outro `cwd` → `SESSION_NOT_FOUND`. A conversa **já viva para o chamador**
  — aberta ou retomada por ele, pelo id dela ou pelo que ela continua — é **juntada**, nunca
  aberta de novo, e duas retomadas simultâneas são uma só. Toda retomada entra em `audit_events`
  (`session.resumed` / `session.forked`) antes do subprocesso; trilha indisponível não retoma.
  Cada sessão viva guarda a sua conversa (`claudeSessionId`, `resumedFrom`), que o
  `session.started` e o `session.attached` levam ao cliente
- **Slash commands** ([plano 04 · F3](../../plans/04-transcript-and-resume/F3-commands.md)): o menu
  vem do `supportedCommands()` da sessão viva, filtrado por metadado no domínio (`menuOf`: sem
  `__`, sem `(removed)`/`Renamed to`, sugeridos primeiro) e cacheado pelo `CommandCatalog`, um por
  processo, chaveado por **versão do CLI e workspace** — duas sessões juntas fazem uma chamada;
  versão desconhecida e falha nunca ficam no cache. Prompt que invoca comando que a instalação não
  tem (nem como alias) é recusado com `INVALID_INPUT`; lista indisponível não recusa nada. Os
  prompts de uma sessão chegam à fila na ordem em que chegaram, mesmo quando um deles espera a lista
- **Desfazer** ([plano 04 · F4](../../plans/04-transcript-and-resume/F4-checkpoint.md)): o
  `UndoPlanner` monta os pontos (um por turno que tocou arquivo) e o que cada um faria **agora** a
  cada arquivo — o mesmo cálculo para a prévia e para o desfazer, então os dois não divergem.
  `RewindFilesUseCase` recusa com `SESSION_LOCKED` fora de `idle` ou com outro desfazer da sessão em
  curso, grava `session.filesRewound` na trilha **antes** de tocar o disco e devolve revertidos,
  preservados (com motivo), inalterados e falhos. O disco é o `NodeUndoDisk`: nunca através de
  link, restauração atômica (temporário + `rename`) e snapshot conferido pelo hash
- **HTTP — `GET /sessions/:sessionId/commands`** e **`GET /sessions/:sessionId/checkpoints`**
  (Bearer): o menu e a prévia do desfazer. `400` para id malformado, `403`/`404` para sessão de
  outra pessoa / que não está viva, e — só no menu — `502`/`504` quando o CLI falha ou não responde.
  Formato em [05-websocket-protocol](../shared/05-websocket-protocol.md#slash-commands)
- **HTTP do painel do Claude** ([plano 08 · B-03](../../plans/08-claude-panel/F0-contract.md#b-03--os-endpoints-de-leitura-documentados-)).
  Tudo leitura, tudo Bearer, e as recusas comuns a todo `/sessions/:sessionId/…` são as de cima:
  `400` para id malformado, `403`/`404` para sessão viva de outra pessoa / que não está viva. Os limites
  do [plano 05](../../plans/05-hardening-operations/README.md) valem para cada um (nota para ele).

  **`GET /sessions?workspacePath=`** — as sessões **vivas** do chamador na pasta e nas subpastas (F1).
  O registro é filtrado por **dono** (sessão de outra pessoa não aparece, nem como contagem) e por
  **contenção**: o `cwd` da sessão está na pasta pedida ou abaixo dela, comparado no realpath e por
  segmento (`/repo-old` não está em `/repo`) — regra pura de domínio (`live-session-listing`). A pasta
  passa antes pelo `ResolveWorkspaceUseCase`, com a mesma ordem de recusas do resto do módulo.

  | Status | Quando |
  |---|---|
  | `200` `{ sessions: [...] }` | cada sessão com `sessionId`, `claudeSessionId`, `resumedFrom`, `workspacePath`, `status`, `model`, `permissionMode`, `startedAt`, `openedFrom` (`web`·`mobile`) e `pendingPermissions`; lista vazia é resposta |
  | `400` `INVALID_INPUT` | `workspacePath` ausente ou relativo |
  | `403` `WORKSPACE_NOT_ALLOWED` / `FORBIDDEN` | fora de toda raiz / raiz de outra pessoa |
  | `404` `WORKSPACE_NOT_FOUND` · `422` `WORKSPACE_NOT_A_DIRECTORY` | a pasta não existe / é arquivo |

  **`GET /sessions/:sessionId/tools/:toolUseId/diff`** — antes e depois de uma chamada cujos `changes`
  escrevem um arquivo — um `file.write`, ou um `file.edit` com substituições (F3; plano 28, B-16) —, da
  mudança que a chamada faz e do snapshot que o desfazer já guarda
  ([08 · D-03](../../plans/08-claude-panel/decisions.md#d-03--de-onde-vem-o-diff)). A mudança vem da
  `SessionChangeMemory` — o que o gancho antes da chamada gravou na trilha, guardado em memória com a
  sessão viva, porque a trilha é só de escrita para os outros módulos —, com teto de invocações e de
  tamanho; a que saiu do teto responde como a que nunca existiu. `before.state` diz o que se sabe do
  lado anterior: `content`, `absent` (arquivo novo), `unavailable` (com `reason`: `laterTouch` — segundo
  toque no mesmo turno, sem snapshot intermediário —, `noSnapshot`) ou `notRestorable`
  (`tooLarge`·`unreadable`). `after.state` é `content` — o conteúdo de um `write`; de uma edição, o
  disco **só** enquanto ele ainda é o que a sessão deixou e nenhuma escrita posterior da sessão tocou o
  arquivo — ou `unavailable` (`laterWrite`·`changedSince`). `scope` diz de que são os trechos: `file`
  (antes contra depois, os dois conhecidos) ou `edit` (as strings que a edição trocou, um trecho por
  edição, na ordem). A regra é domínio puro (`toolDiffOf`, `line-diff`).

  **O pedido pendente** (plano 28, B-17): quando o `toolUseId` é de um pedido de permissão ainda sem
  resposta, a rota responde com `pending: true` o que a chamada **faria** — o disco agora contra o
  disco com a mudança aplicada como o agente a aplica (`pendingDiffOf`): uma substituição cujo texto não
  está lá é `after.reason: 'editMissing'`, a que está mais de uma vez sem "todas as ocorrências" é
  `'editAmbiguous'`, com `after.edit` (o índice dela). É a prévia que o web calculava a partir do input,
  e que agora as duas pontas pedem igual. O schema da resposta é o `http/tool-diff.schema.json`.

  | Status | Quando |
  |---|---|
  | `200` `{ path, kind, pending, scope, before: { state, content?, reason? }, after: { state, content?, reason?, edit? }, hunks: [{ id, oldStart, oldLines, newStart, newLines, lines: [{ kind, text }] }] }` | o diff; `path` absoluto, como o desfazer nomeia |
  | `404` `TOOL_USE_NOT_FOUND` | `toolUseId` que a sessão não tem |
  | `422` `DIFF_NOT_APPLICABLE` | chamada sem `changes` que o diff mostre (`shell`, `file.read`, a célula de um notebook), viva ou pendente, ou cujo caminho não é absoluto |
  | `415` `FILE_NOT_TEXT` | um lado binário ou fora de UTF-8 |

  **`GET /sessions/:sessionId/changes`** — os arquivos que a sessão (e a conversa continuada in-place)
  criou, modificou ou apagou, contra **antes da sessão** — o snapshot do primeiro turno que tocou cada
  caminho (F3): `{ promptId, files: [{ path, kind, promptId, modifiedOutside, added, removed, revision }] }`.
  `path` é absoluto; `kind` é `created`·`modified`·`deleted`; o `promptId` do arquivo é o turno que o
  tocou primeiro — o que rejeitá-lo inteiro manda —, e o de cima é o do primeiro turno de todos — o que
  "rejeitar tudo" manda (`null` sem alteração); `added`/`removed` são `null` quando um lado não é texto;
  `revision` é o hash do disco ao listar (`absent` para arquivo apagado), do que a marca de revisão do
  cliente é. Arquivo que voltou a ser o que era antes da sessão não é alteração e não aparece. `200` com
  lista vazia quando a sessão não mudou nada.

  **`GET /sessions/:sessionId/changes/file?path=`** — um arquivo dessas alterações: `{ path, kind,
  promptId, modifiedOutside, before, now, revision, hunks }` — o antes da sessão, o agora (disco), os
  trechos com `id` e a `revision` (o hash do disco no cálculo, `absent` sem arquivo) que o
  `session.rejectChange` confere (F3). `kind` `null` para o arquivo que voltou a ser o que era (sem
  trechos). Lido de uma vez: uma escrita atômica no meio é vista antes ou depois, nunca pela metade.
  `400` para `path` relativo; `404` `NOT_FOUND` (`session.error.changeNotFound`) para caminho que não é da
  sessão; `403` `WORKSPACE_NOT_ALLOWED` para caminho que virou symlink para fora, recusado **sem ler**;
  `415` `FILE_NOT_TEXT`.

  **`GET /sessions/:sessionId/models`** — o `supportedModels()` da instalação (F4):
  `{ current, models: [{ value, resolvedModel, displayName, description, supportsEffort,
  supportedEffortLevels }] }`, `current` o modelo com que a sessão roda. Guardado pelo `ModelCatalog`
  (o `InstallationCache` do plano 04), por versão do CLI e workspace: duas sessões juntas fazem **uma**
  chamada, e versão nova do CLI lê de novo. O mesmo cache é o que o `session.start` consulta para recusar
  um `effort` que o modelo não aceita. `502`/`504` quando o CLI falha ou não responde — o seletor
  continua mostrando o modelo atual.

  **`GET /sessions/:sessionId/mcp-servers`** — o `mcpServerStatus()` **reduzido** a
  `{ servers: [{ name, status, toolCount }] }`, `status` `connected`·`failed`·`needs-auth`·`pending`·
  `disabled` (F4). **Nunca** `config` nem `error` cru: podem carregar segredo e caminho. `502`/`504` como
  acima.

  **`GET /sessions/:sessionId/context`** — o uso da janela de contexto que o motor informa (no Claude,
  `getContextUsage({ detail: 'summary' })`) reduzido a `{ model, totalTokens, maxTokens, percentage,
  categories: [{ id, messageKey?, text?, name, tokens, kind }] }` (`http/context-use.schema.json`),
  `kind` `used`·`free`·`buffer`·`deferred` (F4). As categorias canônicas — `system`, `tools`,
  `messages`, `memory`, `free`, `reserved` — vêm com `messageKey` (`sessions.context.<id>`); as demais,
  com o `text` do motor e um `id` dele, opaco. O `name` (o nome do motor) fica para os clientes da `v1`
  (D-22). `percentage` é inteiro ([28 · B-24](../../plans/28-agent-neutral-core/F3-interactions.md#b-24--o-contexto-canônico-)).
  Sem a capacidade `contextUse`, `409` `ENGINE_CAPABILITY_UNAVAILABLE`. O cliente relê a cada
  `turn.completed` — é quando ele muda, a compactação incluída. `502`/`504` como acima.

  As três perguntam à sessão viva por uma control request com prazo; a sessão que acabou é
  `404` `SESSION_NOT_FOUND`, como os outros recursos dela.

  **`GET /sessions/:sessionId/commands`** ganha `origin` por item — `builtin`·`project`·`user`·`system`
  —, `label` (o nome sem o prefixo do plugin) e `shadowed` (a regra de colisão do SDK: entre um `builtin`
  e um sem marcador, `/nome` roda o `builtin` qualquer que seja a ordem) (F5); **`GET /catalog?workspacePath=`**
  (`ReadCatalogUseCase`) responde comandos, skills, modelos e os tetos do composer **sem sessão viva**, do
  catálogo por versão do CLI e pasta, e sem cache abre uma `query()` efêmera que só pergunta — pela mesma
  porta de motor (`AgentEnginePort` do motor padrão), logo com `settingSources: ['project']` e o `PreToolUse` —, conta no teto
  enquanto dura, uma por vez por pasta, e fecha
  ([08 · D-13](../../plans/08-claude-panel/decisions.md#d-13--o-catálogo-antes-da-sessão)) (F5).

  **O contexto do prompt** (F5, B-44): o `PromptContextResolver` confere cada item do
  `session.prompt.attachments` — arquivo e pasta pela porta `ReferenceInspector`, que o
  `FilesModuleReferenceInspector` implementa com o `FilePath` e o `FolderDisk` do módulo `files` contra a
  pasta **da sessão** —, tudo ou nada, e compõe o texto (`composePrompt`, no domínio). O prompt entra na
  fila com o contexto composto e as imagens (`PromptExtras`).

  **`POST /sessions/:sessionId/attachments`** — o anexo do prompt, imagem ou texto (F5,
  [08 · D-02](../../plans/08-claude-panel/decisions.md#d-02--imagem-no-prompt) e D-22): `201`
  `{ attachmentId, kind, mediaType, name, size }`; `413` `PAYLOAD_TOO_LARGE` acima do teto
  (`RC_ATTACHMENT_MAX_BYTES`, até 5 MiB); `415` `ATTACHMENT_TYPE_UNSUPPORTED` fora de PNG/JPEG/GIF/WebP e
  texto UTF-8, pelo tipo dos bytes. Vive no `AttachmentStore`, em memória — fora do workspace, da trilha e
  do log (só tipo, tamanho e hash) —, e morre quando a sessão sai do registro (`SessionRegistry.onRemoved`),
  no TTL ou, passada a memória de todos, do mais antigo para o mais novo.
  **`GET /engines`** (plano 28, B-12): os motores habilitados (`RC_ENGINES_ENABLED`), o padrão primeiro,
  com nome, estado, versão e capacidades — pelo `EngineRegistry`, sem abrir subprocesso nem gastar cota.
  A sessão abre no motor do `session.start.engine`, ou no padrão; uma retomada, no da conversa. Ver
  [04-engine-integration](04-engine-integration.md).
- **Erros:** `SESSION_NOT_FOUND`, `SESSION_LOCKED`,
  `SESSION_LIMIT_REACHED`, `AGENT_UNAVAILABLE`, `AGENT_TIMEOUT`, `ENGINE_CAPABILITY_UNAVAILABLE`, `INVALID_INPUT`
  (`session.error.unknownCommand`, `session.error.rewindTargetUnknown`,
  `session.error.rewindPathUnknown`, `session.error.forkPointUnknown`,
  `session.error.effortUnsupported`, `session.error.referenceKind`), `NOT_FOUND`
  (`session.error.changeNotFound`), `PAYLOAD_TOO_LARGE` (`session.error.attachmentTooLarge`), `INTERNAL_ERROR`
  (`session.error.rewindIncomplete`), `CONFLICT` (`session.error.queuedPromptStarted`),
  `SESSION_CHANGE_STALE`, `SESSION_FORK_REJECTED`, `QUEUED_PROMPT_NOT_FOUND`, `TOOL_USE_NOT_FOUND`,
  `DIFF_NOT_APPLICABLE`, `ATTACHMENT_NOT_FOUND`, `ATTACHMENT_TYPE_UNSUPPORTED`
- Ver [04-engine-integration.md](04-engine-integration.md) e o anexo [04a-claude.md](04a-claude.md).

### `permission`

- **Entidades:** `PermissionRequest`, `PermissionRule`
- **Regras:**
  - `requestId` é a chave de idempotência — o SDK reentrega após gap de transporte
  - primeira resolução vence; as seguintes são no-op com `ack`
  - timeout (default 120 s) **nega**; silêncio nunca autoriza
  - `deny` exige `reason`
  - regra persistida (`scope: session|project|always`) auto-resolve requests futuros **antes**
    de notificar alguém
  - **a regra é de um usuário**, nunca da máquina: `userId` entra no casamento, não só na
    criação. Regra de um jamais resolve o pedido de outro
  - **`project` alcança a pasta da sessão e as suas subpastas**, não a pasta-mãe acima dela: o
    casamento é prefixo de caminho com fronteira de **segmento** — `/raiz/app` casa
    `/raiz/app/backend`, não casa `/raiz/app2` nem a sessão aberta em `/raiz`
    ([15 · D-10](../../plans/15-rules-management/decisions.md#d-10--project-alcança-as-subpastas),
    decidido em 2026-11-05 contra a recomendação original daquele plano, que propunha igualdade
    estrita). O caminho gravado é sempre o que a sessão carrega para a mesma pasta, resolvido pelo
    `workspace` — nunca o que o cliente digitou cru
  - **numa linha de `shell` composta, a decisão muda o casamento, sempre para o lado seguro**
    ([15 · D-07](../../plans/15-rules-management/decisions.md#d-07--comando-composto-e-o-prefixo)):
    um `allow` de prefixo só cobre uma linha com operador de shell (`;`, `&&`, `||`, `|`, `&`,
    substituição, redirecionamento) quando **cada comando** dela tem o seu próprio `allow` — sem
    parser de shell, a falha é fechada; o `allow` exato continua casando a string idêntica; um
    `deny` de prefixo casa se **qualquer comando** da linha casar. A gramática completa — a lista de
    operadores, os casos de aspas e redirecionamento neutralizados — está no dialeto do Claude
    ([backend/04a](04a-claude.md#o-alcance-de-uma-regra-nascida-no-card)), que hoje é o único motor;
    tornar-se genuinamente independente de motor é trabalho do segundo
  - **a largura de um padrão é conferida em toda porta de criação de regra** — `POST`, importação,
    restauração, modelo —, nunca só pela tela
    ([15 · D-09](../../plans/15-rules-management/decisions.md#d-09--o-que-é-largo-demais)):
    `unbounded` (o `kind` inteiro de `shell`, `shell` de prefixo com operador, `mcp` sem servidor,
    interpretador/lançador como primeiro token) é recusado num `allow` com `422
    PERMISSION_RULE_TOO_BROAD`; `broad` (`kind` inteiro fora de `shell`, `mcp(srv:tool)`/`mcp(srv:*)`,
    prefixo de um token em `shell`, prefixo ou glob em `file.*`) exige `acknowledgeBroad: true`;
    `narrow` (exato, prefixo de dois ou mais tokens em `shell`, um domínio em `web.fetch`) é aceito
    sem confirmação. `deny` nunca é recusado por largura — bloquear largo nunca é menos seguro. Um
    prefixo em `file.*` (`file.read(/a/src:*)`) é aceito e explicado, nunca oferecido pelo
    assistente — só pela API ou pela importação — e ganha o achado `pathPrefix` dizendo o que
    realmente cobre
    ([15 · D-08](../../plans/15-rules-management/decisions.md#d-08--prefixo-em-tool-de-caminho))
  - o padrão usa a **gramática canônica** ([28 · B-31](../../plans/28-agent-neutral-core/F5-permission-dialect.md#b-31--a-gramática-canônica-de-regra-e-o-ruledialect-)),
    `<kind>` ou `<kind>(<matcher>)`, casada sobre o `subject` da ferramenta canônica, nunca sobre o
    input cru:

    | `kind` | matcher | casa |
    |---|---|---|
    | `shell` | `cmd` (exato) ou `cmd:*` (prefixo, em fronteira de token) | o `subject.command`, com as regras de linha composta |
    | `file.read` · `file.edit` · `file.write` · `file.delete` · `file.move` | glob de caminho (`*` sem `/`, `**` com `/`); começando por `/`, absoluto; senão, relativo à pasta da sessão | o `subject.paths[0]` |
    | `search` | glob de caminho | o caminho em que se busca; a busca sem caminho só casa o `search` sozinho |
    | `web.fetch` | `domain:<host>` | o host do `subject.url` |
    | `mcp` | `<servidor>:<tool>` ou `<servidor>:*` | o `subject.server` e o `subject.tool` |
    | `web.search` · `agent` | — | o `kind` sozinho |

    O `kind` sozinho é o alcance "a tool inteira" do plano 23, nunca oferecido para o `shell`. Um
    `kind` fora da gramática — `question`, `plan`, `tasks`, `shell.output`, `other` — não aceita
    regra: sempre pergunta. Nenhuma regra vai ao motor (D-09 do plano 03); o `RuleDialect` de cada
    motor só traduz as regras gravadas na gramática dele, uma vez, no boot (D-18, D-43)
  - **padrão fora da gramática é recusado na criação**, não guardado como regra que nunca casa —
    inclusive a forma antiga do Claude (`Bash(…)`) — e o prefixo respeita fronteira de token:
    `shell(git status:*)` não cobre `git statusx`
  - **toda regra expira.** `expiresAt` é obrigatório; valor default e teto vêm de configuração, e
    pedido acima do teto é recusado, nunca truncado em silêncio. Regra expirada não resolve nada
    e **continua na lista**, marcada — "sumiu" e "deixou de valer" são coisas diferentes para
    quem procura o que autorizou
  - o casamento é **regra pura do domínio**: é dele que a UI tira o texto de alcance
  - `riskHint` é **derivado no backend** — as duas pontas não podem divergir —, por lista fixa
    por tool **mais** heurística sobre o input, e **falha fechado**: comando que a heurística não
    reconhece é marcado como destrutivo, nunca como seguro. Falso positivo incomoda; falso
    negativo é o acidente. É essa garantia que sustenta a confirmação em dois passos do app valer
    só para `destructive` ([mobile/04-ui](../mobile/04-ui.md#a-tela-de-permissão))
  - o prazo do pedido pode ser **estendido** pela UI, com incremento e teto vindos da
    configuração — o cliente manda o comando, não escolhe o número
    ([contrato WS](../shared/05-websocket-protocol.md#estender-o-prazo-é-mexer-na-única-proteção-que-existe))
- **HTTP — `GET /sessions/:sessionId/permissions/:requestId`** (Bearer). A consulta que o deep
  link do push faz **antes** de renderizar: o push pode chegar atrasado, e o pedido pode já ter
  sido respondido noutra tela ou negado pelo prazo. O `session.attach` republica os pendentes,
  mas sem marcador de fim — "não veio em *n* ms" é palpite, não resposta —, então a revalidação é
  **perguntar**, lendo o mesmo registro em memória de onde o attach reentrega
  ([02 · D-22](../../plans/02-mobile-approval/decisions.md#d-22--revalidar-é-perguntar-não-esperar)).
  Só lê: responder continua sendo pelo socket, que é quem dá o `correlationId`.

  | Status | Corpo | Quando |
  |---|---|---|
  | `200` | `{ "status": "pending", "request": <payload de permission.requested>, "remainingExtensions": n }` | o pedido ainda bloqueia o loop; `request` é **exatamente** o payload do frame, e `n` é o teto configurado menos as extensões gastas |
  | `200` | `{ "status": "resolved", "requestId", "decision", "auto", "resolvedBy"?, "resolvedFrom"?, "answers"?, "interaction"? }` | alguém respondeu, ou uma regra respondeu; os campos são os de `permission.resolved`, ausentes (nunca `null`) quando não há o que dizer — numa pergunta, `answers` e a `interaction`, que o celular aberto por um push desenha com as respostas ([plano 24](../../plans/24-structured-questions/README.md)) |
  | `410` | `PERMISSION_REQUEST_EXPIRED` | o prazo negou — "chegou tarde" não é "já foi decidido" |
  | `404` | `PERMISSION_REQUEST_NOT_FOUND` | `requestId` que este processo não conhece (inclusive o de sessão já encerrada), **ou** pedido que não é daquele `sessionId` |
  | `403` | `PERMISSION_NOT_OWNED` | pedido de outro usuário |
  | `401` | `UNAUTHENTICATED` | sem credencial válida |

  A ordem das recusas é fixa — desconhecido, outro usuário, outra sessão, expirado — para que a
  resposta a um estranho não dependa de ele ter acertado a sessão.
- **Precedência** ([D-11 do plano 03](../../plans/03-rules-and-audit/decisions.md#d-11--o-mais-restritivo-até-onde-o-canusetool-alcança)):
  qualquer `deny` que case nega, ao lado de qualquer `allow`; em `permissionMode: plan`, nenhum
  `allow` auto-aprova — o pedido vai ao humano. Nenhum `allow` responde uma tool de
  `HUMAN_ONLY_TOOLS` (`AskUserQuestion`, `ExitPlanMode`): a regra é ignorada, com log `debug`, e um
  `deny` continua recusando ([24 · D-08](../../plans/24-structured-questions/decisions.md#f1--backend)). Regra que resolve publica `permission.resolved` com
  `auto: true` e **não** publica `permission.requested` nem dispara push. As regras são lidas a cada
  pedido, sem cache: falha ao lê-las pergunta ao humano, nunca autoriza.
- **HTTP — `/permission-rules`** (Bearer). As regras que sobrevivem à sessão (`project`, `always`);
  a de `session` nasce do card e morre com a sessão
  ([D-10 do plano 03](../../plans/03-rules-and-audit/decisions.md#d-10--dois-caminhos-para-nascer-uma-rotina)).
  Escolher `project`/`always` no `permission.resolve` passa pela **mesma** rotina, com o padrão mais
  estreito que cobre a invocação e a validade default. O `permission.requested` oferece os dois
  **com** esse padrão e essa validade (`pattern`, `lifetimeMs`), e só quando a invocação tem padrão
  possível — `project`, só quando o pedido tem workspace
  ([D-12 do plano 03](../../plans/03-rules-and-audit/decisions.md#d-12--o-alcance-vem-na-pergunta)).

  | Rota | Status | Quando |
  |---|---|---|
  | `GET /permission-rules` | `200` `{ rules: [...] }` | as do chamador, mais novas primeiro; expirada vem marcada (`status: expired`), revogada não vem |
  | `POST /permission-rules` `{ pattern, decision, scope, projectPath?, expiresAt? }` | `201` com a regra | concedida — ou a equivalente que já estava ativa (idempotente) |
  | | `400` `PERMISSION_RULE_PATTERN_INVALID` | padrão fora da gramática |
  | | `422` `PERMISSION_RULE_EXPIRY_TOO_LONG` | validade acima do teto configurado |
  | | `400` `INVALID_INPUT` | validade no passado, ou `project` sem `projectPath` |
  | | `422` `PERMISSION_RULE_TOOL_INTERACTIVE` | **allow** para uma tool que pede resposta (`AskUserQuestion`, `ExitPlanMode`); deny é aceito ([24 · B-07](../../plans/24-structured-questions/F1-backend.md#b-07--regras-não-respondem-perguntas-)) |
  | `GET /permission-rules/:ruleId` | `200` com a regra | em **qualquer** estado, inclusive `revoked` — é por onde a trilha leva à regra que respondeu ([D-18 do plano 03](../../plans/03-rules-and-audit/decisions.md#d-18--a-regra-revogada-tem-endereço)) |
  | | `404` `PERMISSION_RULE_NOT_FOUND` | não existe |
  | | `403` `PERMISSION_NOT_OWNED` | é de outra pessoa |
  | `DELETE /permission-rules/:ruleId` | `200` com a regra revogada | revogada agora — ou já estava (idempotente). Duas revogações **ao mesmo tempo** também são uma: a que o banco guarda é a registrada na trilha, e as duas respostas trazem o `revokedAt` dela (S-46 do plano 03) |
  | | `404` `PERMISSION_RULE_NOT_FOUND` | não existe |
  | | `403` `PERMISSION_NOT_OWNED` | é de outra pessoa, e continua valendo para ela |

  A regra tem `id`, `scope`, `kind`, `pattern` (a gramática canônica; numa regra desligada, o padrão
  antigo, como foi escrito), `decision`, `projectPath`, `engine` (`null` vale para todo motor com o
  `kind`), `grantedBy`, `grantedAt`, `expiresAt`, `status` (`active`/`expired`/`revoked`/`disabled`),
  `disabled` (`null` ou `{ reason }`) e `revokedAt`. O `toolName` continua ao lado, igual ao `kind`,
  para o app publicado (D-22). Uma regra **desligada** — gravada na gramática do motor e sem tradução
  inequívoca — nunca casa, aparece na lista e só pode ser revogada. Conceder e revogar entram na trilha (`permission.ruleGranted`,
  `permission.ruleRevoked`), só quando algo mudou.

  **A tela de gestão de regras** ([plano 15](../../plans/15-rules-management/README.md)) acrescenta
  campos — todos **aditivos**, o app Flutter os ignora — e rotas, sem mudar nada do que está acima:
  `reach` (o alcance estruturado, `{ engine?, kind, form: any|exact|prefix, content, excludesCompound }`,
  do domínio sobre o padrão canônico — é dele que a tela escreve a frase, nunca reinterpretando o
  padrão), `breadth` (`narrow`/`broad`/`unbounded`, pela tabela acima), `legacyPattern` e
  `disabledReason` (`messageKey`+`params`, só numa regra `disabled` — substituem o `disabled.reason`
  opaco), `findings` (os achados da análise de redundância/sobreposição contra o restante das regras
  ativas do chamador), `usage` (`{ count, lastUsedAt, windowDays }`, da trilha — [D-05](../../plans/15-rules-management/decisions.md#d-05--a-fonte-do-uso-e-da-simulação)),
  `grantedVia`/`grantedFromRequestId`/`templateId`/`restoredFrom` (a origem — `null` numa regra
  anterior à migration que os introduziu), `folderReachable` (se a pasta de uma regra `project` ainda
  está na allowlist do chamador, pela regra pura, sem tocar o disco) e `etag` (derivado de
  `expiresAt`/`revokedAt`, sem coluna de versão).

  | Rota | Status | Quando |
  |---|---|---|
  | `GET /permission-rules/summary` | `200` | contagens por estado (com `disabled`), decisão e escopo, e quantas ativas expiram antes de `expiresBefore` — sobre o mesmo predicado da listagem, para as abas e o selo da navegação |
  | `GET /permission-rules/:ruleId/invocations` | `200` `{ invocations[], nextCursor }` | as invocações que a regra respondeu, keyset descendente sobre o `seq` da trilha (`cursor`, `limit` 1–100) — os campos que a trilha deixa sair, nunca conteúdo de `Read` |
  | `GET /permission-rules/:ruleId/history` | `200` `{ events[] }` | os eventos da própria regra em `audit_events` — concedida, validade mudada, revogada; uma regra restaurada é um `permission.ruleGranted` novo, com `restoredFrom` |
  | `GET /permission-rules/templates` | `200` `{ templates[] }` | o catálogo de modelos ([D-16](../../plans/15-rules-management/decisions.md#d-16--onde-moram-os-modelos-de-regra-e-quais-entram)), canônico, `engine` nulo — um catálogo só, para todo motor |
  | `GET /permission-rules/export` | `200`, `Content-Disposition: attachment` | o arquivo da [D-17](../../plans/15-rules-management/decisions.md#d-17--exportar-e-importar), com os mesmos filtros da listagem — sem corpo JSON a tipar no contrato, como `/files/archive` |
  | `PATCH /permission-rules/:ruleId` `{ expiresAt }` com `If-Match` | `200` com a regra e o `ETag` novo | encurta ou estende a validade. A ordem das recusas é fixa: `404` → `403 PERMISSION_NOT_OWNED` → `428 PRECONDITION_REQUIRED` (sem `If-Match`) → `409 PERMISSION_RULE_STATE_CONFLICT` (regra `disabled`, revogada ou expirada) → `412 PERMISSION_RULE_CHANGED` (`If-Match` velho) → `400`/`422` de validade |
  | `POST /permission-rules/revoke` `{ ids }` | `200` `{ rules[] }` | revoga em lote, atômico na validação e na escrita ([D-06](../../plans/15-rules-management/decisions.md#d-06--revogar-em-lote-atômico-ou-por-item)); teto de 100 ids; `400` (vazio ou acima do teto), `404`, `403` — nada revogado |
  | `POST /permission-rules/restore` `{ ids }` | `201` `{ rules[] }` | desfaz revogações recentes pela mesma rotina de concessão ([D-11](../../plans/15-rules-management/decisions.md#d-11--desfazer-a-revogação)); `404`; `403`; `409 PERMISSION_RULE_STATE_CONFLICT`; `410 PERMISSION_RULE_RESTORE_WINDOW_CLOSED` (passou a janela); `422` de largura e teto |
  | `POST /permission-rules/evaluate` `{ engine, kind, subject, rawInput?, folder?, mode?, sessionId?, draft? }` | `200` `{ outcome, answeringRule, matching[], reasons[], caveats[] }` | testa um comando com a mesma precedência da sessão, sem gravar nada ([D-12](../../plans/15-rules-management/decisions.md#d-12--o-que-o-teste-de-comando-considera)); as `caveats` vêm do adapter do motor — o que ele decide antes de qualquer regra nossa; `400`; `403 WORKSPACE_NOT_ALLOWED`/`FORBIDDEN` |
  | `POST /permission-rules/preview` `{ draft }` | `200` `{ pattern, reach, breadth, findings[] }` | analisa um rascunho, sem gravar — mesma validação de gramática e largura da criação; `400 PERMISSION_RULE_PATTERN_INVALID` |
  | `POST /permission-rules/simulate` `{ add?, remove?, folder?, limit? }` | `200` | "se estas regras mudassem, o que teria sido diferente nas últimas N invocações?" ([D-15](../../plans/15-rules-management/decisions.md#d-15--quantas-invocações-a-simulação-lê-e-o-que-ela-conta)); `400`; `403 PERMISSION_NOT_OWNED` |
  | `POST /permission-rules/import/preview` `{ file }` | `200` `{ digest, items[] }` | um veredito por item do arquivo, sem gravar ([D-17](../../plans/15-rules-management/decisions.md#d-17--exportar-e-importar)); `400`; `413 PAYLOAD_TOO_LARGE` (acima de 500 regras/256 KB); `422 PERMISSION_RULE_IMPORT_UNSUPPORTED` |
  | `POST /permission-rules/import` `{ file, digest, accepted[], acknowledgeBroad?, folderMap? }` | `201` `{ created[], existing[] }` | aplica os itens aceitos, um a um, pela rotina de concessão, revalidando tudo antes de escrever qualquer um; os da prévia, mais `422 PERMISSION_RULE_IMPORT_REJECTED` com `details[]` |

  `GET /permission-rules`, `/summary` e `/templates` paginam ou recortam como descrito acima; a
  listagem é por **cursor** sobre `(granted_at, id)`
  ([D-13](../../plans/15-rules-management/decisions.md#d-13--a-listagem-pagina), decidido em
  2026-11-05 contra a recomendação original daquele plano, que propunha lista-tudo-com-teto):
  `{ rules[], nextCursor }`, sem parâmetro a primeira página é **idêntica em conteúdo** à de hoje
  (S-01, S-02 do plano 15) — o app Flutter, que não lê `cursor` nem `nextCursor`, continua recebendo
  a mesma primeira página. **A análise de redundância/sobreposição não lê por aqui**: ela roda sobre
  uma leitura interna do repositório, sem paginação, sobre todas as regras ativas do chamador —
  nunca sobre a página que a tela tem carregada. Teste, prévia e simulação **não têm efeito
  colateral**: nenhuma linha em tabela nenhuma, nenhum evento, nenhum push — são `POST` porque o
  corpo carrega comando e rascunho, que não podem ir para a query string nem para o log de acesso.
- **Erros:** `PERMISSION_REQUEST_NOT_FOUND`, `PERMISSION_REQUEST_EXPIRED`, `PERMISSION_NOT_OWNED`,
  `PERMISSION_RULE_PATTERN_INVALID`, `PERMISSION_RULE_EXPIRY_TOO_LONG`, `PERMISSION_RULE_NOT_FOUND`,
  `PERMISSION_ANSWERS_INVALID`, `PERMISSION_RULE_TOOL_INTERACTIVE`, `PERMISSION_RULE_TOO_BROAD`,
  `PERMISSION_RULE_STATE_CONFLICT`, `PERMISSION_RULE_CHANGED`, `PERMISSION_RULE_RESTORE_WINDOW_CLOSED`,
  `PERMISSION_RULE_IMPORT_UNSUPPORTED`, `PERMISSION_RULE_IMPORT_REJECTED`
- Ver [contrato WS](../shared/05-websocket-protocol.md#o-fluxo-de-permissão) e, para a tela de gestão
  de regras inteira, o [plano 15](../../plans/15-rules-management/README.md).

### `transcript`

- **Regras:** o transcript vive no JSONL do Claude (`~/.claude/projects/`), **não** no
  Postgres. O backend lê via funções do SDK (`listSessions`, `getSessionMessages`) — não
  faça parser do JSONL na mão; o formato é interno do Claude Code.
- **Consequência importante:** as sessões criadas fora aparecem aqui. É feature, e precisa ser
  tratada como tal na UI (mostrar a origem).
- **A listagem é por workspace da allowlist**, um `listSessions({ dir })` por vez. A mesma cerca que
  vale para executar vale para ler: o store tem transcript de todo projeto da máquina, inclusive os
  que ninguém liberou. **A única exceção é o filtro "incluir subpastas"** da view de sessões
  ([08 · D-05](../../plans/08-claude-panel/decisions.md#d-05--a-lista-casa-subpastas)): o SDK não desce
  a subdiretórios, então `includeSubfolders=true` pede `listSessions({})` — o store inteiro, 281 ms
  medidos para 298 sessões —, com cache curto chaveado pelo `lastModified` máximo, e **filtra pelo
  `cwd` dentro da pasta aberta**, que já passou pela allowlist. A cerca continua sendo o `cwd`, como
  em todo o resto: o que mudou é de onde a lista vem, não o que ela admite. Sem o filtro, nunca
  `listSessions({})`.
- **`includeWorktrees: false`, e o filtro é sobre o `cwd` devolvido.** O default do SDK é
  `true`, e o worktree de um repositório liberado é outro caminho em disco — fora da entrada da
  allowlist. Sessão **sem `cwd` é excluída**, por falha fechada: não há como provar de onde é.
- **A origem não vem do SDK.** `SDKSessionInfo` não tem campo de procedência, e
  `includeProgrammatic` não separa o que é nosso. A origem sai do **nosso** banco — é nossa se
  temos linha dela —, e o rótulo é "externa", não "VSCode": pode ter vindo do terminal.
- **`[]` não é "não existe".** `getSessionMessages` devolve lista vazia tanto para sessão vazia
  quanto para id inexistente; quem distingue é `getSessionInfo`, que devolve `undefined`. Sem
  isso não há como responder `NOT_FOUND` com honestidade.
- **A leitura é cacheada, não só paginada.** `limit`/`offset` cortam o que vai para o cliente e
  **não** reduzem o trabalho do SDK — medido, ~30 MB de heap por chamada, com ou sem limite.
  Cache por `sessionId` + `lastModified`, e limite de leituras concorrentes. Ver
  [descoberta §9.2](../../discovery/01-descoberta-claude-agent-sdk.md#92--limitoffset-não-reduzem-o-trabalho-do-servidor).
  Os números estão em `adapter/outbound/claude/transcript-reads.ts`: **16** conversas em cache
  (descarta a lida há mais tempo), **2** leituras simultâneas (as demais esperam a vez; a mesma
  leitura pedida junto é **uma** chamada) e prazo de **10 s** por leitura.
- **A procedência nasce com a sessão, antes do subprocesso.** O id da conversa no store do
  Claude é um UUID **cunhado por nós** e passado ao SDK como `sessionId`; a linha em
  `session_origins` é gravada antes do `query()`. Falha ao gravar **não abre a sessão** — uma
  conversa nossa sem registro leria como de outra pessoa para sempre. A tabela é do `session`;
  o `transcript` pergunta por uma porta própria (`TranscriptOriginSource`). O repositório mora
  num módulo Nest próprio (`SessionOriginModule`), importado pelos dois: o `session` precisa do
  store do `transcript` para retomar, e com o repositório dentro do `session` os dois se
  importariam — o ciclo que a regra 3 das fronteiras proíbe. É fiação, não dono novo.
- **O `session` pergunta ao `transcript` onde uma conversa rodou**, antes de retomá-la — pela porta
  `ResumableConversationSource`, declarada no `session` e implementada por um adapter que usa o
  store (`TRANSCRIPT_STORE`, o único export do módulo) e a procedência. Nenhuma mensagem é lida
  para decidir.
- **Quem vê o quê** é regra pura de domínio (`transcriptOriginFor`): sem `cwd` → oculta;
  `cwd` fora das raízes do chamador → oculta; aberta aqui por outra pessoa → oculta; aberta aqui
  pelo chamador → `ours`; o resto → `external`. Ler o que não se lista responde `404`, igual ao
  que não existe.
- **Nenhum arquivo é aberto por esta fatia.** `pnpm lint:arch` reprova `fs`/`readline` em
  qualquer camada do `transcript` (`transcript-reads-through-the-sdk`) e leitor de linhas em
  qualquer lugar do backend (`no-line-reader`).
- **HTTP — `GET /transcripts`** (Bearer). `workspacePath` (obrigatório: uma raiz da allowlist ou
  um caminho dentro dela), `cursor` opaco e `limit` de 1 a 100 (default 25). Lista **um**
  diretório, exatamente: `listSessions({ dir, includeWorktrees: false })` não desce a
  subdiretórios, então a conversa aberta em `/raiz/app` aparece em `workspacePath=/raiz/app`, e
  não em `workspacePath=/raiz`.

  | Status | Quando |
  |---|---|
  | `200` `{ sessions: [...], nextCursor }` | uma página, escrita mais recente primeiro; `nextCursor: null` na última |
  | `400` `INVALID_INPUT` | caminho relativo, cursor que não foi emitido aqui, `limit` fora dos limites |
  | `403` `WORKSPACE_NOT_ALLOWED` / `FORBIDDEN` | fora de toda raiz / raiz de outra pessoa — **antes** de chamar o SDK |
  | `502` `AGENT_UNAVAILABLE` · `504` `AGENT_TIMEOUT` | o SDK falhou / não respondeu no prazo |

  A sessão tem `sessionId` (o id da conversa no store do Claude — o que `session.start` aceita como
  `resumeSessionId`), `summary`, `origin` (`ours`/`external`), `cwd`, `gitBranch`, `createdAt` e
  `lastModified`.

  O [plano 08](../../plans/08-claude-panel/F1-sessions.md) acrescenta, por conversa, a **`activity`** —
  `liveHere` (tem sessão viva **do chamador**: aberta, retomada ou o fork que a continua, com
  `liveSessionId`), `activeElsewhere` (conversa **externa** cujo `lastModified` está dentro da janela
  configurada, padrão 120 s — calculada com o relógio do backend, nunca "aberta no VS Code"; a nossa
  nunca é, porque sabemos se está viva) ou `idle` — e `writtenAgoSeconds`. E o parâmetro
  `includeSubfolders` (padrão `false`), pela exceção acima. O que é vivo pergunta-se pela porta que o
  `session` oferece; o `transcript` não importa o registro. O cursor é keyset sobre `(lastModified, sessionId)` descendente: conversa escrita
  entre duas páginas sobe, acima da janela já lida — não repete, e não faz pular nenhuma.
- **HTTP — `GET /transcripts/:engine/:id/messages`** (Bearer; e `GET /transcripts/:sessionId/messages`, a rota do protocolo anterior, até a F7 do plano 28 — a mesma página, do motor padrão). `cursor` (id de mensagem) e `limit`
  de 1 a 100 (default 25), **pela cauda**. `workspacePath` é opcional e nunca autoriza nada por si —
  é a pasta que o chamador já acredita ser a da conversa (porque acabou de listá-la, ou está a
  seguindo), usada só para saber **onde perguntar ao motor pelo id** quando ele sozinho não sabe
  dizer: uma transcrição pesada o bastante (uma imagem embutida no prompt, por exemplo) empurra a
  linha que nomeia a pasta para fora da janela que o motor varre, e a pasta some mesmo a conversa
  continuando listável normalmente de onde ela já é conhecida (S-163). Sem o parâmetro, o
  comportamento é o de sempre. O mesmo vale para `GET
  /transcripts/:engine/:id/subagents/:toolUseId/messages`.

  `aroundToolUseId` (só nesta rota, nunca junto com `cursor`) pede a página **em volta** da
  chamada de ferramenta: a mensagem que a começou fica perto do meio, e o `nextCursor` é o de
  qualquer página — o "abrir na conversa" da trilha ([14 · B-27](../../plans/14-audit-explained/F3-events-and-export.md),
  D-13). Chamada que não está no transcript é `400` `INVALID_INPUT`
  (`transcript.error.toolUseUnknown`, S-121); com `cursor` junto, `400`.

  | Status | Quando |
  |---|---|
  | `200` `{ session, events: [...], nextCursor }` | as mensagens mais recentes, em ordem cronológica; a próxima página é o que veio **antes** |
  | `400` `INVALID_INPUT` | id que não é UUID, cursor malformado, `limit` fora dos limites — ou cursor cuja mensagem sumiu (`transcript.error.cursorStale`: a conversa foi compactada; recomeça-se pela cauda) |
  | `404` `NOT_FOUND` | id que não nomeia conversa, **ou** conversa que o chamador não pode ler — a mesma resposta |
  | `502` `AGENT_UNAVAILABLE` · `504` `AGENT_TIMEOUT` | o SDK falhou / não respondeu no prazo |

  `events` são frames do contrato vivo **sem o envelope** — `{ type, payload }` de
  `message.completed`, `tool.started` e `tool.completed`, produzidos pelas **mesmas** funções do
  `sdk-message.mapper` que servem o stream, e com os mesmos ids. É o que deixa o cliente recarregar
  depois de um `gap` com um redutor só — e o que faz thinking e subagent aparecerem iguais vivos e
  recarregados (plano 08).

  O [plano 22](../../plans/22-live-history/README.md) acrescenta à página o **`lastMessageId`** — a
  última entrada da cadeia, `null` na conversa vazia —, que é o `afterMessageId` do
  `transcript.follow`; e aos eventos o **`at`** (o `timestamp` da entrada, que o SDK devolve sem
  declarar no tipo) e o **`blockId`** de cada bloco (`<uuid>:<índice>`, o mesmo ao vivo). A ordem
  continua a do SDK, a cadeia `parentUuid`, **nunca** a dos timestamps: o prompt enfileirado tem
  `timestamp` anterior ao do resultado que o precede, e é depois dele que o modelo o leu.
- **HTTP — `GET /transcripts/:engine/:id/tools/:toolUseId/result`** (Bearer, plano 22 · B-11). A saída
  **inteira** de uma ferramenta da cadeia principal, pedida quando o card é aberto — o
  `tool.completed.summary` é curto de propósito.

  | Status | Quando |
  |---|---|
  | `200` `{ text, truncated, bytes, cutAt? }` | a saída em texto (lista de blocos vira o texto deles junto); acima do teto, os primeiros e os últimos 128 KiB, com `truncated: true`, `bytes` com o total em UTF-8 e `cutAt` — onde, em `text`, a cabeça acaba e a cauda começa; o corte nunca parte um caractere — corte não é erro |
  | `400` `INVALID_INPUT` | ids malformados |
  | `404` `NOT_FOUND` | conversa que não existe **ou** que o chamador não lê, `toolUseId` que a cadeia principal não tem (o de um subagente também), ou `tool_use` ainda sem resultado — a mesma resposta |
  | `502` / `504` | como acima |

  O teto é `RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES` (padrão 256 KiB, [22 · D-08](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
  O conteúdo **nunca** vai para o log — só o id, o tamanho e o `truncated`, como no `Read` do `files`.
- **HTTP — `GET /transcripts/:engine/:id/images/:blockId`** (Bearer, plano 22 · B-12). A imagem de um
  prompt da conversa, pedida quando a pessoa a abre; no stream e na página o bloco `image` vai só com
  `mediaType` e `size` ([22 · D-09](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
  O `blockId` aceita dois ou três níveis: `<uuid>:<índice>` para a imagem de um prompt,
  `<uuid>:<índice>:<subÍndice>` para uma **aninhada** dentro do `tool_result` de uma tool — inclusive
  de uma tool de um subagent, buscada à parte quando a cadeia principal não tem o id (plano 27, B-14,
  B-15). Responde o binário com o `Content-Type` da imagem, `X-Content-Type-Options: nosniff`,
  `Content-Disposition: inline` e `Cache-Control: private, no-store`. Só `image/png`, `image/jpeg`,
  `image/gif` e `image/webp` — SVG executa script —; outro tipo é `415` `UNSUPPORTED_MEDIA_TYPE`
  (`transcript.error.imageTypeUnsupported`). Acima de `RC_TRANSCRIPT_IMAGE_MAX_BYTES` (padrão 10 MiB) é
  `413` `PAYLOAD_TOO_LARGE` (`transcript.error.imageTooLarge`). `blockId` que não é imagem, que não
  existe, ou de conversa que o chamador não lê: `404`. O cliente busca com o token pela api e mostra
  por `blob:` — token nunca em URL ([22 · D-10](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
- **O conteúdo das duas rotas tem cache próprio, menor.** A lista em cache da conversa guarda só os
  eventos, com o `summary` cortado; a saída inteira e os bytes da imagem são o que pesa no transcript.
  O adapter guarda, por `sessionId` + `lastModified`, um índice só com eles — resultado por
  `toolUseId`, imagem (de um prompt ou aninhada num `tool_result`) por `blockId`, da cadeia
  principal —, de **2** conversas no máximo, preenchido pela própria leitura das mensagens (que já tem
  o que o SDK devolveu) e, faltando, por uma releitura pelo limitador e o prazo de sempre
  ([22 · D-18](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)). Pedir a mesma
  saída ou a mesma imagem de novo, sem a conversa ter sido escrita, não relê nada. Uma imagem aninhada
  num subagent **não** entra nesse índice — é buscada ao vivo, listando e lendo os subagents da
  conversa, só quando a cadeia principal não tem o `blockId` pedido (plano 27, B-15): o mesmo custo de
  abrir o card do subagent, sem cache própria.
- **O seguidor — `transcript.follow`** (plano 22 · F2). O leitor de uma conversa que este backend não
  opera a assina pelo WebSocket ([05 §Acompanhar um transcript](../shared/05-websocket-protocol.md#acompanhar-um-transcript--transcript)),
  e o `FollowTranscriptUseCase` (`application/transcript`) a mantém:
  - **uma sondagem por conversa**, compartilhada por todos os assinantes (abas, web e app): a cada
    tick, `getSessionInfo` (~2 ms medidos) e, **só se o `lastModified` mudou**, a releitura pelo cache
    e pelo limitador acima — uma releitura por bloco gravado, nunca uma por assinante;
  - **intervalo adaptativo**: `RC_TRANSCRIPT_FOLLOW_ACTIVE_MS` (padrão 1 s) enquanto a conversa está
    `activeElsewhere`, `RC_TRANSCRIPT_FOLLOW_IDLE_MS` (padrão 10 s) parada — uma conversa parada pode
    ser retomada no editor a qualquer momento ([22 · D-11](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend));
  - **a cauda de cada assinante** é a função pura `transcriptTail` (`domain/transcript/services`): o
    que veio depois da última entrada que ele recebeu, ou "fora da cadeia" — que vira
    `transcript.reset { reason: 'rewritten' }` e o fim da assinatura. Conversa que some do store é
    `reason: 'gone'`;
  - **`working`** é a função pura `inferWorking`, ao lado da `activityOf`: `true` só com
    `activeElsewhere` e a última entrada deixando o turno aberto — tudo menos a resposta de texto que o
    encerra ([22 · D-12](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend));
  - **o mesmo cercado da leitura** (`TranscriptAudience`): conversa que o chamador não lê é `404`,
    igual a id que não existe; `liveHere` é recusado com `TRANSCRIPT_FOLLOW_LIVE_HERE`. O cercado
    completo — que pergunta ao banco quem abriu a conversa — roda ao assinar e a cada releitura; entre
    elas, a `activity` é recalculada sem I/O, pelo relógio e pelo registro de sessões vivas;
  - **tetos**: `RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION` (padrão 4) e `RC_TRANSCRIPT_FOLLOW_MAX`
    (padrão 16, a mesma ordem do cache de 16 conversas) — passar é `TRANSCRIPT_FOLLOW_LIMIT`;
  - **soltura garantida**: `unfollow` (idempotente), a connection que sai do registro por qualquer
    motivo, e a conversa sem assinante deixa de ter tick. Falha num tick é logada, e o seguinte tenta
    de novo; nada é enviado pela metade;
  - **só a cadeia principal**: subagente continua carregado ao abrir o card ([22 · D-13](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend)).

  **Por que sondar e não `fs.watch`:** o transcript só é lido pelo SDK — a regra
  `transcript-reads-through-the-sdk` do `lint:arch` reprova `fs` nesta fatia (S-09 do plano 04) —, e o
  arquivo e o caminho dele são internos do Claude Code. O `getSessionInfo` é a pergunta barata que o
  SDK oferece; a cara (`getSessionMessages`, ~50–79 ms e +5–12 MB num transcript de 8,5 MB) só
  acontece quando ele diz que mudou. O custo medido está no `pnpm transcript:follow-bench`
  ([22 · B-19](../../plans/22-live-history/F2-follower.md#b-19--a-medição-)).
- **HTTP — `GET /transcripts/:engine/:id/subagents/:agentId/messages`** (Bearer,
  [plano 08 · B-21](../../plans/08-claude-panel/F2-rendering.md)). O transcript de um subagent da
  conversa, pela cauda, pelas funções do SDK (`listSubagents`/`getSubagentMessages`), com as mesmas
  regras de leitura da conversa: a mesma cerca, a mesma paginação, o mesmo cache, e `404` `NOT_FOUND`
  para conversa ou subagent que o chamador não lê — igual ao que não existe. `400` para ids
  malformados; `502`/`504` como acima.
- **Erros:** `NOT_FOUND` (`transcript.error.notFound`), `INVALID_INPUT`
  (`transcript.error.invalidSessionId`, `transcript.error.cursorStale`), `AGENT_UNAVAILABLE`
  (`transcript.error.agentUnavailable`), `AGENT_TIMEOUT` (`transcript.error.agentTimeout`); e, do
  plano 22, `TRANSCRIPT_FOLLOW_LIMIT` (`transcript.error.followLimit`), `TRANSCRIPT_FOLLOW_LIVE_HERE`
  (`transcript.error.followLiveHere`), `UNSUPPORTED_MEDIA_TYPE` (`transcript.error.imageTypeUnsupported`)
  e `PAYLOAD_TOO_LARGE` (`transcript.error.imageTooLarge`).

### `notification`

- **O histórico do centro de notificações** do web mora aqui
  ([06 · D-17](../../plans/06-workbench/decisions.md#d-17--o-que-vira-notificação-e-onde-vive-o-histórico)):
  por usuário, **30 dias** de retenção por um job de limpeza, **teto de 200** aplicado na mesma
  transação da gravação, e "lida" **no servidor** — marcar no desktop apaga o badge no celular. A
  mesma regra do push: guarda só `severity`, `messageKey` e `params`, validados contra o catálogo de
  chaves e o schema, **nunca** conteúdo de conversa nem comando. O log de I/O diz severidade, chave e
  contagem, nunca os `params`. O contrato WebSocket não muda: as janelas convergem relendo o
  histórico ao ganhar foco e ao reconectar.

  | Rota | Resposta |
  |---|---|
  | `GET /notifications?cursor=` | `{ items[{ id, severity, messageKey, params, count, createdAt, readAt }], unread, nextCursor }`, a mais nova primeiro |
  | `POST /notifications` `{ clientId, severity, messageKey, params, count }` | `201` ao gravar; `200` com a existente para o mesmo `clientId` — o reenvio não duplica |
  | `PUT /notifications/read` `{ ids }` · `PUT /notifications/read-all` | `204`, também para id que não existe |
  | `DELETE /notifications/:id` · `DELETE /notifications` | `204` sempre |

  `messageKey` fora do catálogo de chaves ou `params` fora do schema → `400` `INVALID_INPUT`.
  O **catálogo de chaves** é uma lista fechada no domínio (`NOTIFICATION_CATALOGUE`), com os
  parâmetros que cada chave interpola: chave desconhecida, parâmetro a mais (onde conteúdo se
  esconderia) ou a menos são recusados, com cada problema em `details[]` (`notification.error.rejected`).
  Toda chave do catálogo é uma que o web tem de traduzir — e o `pnpm i18n:check` prova que traduz.
  Notificação nova de um plano seguinte entra no catálogo na mesma mudança que a traduz
  ([06 · D-19](../../plans/06-workbench/decisions.md#d-19--o-catálogo-de-chaves-das-notificações)).
  Os `params` ficam fora do log de I/O também na borda HTTP: a rota os marca com `@OmitFromLog`.
- **A decisão da caixa** ([plano 31](../../plans/31-workflow-decisions/README.md)) chega pelo
  barramento (`decision.opened`, `decision.answered`, `decision.superseded`), pelo `NotifyDecisionUseCase` — ver a seção
  [`decision`](#decision). A regra de "alguém observa a sessão" **não** vale para ela: a decisão não é
  de uma sessão (D-13).
- **Regras:** só notifica quando **nenhuma** connection do usuário está observando a sessão;
  push de permissão traz `expiresAt` e é cancelado quando a permissão resolve; payload já
  vai **traduzido**, no `Device.locale` — é a única exceção da regra de i18n
- **Nunca** coloque conteúdo de arquivo ou output de comando no push.
- **O aparelho aprovado fica sabendo** ([17 · F3](../../plans/17-devices/F3-approval-push.md)): o
  `auth` publica o fato pela porta `DeviceEvents` (o `notification` já depende do `auth`, então a
  seta não volta), e um listener do `notification` manda o push `deviceApproved` — `{ kind, deviceId }`,
  com a frase no idioma do aparelho, tag `device:<id>` e o canal `device_status` do Android. **Uma**
  tentativa, só para o aparelho aprovado, e só numa aprovação de verdade; token recusado é esquecido.
  A falha nunca desfaz nem atrasa a aprovação.
- **O push de teste** ([17 · D-06](../../plans/17-devices/decisions.md#d-06--push-de-teste)) é o kind
  `test`, mandado pelo `SendTestPushUseCase` a pedido do dono (`POST /devices/:id/test-push`, na
  seção [`auth`](#as-rotas-http-de-devices)). O payload leva `kind`, `deviceId` e a frase já traduzida
  no idioma do aparelho — e **nada** de sessão, pedido, comando, arquivo ou output. Só para aparelho
  aprovado, com token, em versão do app que reconhece o kind (abaixo dela, `409 DEVICE_NOT_REACHABLE`
  com `appTooOld`); **uma** tentativa, aguardada — a pessoa está olhando para o celular —, sem as novas
  tentativas do push de permissão; 1 a cada 30 s por aparelho (`429 RATE_LIMITED`, `Retry-After`),
  pelo `TestPushThrottle` em memória, que confere e toma a vaga num passo síncrono — dois pedidos juntos
  mandam um — e só depois das recusas de `409`, que não gastam vaga;
  credencial ausente é `503` antes de qualquer coisa. Tag própria, diferente da de qualquer pedido: a
  retirada de uma permissão nunca apaga o teste, e o teste nunca substitui um pedido na bandeja.
  Auditado como `device.pushTested`, com o desfecho em `details`.
  - **A versão mínima é `0.0.2`**, constante do backend ([17 · B-15](../../plans/17-devices/progress.md#decisões-tomadas-durante-a-execução)):
    o app passou de `0.0.1+1` para `0.0.2+2` ao reconhecer o kind, e compara-se o **núcleo semver**
    do `appVersion` (`major.minor.patch`, antes de `+` ou `-`), numericamente; um `appVersion` sem
    núcleo legível conta como antigo. O app anterior descarta o `test` em primeiro plano (lê como
    pedido sem `sessionId`/`requestId`) e só o mostra em segundo plano, pela biblioteca do fornecedor —
    por isso a recusa, e não o envio.
  - **Payload, tag e canal:** `data = { kind: 'test', deviceId }`, com bloco `notification`, tag
    `test:<deviceId>` e o canal `device_status` do Android — os mesmos que o app usa ao mostrá-lo em
    primeiro plano, para a bandeja nunca ter dois. O toque só abre o app, sem deep link.
- **O desfecho de cada entrega volta para o aparelho** ([17 · D-05](../../plans/17-devices/decisions.md#d-05--o-estado-do-push)):
  o `PushDispatcher` devolve, por aparelho, `delivered`, `tokenRejected`, `rejected` ou `failed`, por
  uma porta de `application/notification/ports/` implementada por um use case do `auth`, que grava
  `last_push_at` e `last_push_outcome` — um `UPDATE` dos dois campos, nunca do `status`. **Só o enum e o
  instante**: nunca título, corpo, pedido nem conteúdo. Desfecho que chega depois de o aparelho ser
  revogado ou apagado não falha nem o ressuscita. A seta é a que já existe: o `notification` pergunta
  ao `auth` por use case, nunca pela tabela.
- **Vai para todos os aparelhos aprovados** do usuário, não só para o último ativo: notificar só
  o mais recente falha exatamente quando o aparelho ficou para trás, e permissão que ninguém vê
  é sessão parada até o timeout negar sozinho.
- **Uma notificação por pedido**, não uma agrupada: é o que preserva o deep link por `requestId`
  e faz o toque abrir no card certo. O agrupamento nativo do SO cuida da aparência, e o
  cancelamento continua sendo por `requestId`.
- **Falha do provedor é tentada de novo, e depois é `warn` — sem segundo canal.** Falha que pode
  passar (rede, `401`, `408`, `429`, `5xx`) ganha até 3 tentativas, 1 s → 4 s com jitter, com o
  `Retry-After` do provedor mandando no recuo e **nunca** depois do `expiresAt` do pedido; recusa
  definitiva (`rejected`, os demais `4xx`) não. Só a primeira tentativa é aguardada: a nova
  tentativa nunca segura o pedido. A retirada **para** o aviso antes de sair — cancela o que está
  agendado e espera o que está no fio —, então nenhum aviso chega depois da retirada. Esgotou → um
  `warn` só, com o número de tentativas ([05 · D-09](../../plans/05-hardening-operations/decisions.md)).
  O pedido continua válido no web e o timeout continua decidindo no silêncio. O preço está dito:
  push que falha com ninguém no navegador deixa a permissão esperar o prazo inteiro sem ninguém
  saber.
- **Token recusado pelo provedor é apagado, e o device continua aprovado** — ele volta a receber
  quando o app abrir. Revogar o device cobraria nova aprovação pelo web a cada rotação de token
  do SO. O app reenvia o token a cada renovação, e reenviar o mesmo token não duplica linha.
- O nome do provedor **não sai da configuração** — nem em log, nem em tipo, nem em nome de
  classe. O que o código conhece são três valores: o endpoint, o arquivo de credencial e o escopo
  que a troca pede. A regra é verificada por máquina, em `pnpm scan:security`, sobre as três
  pontas ([02 · S-26](../../plans/02-mobile-approval/scenarios.md)).
- **A credencial é arquivo, e a falta dela não derruba o boot.** Chave privada em variável de
  ambiente é chave privada em todo `ps` e em todo crash dump — o mesmo argumento da allowlist. O
  que difere da allowlist é a consequência: ela é a fronteira de segurança e um backend no ar com
  ela quebrada é pior que fora do ar; push é melhor esforço ao lado de um prazo que não é, e um
  backend que não subisse porque ninguém configurou notificação trocaria o produto por uma das
  suas conveniências ([02 · D-20](../../plans/02-mobile-approval/decisions.md#d-20--onde-vive-o-segredo-e-o-que-ele-não-pode-derrubar)).

### `mail`

O email da instalação ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md),
[ADR-031](../shared/00-decisions.md#adr-031--email-por-smtp-genérico-só-para-o-próprio-usuário)).
Um canal de saída **só para o próprio usuário** — o `mail` não tem destinatário que se escolha.

- **O endereço verificado** ([B-04](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md),
  [D-07](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)): a porta
  `UserAddressBook` (`application/mail/ports/`), com `record(userId, address, at)` e `current(userId)`,
  sobre a tabela `user_mail_addresses` (`user_id` chave, `address`, `verified_by`, `first_seen_at`,
  `last_seen_at`). Grava **só quando muda**, com uma leitura em memória por usuário; `current` é sempre
  o do token mais recente. O log diz o `userId` e um hash curto do endereço, nunca o endereço.
- **O envio** ([B-05](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md)): a porta `MailSender`
  manda uma mensagem — de, para, `Message-ID` gerado por quem chama, assunto, texto, HTML e anexos — e
  devolve `accepted` ou um resultado tipado (`refused`, `unreachable`, `timeout`, `transient`). O
  adapter (`adapter/outbound/mail/smtp-mail.adapter.ts`) é o único lugar que conhece o SMTP; a senha é
  lida do arquivo na primeira vez que se precisa dela, como a credencial do push. Todo tamanho tem teto
  (assunto, corpo, anexo), e o assunto perde `\r` e `\n`.
- **Sem configuração, o boot segue**: o módulo registra um `MailSender` que responde
  `SERVICE_UNAVAILABLE`, e o check `mail` da saúde diz por quê — configurado, e o arquivo da senha
  existe e se lê, sem conectar ao servidor a cada leitura. O motivo do check entra na
  [tabela de motivos](../shared/04-errors-and-http.md#motivos-de-check) com o código, na F1.
- **O corpo** ([B-06](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md),
  [D-23](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)): a porta
  `MailBodyRenderer` devolve, de um Markdown, o HTML sanitizado pela lista permitida e o texto da parte
  `text/plain`, com o adapter em `adapter/outbound/mail/`.
- **A nova tentativa** é a do push, extraída para `application/shared/retry-policy.ts` e usada pelos
  dois, sem mudar o comportamento do push.
- **As rotas** ([B-07](../../plans/37-workflow-mail-webhook-schedule/F1-mail.md)):

  | Rota | Resposta |
  |---|---|
  | `GET /mail/status` | `200` `MailStatus` — `configured`, `address` (o do chamador, ou `null`), `lastTestAt` |
  | `POST /mail/test` | `202` ao mandar, ao próprio chamador, um email de texto traduzido; `409 MAIL_NO_ADDRESS` sem endereço; `429 RATE_LIMITED` (`scope: 'testMail'`, um a cada 30 s por usuário); `503 SERVICE_UNAVAILABLE` sem servidor. Auditado |

- **O log da borda** diz o destino em hash, o tamanho, o código de resposta e a duração — nunca o
  assunto nem o corpo ([03-logging](../shared/03-logging.md)).

### `decision`

A caixa de decisões ([plano 31](../../plans/31-workflow-decisions/README.md)). Uma decisão tem de uma a
quatro perguntas — `single`, `multi`, `confirm`, `text` ([D-04](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)),
e `list` ([plano 34 · D-31](../../plans/34-workflow-chained-work/decisions.md#f7--web)) —,
cada uma com a **sua** recomendação ([D-22](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)),
e as setas `open → answered | superseded | cancelled | expired`; nada sai de um estado final.

- **Decisões que o backend abre** (plano 34, D-41): autorizar um comando, remediar um erro, o
  pré-voo. Não levam frase nenhuma: `titleKey` + `titleParams`, e `promptKey`/`promptParams` e
  `labelKey` nas perguntas e opções, que o cliente traduz; `title`, `prompt` e `label` repetem a
  chave, para um cliente que não a conheça.
- **A pergunta `list`** (plano 34, B-08): propõe uma lista de textos — os lotes de um planejador —
  em `items` (até `itemsMax`, 50), com `itemsNotice` (`empty`·`tooMany`) quando ela não pode rodar como
  está. Responde-se `selected: ['approve']` com a lista aprovada em `items` (editada, reordenada,
  cortada; 1 a 50, nenhum em branco) ou `['reject']`, sem lista. **Nunca tem resposta recomendada**: a
  lista passa sempre por uma pessoa, em todo perfil ([34 · D-08](../../plans/34-workflow-chained-work/decisions.md#f1--nota-de-passagem-e-lotes)).

- **Duas origens, uma forma** ([D-02](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)).
  A decisão **aberta** por quem precisa da resposta mora na tabela `decisions` e é aberta pelo
  `OpenDecisionUseCase`, idempotente pela chave que quem abre dá. O pedido de permissão pendente de uma
  sessão (pergunta, plano, ferramenta) é **projetado**: lido do `PermissionRegistry` na hora, com o id
  `permission:<requestId>`, o `source` pelo `interaction.kind` (`question`, `plan`) ou `permission`, e o
  payload do `permission.requested` em `request` — nunca o nome da ferramenta, nunca o input fora do
  payload que a sessão já manda. A projetada **não** se responde pelas rotas daqui: o cliente anexa a
  sessão e responde com `permission.resolve`, só no momento de responder
  ([D-26](../../plans/31-workflow-decisions/decisions.md#f2--web)), e a rota devolve
  `409 DECISION_NOT_ANSWERABLE_HERE` com `params.route = 'permission.resolve'` (D-07). A projeção
  some num reinício, como o pedido.
- **A primeira resposta vence**, também entre processos: responder é um `UPDATE … WHERE status = 'open'`
  na mesma transação que lê o vencedor quando nada mudou. A segunda resposta é `409
  DECISION_ALREADY_ANSWERED` com quem, de onde, de que aparelho e quando em `details` — nunca um
  segundo evento; o cliente que lê o próprio aparelho trata como sucesso (D-16).
- **Quem responde**: só o dono, e só de um aparelho que pode decidir — a cerca do `permission.resolve`
  (`ResolveDeviceUseCase.ensureCanDecide`, D-06). O navegador responde; aparelho só registrado, não.
- **A ordem da caixa** (D-15, D-25): o que bloqueia uma execução (`blocks: run`), depois as projetadas
  pelo prazo mais curto, depois as `blocks: item`, depois o resto; a mais antiga primeiro em cada grupo.
- **"Vista"** é o `seenAt`, gravado quando um cliente abre a decisão (D-11); numa projetada, `204` sem
  efeito e sem consulta (D-24).
- **Prazo** (D-09): nenhum por padrão. `onDeadline: recommended` responde com a recomendação de cada
  pergunta (autor `deadline`) e só vale numa decisão **totalmente recomendada**; `stop` a deixa
  `expired`. O job de prazo escreve pelo mesmo `UPDATE … WHERE status = 'open'` da resposta humana.
- **Lembretes** (D-10): os degraus de `RC_DECISION_REMINDERS` (padrão `30m,2h,8h`), só para decisão
  aberta, que bloqueia algo e que ninguém viu; o degrau é gravado antes do envio.
- **Retenção** (D-12): 30 dias depois de fechada; a de uma execução de workflow (`sourceRef.runId`) sai
  com a execução. Aberta nunca sai.
- **Decisões de execução importada** ([plano 33](../../plans/33-workflow-run-exchange/README.md),
  [D-35](../../plans/33-workflow-run-exchange/decisions.md#f2--importar)): têm `origin = 'imported'` e são
  histórico — a caixa, o prazo, os lembretes e o push leem só `origin = 'native'`, no repositório;
  responder uma é `409 WORKFLOW_RUN_IMPORTED`.
- **As telas sabem pela assinatura** `decision.follow` (D-03, [05-websocket-protocol](../shared/05-websocket-protocol.md#a-caixa-de-decisões--decision)),
  não por difusão; quem não segue relê pelo REST no foco e na reconexão. Seguir a caixa **não** é
  observar uma sessão: não silencia o push de permissão (D-26).
- **Push** (D-05, D-13): um por decisão aberta, para os aparelhos aprovados, tag `decision:<id>`,
  `data = { kind: 'decision', decisionId }`, com título e corpo **genéricos** (`push.decision.*`) — o
  título de uma decisão pode ser texto do agente. Retirado pela tag quando ela fecha. A projetada não
  gera push: o de permissão continua o único.
- **Trilha**: `decision.answered` — quem, de que aparelho e endereço, as opções escolhidas; nunca o
  texto livre.
- **Log**: ids, estados e contagens; nunca título, contexto, texto livre nem respostas (`@OmitFromLog`).

| Rota | Resposta | Erros |
|---|---|---|
| `GET /decisions?status=open\|recent&cursor=` | `200` `{ items[Decision], open, nextCursor }` — `open` na ordem acima, com as projetadas (sem cursor: a caixa inteira, até 200); `recent` as fechadas, a mais nova primeiro, paginadas (`DecisionPage`) | `400 INVALID_INPUT` (`status` ou `cursor` fora do formato), `401` |
| `GET /decisions/:id` | `200` a decisão, aberta ou com o desfecho — também uma projetada | `401`, `403 DECISION_NOT_OWNED`, `404 DECISION_NOT_FOUND` |
| `POST /decisions/:id/answer` `{ answers[{ questionId, selected[], text?, other? }] }` | `200` a decisão respondida | `400 INVALID_INPUT`, `401`, `403 DECISION_NOT_OWNED` · `DEVICE_NOT_REGISTERED` · `DEVICE_REVOKED`, `404 DECISION_NOT_FOUND`, `409 DECISION_ALREADY_ANSWERED` · `DECISION_NOT_ANSWERABLE_HERE`, `410 DECISION_GONE` (`params.reason`), `422 DECISION_ANSWER_INVALID` |
| `POST /decisions/:id/seen` | `204`, idempotente; numa projetada, sem efeito | `401`, `403 DECISION_NOT_OWNED`, `404 DECISION_NOT_FOUND` |
| `POST /decisions/answer-batch` `{ ids[] }` | `200` `{ outcomes[{ id, outcome, decision }] }` — cada uma pela recomendação de cada pergunta, independente das outras (D-14) | `400 INVALID_INPUT` (vazio, acima de 50), `401`, `403 DEVICE_*` |

### `workflow`

Workflows de sessões e as execuções deles ([plano 32](../../plans/32-workflow-engine/README.md),
[ADR-027](../shared/00-decisions.md#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto)).
O formato é `remote-claude/workflow@1` (o JSON Schema em `packages/contracts/schema/formats/`), e o
registro de uma execução tem a forma de `remote-claude/run@1`.

- **Fronteiras** (proposta §8.1): `workflow` **escuta** o barramento — os fatos da sessão, o
  `permission.requested`, o `decision.answered` — e **chama** os outros por portas próprias em
  `application/workflow/ports/`: `session` (abrir, conduzir, fechar), `decision` (a
  `OpenDecisionUseCase`, atrás da porta `DecisionDesk`), `notification` (avisos e push), `audit`
  (escrita), `workspace` (a allowlist de raízes), `files` (gravar e ler na troca) e o observador de
  pastas. **`session` e `permission` não importam `workflow`**: a sessão publica fatos (porta
  `SessionFacts`), e a política de permissão de uma sessão aberta por workflow chega ao `permission`
  como dado da sessão (`SessionApproval`: a `policy` `human`·`rulesOnly` e a lista `allow`, congelada
  ao abrir) — o `permission` não sabe de onde veio
- **Respostas automáticas** ([plano 35](../../plans/35-workflow-auto-answers/README.md),
  [ADR-030](../shared/00-decisions.md#adr-030--um-workflow-ativado-responde-pergunta-e-plano-nunca-ferramenta)):
  o `permission` **declara** a porta `QuestionResponder` (`application/permission/ports/`), que o
  `RequestPermissionUseCase` consulta depois das regras e do modo, só para um pedido `claimable()`
  (uma `interaction` de `kind` `question` ou `plan` — nunca ferramenta); o `workflow` a **implementa**
  num adapter (`adapter/outbound/workflow/workflow-question-responder.ts`), que lê o índice de ativos e
  cria a execução na mesma transação da chave `(workflowId, requestId)`. A resposta volta pelo caso de
  uso do próprio `permission` (`AnswerAsWorkflowUseCase`, e a devolução pelo `HandOverToHumanUseCase`),
  que o `workflow` chama por uma porta sua. **`application/permission` nunca importa
  `application/workflow`** — regra do `dependency-cruiser`. Sem o módulo de workflow registrado, a
  porta é a nula: ninguém reivindica.
  ([32 · D-50](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
- **O banco é a fonte da verdade** (D-19): uma transição de execução é um método do repositório que
  grava numa transação o estado, a posição, o custo, a linha nova da linha do tempo e, quando há, a
  espera e a remediação. Concorrência pela `row_version`; um executor por execução pela fila do
  `run_id` no processo — o trabalho numa execução (o passo, o fato, o prazo, o custo, a remediação)
  roda um de cada vez —, e entre processos a `row_version` deixa o segundo sem o que gravar
  ([32 · D-40](../../plans/32-workflow-engine/decisions.md#f4--o-motor)).
- **O motor** (B-19…B-22): o `WorkflowRunExecutor` grava a transição **antes** de agir e chama, por
  `action`, o `ActionHandler` do `WorkflowActionRegistry` — o ponto de extensão dos planos 34, 35 e
  37. Uma espera é uma linha de `workflow_waits`, e o único timer é o prazo, no `Scheduler`. O custo
  de cada turno de uma sessão da execução soma no passo e na execução; 80 % do teto é avisado uma
  vez, 100 % interrompe a sessão e falha a execução com `limitExceeded`. No boot, o que esperava uma
  decisão, um tempo, uma vaga ou uma execução filha continua esperando; o que perdeu a sessão fica
  `interrupted` — nada retoma sozinho (D-21).
- **As ações** (B-25…B-28): `session.start`/`prompt`/`interrupt`/`close` pela porta
  `WorkflowSessions` (os casos de uso do `session`; sem vaga, o passo espera `capacity` e tenta de
  novo a cada sessão que fecha), `decision.request` pela `DecisionDesk`, `wait` (tempo, ou condição
  olhada a cada 30 s), `workflow.run` pela admissão com o `parentRunId`, e `notify` — registrado
  pelo `notification`, que aponta para o `workflow`. A saída estruturada chega pelo fato do turno e é
  conferida de novo do lado de cá ([32 · D-48…D-54](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles));
  templates e condições leem cada campo dela em `steps.<passo>.output.<campo>`, como o §6.1 escreve,
  além de `output.structured` ([32 · D-77](../../plans/32-workflow-engine/decisions.md#f9--e2e)).
- **Os lotes** ([plano 34](../../plans/34-workflow-chained-work/README.md), F1): `foreach` e `repeat`
  devolvem ao executor um resultado `enter`; o executor roda o sub-fluxo uma vez por lote, uma sessão
  nova por lote. O lote é uma linha de `workflow_run_items` (chave: a entrada do laço e o índice),
  gravada na mesma transição otimista do resto, com estado próprio (`pending → running → verifying ⇄
  fixing → done | skipped | blocked | failed`, a tabela no domínio), o rótulo com a origem
  (`user`·`agent` — só o de `user` vai num push) e o que deixou: a nota de passagem, a verificação, o
  commit. O laço e o lote em curso **não são guardados à parte**: são lidos do estado gravado — a
  entrada do laço em curso e o último lote que começou —, o que sobrevive às remediações e aos
  controles que refazem a posição ([34 · D-32](../../plans/34-workflow-chained-work/decisions.md#f1--nota-de-passagem-e-lotes)).
  O fim do sub-fluxo é o fim do lote; a falha dele é a do lote, e `onItemFailure` (`skip`, `stop`,
  `escalate`) diz o que ela faz ao resto. `maxVisits` de um passo dentro de laço conta por lote.
  Os templates de dentro leem `item` (`index`, `number`, `label`, `value`), o `as` de cada laço em
  volta e `iteration` do `repeat`; todos leem `run.handoffs`, as notas dos lotes em ordem.
- **A verificação** (plano 34, F2): a ação `verify` roda o comando do projeto — o do passo, ou o
  `verify` do topo — por `/bin/sh -c` com a string exata, na pasta do passo (`workspace`) ou na da
  última sessão da execução, num grupo de processos próprio: o prazo e o abortar mandam `SIGTERM` ao
  grupo inteiro e, depois da carência do ADR-016, `SIGKILL`. **O código de saída decide**; diferente
  de 0 falha o passo com `verificationFailed`, guardando a saída (o resumo das falhas de
  vitest/jest, pytest e `go test`, ou as últimas 40 linhas) para o passo de correção ler. O comando
  roda **fora da vez da execução** (espera `command`), para um controle alcançá-la; o fim dele a
  acorda. Só roda o que uma regra concedida por uma pessoa deixa — a mesma pergunta de uma chamada
  `shell` do agente, sem sessão, pela porta `CommandRules` sobre o `permission` —; `deny` falha o
  passo, sem regra abre a decisão de autorizar (`durante a execução` · `sempre neste projeto` ·
  `não`). A regra "durante a execução" é `project` com validade igual ao `timeout` da execução e é
  revogada quando ela termina (junto com o comando que ainda rode). O log fica em `workflow_run_logs`
  como `check-<lote>-<visita>`, comprimido e cortado no teto (`RC_WORKFLOW_RUN_LOG_MAX_BYTES`); cada
  verificação é um `workflow.verified` da trilha — comando, pasta, código, duração, regra —, nunca a
  saída. O ambiente do comando é o do backend sem as variáveis `RC_*`.
- **A nota de passagem** (`output: handoff`): o schema fixo do domínio (`HANDOFF_DIALECT`), passado ao
  motor pela capacidade `structuredOutput` e conferido de novo; texto acima do teto é cortado, nunca
  recusado; nota de forma errada, ou com pergunta que ninguém responderia, falha o passo com
  `invalidOutput`, guardando a saída crua em `details`.
- **Os controles** (B-29): pausar e parar esperam o fim do passo em curso (`position.hold`); abortar é
  imediato; continuar retoma uma parada; o interruptor global pausa e retoma só o que ele pausou.
  Cada controle é uma entrada da execução e um `workflow.controlled` da trilha (D-55).
- **Ao vivo** (B-30): a assinatura `workflow.watch` entrega cada transição às telas que assistem; sem
  replay — o cliente relê por `GET /workflow-runs/:id` (D-56).
- **Erros e remediações** (B-23): todo erro tem a forma do §11.3 da proposta (`kind`, `messageKey`
  + `params`, `details`, `remediations`, `open`), e as remediações oferecidas saem de uma tabela do
  domínio, estreitadas pelo passo e pelo motor (`resumeConversation` só com `resume`); `stop` sempre.
- **Correção, diagnóstico e escalada** (plano 34, F3): uma verificação que falha vai ao passo de
  correção pelo `onError`, que lê `steps.<verificação>.output.summary` e `remediation.guidance`; a
  mesma falha duas vezes seguidas (o resumo normalizado), ou `remaining` que não encolhe num `repeat`,
  é `noProgress`. `diagnose` abre uma sessão `read-only` e **não corrige nada**: relevanta o erro com o
  diagnóstico estruturado. `noProgress` e o erro diagnosticado saem com `escalate`, pulam o `onError`
  — um `noProgress` num laço que tem passo `diagnose` passa por ele antes (D-95) —, e o executor abre
  a **decisão de escalada** (`RunEscalations`) — as remediações como opções, a
  recomendação do diagnóstico com o texto pré-preenchido, o log e a sessão como evidência —; a
  resposta aplica a remediação pelo listener da caixa, e a remediação aplicada pelo painel retira a
  decisão ([34 · D-47…D-58](../../plans/34-workflow-chained-work/decisions.md#f3--erros-e-remediação)).
- **As remediações do trabalho encadeado** (`WorkRemediations`): `retryWithGuidance` (uma correção a
  mais, com o texto), `skipItem`, `resumeFrom` (um passo e um lote), `grantRuleAndRetry` (a regra do
  15 que a pessoa escreveu, depois o passo de novo), `takeOver` (a execução parada, o lote
  `blocked`, até devolver) e `editAndResume` (uma versão mais nova e válida do mesmo workflow, a
  partir de um passo). Retomar à mão garante uma visita a mais ao passo retomado.
- **Os controles de um lote** (`WorkflowItemControls`): pular (antes de começar), repetir (com a
  execução parada), assumir e devolver — devolver roda a verificação do lote, sem contar correção.
  Pular ou assumir um lote com erro aberto é a remediação dele. A orientação para o próximo lote
  fica em `next_guidance` até ele começar.
- **Git e a trava de pasta** (plano 34, F4): uma execução de um workflow que escreve `git` trava a
  pasta do seu primeiro passo (`work_folder`, lida dos `inputs` na admissão) até terminar — a segunda
  é recusada com `409 WORKFLOW_WORKSPACE_BUSY`, por um índice único parcial —, a menos que trabalhe
  numa worktree própria, **dentro** da pasta (`<pasta>/.remote-claude/worktrees/<id curto>`, que o
  adaptador põe no `info/exclude` do repositório), onde as regras de projeto da pessoa e a do pré-voo
  alcançam as sessões e a verificação, padrões relativos inclusive (plano 34, D-89). As regras que o
  pré-voo ou a verificação concedem "durante a execução" são revogadas quando ela termina (D-90).
  Antes do primeiro passo de
  trabalho (depois do `preflight`), o `RunGit` cria o branch (`workflow/<nome>-<id curto>`, ou o
  template de `git.branch`); cada lote que passa na verificação vira um commit com o rótulo e os
  trailers `Workflow-Run`/`Workflow-Item` (`perItem`), ou um só no fim (`atEnd`); nunca commit vazio,
  nunca `push`. O `git` só é chamado pela `GitPort` (regra `git-runs-by-its-port`); cada commit é um
  `workflow.committed` da trilha. "Repetir lote" pode reverter o commit dele antes.
- **O pré-voo** (`preflight`): junta numa decisão só, uma pergunta por achado com a recomendação, o
  que travaria a execução no meio — comando sem regra, pasta suja, branch que existe, orçamento que a
  estimativa (lotes × custo por lote das últimas 10 execuções) passa, ambiguidades que uma sessão
  `read-only` encontra no material —, e avisa do resto (sem git, sem vaga, sem histórico). As
  respostas vão para `steps.preflight.output.decisions`; cancelar para a execução antes do branch.
- **A espera longa** (plano 34, F5): o pedido de uma sessão aberta por workflow — pergunta, plano,
  ferramenta fora das regras — não vence no prazo de uma pessoa (espera o teto de uma execução). O
  `RunParking` o segura pelo `holdFor` do passo (`RC_WORKFLOW_HOLD_FOR_MS`, até 6×); vencido, a
  sessão **estaciona**: interrompida e fechada, a conversa guardada, a vaga liberada, e o que ela
  perguntou vira uma decisão da execução — espera `decision`, durável. A resposta reabre a conversa
  com `resume` e o prompt da D-01 (a chamada aprovada ganha uma regra `session` na sessão reaberta);
  num motor sem `resume`, o passo abre uma sessão nova com a resposta no prompt. As perguntas de uma
  nota de passagem (`needsDecision`) estacionam o lote do mesmo jeito. Com `blocks: item`, o laço
  segue com os lotes que não dependem do estacionado (`dependsOn`; sem ele, cada lote depende do
  anterior) e volta a ele quando a resposta chega, depois do lote em curso
  ([34 · D-67…D-74](../../plans/34-workflow-chained-work/decisions.md#f5--espera-longa)).
- **Os modelos do produto** (plano 34, F6): "Implementar em lotes", "Implementar até concluir" e
  "Executar work item" são texto `workflow@1` no código (`application/workflow/templates/`), gerado a
  cada disparo com os campos do formulário — pasta, autonomia, orçamento, tempo, motor, commit — e
  com chaves onde uma pessoa lê. Uma execução de modelo roda num workflow do usuário que nenhuma tela
  lista (`workflows.template`), uma versão por texto: a admissão, a chave do disparo (`Idempotency-Key`)
  e as remediações a tratam como qualquer outra. "Personalizar" cria um workflow do usuário, inativo,
  com as chaves trocadas pelos textos que o cliente manda no idioma da pessoa.
- **Perfis de autonomia** (`autonomy`): a tabela do §9.7 no domínio, `balanced` por padrão, linhas
  sobrescritas no YAML; as que dependem do respondedor valem "humano" até o plano 35. `supervised`
  escala a verificação que falha na hora; `autonomous` tenta uma vez por lote com o diagnóstico de
  confiança alta e retoma sozinho uma vez depois de um reinício — o que o perfil aplica fica com
  `from: profile` ([34 · D-59…D-66](../../plans/34-workflow-chained-work/decisions.md#f4--pré-voo-autonomia-e-git)).

- **O assistente de construção** ([plano 38](../../plans/38-workflow-builder-assistant/README.md),
  [ADR-032](../shared/00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica)):
  `application/workflow/builder/` guarda o guia da linguagem (`language-guide.ts`), a montagem do
  contexto (`builder-context.ts`), as conversas em memória e os casos de uso; a porta `BuilderSessions`
  abre a sessão `builder` por um adaptador sobre os casos de uso do `session`, como `WorkflowSessions` —
  o `workflow` nunca importa o `session`. O fim de um turno chega pelo fato `session.turnCompleted`,
  filtrado pela origem. O [plano 41](../../plans/41-workflow-assistant-modes/README.md) põe ali um arquivo
  por assunto: os anexos (`builder-attachments.ts`, pela porta `BuilderFiles`, sobre o `files`), os achados
  de uma revisão (`builder-findings.ts`), a descrição que não muda mais nada (`builder-description.ts`),
  o passo em foco (`builder-steps.ts`) e a execução que falhou (`builder-failures.ts`).
- **O editor visual e o fluxo** ([plano 36](../../plans/36-workflow-visual-editor/README.md),
  [ADR-029](../shared/00-decisions.md#adr-029--editor-visual-de-workflow-o-texto-é-a-fonte-o-backend-projeta-e-posiciona)):
  a projeção do grafo (`domain/workflow/services/workflow-graph.ts`) e o estado de uma execução
  sobre ele (`run-overlay.ts`) são funções puras do domínio; o dry-run (`dry-run.ts`) percorre o
  fluxo com os avaliadores de condição e de template e **nenhuma porta de efeito** — não abre sessão,
  não notifica, não cria execução, não grava trilha nem conta no `maxRunsPerHour`. O layout é a porta
  `GraphLayout` (`application/workflow/ports/graph-layout.port.ts`), com o adaptador do `@dagrejs/dagre`
  em `adapter/outbound/workflow/`; a seta é a de sempre — `adapter → application → domain`, e o
  domínio não sabe de layout. O catálogo de ações (`application/workflow/action-catalog.ts`) é
  derivado do JSON Schema do `workflow@1`, a fonte única do formulário, da paleta e da ajuda. O grafo
  só **acrescenta** às respostas do plano 32. Log `debug` com o tamanho do grafo e o tempo do layout,
  nunca o texto.

- **Email, webhook e agendamento** ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md)):
  `email.send` (`application/workflow/actions/`) manda pela porta `WorkflowMail`, sobre o `mail`;
  `webhook.call` chama pela porta `WebhookCaller` (`application/workflow/ports/webhook-caller.port.ts`),
  com o adapter `adapter/outbound/webhook/http-webhook.adapter.ts` — o lugar do endurecimento contra
  SSRF: só uma entrada da seção `webhooks:` da allowlist que o dono pode usar, o nome resolvido uma
  vez e a conexão nesse IP, o redirecionamento só para outra entrada (3 saltos), teto de tempo e de
  resposta. Os dois gravam em `workflow_deliveries` (chave: execução, lote, passo, visita, canal),
  `sending` **antes** da chamada, com um reenvio só da entrega incerta
  ([D-16](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)); a do webhook guarda
  a resposta com o `sent` (`answer`, migration `0058`), para o passo agido de novo depois de um
  reinício devolvê-la sem chamar ([D-39](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)).
  O adapter usa o `node:http`/`node:https` do Node, com o `lookup` preso ao endereço checado
  ([D-38](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f2--webhook)); a lista é a porta
  `WebhookAllowlistSource`, dada pelo `workspace` com o mesmo `ReloadableWorkspaceAllowlist`, e a rota
  `GET /webhooks/allowlist` é do `workflow`. A regra do
  `includeContent` é pura, em `domain/workflow/services/delivery-content.ts`, e vale também para o
  `body` de um `webhook.call` lido por um passo seguinte, inclusive de sessão. O gatilho `schedule`: o
  cálculo do próximo horário é puro (`domain/workflow/services/schedule.ts`, com a biblioteca atrás de
  uma função injetada); ativar grava `workflow_schedules` pelo gancho de ativação
  (`WorkflowActivations`); o job `infrastructure/jobs/workflow-schedule.job.ts` (um `PeriodicJob`)
  dispara pelo caminho dos gatilhos com `eventId = schedule:<workflowId>:<horário>`, e o horário perdido
  é pulado, registrado e avisado na central — nunca executado depois
  ([D-05](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato)). A linha
  avança por um `UPDATE` condicional no `next_fire_at` e na versão lidos; um horário anterior ao boot,
  numa linha que o job não olhou por três intervalos e um minuto, ou vencido junto com outro, passou
  com o backend desligado
  ([D-45](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento),
  [D-46](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f3--agendamento)). O texto
  que o backend gera numa execução sem cliente sai no idioma gravado no disparo, no da ativação, ou em
  `en` ([D-21](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email)).

- **Avisos** (`notifyOn`): o `workflow` publica `workflow.runNotice` no barramento; o `notification`
  guarda na central e manda o push (`workflowRun`), salvo quando uma tela do dono assiste à execução.
  O fim de uma execução sai uma vez em `workflow.runFinished`. Os avisos de lote (`itemDone`,
  `itemFailed`, plano 34) ficam um por lote na central; no telefone usam a mesma tag por execução e
  aviso, e o que chega em menos de 60 s substitui o anterior dizendo quantos lotes ele junta
  ([34 · D-35](../../plans/34-workflow-chained-work/decisions.md#f1--nota-de-passagem-e-lotes)).
- **Versões imutáveis**: salvar cria a próxima; o mesmo conteúdo não cria versão; `If-Match` com o
  número lido, `412 WORKFLOW_CHANGED` com o diff quando outra foi salva, `428` sem o cabeçalho.
  Inválido é salvo e marcado, e nunca ativa (`409 WORKFLOW_INVALID`).
- **Ativação por versão**: com o `contentHash` revisado (`409 WORKFLOW_ACTIVATION_STALE` quando não é
  o daquela versão). Importar nunca ativa. Uma execução roda a versão com que começou.
- **Admissão** (B-18): pausa global (o disparo vai para a fila da pausa — D-18), profundidade,
  `maxRunsPerHour`, `concurrency` (`skip`, `queue`, `parallel` até `maxParallel`), a chave
  `(workflowId, eventId)` na mesma transação que cria a execução.
- **Permissões das sessões** (D-08, D-23): `ask-human`, `rules-then-human`, `rules-only`,
  `read-only` e `auto`. Só o `auto` aprova sozinho, e só o que casa a lista `allow`.
- **O agente de cada sessão** ([ADR-034](../shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)):
  motor, modelo e esforço do que o passo ou o responder escreve; onde não escreve, os do topo do
  workflow (`engine`, `model`, `effort`) — o modelo e o esforço só para uma sessão do mesmo motor —;
  o que sobra `null` é o padrão configurado do agente, aplicado na abertura (`sessionAgent`, no
  domínio). Vale para o `session.start`, os responders, os do perfil e as sessões só de leitura
  (diagnóstico, revisão do preflight, notas do arquiteto).
- **A troca** (B-31…B-34): o registro de uma execução é montado na aplicação (`toRunRecord`) e
  escrito pelo codec (`YamlRunCodec`, o `run@1` sem cabeçalho, com os horários de cada passo em
  comentário); a leitura de uma execução é uma transação só (`repeatable read`). Exportar e importar
  passam pela `WorkflowExchange`: o `files` pela porta `WorkflowFiles`, o `.zip` pela
  `WorkflowArchives` (`yazl` e `yauzl`, o tamanho contado ao descompactar), os tetos de
  `RC_WORKFLOW_IMPORT_*`; cada importação, exportação e recusa na trilha, e as recusas recentes no
  check `workflows` ([32 · D-58…D-62](../../plans/32-workflow-engine/decisions.md#f6--troca)).
- **A troca de execuções** ([plano 33](../../plans/33-workflow-run-exchange/README.md),
  [ADR-028](../shared/00-decisions.md#adr-028--exportar-e-importar-execuções-o-registro-do-dono-a-importada-inerte-o-pacote-como-entrada-hostil)): exportar lê a execução num instante só
  (`RunSnapshot`, uma transação `repeatable read`) e a escreve em três formas — o `.run.yaml` (o
  `run@1` do codec com um cabeçalho em comentário no idioma do `Accept-Language`), o **pacote** `.zip`
  pela porta `RunArchiveWriter` e o relatório em Markdown pela porta `RunReportRenderer` (que o plano 37
  usa no `email.send`). O pacote tem um **layout fechado**: `run.yaml`, `workflow.yaml` (o texto
  guardado da versão que rodou, byte a byte) e `logs/<nome>.log`, nessa ordem, com o horário de cada
  entrada fixo — o mesmo registro dá os mesmos bytes. Um `.zip` de pacotes (`<nome>.zip` cada) é a
  exportação, e a importação, de várias. O importador lê `run@1` e as versões anteriores, nunca uma
  futura. Importar passa pela porta `RunArchiveReader` (`yauzl`, `lazyEntries`, o tamanho medido ao
  descompactar), pelo schema do `run@1` em modo estrito, e grava numa transação por pacote: a versão
  reaproveitada pelo `content_hash` ou **avulsa** (`workflow_id` nulo), a execução com
  `origin = 'imported'`, a linha do tempo, as decisões e as remediações com `origin = 'imported'`, e os
  logs. A importada é **inerte**: a regra `assertControllable` do domínio responde
  `409 WORKFLOW_RUN_IMPORTED` a todo controle, e o executor, a recuperação no boot, os gatilhos, a caixa,
  os lembretes e o push filtram a origem na consulta do repositório. Os tetos são de
  `RC_WORKFLOW_RUN_EXPORT_*` e `RC_WORKFLOW_RUN_IMPORT_*`.
- **A retenção** (`runs.keep`, plano 33 · B-11): um job apaga, numa transação por execução, as
  terminadas além do `keep` de cada workflow — por quantidade ou por dias —, nunca uma em andamento;
  as importadas contam à parte, e as de versão avulsa seguem o padrão da instalação (50 por usuário).
  O registro da execução diz `retention` — `leavesAt`, ou `leavesWithNextRun` — para a tela avisar.
- **Log**: ids, estados, contagens e tamanhos; nunca o texto do workflow, prompts, saídas nem o
  conteúdo de um arquivo importado.
- **Trilha**: versão salva, importação e exportação, ativação, disparo, controles, remediações e cada
  aprovação da lista `allow` (esta pelo `permission`); a exportação e a importação de execuções
  (`workflow.run.exported` antes do primeiro byte, `workflow.run.imported` no sucesso — a recusa vai ao
  log e ao diagnóstico).

| Rota | Resposta | Erros |
|---|---|---|
| `GET /workflows` | `200` `WorkflowList` — os do usuário, o interruptor global e os disparos guardados; cada resumo traz `conflictsWith[]` quando, da última vez, outro workflow quis o mesmo pedido ([plano 35 · D-52](../../plans/35-workflow-auto-answers/decisions.md#f5--clientes)) | `401` |
| `POST /workflows` `{ yaml }` | `201` `WorkflowDetail`, a versão 1 inativa, válida ou marcada | `400 INVALID_INPUT`, `401`, `413 PAYLOAD_TOO_LARGE`, `422 WORKFLOW_IMPORT_UNSUPPORTED` |
| `GET /workflows/:id` | `200` `WorkflowDetail` — a última versão (com o `graph` dela, plano 36), a ativa e a última ativação (`lastActivation`, a vigente ou a encerrada: o que o app pode religar sem revisão, [32 · D-68](../../plans/32-workflow-engine/decisions.md#f8--mobile)) | `401`, `404 WORKFLOW_NOT_FOUND` (também o de outra pessoa) |
| `PUT /workflows/:id` `If-Match` `{ yaml }` | `200` `WorkflowDetail` — versão nova inativa, ou a mesma quando o conteúdo é igual | `400`, `401`, `404`, `412 WORKFLOW_CHANGED` (`params.currentVersion`, o diff), `428 PRECONDITION_REQUIRED` |
| `DELETE /workflows/:id` | `204`; desativa antes; lógico enquanto uma execução usa uma versão dele | `401`, `404` |
| `GET /workflows/:id/versions` · `GET /workflows/:id/versions/:n` · `POST …/versions/:n/restore` | as versões, uma com o texto, restaurar (versão nova) | `401`, `404` |
| `POST /workflows/validate` `{ yaml }` | `200` `WorkflowValidation`, sem gravar | `400`, `401`, `413` |
| `GET /workflow-actions` (plano 36) | `200` `WorkflowActionCatalog` — cada ação do `workflow@1`, com os campos, os tipos, os obrigatórios, os enums, se é contêiner, a capacidade de motor que exige, se esta instalação a executa (`available`) e as chaves de rótulo e ajuda. Os campos são recursivos (`children` de um objeto, `item` de uma lista, `entry` de um mapa, as variantes de uma `union` pelo `discriminator`, até 3 níveis), e o `type` diz o controle — inclusive pelo que o campo significa (`model`, `effort`, `cron`, `timezone`, `longText`, `longTemplate`); os valores que o schema não lista vêm do catálogo (os tipos de ferramenta de `allow`/`where`, as remediações) — ver [web/03 · Formulários do editor de workflow](../web/03-ui-system.md#formulários-do-editor-de-workflow) | `401` |
| `GET /workflow-patterns` (plano 40) | `200` `WorkflowPatternCatalog` — os padrões prontos da paleta: cada um com a categoria, as chaves de título e descrição e o fragmento YAML de `steps`, com os nomes ligados entre si ([40 · D-02](../../plans/40-workflow-canvas-editing/decisions.md#f0--normas-formato-e-contrato)) | `401` |
| `POST /workflows/:id/dry-run` `{ yaml? \| version?, inputs, choices[], firstBranch?, from?, failures? }` (plano 36; plano 42) | `200` `WorkflowDryRun` — o caminho por lote, os prompts interpolados, a pergunta pendente quando para (um ramo, um valor que nenhum `example` dá, ou a remediação de uma entrega que falhou na simulação); `from` começa no passo, com as saídas anteriores pelos exemplos, e `failures` (até 20) faz os passos falharem pelo caminho de erro, cada um com `simulated: true`; uma escolha é `{ key, branch }` ou `{ key, value }`. **Sem efeito nenhum** | `400 INVALID_INPUT` (os inputs que não batem, em `details[]`; mais de 20 falhas), `401`, `404 WORKFLOW_NOT_FOUND`, `409 WORKFLOW_INVALID` (o texto não se lê como workflow), `413`, `422 WORKFLOW_DRY_RUN_STEP_LIMIT` (`params.limit`) · `WORKFLOW_DRY_RUN_UNKNOWN_STEP` (`params.step`) |
| `POST /workflows/scope` `{ yaml, step }` (plano 42) | `200` `WorkflowScope` — o que o passo pode ler, em grupos (`inputs`, `steps`, `maybe`, `batch`, `run`, `trigger`), cada item com a expressão, o tipo, a descrição e o exemplo; `step: null` dá só as entradas. Um texto que reprova no esquema calcula sobre o esboço; o log leva o passo e a contagem, nunca o texto | `400`, `401`, `413`, `422 WORKFLOW_YAML_INVALID` (o texto nem é YAML) · `WORKFLOW_SCOPE_UNKNOWN_STEP` (`params.step`) |
| `GET /workflows/:id/test-cases` · `POST …/test-cases` `{ name, inputs, choices, failures, from, expectedPath }` · `PATCH …/test-cases/:caseId` · `DELETE …/test-cases/:caseId` (plano 42) | `200` `WorkflowTestCaseList` · `201` `WorkflowTestCase` · `200` `WorkflowTestCase` · `204` — só do dono, até 50 por workflow, o nome único no workflow | `400`, `401`, `404 WORKFLOW_NOT_FOUND` · `WORKFLOW_TEST_CASE_NOT_FOUND` (também o de outra pessoa), `409 WORKFLOW_TEST_CASE_NAME_TAKEN` (`params.name`) · `WORKFLOW_TEST_CASES_LIMIT` (`params.limit`) |
| `POST /workflows/:id/test-cases/run` `{ yaml }` (plano 42) | `200` `WorkflowTestCaseRun` — por caso, `passed`, `diverged` (o índice, o passo esperado e o obtido), `needsValue` (parou numa pergunta) ou `error` (a chave do erro), com o caminho obtido; o mesmo texto dá o mesmo resultado | `400`, `401`, `404`, `409 WORKFLOW_INVALID`, `413` |
| `GET /workflows/:id/step-stats?runs=&version=&trigger=` (plano 42) | `200` `WorkflowStepStats` — das últimas `runs` (1 a 50, padrão 20) execuções **terminadas** e não importadas, de qualquer versão (`version=active` só a ativa) e de qualquer gatilho (`trigger=<on>` um só), por nome de passo: execuções, falhas, taxa, duração média e p90, custo médio, desvio e p90 do custo, a última falha e a divisão por agente efetivo (motor, modelo, esforço; o anterior à coluna como desconhecido). Sem execução, a lista vazia | `400 INVALID_INPUT`, `401`, `404 WORKFLOW_NOT_FOUND` |
| `GET /workflows/:id/activations` (plano 42) | `200` `WorkflowActivationList` — o histórico da `workflow_activations`, do mais novo ao mais velho, a versão ativa e `previous`, a última versão ativa antes da atual (`null` sem uma, ou sem versão ativa). Voltar é o `POST …/activation` de sempre, com o `contentHash` da anterior | `401`, `404 WORKFLOW_NOT_FOUND` |
| `GET /workflow-runs/:id/graph[?item=]` (plano 36) | `200` `WorkflowRunGraph` — o grafo da versão desenhada, o estado por nó do lote escolhido (ou do corrente), as arestas percorridas, o nó corrente, os lotes e as remediações oferecidas por erro | `400 INVALID_INPUT`, `401`, `404 WORKFLOW_RUN_NOT_FOUND` (também a de outra pessoa) |
| `POST /workflow-builder/conversations` `{ purpose?, workflowId, workspace, engine?, model?, effort?, locale, runId? }` (plano 38, plano 41; ADR-034 — o agente da sessão, cada campo `null` para o padrão configurado dele) | `201` `WorkflowBuilderConversation` — a sessão `builder` aberta, a conversa `idle` | `400 INVALID_INPUT`, `401`, `403 WORKSPACE_NOT_ALLOWED`, `404 WORKFLOW_NOT_FOUND` · `WORKFLOW_RUN_NOT_FOUND`, `409 ENGINE_CAPABILITY_UNAVAILABLE` · `WORKFLOW_BUILDER_RUN_NOT_FAILED` · `WORKFLOW_RUN_IMPORTED`, `422 MODEL_NOT_AVAILABLE` · `WORKFLOW_BUILDER_FOLDER_NEEDED`, `429 SESSION_LIMIT_REACHED` |
| `POST /workflow-builder/conversations/:id/turns` `{ prompt, yaml, intent?, focus?, attachments? }` · `GET …/:id` · `PATCH …/:id` `{ workflowId }` · `DELETE …/:id` (plano 38, plano 41) | `202` · `200` · `200` `WorkflowBuilderConversation`; `204`, e de novo `204` | `400`, `401`, `404 WORKFLOW_BUILDER_NOT_FOUND` · `WORKFLOW_NOT_FOUND`, `409 WORKFLOW_BUILDER_BUSY` · `WORKFLOW_BUILDER_ENDED` · `WORKFLOW_BUILDER_ALREADY_BOUND`, `422 WORKFLOW_BUILDER_ATTACHMENT_*` |
| `POST /workflows/:id/activation` `{ version, contentHash }` · `DELETE …/activation` | `200` `WorkflowDetail`; desativar é `204`, e a segunda vez não grava nada (S-64) | `401`, `404`, `409 WORKFLOW_ACTIVATION_STALE` · `WORKFLOW_INVALID` · `WORKFLOW_WATCH_LIMIT` |
| `PUT /workflows/pause` `{ paused }` | `200` `WorkflowPause` | `400`, `401` |
| `POST /workflows/:id/runs` `{ inputs }` | `202` `WorkflowRunStarted` — a execução, ou o disparo guardado na pausa | `400 INVALID_INPUT` (cada campo em `details[]`), `401`, `404`, `409 WORKFLOW_NOT_ACTIVE` · `WORKFLOW_ALREADY_RUNNING` · `WORKFLOW_HELD_QUEUE_FULL` · `WORKFLOW_WORKSPACE_BUSY` (`params.runId`, `params.folder` — plano 34), `429 RATE_LIMITED` (`scope: workflowRuns`) |
| `GET /workflow-templates` · `POST /workflow-templates/:id/runs` `{ inputs, workspace, autonomy, engine?, model?, effort?, budgetUsd?, timeout?, commit? }` — o agente escrito no topo do texto, cada um ausente para o padrão configurado dele (ADR-034) (`Idempotency-Key`) · `POST /workflow-templates/:id/customize` `{ …, texts }` (plano 34, F6) | `200` `WorkflowTemplateList` · `202` `WorkflowRunStarted` · `201` `WorkflowDetail` | `400 INVALID_INPUT`, `401`, `403 WORKSPACE_NOT_ALLOWED`, `404 WORKFLOW_TEMPLATE_UNKNOWN`, `409 ENGINE_CAPABILITY_UNAVAILABLE` · `WORKFLOW_WORKSPACE_BUSY` |
| `GET /workflow-runs/:id/logs/:name` · `GET /workflow-runs/:id/diff[?item=]` (plano 34, F7) | `200` `WorkflowRunLog` · `200` `WorkflowRunDiff` | `400 INVALID_INPUT`, `401`, `404 WORKFLOW_RUN_NOT_FOUND`, `404 WORKFLOW_EVIDENCE_NOT_FOUND` (`noLog`·`noGit`·`noCommit`) |
| `GET /workflow-runs?workflowId=&status=&origin=&cursor=&limit=` | `200` `WorkflowRunPage`, as do usuário, mais nova primeiro; `origin=native\|imported` filtra a origem | `400`, `401` |
| `GET /workflow-runs/:id` | `200` o registro na forma do `run@1`, com `imported` (a origem de uma importada), `retention` (quando sai pela retenção) e, por sessão, `available` (a conversa existe aqui — plano 33 · B-17) | `401`, `404 WORKFLOW_RUN_NOT_FOUND` |
| `GET /workflow-runs/:id/text` | `200` `text/yaml`, o registro no formato `run@1`, sem cabeçalho (D-29) | `401`, `404` |
| `POST /workflow-runs/:id/{pause,resume,stop,abort,continue}` · `POST …/guidance` `{ text, target: 'current' \| 'nextItem' }` · `PATCH …/limits` `{ maxCostUsd?, timeout?, maxSessions? }` | `202` `WorkflowRunControl` — `applied: false` quando já estava nesse estado | `400 INVALID_INPUT` (um limite passa o teto da instalação; `target: nextItem` numa execução sem laço), `401`, `404`, `409 WORKFLOW_RUN_STATE_CONFLICT` (o controle não vale no estado; orientar sem sessão viva), `409 WORKFLOW_RUN_IMPORTED` (uma execução importada não aceita controle) |
| `POST /workflow-runs/:id/remediations` `{ error, action, text?, value?, step?, item?, rule?, version? }` — `error` é o `seq` da entrada com o erro; `value`, o teto novo de um `raiseLimitAndContinue` (número, ou duração para `timeout`); `step`/`item` de `resumeFrom` e `editAndResume`, `rule` (`{ pattern, scope }`) de `grantRuleAndRetry`, `version` de `editAndResume` (plano 34) | `202` `WorkflowRunControl` | `400 INVALID_INPUT` (o teto não está acima do atual, ou passa o da instalação), `401`, `404`, `404 WORKFLOW_STEP_NOT_FOUND` · `WORKFLOW_ITEM_NOT_FOUND`, `409 WORKFLOW_REMEDIATION_STALE` (`params.by`) · `WORKFLOW_ITEM_STATE_CONFLICT`, `409 WORKFLOW_RUN_IMPORTED` |
| `POST /workflow-runs/:id/items/:index/{skip,retry,takeover,handback}` (plano 34, B-17) — `retry` aceita `{ revertCommit: true }` (B-20) | `202` `WorkflowRunControl` — `applied: false` quando já estava assim | `400` (controle desconhecido), `401`, `404 WORKFLOW_RUN_NOT_FOUND` · `WORKFLOW_ITEM_NOT_FOUND`, `409 WORKFLOW_ITEM_STATE_CONFLICT`, `409 WORKFLOW_RUN_IMPORTED` |
| `GET /workflows/:id/export?version=` · `POST /workflows/export { ids }` | `200` o `.yaml` byte a byte, ou um `.zip` | `401`, `404` |
| `POST /workflows/:id/export-to` `{ workspace, path, ifMatch?, version? }` | `201` `WorkflowExported` | `401`, `403 WORKSPACE_NOT_ALLOWED`, `404`, `409 FILE_EXISTS` (`params.currentEtag`) |
| `POST /workflows/import?preview=` (multipart, `{ yaml }` ou `{ workspace, path }`) | `200` `WorkflowImportPreview`, ou `201` `WorkflowImportResult` | `400`, `401`, `413`, `415 UNSUPPORTED_MEDIA_TYPE`, `422 WORKFLOW_IMPORT_UNSUPPORTED` (`params.reason`) |
| `GET /workflow-runs/:id/export?format=yaml\|bundle\|md` | `200` o `.run.yaml` (`text/yaml`), o pacote (`application/zip`) ou o relatório (`text/markdown`), `Content-Disposition` com `filename*`; `workflow.run.exported` gravado antes do primeiro byte ([ADR-028](../shared/00-decisions.md#adr-028--exportar-e-importar-execuções-o-registro-do-dono-a-importada-inerte-o-pacote-como-entrada-hostil)) | `400 INVALID_INPUT` (`format`), `401`, `404 WORKFLOW_RUN_NOT_FOUND`, `500` `workflow.error.runExportUnrecorded` quando a trilha não grava |
| `POST /workflow-runs/export` `{ ids }` | `200` `application/zip`, um pacote por execução; um fato com os ids e a contagem antes do primeiro byte | `400` (lista vazia), `401`, `404` (**um** id que não é do usuário torna o pedido inteiro `404`), `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` (`params.limit`, `count`, `bytes`, `maxBytes`), `500` como acima |
| `POST /workflow-runs/import?preview=` (multipart, parte `file`: um `.run.yaml`, um pacote ou um `.zip` de pacotes) | `200` `WorkflowRunImportPreview` sem gravar nada, ou `201` `WorkflowRunImportResult` (`created` ou `refused` por pacote) | `400` (sem `file`), `401`, `409 WORKFLOW_RUN_ALREADY_IMPORTED` (`params.runId`, um pacote só), `413 PAYLOAD_TOO_LARGE` (`params.limit`), `415 UNSUPPORTED_MEDIA_TYPE`, `422 WORKFLOW_RUN_IMPORT_UNSUPPORTED` (`params.format`) · `WORKFLOW_RUN_IMPORT_REJECTED` (`details[]`: a regra e a entrada, ou o caminho do campo) |

A assinatura `workflow.watch` está no [05-websocket-protocol](../shared/05-websocket-protocol.md#o-workflow--workflow).

### `diag`

- **O ping** (`diag.ping`, pelo WebSocket) prova o caminho de ponta a ponta; ver
  [05-websocket-protocol](../shared/05-websocket-protocol.md).
- **As versões** para a tela "Sobre" ([06 · B-12](../../plans/06-workbench/F1-directory-browse.md#b-12--versões-para-a-tela-sobre-)):
  `GET /diag/versions`, autenticada, → `{ backend, web?, node, defaultEngine, engines: [{ engine,
  displayName, state, binary, library }] }`, cada versão `{ version, reason }`, com `version: null` e
  o motivo para o que não se pôde ler — **nunca** `500` porque o CLI não respondeu: a tela existe
  justamente para quando algo está errado. A versão do CLI vem do mesmo `cli-version` do
  [plano 04 · F3](../../plans/04-transcript-and-resume/F3-commands.md), com o cache por versão —
  pedir o "Sobre" não sobe um subprocesso. `web` é opcional: a tela mostra a versão do próprio bundle,
  e o campo só vem quando o backend a conhece. Os campos de nível raiz `agentSdk`/`claudeCli` — a
  biblioteca e o binário do motor padrão, sob o nome da janela da `v1` — saíram na F7 do plano 28
  ([B-47](../../plans/28-agent-neutral-core/F7-e2e.md)); `engines[]` já carregava o mesmo dado, por
  motor, desde a B-37.

### `health`

- **`GET /health`**, sem autenticação — a prova de vida do script de partida (`start-local`,
  `run-e2e-local`) e de quem publica o serviço: `200 { status: 'up', database: 'up' }`, ou `503` com
  `Retry-After` e `{ status: 'down', database: 'down' }` quando o `DatabaseProbe` (`SELECT 1`) não
  responde (`application/health`, `adapter/inbound/http/health`).
- **Não muda com o [plano 18](../../plans/18-logs-and-diagnostics/README.md)**, e o relatório
  detalhado **não mora nele**: uma rota sem autenticação que dissesse versões, caminhos, sessões e o
  estado do provedor de identidade seria um mapa da instalação para qualquer um que alcance a porta. O
  detalhado é `GET /diagnostics/health`, autenticado e filtrado por papel. Um teste garante que nada
  do relatório passe a sair por aqui.

### `diagnostics`

O backend lendo o próprio log, e a saúde da instalação ([plano 18](../../plans/18-logs-and-diagnostics/README.md)).
Dois assuntos com o mesmo público e a mesma natureza — o estado do sistema agora, para quem o opera
ou o usa —, numa entrada só da navegação ([18 · D-08](../../plans/18-logs-and-diagnostics/decisions.md#d-08--logs-e-saúde-uma-entrada-ou-duas)).

- **O buffer:** um anel em memória alimentado pelo tee do destino do `pino` — a mesma linha do
  stdout, que continua sendo o registro durável; some no reinício ([03-logging](../shared/03-logging.md#leitura-pelo-produto)).
- **Só o operador lê** ([auth](#auth)): página, facetas, rastreio, exportação e o seguir ao vivo; com
  as linhas de todos os usuários, e a coluna de usuário. Os demais recebem `403` sem linha no corpo.
- **Redação na leitura**, por forma de texto, no use case — antes de qualquer adapter de saída —, e
  nenhuma rota devolve a linha antes dela.
- **Quem lê não loga o que leu:** as rotas e o handler `diag.logs.*` logam só metadados — o
  `io-logging.interceptor` declara isso por rota.
- **Trilha:** `diagnostics.logLevelChanged` (quem, de, para — cada mudança efetiva e cada volta; o
  `PUT` repetido no mesmo nível não grava) e `diagnostics.logsExported` (filtro sem o texto da busca,
  contagem, corte — antes do primeiro byte; trilha fora, não exporta). Nunca uma linha de log nem texto
  do agente nos `details`.
- **Erros:** `FORBIDDEN` (`diagnostics.error.operatorRequired`), `INVALID_INPUT`
  (`diagnostics.error.invalidCursor`, e o filtro com `details[]`), `DIAG_LOG_FOLLOW_LIMIT`,
  `RATE_LIMITED` (`scope: 'health'`), `UNAUTHENTICATED`.

#### As rotas HTTP dos logs

Todas Bearer (`401` sem credencial), sob os limites do [plano 05](../../plans/05-hardening-operations/README.md),
com o tipo da resposta em `packages/contracts/schema/http/` ([28 · D-09](../../plans/28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa));
o `x-route` de cada schema entra com o controller (F1). Os filtros são o `LogFilter` do contrato —
`level` (mínimo), `levels` (lista), `module`, `op` (ou prefixo terminado em `.`), `traceId`,
`sessionId`, `userId`, `q` (termos literais sem caixa, `!` exclui, até 200 caracteres; nunca regex —
[D-05](../../plans/18-logs-and-diagnostics/decisions.md#d-05--busca-termos-literais-ou-regex)), `from`
(incluído), `to` (excluído) — e todo filtro inválido é `400` `INVALID_INPUT` com cada campo em
`details[]`. **Não há `wait`**: o seguir ao vivo é o `diag.logs.follow` do
[protocolo WebSocket](../shared/05-websocket-protocol.md#acompanhar-o-log--diaglogs), a partir do
`lastCursor` da página ([D-04](../../plans/18-logs-and-diagnostics/decisions.md#d-04--seguir-ao-vivo-long-poll-http-stream-no-websocket-ou-sse)).

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /diagnostics/capabilities` | `200` `{ operator, operatorsConfigured, logLevel?: { current, configured, elevatedSince, changedBy }, buffer?: { enabled, bytes, oldestAt, startedAt, evicted } }` — `logLevel` e `buffer` só para o operador. **A única rota de logs aberta a quem não é operador**: é por ela que a tela sabe o que explicar sem pedir linha nenhuma (`DiagnosticsCapabilities`) | `401` |
| `GET /diagnostics/logs?<filtros>&before=&after=&limit=` | `200` `{ entries[{ cursor, time, level, service, module?, op?, msg, traceId?, sessionId?, userId?, durationMs?, fields, redacted, truncated, unparsed }], nextCursor, prevCursor, lastCursor, gap?, reset?, disabled? }` — mais antiga primeiro; `limit` de 1 a 1000 (padrão 200); cursor de outra época é `reset: true` a partir da mais antiga, nunca erro; buffer desligado é página vazia com `disabled: true` (`DiagnosticsLogPage`) | `400` (filtro, cursor que não decodifica — `diagnostics.error.invalidCursor` —, `before` e `after` juntos, período invertido, `limit`), `401`, `403` |
| `GET /diagnostics/logs/facets?<filtros>` | `200` `{ modules[{ value, count }], ops[…], levels[…] }` — dos mesmos filtros, valores pela mesma redação (`DiagnosticsLogFacets`) | `400`, `401`, `403` |
| `GET /diagnostics/logs/traces/:traceId` | `200` `{ traceId, entries[…], pairs[{ op, startCursor, endCursor, durationMs?, pending }] }` — a cadeia em ordem, os pares de borda de I/O ([03-logging](../shared/03-logging.md#a-regra-do-io-em-debug)) casados, a entrada sem saída marcada `pending`. **Trace inexistente é cadeia vazia**, não `404` (`DiagnosticsLogTrace`) | `400`, `401`, `403` |
| `GET /diagnostics/logs/export?<filtros>` | `200` `application/x-ndjson`, `Content-Disposition: attachment` com o período no nome: uma `LogEntry` por linha, mais antiga primeiro, pela mesma redação; acima de 20 000 linhas ou 10 MB, corta e a **última linha** diz (`{ "type": "export.truncated", "count", "limit" }`) ([D-07](../../plans/18-logs-and-diagnostics/decisions.md#d-07--exportação)). Grava `diagnostics.logsExported` antes do primeiro byte — sem trilha, não exporta (`503`). Sem corpo JSON a tipar: entra nas exceções de `scripts/contracts-route-exceptions.json`, como o `GET /files/raw` | `400`, `401`, `403`, `503` |
| `GET /diagnostics/log-level` | `200` `{ current, configured, elevatedSince, changedBy }` (`DiagnosticsLogLevel`) | `401`, `403` |
| `PUT /diagnostics/log-level` `{ level }` | `200` com o mesmo corpo — **sem duração**: fica até o `DELETE` ou o reinício ([D-06](../../plans/18-logs-and-diagnostics/decisions.md#d-06--mudar-o-nível-do-backend-em-execução)); o mesmo nível de novo não grava na trilha | `400` (nível fora de `trace`…`fatal`), `401`, `403`, `503` (trilha) |
| `DELETE /diagnostics/log-level` | `200` com o corpo, já no `LOG_LEVEL`; já no configurado, `200` sem gravar | `401`, `403`, `503` |

#### A saúde e o registro de checks

A saúde é uma verificação **de execução**, implementada no backend como checks — não o `doctor`, que
verifica o ambiente de desenvolvimento ([D-13](../../plans/18-logs-and-diagnostics/decisions.md#d-13--rodar-o-doctor-no-servidor)).

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /diagnostics/health` | `200` `{ status, checkedAt, cached, traceId?, items[{ id, category, engine?, status, reason?, messageKey, params, fixKey?, durationMs, details? }] }` (`DiagnosticsHealthReport`; `traceId` é o da execução que produziu o relatório — o "ver nos logs" do operador) — **`200` quando a leitura deu certo, mesmo com itens em `fail`**: o relatório é o recurso, e a falha é o conteúdo ([04-errors](../shared/04-errors-and-http.md#sucesso)); nunca `503`. Cache de 30 s (`cached: true`) | `401` |
| `POST /diagnostics/health/run` `{ checks?: string[] }` | `200` com o relatório recém-executado — de todos, ou só dos `id` pedidos; execução única: dois pedidos juntos esperam a mesma | `400` (id desconhecido), `401`, `429` `RATE_LIMITED` (`scope: 'health'`, seis por minuto por usuário, com `Retry-After` — [D-16](../../plans/18-logs-and-diagnostics/decisions.md#d-16--cache-e-frequência)) |

- **Status de um item:** `ok`·`warn`·`fail`·`timeout`·`skipped`·`unknown`; o do relatório é o pior —
  `fail` com algum `fail` ou `timeout`, `warn` com algum `warn`. `reason` é um
  [motivo de check](../shared/04-errors-and-http.md#motivos-de-check), com a `messageKey` e a `fixKey`
  dele.
- **`details` filtrado por papel no backend** ([D-09](../../plans/18-logs-and-diagnostics/decisions.md#d-09--quem-vê-o-quê-na-saúde)):
  todo autenticado vê estado, explicação e o que fazer; o que revela a máquina — raiz da allowlist
  alheia, pid e memória do processo, sessões e contagens de outras pessoas, detalhes do provedor de
  identidade — só sai nos `details` do operador. Nunca a tela escondendo o que recebeu.
- **Executor:** todos os checks em paralelo, cada um com prazo (3 s; 10 s o de um motor); o que estoura
  é `timeout` com `HEALTH_CHECK_TIMEOUT`, o que lança é `fail` com `HEALTH_CHECK_CRASHED` e vai para o
  log — o relatório sai sempre.
- **As portas do registro**, com múltiplos provedores ([D-15](../../plans/18-logs-and-diagnostics/decisions.md#d-15--a-fronteira-com-os-planos-07-12-e-13)):
  `HealthCheck` (`id`, `category`, `timeoutMs`, `engine?`, `available?()`, `run()` → `{ status, reason?,
  messageKey?, fixKey?, params, details?, operator?, owned? }`) e `ResourceGauge` (`id`, `messageKey`,
  `atLimit?`, `available()`, `count()`, `limit()`). O que revela a máquina vai em `operator` (só o
  operador) e o que é de cada um em `owned` (por `sub`) — o filtro de papel é um só, no domínio
  (`viewOfOutcome`). O núcleo, os planos 07 (watchers), 12 (terminais) e 13 (login do Claude) e as
  **extensões de motor** (`EngineHealthExtension`: as `fixKey` dos motivos neutros, o login quando o
  `describe()` não sabe, e os checks próprios) registram os seus — pela composição, nunca por import;
  recurso cujo módulo não está ligado na instalação não aparece.
- **As fontes**, portas do consumidor em `application/diagnostics/ports/health-sources.port.ts`:
  `MigrationLedger` (`_migrations` contra os arquivos), `AllowlistInspector` (o arquivo relido agora e
  cada raiz no disco — implementado pelo próprio `ReloadableWorkspaceAllowlist`), `SessionCensus`,
  `GatewayCensus` (o `ConnectionRegistry`), `IdentityProbe` (a discovery do emissor primário pedida de
  novo, não a cópia de uma hora), `DiskSpace`, `AuditPurgeStatus` (o job da purga) e `LogTeeFailures`.
  O `push` lê a `PushReadiness` do `auth`; o `database`, o `DatabaseProbe` do `health`.
- **Limiares** ([18 · D-39](../../plans/18-logs-and-diagnostics/decisions.md#d-39-a-d-52--decididas-na-execução-da-f3)):
  `process` em `warn` acima de 200 ms de atraso do event loop (p99 desde a última leitura) ou de 90 % do
  heap; `disk` em `warn` abaixo de 2 GiB livres e `fail` abaixo de 512 MiB; `logBuffer` com
  `HEALTH_LOG_BUFFER_EVICTING` quando descarta guardando menos de 15 min, e `warn` próprio quando o tee
  falhou (S-24); `logLevel` em `warn` depois de `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`.

**O catálogo de checks:**

| `id` | Categoria | O que mede | Motivos | Prazo |
|---|---|---|---|---|
| `process` | `server` | versão do backend e do Node, tempo no ar, memória, atraso do event loop | — (`warn` acima do limiar) | 3 s |
| `database` | `database` | alcançável (`DatabaseProbe`) | `HEALTH_DATABASE_UNREACHABLE` | 3 s |
| `migrations` | `database` | migrations aplicadas contra as do código | `HEALTH_MIGRATIONS_PENDING`, `HEALTH_MIGRATIONS_AHEAD` | 3 s |
| `allowlist` | `access` | arquivo legível e válido; cada raiz existe e é diretório | `HEALTH_ALLOWLIST_INVALID`, `HEALTH_ALLOWLIST_ROOT_MISSING` | 3 s |
| `identity` | `access` | discovery do provedor OIDC alcançável, idade do JWKS em cache — sem nomear o provedor | `HEALTH_IDENTITY_UNREACHABLE` | 3 s |
| `sessions` | `resources` | sessões vivas contra o limite derivado da RAM, memória por sessão | `HEALTH_SESSIONS_AT_LIMIT` | 3 s |
| `gateway` | `server` | conexões WS abertas, sessões anexadas | — | 3 s |
| `push` | `mobile` | credencial do provedor configurada; desfecho da última entrega | `HEALTH_PUSH_UNCONFIGURED` | 3 s |
| `logBuffer` | `server` | bytes usados, janela guardada, linhas perdidas, falhas do tee | `HEALTH_LOG_BUFFER_EVICTING` | 3 s |
| `logLevel` | `server` | o nível atual contra o `LOG_LEVEL`, desde quando e quem elevou | `HEALTH_LOG_LEVEL_ELEVATED` (`warn` depois de `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`) | 3 s |
| `disk` | `resources` | espaço livre no diretório do store de checkpoint | `HEALTH_DISK_LOW` (`warn` abaixo do mínimo, `fail` abaixo do crítico) | 3 s |
| `audit` | `server` | a última purga de retenção, e se falhou | — (`warn` quando falhou) | 3 s |
| `engine:<id>` | `engine` | um por motor habilitado, do `describe()` da porta de motor (o mesmo estado do `GET /engines`): instalado e executável, versão, autenticado; `engine: { id, displayName }` e `params.engine` | `HEALTH_AGENT_NOT_INSTALLED`, `HEALTH_AGENT_NOT_AUTHENTICATED` (a `fixKey` é da extensão) | 10 s |
| `watchers`, `terminals` | `resources` | pastas assistidas (plano 07) e terminais abertos (plano 12), pela `ResourceGauge` do módulo dono, com contagem e teto — o de watchers não tem teto da instalação (o dele é por conexão); `terminals` some com o terminal desligado | — (`warn` no teto) | 3 s |
| `<motor>.<check>` | `engine` | os checks próprios de uma extensão de motor, no grupo do motor (o do Claude: `claude.installation`, abaixo) | — | 10 s |

Todos os motivos levam ainda `HEALTH_CHECK_TIMEOUT` e `HEALTH_CHECK_CRASHED`, do executor. A
categoria de um item de motor é o **próprio motor**: a tela agrupa um por motor de `GET /engines`, pelo
`displayName`. O núcleo não sabe o que é `CLAUDE_CONFIG_DIR` nem o nome de nenhum CLI — o que só um motor
tem é um `HealthCheck` da extensão dele (abaixo).

### `agent-settings`

O que toda sessão usa, qualquer que seja o motor: os padrões (modelo, modo, esforço, thinking,
reserva) e a capacidade `mcp` ([plano 13](../../plans/13-claude-settings/README.md), separado do
`claude-config` original pelo [plano 28 · F6](../../plans/28-agent-neutral-core/F6-engine-extensions.md),
B-36, [D-06](../../plans/28-agent-neutral-core/decisions.md#f6--extensões-isoladas)). Módulo próprio,
e não parte do `session` ([13 · D-03](../../plans/13-claude-settings/decisions.md#d-03--módulo-novo-ou-parte-de-session)):
padrões, servidores e aprovações têm vocabulário e regra próprios — digest de aprovação, escopo,
segredo só escrita — e um ciclo de vida que sobrevive à sessão, que só **consome** o resultado. O que
é de **um** motor só — conta, instalação, teste de modelo, plugins, skills, output style, `.claude/`
do projeto — não mora aqui: mora na extensão dele, abaixo.

- **O que a sessão pergunta** (`SessionConfigurationSource`, porta do `session`, implementada por um
  adapter que chama o `ComposeSessionConfigurationUseCase` daqui): os padrões efetivos e de onde
  vieram, por motor (`agent_defaults`, com a coluna `engine`); os servidores MCP da sessão, quando a
  capacidade existir no motor — hoje só o domínio e o esquema (`mcp_servers`, `mcp_server_secrets`,
  `mcp_project_approvals`, todos com `engine`); o repositório, os casos de uso e as rotas de escrita
  chegam com o [plano 13 · F2](../../plans/13-claude-settings/F2-mcp-servers.md).
- **Trilha antes do efeito**: toda escrita grava o kind `agentSettings.*` (os padrões) ou `mcp.*` (o
  MCP) antes do efeito, e trilha indisponível não grava nada
  ([05-persistence](05-persistence.md#os-fatos-de-conta)). Nenhum kind de auditoria leva nome de
  motor — o `engine` vai no payload, nunca no `kind`
  ([28 · D-10](../../plans/28-agent-neutral-core/decisions.md#f6--extensões-isoladas)).
- **Erros:** `MODEL_NOT_AVAILABLE`, `DEFAULT_MODE_NOT_ALLOWED`, e os de MCP já definidos no domínio
  (`MCP_SERVER_NOT_FOUND`, `MCP_SERVER_NAME_TAKEN`, `MCP_SERVER_CONFIG_INVALID`, `MCP_APPROVAL_STALE`,
  `SERVICE_UNAVAILABLE` — chave dos segredos ausente), e os reusados `INVALID_INPUT`, `FORBIDDEN`,
  `WORKSPACE_*`, `SESSION_LIMIT_REACHED`, `AGENT_UNAVAILABLE`, `AGENT_TIMEOUT`.

#### As rotas HTTP de `agent-settings`

Todas Bearer, escopadas por quem pergunta, sob `/engines/:engine/…`; um motor que esta instalação não
roda é `404`. A pasta (`folder`, absoluta, em search ou corpo, nunca como segmento) passa pelo
`ResolveWorkspaceUseCase` antes de qualquer outra coisa — as recusas dele (`400`, `403`
`WORKSPACE_NOT_ALLOWED`/`FORBIDDEN`, `404` `WORKSPACE_NOT_FOUND`, `422` `WORKSPACE_NOT_A_DIRECTORY`)
valem para toda rota com `folder`, e não se repetem abaixo. **Nenhuma resposta carrega valor de
segredo, token, caminho de credencial nem conteúdo de arquivo de memória** — só metadado.

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /engines/:engine/models?folder=` | `{ version, models: [{ value, displayName, description, resolvedModel, supportsEffort, supportedEffortLevels, supportsAdaptiveThinking }], permissionModes }` — da instalação do motor, nunca de lista no código | `401`, `404`, `429`, `502`, `504` |
| `GET /engines/:engine/defaults?folder=` | `{ effective: { <campo>: { value, from: folder·user·installation, folder? } }, user: {…}, folder: { path, values } \| null }` | `401`, `404` |
| `PUT /engines/:engine/defaults` `{ model?, permissionMode?, effort?, thinking?, outputStyle?, fallbackModel? }` | `200` com o mesmo corpo do `GET`; `null` limpa o campo | `400` (todos os campos em `details[]`), `401`, `404`, `422` `MODEL_NOT_AVAILABLE`/`DEFAULT_MODE_NOT_ALLOWED`, `400` `INVALID_INPUT` (esforço, reserva), `502` `AGENT_UNAVAILABLE` (catálogo fora: recusa, não grava sem validar), `503` (trilha) |
| `PUT /engines/:engine/defaults/folder` `{ folder, …campos }` · `DELETE /engines/:engine/defaults/folder?folder=` | `200` como acima · `204`, também quando não havia | as de cima, e `403` `FORBIDDEN` |
| `GET`/`POST`/`PUT`/`PATCH`/`DELETE /engines/:engine/mcp-servers…`, `/engines/:engine/project-mcp-approvals` | ainda não existem — chegam com o [plano 13 · F2, B-19](../../plans/13-claude-settings/F2-mcp-servers.md#b-19--store-e-segredos-); um motor sem a capacidade `mcp` não as tem | `404` (sem a capacidade) |

As `/claude/{models,defaults,defaults/folder}` de plano 13 responderam, como `v-1`, até a F7 do
plano 28 fechar a janela ([28 · B-47](../../plans/28-agent-neutral-core/F7-e2e.md)): o
`ClaudeLegacyController` que as servia foi removido inteiro.

O `400` é para o que não se entende (tipo errado); o `422`, para o que se entende e é impossível. Os
limites de ritmo do [plano 05](../../plans/05-hardening-operations/README.md) valem quando ele os
estender ao HTTP.

### A extensão `engines/claude`

O que só o Claude tem, acima do adapter do seu `outbound`: a conta, a instalação, o teste de conexão, os
plugins, as preferências de skills e o `.claude/` do projeto ([plano 13](../../plans/13-claude-settings/README.md),
isolado do núcleo pelo [plano 28 · F6](../../plans/28-agent-neutral-core/F6-engine-extensions.md), B-36).
Não é um módulo do catálogo acima — é a extensão de **um** motor, registrada pela composição
(`infrastructure/modules/engines/claude.module.ts`), na forma que [12-engines](../shared/12-engines.md)
descreve para qualquer motor. Output style é da extensão (é do Claude, não de todo motor); plugins,
skills e o `.mcp.json` de projeto chegam com o [plano 13 · F2…F4](../../plans/13-claude-settings/README.md).

- **O que a sessão pergunta** (pela mesma porta `SessionConfigurationSource`, que a composição
  também espalha para a extensão): os plugins (`local`, `skipMcpDiscovery: true`), o plugin sintético
  das skills do usuário e do sistema, e a opção `skills`
  ([ADR-018](../shared/00-decisions.md#adr-018--a-extensão-do-claude-só-entra-pelo-produto)).
- **A sonda** (`InstallationProbe`): uma `query()` que nunca cede prompt e faz uma pergunta,
  `initializationResult()`, com as mesmas opções obrigatórias de toda sessão; ocupa um lugar na
  capacidade (`SESSION_LIMIT_REACHED`) e fecha no `finally`. A sessão viva do chamador na pasta
  responde primeiro, sem sonda. O SDK continua só em `adapter/outbound/engines/claude/`.
- **Trilha antes do efeito**: toda escrita grava o kind `engine.*` antes do efeito, com o `engine` no
  payload — nunca no `kind` ([28 · D-10](../../plans/28-agent-neutral-core/decisions.md#f6--extensões-isoladas)).
  O teste de conexão tem um em voo por chave.
- **A saúde** ([plano 18 · D-17](../../plans/18-logs-and-diagnostics/decisions.md#d-17--ajuste-às-diretivas-do-plano-28)):
  a extensão registra no registro do `diagnostics` um `HealthCheck` com o que só o Claude tem nos
  `details` — versão do SDK, caminho do CLI, `CLAUDE_CONFIG_DIR` resolvido (o vazio é ausente) —, com
  cache por versão do CLI, e o "o que fazer" dos motivos neutros do núcleo (`engines.claude.health.fixInstall`,
  `engines.claude.health.fixLogin`). O check de login é o do plano 13, pelo registro: a última resposta
  da instalação (`ClaudeInstallationCatalog.latest()`, a mesma do `login` de `GET /engines/claude/installation`),
  nunca uma sonda própria — sem resposta ainda, o item do motor fica `ok` com o login desconhecido
  ([18 · D-41](../../plans/18-logs-and-diagnostics/decisions.md#d-39-a-d-52--decididas-na-execução-da-f3)).
  O item é `claude.installation` (`engines.claude.health.installation`): SDK, CLI do SDK, `claude` do
  `PATH` e se difere, e — só para o operador — o diretório do SDK e o `CLAUDE_CONFIG_DIR`.
- **A sonda ativa** ([18 · D-14](../../plans/18-logs-and-diagnostics/decisions.md#d-14--a-sonda-do-claude-o-que-ela-faz-e-quem-a-dispara)):
  um prompt mínimo de verdade, `query()` com `settingSources: ['project']` e o hook `PreToolUse` como
  toda outra, sem tool permitida (é o teste de conexão do plano 13, o `ModelCheck`); só operador, por
  clique, **uma por vez** na instalação (`409` `CONFLICT`, `engines.claude.diagnostics.probeInProgress`),
  com ritmo — três a cada dez minutos na instalação (`429`, `scope: 'claudeProbe'`) —, e
  gravada na trilha como `engine.diagnosticsProbed` — o motor no payload, resultado e duração, nunca o
  texto. A trilha é escrita **depois** da resposta, porque guarda o resultado; trilha fora é `503` e a
  resposta é retida. Uma sonda que não chegou a resposta (sem vaga, CLI que morreu, prazo) é dado:
  `failed` com `reason` `sessionLimit`·`unavailable`·`timeout`
  ([18 · D-40](../../plans/18-logs-and-diagnostics/decisions.md#d-39-a-d-52--decididas-na-execução-da-f3)).
- **Erros:** `PLUGIN_NOT_FOUND`, `PLUGIN_PATH_INVALID`, `PLUGIN_MARKETPLACE_NOT_ALLOWED`,
  `PLUGIN_SOURCE_UNAVAILABLE`, e os reusados `WORKSPACE_*`, `SESSION_LIMIT_REACHED`,
  `AGENT_UNAVAILABLE`, `AGENT_TIMEOUT`, `SERVICE_UNAVAILABLE`, `CONFLICT` e `RATE_LIMITED` (a sonda) e
  `FORBIDDEN` (`diagnostics.error.operatorRequired`, a sonda pedida por quem não é operador).

#### As rotas HTTP de `engines/claude`

Mesma disciplina de `agent-settings` acima (Bearer, `folder` pelo `ResolveWorkspaceUseCase`, nenhum
segredo na resposta), sob `/engines/claude/…`.

| Rota | Resposta | Recusas |
|---|---|---|
| `GET /engines/claude/account?refresh=` | `{ state: ready·loginRequired, provider, plan, organization, email, tokenSource, apiKeySource }` — das fontes de credencial, só o **nome**; `refresh=true` ignora o cache curto da conta | `401`, `429` `SESSION_LIMIT_REACHED`, `502`, `504` |
| `GET /engines/claude/usage/rate-limits` | `{ applicable, windows: [{ kind, status, utilizationPercent, resetsAt, observedAt, displayName? }] }` — as janelas de limite da conta desta máquina, para todo usuário autenticado, sem pasta ([16 · D-09](../../plans/16-usage-and-cost/decisions.md#d-09--limites-de-uso-da-conta-fonte-transporte-e-quem-vê)). Duas fontes gravam a última leitura de cada janela em `claude_rate_limits`, que sobrevive a reinício: o `rate_limit_event` de uma sessão viva e o probe de uso (cache de 30 s, um em voo). `applicable: false` quando a conta não tem limite de plano (chave de API, Bedrock, Vertex) | `401` |
| `GET /engines/claude/installation` | `{ agentSdk, bundledCli, pathCli: { version, differs }, configDir: { path, fromEnvironment }, login, lastModelCheck }` — cada versão `{ version, reason }`, `null` com o motivo, **nunca** `5xx` porque o CLI não respondeu | `401` |
| `POST /engines/claude/diagnostics/probe` | `200` `{ result: ok·notLoggedIn·rateLimited·failed, model, latencyMs, costUsd, reason, at }` (`DiagnosticsProbeOutcome`, a mesma forma do teste de modelo logo abaixo, nomeada de novo e não declarada duas vezes) — a sonda ativa do [plano 18](../../plans/18-logs-and-diagnostics/F3-health-screen.md#b-26--os-checks-dos-motores-e-os-do-claude-com-a-sonda-ativa-); o resultado é dado da resposta, nunca erro | `401`, `403` `FORBIDDEN` (não é operador), `409` `CONFLICT` (outra em curso), `429` `RATE_LIMITED` (`scope: 'claudeProbe'`), `503` (trilha) |
| `POST /engines/claude/diagnostics/model-check` `{ model? }` | `200` `{ result: ok·notLoggedIn·rateLimited·failed, model, latencyMs, costUsd, reason? }` — o diagnóstico rodou; um em voo por usuário, o segundo recebe o resultado do primeiro | `400`, `401`, `422` `MODEL_NOT_AVAILABLE`, `429`, `502` (o CLI morreu), `504` (não respondeu no prazo) |
| `GET /engines/claude/output-style?folder=` · `PUT /engines/claude/output-style` `{ outputStyle }` | `{ effective, user, folder }`, como os padrões · `200` com o mesmo corpo | `401`, `400`/`422` |
| `PUT`/`DELETE /engines/claude/output-style/folder` | `200`/`204` | `401`, `403` `FORBIDDEN` |
| `GET /engines/claude/plugins/marketplaces/:name` | `{ name, plugins: [{ name, description, supported, sourceType, repository, path, pin, unsupportedKind }] }` — o catálogo do marketplace declarado, clonado na hora ([13 · B-47](../../plans/13-claude-settings/F2-mcp-servers.md)), com a origem de cada entrada ([29 · B-01](../../plans/29-marketplace-external-sources/F0-contract.md)): `marketplace` (pasta do próprio repositório), `git` (outro repositório, com `repository`, `path` e `pin` — o `sha` do catálogo, senão o `ref`) ou `unsupported` (`unsupportedKind`: o tipo do catálogo — `npm`, `pip`, `command`… —, `blockedUrl` quando o esquema do endereço não está em `RC_PLUGIN_SOURCE_SCHEMES`, ou `unknown`). `supported` é `sourceType !== 'unsupported'` | `401`, `404` `PLUGIN_MARKETPLACE_NOT_ALLOWED`, `502` `PLUGIN_SOURCE_UNAVAILABLE` |
| `POST /engines/claude/plugins/marketplace` `{ marketplace, plugin }` · `GET`/`POST /engines/claude/plugins/:id/update` | o plugin instalado, ou a checagem e a aplicação da atualização. Uma entrada `git` é buscada pelo backend — `git init` + `fetch --depth 1` do `sha` (senão do `ref`, senão do `HEAD`) num diretório próprio, com `GIT_ALLOW_PROTOCOL` igual a `RC_PLUGIN_SOURCE_SCHEMES` e a URL depois de `--` —, nunca `claude plugin install`; o commit gravado segue o do marketplace, e a trilha diz o repositório e o commit de origem ([29 · D-03, D-04](../../plans/29-marketplace-external-sources/decisions.md#f1--backend)). A atualização acha a entrada pelo nome do catálogo | `401`, `404`, `422` `PLUGIN_PATH_INVALID` (tipo não suportado, endereço recusado, pasta fora do repositório), `502` `PLUGIN_SOURCE_UNAVAILABLE` |
| as demais de `/engines/claude/{plugins,skills,project-config}…` | as do [plano 13 · F2…F4](../../plans/13-claude-settings/README.md) | — |

As `/claude/{account,installation,diagnostics/model-check}` responderam, como `v-1`, até a F7 do
plano 28 fechar a janela ([28 · B-47](../../plans/28-agent-neutral-core/F7-e2e.md)): a rota dupla saiu
de `ClaudeController`, que hoje responde só em `/engines/claude/…`.

### `usage`

Uso e custo por turno, os agregados, o export e os orçamentos ([plano 16](../../plans/16-usage-and-cost/README.md)).
Neutro: nenhum nome de motor, nenhum campo de SDK. O que cada turno usou chega pronto do adapter do
motor — no Claude, a diferença entre os acumulados de `modelUsage` de dois `result` consecutivos
([04a · Uso e custo](04a-claude.md#uso-e-custo--o-que-o-result-diz)) — nas categorias do `usage`
canônico, com o custo em nano-dólares só quando o motor anuncia `cost: 'usd'`, a base do custo
(`exact`·`reset`·`zeroed`·`baselineUnknown`) e uma linha de base **opaca** (`engine_baseline`) que o
núcleo guarda e devolve sem ler.

- **Captura**: o adapter do motor entrega o turno pela callback `onTurnUsage` do início da sessão (fora
  do contrato WS); o `session` repassa ao `UsageRecorder` com dono, pasta e conversa. Falha ao gravar
  é `error` no log com o `turnId`, e o `turn.completed` sai assim mesmo (S-25).
- **Gravação**: o turno e as linhas por modelo numa transação, `ON CONFLICT (turn_id) DO NOTHING` — a
  reentrega não duplica nem reavalia orçamento (S-27). Sem contador: a soma é feita na leitura
  ([D-06](../../plans/16-usage-and-cost/decisions.md#d-06--agregar-na-leitura-ou-manter-um-acumulado)).
- **Leitura**: sempre pelo `user_id` do token; nenhum parâmetro escolhe o dono (S-40). Dia, semana e
  mês no fuso pedido ou na preferência do usuário; o turno pertence ao dia do seu `completed_at`.
- **Orçamentos**: por usuário ou por pasta (a pasta e as subpastas, por segmento), diários ou mensais,
  em US$ (só turnos de motor com `cost: 'usd'`) ou em tokens; limiares que alertam uma vez por período
  (`UNIQUE (budget_id, period_start, threshold)`); `block` recusa novos turnos a partir de 100 %
  (`USAGE_BUDGET_EXCEEDED`, `429` com `Retry-After` até a virada). O turno que cruzou termina e o
  prompt já aceito roda: é **limite suave** — o teto rígido continua o `maxBudgetUsd` por sessão.
- **Retenção**: `UsagePurgeJob` remove turnos além de `RC_USAGE_RETENTION_DAYS` (padrão 90,
  [D-07](../../plans/16-usage-and-cost/decisions.md#d-07--retenção)), em lotes; nunca toca orçamento,
  alerta do período corrente nem configuração.

#### As rotas HTTP de `usage`

Bearer em tudo; o usuário sai do token, nunca do parâmetro. Tipos gerados em
`packages/contracts/schema/http/usage-*.schema.json`.

| Rota | Devolve | Recusas |
|---|---|---|
| `GET /usage/summary?from&to&tz&model&folder` | totais do período e os cartões hoje / 7 dias / mês, cada um com o período anterior equivalente | `400`, `401`, `422` `USAGE_RANGE_TOO_LONG` |
| `GET /usage/timeseries?from&to&tz&granularity&model&folder` | baldes `day`·`week`·`month` empilhados por modelo (os maiores e "outros"), o dia sem uso com zero | `400`, `401`, `422` |
| `GET /usage/breakdown?dimension&from&to&tz&model&folder&q&sort&order&cursor&limit` | linhas por `folder`·`session`·`conversation`·`model`, cursor opaco | `400`, `401`, `422` |
| `GET /usage/sessions/:sessionId` · `GET /usage/conversations/:engine/:conversationId` | o detalhe com os turnos paginados; a conversa é sempre `{ engine, id }` | `401`, `403` `FORBIDDEN`, `404` `NOT_FOUND` |
| `GET /usage/facets?from&to` | os modelos e as pastas dos turnos do usuário no período | `400`, `401` |
| `GET /usage/export.csv?level&…filtros` | CSV RFC 4180, UTF-8 com BOM, por turno ou por dia, em stream ([D-10](../../plans/16-usage-and-cost/decisions.md#d-10--formato-teto-e-trilha-do-export)) | `400`, `401`, `422` `USAGE_EXPORT_TOO_LARGE` |
| `GET` · `PUT /usage/settings` | o fuso (IANA, conferido contra o Postgres) e a taxa manual opcional | `400` `INVALID_INPUT`, `401` |
| `GET` · `POST /usage/budgets`, `PATCH` · `DELETE /usage/budgets/:budgetId`, `GET /usage/budgets/status` | os orçamentos e o estado de cada um no período corrente | `400`, `401`, `403` `FORBIDDEN`/`WORKSPACE_NOT_ALLOWED`, `404` `USAGE_BUDGET_NOT_FOUND`/`WORKSPACE_NOT_FOUND`, `409` `USAGE_BUDGET_CONFLICT`, `503` (trilha) |
| `GET /usage/alerts?since` · `POST /usage/alerts/:alertId/seen` | os alertas de orçamento para o centro de notificações; visto é do dono, em todo aparelho | `401`, `404` `NOT_FOUND` |

`session.prompt` e `session.start` ganham `USAGE_BUDGET_EXCEEDED` (`429`) e, com o banco de uso fora
e orçamento bloqueante, `SERVICE_UNAVAILABLE` (`503`) entre as recusas
([05-websocket-protocol](../shared/05-websocket-protocol.md)).

### `terminal`

O shell de verdade na pasta aberta ([plano 12](../../plans/12-integrated-terminal/README.md),
[ADR-017](../shared/00-decisions.md#adr-017--existe-um-terminal-fora-do-modelo-de-permissão-com-travas)).
Fora do `canUseTool`, da allowlist (além do `cwd`) e da trilha por comando — e diz isso.

- **Quem abre:** `TerminalPolicy` compõe o interruptor do arquivo da allowlist, a origem web (`azp`,
  sem `installId`) e o step-up (`auth_time` dentro da janela), nessa ordem. O step-up guarda abrir e
  reanexar, não a vida de um shell aberto.
- **Ordem do `terminal.open`:** guardas → dimensões → reserva da vaga (síncrona) → pasta
  (`ResolveWorkspaceUseCase`) → perfil (`ResolveTerminalProfileUseCase`) → `terminal.opened` na trilha →
  spawn. Spawn que falha fecha a trilha com `spawnFailed` e não deixa entrada no registro.
- **Perfis** (B-14, D-13): o shell da conta, os de `/etc/shells` que existem e são executáveis (um por
  executável real) e os personalizados do usuário em `terminal_settings` — validados ao salvar e de
  novo ao abrir. Sem `profile`, o padrão do usuário; padrão que sumiu cai no shell da conta, e o
  `terminal.opened` diz qual valeu. `GET|PUT /terminals/profiles` (Bearer); `PUT` inválido é
  `INVALID_INPUT` (`terminal.error.profileInvalid`) com cada campo em `details[]`. Sem variáveis de
  ambiente por perfil.
- **Shell integration** (B-15, D-12): bash por `--init-file`, zsh por `ZDOTDIR`, fish por
  `XDG_DATA_DIRS`, com scripts nossos em `adapter/outbound/terminal/shell-integration/` que leem os do
  usuário primeiro; desligável por usuário; outro shell abre sem ela. O backend nunca lê nem loga as
  sequências OSC 633: seguem no `terminal.output` como qualquer byte, e servem só à tela.
- **Ambiente:** `terminalEnvironment` (lista de permissão) monta o `env` de todo spawn — o único lugar,
  verificado pela regra `pty-env-must-be-filtered`. O shell é de login e relê o perfil do usuário.
- **Fluxo:** saída coalescida por janela, com teto por frame; acima da marca alta do `bufferedAmount`
  do socket o PTY pausa **e** o coalescedor segura o que já leu, até a marca baixa.
- **Trilha:** abrir, reanexar (de outra connection) e fechar, com o endereço do socket e contagens de
  bytes — nunca o que foi digitado nem a saída (D-03). Recusa vai para o log em `warn`, não para a
  trilha.
- **Vida:** carência sem quem veja, TTL sem entrada humana, recarga que tira o usuário, shutdown e
  varredura de órfãos pela marca do terminal (B-11) — nenhum shell sem dono.

### `audit`

- **Duas tabelas, não uma.** `audit_entries` é moldada em torno de **uma invocação** — uma sessão,
  um nome de tool, um input exato —, e nenhuma das três colunas tem valor honesto para "este
  celular foi aprovado". Os fatos de conta que o
  [08-authentication](../shared/08-authentication.md#logging) manda registrar moram em
  `audit_events` — e com eles conceder e revogar uma regra de permissão (`permission.ruleGranted`,
  `permission.ruleRevoked`), que é autorização antecipada do mesmo peso — e retomar uma conversa
  (`session.resumed`, `session.forked`), desfazer arquivos (`session.filesRewound`) e a escrita da
  pessoa nos arquivos (`file.created`, `file.written`, `file.moved`, `file.copied`, `file.deleted`,
  `file.failed` — [ADR-015](../shared/00-decisions.md#adr-015--o-humano-escreve-no-disco-pela-web)) e
  abrir, reanexar e fechar um terminal (`terminal.opened`, `terminal.attached`, `terminal.closed` —
  [plano 12 · D-03](../../plans/12-integrated-terminal/decisions.md#d-03--o-que-a-trilha-grava), nunca
  uma tecla) — e mudar o nível do backend e exportar o log dele (`diagnostics.logLevelChanged`,
  `diagnostics.logsExported` — [plano 18 · B-06](../../plans/18-logs-and-diagnostics/F0-contract.md#b-06--catálogo-de-erros-motivos-de-check-e-trilha-),
  nunca uma linha de log) e a sonda ativa de um motor (`engine.diagnosticsProbed`, da extensão, com o
  motor no payload) —, tabela irmã com a mesma disciplina: `seq` que ordena enquanto `at` filtra, ULID
  cunhado pelo domínio, e trigger que recusa `UPDATE` sempre e `DELETE` dentro do piso de 90 dias.
  Alargar a primeira com colunas anuláveis transformaria cada `NOT NULL` dela em talvez, justo na
  tabela cuja razão de existir é poder ser confiada.
- **Falha ao escrever um fato de conta não é graduada.** Ela propaga, e a operação que a causou
  falha junto. O tratamento graduado existe para que um soluço do banco não custe a sessão de
  ninguém; aprovar um device é **um** clique deliberado, e responder "feito" para uma aprovação
  que ninguém consegue prestar contas depois é o pior dos dois resultados.
- **Fonte dos eventos de tool:** o hook **`PreToolUse`**, não o `canUseTool`. O hook dispara para
  **toda** invocação de tool; o `canUseTool` só para o que exige humano. Medido em spike: 6
  tool calls → 6 hooks → 2 `canUseTool`. Ancorar aqui é o que impede a trilha de perder toda
  leitura de arquivo. Ver [ADR-011](../shared/00-decisions.md#adr-011--settingsources-project-obrigatório-e-auditoria-ancorada-no-hook-pretooluse).
- **Regras:** append-only, sem update, sem delete; registra `who`, `what`, `when`, `where`
  (device/IP), `input` exato da tool e a `decision`; falha de escrita de auditoria é `error`
  e **bloqueia** a autorização — sem trilha, não autoriza
- **Falha de escrita não derruba a sessão na primeira vez.** A primeira nega a tool, loga `error`
  e emite evento de erro na UI, com a sessão viva — um blip de rede ou um restart de container
  não pode custar o trabalho de ninguém. A **segunda falha consecutiva** encerra a sessão, com
  motivo explícito; uma escrita bem-sucedida zera o contador. Evita os dois extremos: a sessão
  zumbi, em que nada passa e o usuário fica tentando, e a morte por soluço.
- **Escopo de leitura:** cada usuário lê a própria trilha. Trilha de outro responde `403`: existe,
  e não é sua ([01 · D-17](../../plans/01-live-session/decisions.md#d-17--usar-o-código-http-que-cada-coisa-é)).
  Como a consulta é sempre escopada por quem pergunta, "trilha de outro" é o **filtro pela sessão de
  outra pessoa** — a sessão cujas entradas são todas de outro usuário. Sessão sem nenhuma entrada é
  página vazia: nada diz de quem ela é ([03 · D-17](../../plans/03-rules-and-audit/decisions.md#d-17--a-trilha-de-outro-é-a-sessão-de-outro)).
- **A leitura é um módulo Nest à parte** (`AuditQueryModule`), com portas próprias
  (`AuditTrailReader`, `AuditEventReader`) e os controllers: nenhum módulo que escreve na trilha
  recebe como lê-la, e o `AuditModule` continua exportando só os dois use cases de escrita.
- **HTTP — `GET /audit-events`** (Bearer) — os fatos de conta, e entre eles a escrita da pessoa nos
  arquivos (`file.*`, [07 · D-13](../../plans/07-explorer-and-editor/decisions.md#d-13--onde-os-fatos-de-arquivo-aparecem-na-trilha)).
  Filtrado **sempre** por quem pergunta — não há pedido que aponte para os fatos de outro, e por isso
  não há `403`: quem não tem fatos recebe página vazia. `kind` é prefixo (`file.` são todos os de
  arquivo; `file.written`, só os salvamentos), letras e pontos apenas; `cursor` opaco e `limit` de 1 a
  100 (default 50); keyset descendente sobre `seq`, no índice `(user_id, seq DESC)` que a tabela já
  tem. `200` `{ events[{ id, kind, subjectId, subjectLabel, details, at }], nextCursor }`, `400`
  `INVALID_INPUT` para cursor, `limit` ou `kind` fora do formato. O redesenho da tela é do
  [plano 14](../../plans/14-audit-explained/README.md), que absorve esta leitura em vez de escrever
  outra.
- **HTTP — `GET /audit-entries`** (Bearer). Filtros opcionais `sessionId`, `toolName`, `decision`
  (`recorded`/`allowed`/`denied`), `ruleId` (as entradas que aquela regra respondeu — pela
  tela de regras, [15 · B-01](../../plans/15-rules-management/F0-contract.md#b-01--backend03-modulesmd-a-superfície-nova-do-módulo-permission-),
  sobre o índice parcial `(user_id, rule_id, seq DESC) WHERE rule_id IS NOT NULL`), `from` (incluído)
  e `to` (excluído), em ISO 8601 com offset; `cursor` opaco e `limit` de 1 a 100 (default 50).

  | Status | Quando |
  |---|---|
  | `200` `{ entries: [...], nextCursor }` | uma página, mais nova primeiro; `nextCursor: null` na última |
  | `400` `INVALID_INPUT` | período que termina antes de começar, cursor malformado, `limit` fora dos limites, `sessionId` que não é um |
  | `403` `FORBIDDEN` (`audit.error.forbidden`) | a sessão filtrada é de outra pessoa |

  A entrada tem `id`, `sessionId`, `toolUseId`, `toolName`, `input`, `decision`, `at`, `traceId` e
  `verdict` — `null` numa `recorded`, e `{ requestId, auto, ruleId, scope, resolvedBy, resolvedFrom }`
  numa decisão. A entrada guarda também **qual aparelho** respondeu (`resolved_by_device_id`,
  [17 · D-08](../../plans/17-devices/decisions.md#d-08--histórico-do-aparelho)): é o
  `permission` que o resolve do `installId` da connection, pelo `ResolveDeviceUseCase` do `auth`; o
  histórico do aparelho filtra por ele (`AuditTrailFilter.resolvedByDeviceId`), e esta rota não o
  expõe — a tela da trilha é do [plano 14](../../plans/14-audit-explained/README.md). O veredito é **gravado com a entrada**, não juntado de `permission_requests` na
  leitura ([03 · D-15](../../plans/03-rules-and-audit/decisions.md#d-15--a-correlação-nasce-com-a-entrada)).
  O `traceId` é o do turno, para o hook e para a regra, e o da resposta, para a decisão humana
  ([03 · D-16](../../plans/03-rules-and-audit/decisions.md#d-16--o-traceid-é-o-do-turno)).
- **Ordenação e paginação:** cursor **keyset descendente** sobre `seq`, o sequencial próprio da
  tabela; `at` é coluna de **filtro**, nunca de ordenação. Timestamp ordena mal por dois motivos
  independentes — empate no mesmo milissegundo e relógio da máquina ajustado para trás —, e o
  sentido descendente é o que fecha o terceiro: escrita nova só entra **acima** da janela já
  lida, nunca dentro dela. Ascendente pularia linha, porque transação com `seq` menor pode
  commitar depois de uma maior. Os índices seguem a ordenação: `(user_id, seq DESC)` e
  `(session_id, seq DESC)`.
- **O desfecho de cada invocação** ([plano 14](../../plans/14-audit-explained/README.md), D-01). A
  linha `concluded` da invocação diz como ela terminou — `succeeded`, `failed`, `interrupted` ou
  `refused` —, com a duração e o código de saída, **nunca** a saída da tool. Quem a entrega é o adapter
  do motor, no desfecho canônico (`ToolOutcome`: status, duração, código de saída); o núcleo nunca vê um
  hook. No Claude ([discovery 01 §15](../../discovery/01-descoberta-claude-agent-sdk.md#15--o-desfecho-de-cada-invocação-2026-12-05)):
  `PostToolUse` → `succeeded`; `PostToolUseFailure` → `failed`, ou `interrupted` com `is_interrupt`, e o
  código de saída do prefixo exato `Exit code N` do `error`, cujo texto é descartado;
  `system/permission_denied` do stream (o `deny` de projeto, que não dispara hook de desfecho) e o hook
  `PermissionDenied` → `refused`; o `interrupt()` da sessão → `interrupted` para cada invocação já
  autorizada e sem desfecho, porque o CLI não dispara hook nenhum. Gravar o desfecho **registra e nunca
  recusa**, e nunca derruba a sessão: a tool já rodou. A falha loga `error`, e o item aparece com
  "desfecho não registrado". O dono de uma sessão que acabou de encerrar sai da própria linha `recorded`.
  Porta do lado de `session`: `ToolOutcomeRecorder`, ao lado do `ToolInvocationRecorder`.
- **O vínculo** (D-04): a linha `recorded`, a de desfecho e a de decisão gravam a pasta, a conversa
  (`engine` + `conversation_id`) e o turno (`prompt_id`) em que nasceram; a `recorded` grava
  `tracks_outcome = true`. A linha de decisão grava também o IP da conexão que respondeu — pelo endereço
  TCP, e o `X-Forwarded-For` só quando o salto anterior é um proxy declarado em `RC_TRUSTED_PROXIES`
  (D-06). O título da conversa **não** é gravado: é lido na hora, pela porta de `transcript`.
- **A invocação como unidade** (D-02, D-05). A leitura nova não devolve linhas: devolve **invocações**,
  as linhas de `(session_id, tool_use_id)` juntas — linha sem `tool_use_id` é uma invocação sozinha. A
  âncora é a linha mais antiga que restou da invocação (a `recorded`, ou o que a retenção deixou), e o
  estado é **derivado** na leitura:

  | Eixo | Estados |
  |---|---|
  | decisão | `notAsked` (sem pergunta) · `awaiting` (pergunta pendente agora) · `allowed` · `denied` |
  | desfecho | `succeeded` · `failed` · `interrupted` · `refused` (da linha `concluded`) · `notRun` (negada, sem desfecho) · `running` (sessão viva) · `notConcluded` (sessão encerrada antes do desfecho) · `notRecorded` (anterior à versão que grava o desfecho: `tracks_outcome` nulo) |

  "Viva ou não" e "pergunta pendente" vêm de uma porta para `session` (`LiveSessionLookup`), nunca de
  ler o registro de outro módulo por dentro — é o único caminho que acerta depois de um crash, quando
  ninguém pôde gravar nada. A história da invocação sai na ordem lógica (registrada → decidida →
  concluída), mesmo quando o desfecho chega antes da linha de decisão.
- **A linha do tempo** (D-03): invocações e fatos de conta numa lista só, intercalados por momento,
  com um cursor composto — o menor `seq` consumido de cada tabela. Cada metade continua sendo keyset da
  sua tabela, então nada repete nem some; com relógio ajustado para trás, o que pode inverter é a ordem
  de **apresentação** entre as duas fontes. Filtro que só invocações têm tira os eventos sozinho.
- **Ordenar** (D-11): por momento (descendente, o padrão, ou ascendente), duração, `kind` e pasta. O
  cursor é keyset `(chave, seq)` sob um **teto de `seq`** que a primeira página fixa e o cursor carrega:
  as páginas seguintes só leem até ele, e a leitura é um retrato — escrita nova não entra no meio da
  janela lida, chega pelo stream de trilha. Invocação sem a chave (sem desfecho, logo sem duração;
  entrada antiga sem pasta) vai para o fim, nos dois sentidos. Ordenar por chave que só invocações têm
  tira os eventos; momento ascendente os mantém. Cursor de uma ordenação reenviado com outra é
  `INVALID_INPUT`.
- **Tipo de evento novo** (B-06). Todo `kind` de `audit_events` é `<módulo>.<fato no passado>`, e
  **nenhum** tem nome de motor — o de uma extensão é `engine.*`, com o motor no `details`. `details`
  nunca leva conteúdo de arquivo, mensagem da conversa, tecla digitada nem segredo. E todo kind novo traz,
  **na mesma entrega**, a explicação dele no registro de tipos do web (frase, ícone, vínculo): um teste
  compara `AUDIT_EVENT_KINDS` do domínio com o registro e reprova o kind sem explicação. Tipo que a
  versão não conhece aparece cru, com "esta versão não sabe explicar este tipo" — nunca some.
- **HTTP — a trilha explicada** (Bearer; [plano 14](../../plans/14-audit-explained/F0-contract.md#b-03--contrato-http-das-rotas-novas-)).
  Todas no `AuditQueryModule`, cada uma com schema em `packages/contracts/schema/http/`. Os filtros da
  linha do tempo são os mesmos em todas que os aceitam: `types` (`invocations`, `events`, separados por
  vírgula; os dois por padrão), `sessionId`, `folder`, `kind`, `tool` (o nome nativo, opaco, comparado
  por igualdade), `decision` (`notAsked`, `allowed`, `denied`), `outcome` (`succeeded`, `failed`,
  `interrupted`, `refused`, `none`), `q` (3 a 200 caracteres, literal), `from` (incluído), `to`
  (excluído), `toolUseId`, `ruleId` (as invocações que a regra respondeu — o "ver na trilha" da tela de
  regras). Filtro que só invocações têm (`kind`, `tool`, `decision`, `outcome`, `q`, `toolUseId`,
  `ruleId`) tira os eventos; ordenar pela duração usa o `at` da linha de desfecho para o período.

  | Rota | `200` | Erros |
  |---|---|---|
  | `GET /audit/timeline` | `{ items[{ type, invocation?, event? }], nextCursor, head }` — mais o `sort` (`moment`·`duration`·`kind`·`folder`), `order` (`desc`·`asc`), `cursor` opaco e `limit` 1…100 (50); `head` é o ponto de onde o stream de trilha segue | `400` `INVALID_INPUT` (filtro, cursor, cursor de outra ordenação, `q` curto); `403` `FORBIDDEN` (sessão de outra pessoa) |
  | `GET /audit/invocations/:id` | `{ invocation, steps[], links }` — `:id` é o ULID de qualquer linha da invocação | `400` id que não é ULID; `403`; `404` `AUDIT_ENTRY_NOT_FOUND`; `410` `AUDIT_ENTRY_PURGED` (D-07) |
  | `GET /audit/invocations?sessionId&toolUseId` | o mesmo detalhe, pelo par — o que o "ver na trilha" usa | `400`; `403`; `404` (o par ainda não gravado) |
  | `GET /audit/events/:id` | `{ event }` | os mesmos `400`/`403`/`404`/`410` |
  | `GET /audit/summary` | `{ total, byDecision, byOutcome, running, byKind[], byFolder[], oldestAvailable, lastPurgeAt }` — só invocações, as mesmas que a lista traria com o mesmo filtro; nunca contagem de purga | `400`; `403` |
  | `GET /audit/facets` | `{ sessions[{ sessionId, folder, title, conversation, firstAt, lastAt, count }], kinds[{ kind, count, tools[] }], folders[] }` — título lido do `transcript`; motor fora, sem título e sem erro | `400` |
  | `GET /audit/invocations/:id/diff` | o diff de uma invocação `file.*`, na forma de `GET /sessions/:id/tools/:toolUseId/diff` | os do detalhe |
  | `GET /audit/export` | o recorte como arquivo — `format=jsonl\|csv` e os filtros da linha do tempo; até 10 000 invocações, o input pela lista de permissão da tela, CSV neutralizado, `audit.exported` gravado antes do primeiro byte ([ADR-026](../shared/00-decisions.md#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte)) | `400`; `403`; `422` `AUDIT_EXPORT_TOO_LARGE` (`params.limit`, `params.count`); `500` `audit.error.unavailable` quando a trilha não grava |
  | `GET/POST/PATCH/DELETE /audit/views` | as visões salvas do usuário, fora da trilha (D-10) | `404` `AUDIT_VIEW_NOT_FOUND`; `409` `AUDIT_VIEW_NAME_TAKEN`; `422` `AUDIT_VIEW_LIMIT_REACHED`; `403` |

  `404` contra `410` (D-07): o ULID diz o momento em que a entrada foi cunhada; anterior ao maior
  `cutoff` já purgado daquela trilha, é `410` — existiu e a retenção a levou —, senão `404`. A resposta
  nunca diz **quantas** linhas a purga levou: `audit_purges` é da máquina inteira.
- **O stream de trilha** (D-12): `audit.follow` no WebSocket, fora das sessões, escopado pelo usuário
  do token — o quadro é só o aviso (`seq` e tipo), e a tela busca pela rota da lista. Ver
  [05-websocket-protocol](../shared/05-websocket-protocol.md#a-trilha-ao-vivo--audit).
- **A leitura consulta dois módulos**, por portas próprias e só de leitura: `transcript`
  (`ConversationTitleLookup`, o título) e `session` (`LiveSessionLookup`, a sessão viva e a pergunta
  pendente). `audit` continua **write-only para os outros**: ninguém que escreve recebe como ler.
- **A consulta nunca devolve conteúdo de arquivo** lido pela tool de leitura — a trilha guarda o
  caminho e a janela, e é isso que sai. É uma lista de permissão, não de negação, decidida pelo `kind`
  e nunca pelo nome da ferramenta (`disclosedInput`): de um `file.read` saem só o `subject` (os
  caminhos) e a janela que o adapter normaliza. Toda outra tool sai com o `input` exato. Vale em toda
  rota — `/audit-entries`, a linha do tempo, o detalhe, a busca e a exportação.
- **Retenção:** piso de **90 dias**, e o piso vive na trigger da tabela, não na intenção do
  código — ver [persistência](05-persistence.md#a-trilha-de-auditoria). A janela efetiva vem de
  configuração e só pode ser ≥ piso; valor abaixo **impede o processo de subir**.
- **Purga:** um job interno do backend, em intervalo configurado, apagando **por janela de
  tempo** e em lote — sem bloquear a escrita da trilha, que bloquearia a autorização. O
  subcomando manual chama a **mesma rotina de aplicação**, não uma segunda implementação, e a
  rotina roda sob advisory lock: duas purgas simultâneas sobre a mesma janela perdem lote. A
  purga é **ela mesma auditada** — janela, contagem e quem disparou (`job` ou `cli`). Operação
  que apaga trilha sem deixar rastro é o buraco óbvio do desenho.
- O job é desligável **por configuração, nunca por acidente**: desligado, o backend loga em
  `warn` no boot que a retenção passou a depender de alguém rodar o comando. Ligado, roda um minuto
  depois do boot e daí a cada intervalo ([03 · D-22](../../plans/03-rules-and-audit/decisions.md#d-22--o-job-o-botão-de-desligar-e-o-que-o-comando-lê)).
- **O que a purga varre:** as duas trilhas, `audit_entries` e `audit_events`, com a mesma janela e
  independentes — um lote recusado numa não impede a outra
  ([03 · D-20](../../plans/03-rules-and-audit/decisions.md#d-20--a-trilha-são-as-duas-tabelas)).
- **Como a purga se registra:** em `audit_purges`, uma linha por lote — execução, quem disparou,
  trilha, janela e contagem —, **gravada na mesma instrução que apaga o lote**: ou as linhas saem e o
  registro entra, ou nenhum dos dois. Lote que não apaga nada não deixa linha
  ([03 · D-19](../../plans/03-rules-and-audit/decisions.md#d-19--a-purga-se-registra-na-mesma-instrução-que-apaga)).
- **A porta própria:** `AuditRetentionStore`, ligada à purga e a nada mais — nem o repositório de
  escrita nem o leitor da trilha ganham como apagar. O job vive no `AuditModule`, que continua
  exportando só os dois use cases de escrita; `pnpm db purge` monta a mesma rotina pela mesma função
  (`createAuditPurge`).

---

### `installation-settings`

A seção "Variáveis de ambiente" da configuração ([ADR-033](../shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou),
[14-installation-settings](../shared/14-installation-settings.md)).

- **A subida:** `bootInstallation` (em `infrastructure/config/installation-settings/`) lê o
  `--set`/`--env-only` do `process.argv`, o ambiente de todas as variáveis do catálogo e as linhas da
  tabela por um cliente `pg` próprio, e resolve a precedência — linha de comando > banco > ambiente >
  padrão do código —, descartando as linhas que o validador recusa. O `APP_CONFIG` nasce dessa
  resolução, e a extensão do motor lê as suas variáveis dela (nunca do `process.env` direto).
- **O catálogo:** `catalog-lines.ts` (núcleo) e a declaração `settings` de cada `EngineEnvironment`
  dizem a classe, o motivo de `file` e o segredo; o tipo, os limites e o padrão vêm do próprio esquema
  zod, por introspecção.
- **Valer na hora:** `LiveSettings.applyRuntime` refaz a configuração com os valores de subida das
  `restart` e os atuais das `runtime`, e reescreve no **mesmo** objeto só as folhas que mudaram. Todo
  consumidor de uma `runtime` lê a folha quando começa algo — um objeto da configuração, um getter ou
  uma função —, nunca um número copiado no construtor.

| Rota | Resposta | Erros |
|---|---|---|
| `GET /installation-settings` | `200` `InstallationSettings` — todos leem, `canEdit` para o operador | `401` |
| `PUT /installation-settings/:key` `{ value }` + `If-Match` | `200` `InstallationSetting` | `400`, `401`, `403`, `404`, `412`, `422`, `428`, `503` |
| `DELETE /installation-settings/:key` + `If-Match` | `200` `InstallationSetting`, já no ambiente; sem linha, `200` sem gravar | `401`, `403`, `404`, `412`, `422`, `428`, `503` |

## Criando um módulo novo

1. Ele tem **linguagem própria** e invariantes próprias? Se não, é submódulo de um existente.
2. Crie a fatia nas quatro camadas, mesmo que `domain/<x>/` comece pequeno.
3. Declare os barris `domain/<x>/index.ts` e `application/<x>/index.ts` com a superfície mínima.
4. Registre aqui, no catálogo e no diagrama de fronteiras.
5. Cadastre os erros no [catálogo de erros](../shared/04-errors-and-http.md).
6. Confira que não criou ciclo — `pnpm lint` reprova.

Módulo que nasce só com pasta em `adapter/` e nada em `domain/` provavelmente não é módulo:
é um adapter de um módulo existente.
