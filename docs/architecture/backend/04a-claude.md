# Anexo do motor Claude — o Agent SDK

O que é do Claude na [integração com um agente de código](04-engine-integration.md): o adapter que
implementa a `AgentEnginePort` sobre o Agent SDK. O documento mais denso do backend. Leia junto com a
[descoberta do SDK](../../discovery/01-descoberta-claude-agent-sdk.md), que tem a superfície da API
verificada.

Voltar para o [índice do backend](README.md).

---

## Onde isso mora

**Todo** contato com `@anthropic-ai/claude-agent-sdk` acontece em um único lugar:

```
src/adapter/outbound/engines/claude/      a extensão do Claude (ADR-025), desde a F1 do plano 28
├── agent-sdk.adapter.ts          implementa AgentEnginePort
├── session-runner.ts             1 sessão = 1 query() = 1 subprocesso
├── input-queue.ts                a fila async que alimenta o streaming input
├── sdk-message.mapper.ts         SDKMessage → evento do nosso contrato
├── permission-bridge.ts          canUseTool ↔ módulo permission
└── sdk-options.factory.ts        monta Options a partir do domínio
```

Nenhum import de `@anthropic-ai/*` fora desta pasta (`sdk-is-isolated`), e nenhum arquivo do núcleo
importa esta pasta (`engine-extension-is-isolated`): só a composição, em
`infrastructure/modules/engines/`, a conhece. É o que permite trocar o SDK, versioná-lo ou fakeá-lo em
teste sem tocar em regra de negócio.

---

## Autenticação — não faça nada

O backend roda como o usuário dono da máquina e **herda o login do Claude**
(`~/.claude/.credentials.json`). Não existe `ANTHROPIC_API_KEY` neste sistema, e não crie
variável de ambiente para isso.

A consequência de segurança é o fato central do projeto: **quem alcança o backend executa
comando arbitrário na máquina**, via tool `Bash`, com as credenciais do usuário. Por isso
`auth`, `permission` e `audit` são núcleo, não acessório.

---

## Streaming input mode — obrigatório

`query()` aceita `prompt` como string **ou** como `AsyncIterable`. Só o segundo habilita os
control requests (`interrupt`, `setModel`, `setPermissionMode`). **Sempre use o segundo.**

```ts
// input-queue.ts — a fila que vira o AsyncIterable
class SessionInputQueue implements AsyncIterable<SDKUserMessage> {
  push(message: SDKUserMessage): void  // chamado por session.prompt
  close(): void
}
```

O runner então é:

```ts
const queue = new SessionInputQueue()
const q = query({ prompt: queue, options })

for await (const message of q) {
  const events = mapper.toEvents(message)   // SDKMessage → nosso contrato
  for (const event of events) hub.publish(sessionId, event)
}
```

O `for await` **é** a fonte do stream. Ele roda pela vida inteira da sessão.

---

## Options — o que amarramos

```ts
// sdk-options.factory.ts
{
  cwd: workspace.path.value,              // ← "workspace" é isto
  additionalDirectories: workspace.extraDirs,
  settingSources: ['project'],            // ← OBRIGATÓRIO. Nem mais, nem menos.
  permissionMode: sdkPermissionMode(session.permissionMode),  // ask/allowAll → default, readOnly → plan
  canUseTool: permissionBridge.handle,    // ← aprovação humana
  hooks: { PreToolUse: [auditHook] },     // ← trilha de auditoria (cobertura total)
  includePartialMessages: true,           // deltas para UI fluida
  includeHookEvents: true,
  model: session.model,
  maxBudgetUsd: config.session.maxBudgetUsd,
  maxTurns: config.session.maxTurns,
  ...conversationOptions(session.conversation),  // sessionId · resume · forkSession — ver Retomada
  persistSession: true,                   // mantém o JSONL, compartilhado com o VSCode
  enableFileCheckpointing: true,          // o /rewind do usuário no editor, não o nosso desfazer
  strictMcpConfig: true,                  // ← só os servidores que o backend compõe (ADR-018)
  mcpServers: {},                         // ← vazio: os nossos chegam por setMcpServers(), nunca pelo argv
  settings: flagSettings({ outputStyle }),// ← montador com allowlist; sempre disableSkillShellExecution
  plugins: [...],                         // ← só local, sempre skipMcpDiscovery: true
  skills,                                 // ← omitido quando nada está desligado (plano 13 · B-34)
  effort, fallbackModel,                  // ← os padrões do usuário e da pasta (plano 13 · B-15)
  abortController,
}
```

Decisões tomadas:

| Opção | Escolha | Por quê |
|---|---|---|
| `includePartialMessages` | `true` | sem deltas a UI trava em "pensando…" por minutos |
| `persistSession` | `true` | retomar do celular o que começou no VSCode |
| `enableFileCheckpointing` | `true` | preserva o `/rewind` do próprio usuário no editor; o **nosso** desfazer não depende dele — ver [Desfazer arquivos](#desfazer-arquivos--o-store-é-nosso) |
| `allowDangerouslySkipPermissions` | **`false`, sempre** | desligaria o `canUseTool`, que é o produto |
| `permissionMode` | o da sessão, menos `allowAll`, que chega como `default` | o Permitir tudo é nosso: o `canUseTool` continua sendo chamado ([ADR-022](../shared/00-decisions.md#adr-022--permitir-tudo-é-um-modo-nosso-não-o-bypasspermissions-do-sdk)) |
| `settingSources` | **`['project']`, sempre** | ver [A armadilha do `settingSources`](#a-armadilha-do-settingsources) |
| `pathToClaudeCodeExecutable` | binário do SDK | versões casadas; atualiza pelo npm junto com o SDK |
| `strictMcpConfig` | **`true`, sempre** | sem ele, o `.mcp.json` que o próprio repositório auto-aprova e os conectores claude.ai da conta sobem — medido ([ADR-018](../shared/00-decisions.md#adr-018--a-extensão-do-claude-só-entra-pelo-produto)) |
| `mcpServers` | **`{}`, sempre** | o que vai aqui vira `--mcp-config` no argv, legível em `/proc`; os servidores da sessão chegam por `setMcpServers()` logo depois do início, e o primeiro prompt espera por ele |
| `settings` | só pelo montador `flagSettings` | a camada de flag fica acima de user/project e aceita `permissions`; a allowlist é `outputStyle` e `disableSkillShellExecution`, esta sempre ligada |
| `managedSettings` · `applyFlagSettings` · `updateSettings` | **nunca** | o primeiro não desliga o shell inline (medido); o segundo reinicia a query e perde os hooks (§10.3); o terceiro escreve arquivo de settings do usuário |
| `plugins` | só `local`, com `skipMcpDiscovery: true` | os de marketplace são baixados pelo backend; o das skills do usuário é sintético |
| `effort` · `thinking` · `fallbackModel` | dos padrões efetivos, ou ausentes | `fallbackModel` igual ao modelo principal é erro do SDK — o domínio recusa antes |

`allowDangerouslySkipPermissions` nunca vira configurável. Um flag assim acaba ligado.

### A armadilha do `settingSources`

**Verificado por spike, não deduzido dos tipos.** Ver
[descoberta §7.2](../../discovery/01-descoberta-claude-agent-sdk.md#72--as-settings-do-usuário-furam-o-canusetool).

Quando `settingSources` é **omitido**, o SDK carrega as settings de `user`, `project` e
`local` da máquina. Uma regra `allow` em `~/.claude/settings.json` — por exemplo
`"permissions": { "allow": ["Bash(*)", "Write"] }`, coisa comum em máquina de quem usa o
Claude Code no terminal — **auto-aprova a tool antes de o `canUseTool` ser chamado**.

No spike, com essa configuração presente na máquina, `Bash` e `Write` executaram e o
`canUseTool` **não foi invocado nenhuma vez**. Sem erro, sem aviso.

Isso desliga, em silêncio, o mecanismo sobre o qual o produto inteiro se apoia.

**Mas `[]` é largo demais** — e isso também foi medido. Escopo por escopo:

| `settingSources` | `canUseTool` respeitado | `CLAUDE.md` do projeto |
|---|---|---|
| omitido (default) | ❌ pulado | ✅ carregado |
| `['user']` | ❌ pulado | ❌ ignorado |
| **`['project']`** | **✅ chamado** | **✅ carregado** |
| `[]` | ✅ chamado | ❌ ignorado |

Com `[]`, as sessões **ignoram o `CLAUDE.md` do projeto** — ficariam piores que as do VSCode
no mesmo repositório. `['project']` preserva as duas coisas, e é a configuração obrigatória.

O escopo `user` é o perigoso: é dele que vêm as regras `permissions.allow` pessoais. O escopo
`project` tem uma assimetria que **só vale em diretório não confiado** — `deny` de projeto é
aplicado, `allow` de projeto não dispensa o `canUseTool`. Ver
[descoberta §8.2](../../discovery/01-descoberta-claude-agent-sdk.md#82--a-assimetria-allow-vs-deny-entre-escopos).

### Diretório confiado fura o `canUseTool` — medido

**A assimetria acima desaparece quando o diretório está confiado.** Medido em 2026-09-18
([B-45](../../plans/01-live-session/F0-contract.md), SDK `0.3.277`), com `settingSources:
['project']` e `.claude/settings.json` do projeto contendo `"permissions": { "allow": ["Write"] }`:

| `hasTrustDialogAccepted` do diretório | `canUseTool` chamado | hook `PreToolUse` chamado | arquivo escrito |
|---|---|---|---|
| `false` | ✅ **sim** | ✅ sim | sim |
| `true` | ❌ **não** | ✅ sim | sim |

Dois braços, dois ciclos cada, resultado idêntico. Com o diretório confiado, a tool executou
**sem que ninguém fosse consultado** — sem erro e sem aviso.

Três consequências, e nenhuma delas é opcional:

1. **A mitigação é obrigatória, não redundante.** O backend limpa ou recusa a marca de confiança
   antes de abrir sessão. Era a decisão adotada "de qualquer forma"; a medição diz que sem ela o
   produto não tem aprovação humana.
2. **[ADR-011](../shared/00-decisions.md#adr-011--settingsources-project-obrigatório-e-auditoria-ancorada-no-hook-pretooluse) se confirma.** O hook `PreToolUse` foi chamado nos dois braços. Auditoria
   ancorada no `canUseTool` teria perdido exatamente a invocação que ninguém autorizou — que é a
   que mais importa registrar.
3. **`options.allowedTools` com nome simples também fura.** Descoberto no mesmo spike: uma entrada
   como `allowedTools: ['Write']` auto-aprova a tool antes do callback, e o próprio SDK avisa
   (`CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`). A fábrica de opções não pode usar nomes simples ali.

### O que o projeto ainda injeta, com a confiança limpa — medido

Medido em 2026-10-09 ([descoberta §11](../../discovery/01-descoberta-claude-agent-sdk.md#11--quinta-rodada-de-spikes-2026-10-09),
plano 13 · B-01), com `settingSources: ['project']` e a marca de confiança limpa:

| O projeto declara | Nas nossas sessões |
|---|---|
| hook em `.claude/settings.json` | **roda**, sem aprovação, em todo evento que casa — a tela de projeto diz isso (R-03 do plano 13) |
| `CLAUDE.local.md`, `.claude/settings.local.json` | **não** carregam (a fonte `local` está fora) |
| subagent com `permissionMode: acceptEdits` | escreveria sem o `canUseTool`; o `PreToolUse` da trilha responde `ask` para a chamada cujo modo é mais largo que o da sessão, e ela volta a perguntar ([13 · D-23](../../plans/13-claude-settings/decisions.md#d-23--modo-próprio-de-subagent-volta-a-perguntar)) |
| `mcpServers` em frontmatter de subagent, `.mcp.json`, `enableAllProjectMcpServers` | nada sobe: `strictMcpConfig` |
| `enabledPlugins` | nada carrega: o plugin só entra pela opção `plugins` |
| bloco `!` em comando ou skill com `allowed-tools` | rodaria na expansão sem `canUseTool` nem `PreToolUse`; desligado pela flag `disableSkillShellExecution` |
| `allow` em `permissions` | sem efeito (confiança limpa); `deny` aplicado |

> Existe uma regra própria que reprova `query()` sem `settingSources: ['project']` e sem o hook
> `PreToolUse`. Ver [qualidade](../shared/09-code-quality.md#segurança-estática).
>
> A regra lê **código**, não prosa: comentários são apagados antes da busca, porque este projeto
> explica o SDK por escrito e um portão que acusa a explicação é um portão que se aprende a
> ignorar. Strings ficam, porque é dentro de uma que mora o `['project']` que a regra exige.
>
> **A regra sozinha não basta, e por um motivo que este código criou.** A fábrica de `Query`
> existe para que o teste possa injetar um stream roteirizado, e com ela o único `query(` literal
> do backend passou a ser um passthrough. Então `realQueryFactory` **recusa** opções sem as duas
> coisas (`UnsafeSdkOptionsError`): a máquina lê a chamada literal, e o processo não alcança o
> subprocesso sem passar por ela. Uma verifica, a outra impede.

---

### A `query()` que só pergunta — sonda e teste de conexão

Duas `query()` do backend não são sessão de ninguém (plano 13): a **sonda da instalação**, que nunca
cede prompt e faz uma pergunta — `initializationResult()` (comandos, agents, modelos, output styles e
conta de uma vez) — e o **teste de conexão**, um turno com prompt fixo mínimo. As duas passam por
`openEphemeralQuery` (`adapter/outbound/claude/ephemeral-query.ts`), que as abre com tudo o que uma
sessão tem — `settingSources: ['project']`, `PreToolUse`, `canUseTool`, `strictMcpConfig: true` com
`mcpServers: {}`, a camada de flag do montador, o ambiente sem a configuração do backend, a marca de
confiança limpa — e mais estreitas: hook e callback negam tudo, `tools: []`, `persistSession: false`.
Cada uma ocupa um lugar da capacidade enquanto vive e é fechada no `finally`; a sonda tem o prazo dos
comandos (`COMMANDS_TIMEOUT_MS`), o teste o seu (`MODEL_CHECK_TIMEOUT_MS`) e o teto de custo
`RC_MODEL_CHECK_MAX_BUDGET_USD`. Com sessão viva do chamador na pasta, o catálogo pergunta a ela em
vez de abrir sonda (`initialization()` do handle).

A **sonda ativa** da saúde ([plano 18](../../plans/18-logs-and-diagnostics/F3-health-screen.md),
`POST /engines/claude/diagnostics/probe`) é esse mesmo teste de conexão, e não uma terceira `query()`:
o `ProbeEngineUseCase` da extensão só acrescenta o operador, uma por vez na instalação, o ritmo e a
trilha `engine.diagnosticsProbed`. O check passivo da saúde (`claude.installation` e o login do item
do motor) não abre `query()` nenhuma: lê os fatos da instalação e a última resposta do catálogo.

## A ponte de permissão

```ts
// permission-bridge.ts
const canUseTool: CanUseTool = async (toolName, input, options) => {
  // 1. idempotência — o SDK reentrega após gap de transporte
  const existing = await permissions.findByRequestId(options.requestId)
  if (existing?.isResolved) return existing.toSdkResult()

  // 2. regra — de sessão, de projeto ou "sempre" — resolve sem incomodar ninguém.
  //    Lida a cada pedido, nunca em cache: revogar vale na próxima invocação da sessão já de pé.
  const rule = await permissions.findMatchingRule(userId, sessionId, projectPath, toolName, input)
  if (rule) return rule.toSdkResult()   // publica permission.resolved com auto: true, via: 'rule'

  // 2b. Permitir tudo — o modo do MOMENTO do pedido, nunca o da abertura
  if (session.permissionMode === 'allowAll' && !HUMAN_ONLY_TOOLS.has(toolName) && rulesWereRead)
    return allow()                      // publica permission.resolved com auto: true, via: 'allowAll'

  // 3. cria o request, publica evento, dispara push, e ESPERA
  const request = await permissions.create({ ...options, toolName, input })
  const decision = await permissions.awaitDecision(request.id, {
    signal: options.signal,                    // SDK pode cancelar
    timeoutMs: config.permission.timeoutMs,    // default 120s
    defaultTo: options.defaultToNo ? 'deny' : 'deny',
  })

  return decision.toSdkResult()
}
```

**`canUseTool` não é chamado para toda tool.** Mesmo com `settingSources: []`, o CLI
auto-aprova tools de baixo risco por classificação própria — no spike, 6 tool calls
produziram 2 pedidos de permissão. Isso está **correto** para aprovação (ninguém quer
autorizar cada `Read`), mas significa que **auditoria não pode se apoiar aqui**. Ver
[a trilha de auditoria](#a-trilha-de-auditoria-é-o-hook-não-o-canusetool).

Quatro pontos que **não** são negociáveis:

1. **Esta função bloqueia o loop do agente.** Enquanto ela não resolve, a sessão está parada.
   Timeout é obrigatório — **e o nosso é o único que existe**: medido, o CLI manteve uma
   permissão pendurada por 150 s sem desistir nem emitir erro
   ([descoberta §8.4](../../discovery/01-descoberta-claude-agent-sdk.md#84--o-cli-não-impõe-timeout-próprio-no-canusetool)).
   Sem o nosso timeout, a sessão fica pendurada indefinidamente.
2. **Idempotência por `requestId`.** Depois de um gap de transporte, `query.reinitialize()`
   reentrega os requests pendentes. Resolver duas vezes = executar a tool duas vezes.
3. **Timeout nega.** `defaultTo: 'deny'`. Silêncio nunca autoriza.
4. **`options.signal`** é respeitado — o SDK cancela o pedido quando a sessão morre **ou quando o
   turno é interrompido**. Nos dois casos o pedido é encerrado como recusa sem autor e anunciado
   (`permission.resolved`), para o cartão sair de todas as telas e a sessão deixar de constar como
   esperando alguém.

O retorno é `{ behavior: 'allow' }` ou `{ behavior: 'deny', message }` — **sem**
`updatedPermissions`, e isso é decisão, não omissão
([D-09 do plano 03](../../plans/03-rules-and-audit/decisions.md#d-09--a-regra-nossa-é-a-única-autoridade)).
Uma regra devolvida ao SDK passa a ser aplicada pelo CLI **sem** chamar o `canUseTool`, e o SDK
`0.3.277` não tem como retirá-la de uma sessão viva: revogar deixaria de valer até a próxima
sessão, e a execução autorizada pela regra deixaria de aparecer como `permission.resolved` com
`auto: true`. A regra nossa é a única autoridade; o SDK pergunta, e quem responde é ela.

### Os modos canônicos, e o Permitir tudo — `allowAll`

Os modos do contrato são os canônicos, e o SDK nunca os vê
([ADR-022](../shared/00-decisions.md#adr-022--permitir-tudo-é-um-modo-nosso-não-o-bypasspermissions-do-sdk),
[28 · B-26](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-26--os-modos-canônicos-no-backend-e-no-banco-)).
`sdkPermissionMode()`, em `adapter/outbound/engines/claude/claude-permission-mode.ts`, traduz nos dois
lugares onde o modo chega ao SDK (a abertura e o `setPermissionMode`): `ask` e `allowAll` → `default`,
`acceptEdits` → `acceptEdits`, `readOnly` → `plan`. O `bypassPermissions` nunca é mandado. A entidade
guarda o modo nosso, porque é ele que o pedido lê; o `readOnly` é garantido antes pelo gate do servidor,
e o `plan` do CLI é a segunda camada.

| Regra | Por quê |
|---|---|
| a ordem é idempotência → regras → modo | um `deny` que casa recusa mesmo em Permitir tudo, e um `allow` de regra responde como regra (`via: 'rule'`) |
| `HUMAN_ONLY_KINDS` (`question`, `plan` — no Claude, `AskUserQuestion` e `ExitPlanMode`) sempre abre o card | não são permissões: são o agente pedindo uma resposta |
| a leitura das regras falhou → card | um `deny` não lido não pode virar aprovação automática |
| a aprovação é uma resolução como as outras | `auto: true`, o dono da sessão como autor, `scope: 'once'`, `ruleId` nulo, `via: 'allowAll'`, uma linha em `permission_requests`, sem push |
| ligar resolve os cards abertos da sessão | cada pendente passa de novo pelas regras e pelo modo: quem uma regra recusa é recusado, quem é pergunta fica, o resto é aprovado |
| desligar não faz nada além de trocar o modo | o modo é lido a cada pedido; a próxima tool pergunta |

### A pergunta estruturada — `AskUserQuestion`

O CLI devolve **sempre** `ask` para `AskUserQuestion`: ela passa pelo `canUseTool` em qualquer modo,
inclusive `plan` ([descoberta §10.9](../../discovery/01-descoberta-claude-agent-sdk.md)). Devolver
o próprio `input` num `allow` faz o Claude receber `The user did not answer the questions.` — era o
defeito que o [plano 24](../../plans/24-structured-questions/README.md) corrigiu.

| Regra | Onde | Por quê |
|---|---|---|
| a pergunta é um pedido de permissão com uma `interaction`, normalizada por `normalizeQuestion` | `domain/permission` | o cliente nunca lê o input do SDK; ids pela posição, textos truncados, `malformed` para o que não se lê com segurança ([05](../shared/05-websocket-protocol.md#a-pergunta-e-o-plano--interaction)) |
| a resposta é validada por `validateAnswers` **antes** de liquidar | `domain/permission` | resposta inválida é `PERMISSION_ANSWERS_INVALID` e não chega ao Claude; é a mesma validação que um respondedor automático vai usar |
| `riskHint: 'read'`, `defaultToNo: false`, sem sugestões nem alcances, prazo `RC_QUESTION_TIMEOUT_MS` | `application/permission` | a tool não tem efeito colateral; responder não deixa regra; ler e refletir pede mais que os 120 s de uma permissão |
| nenhuma regra de **allow** responde `HUMAN_ONLY_TOOLS`, nem Permitir tudo | `rule-precedence`, `mode-approval` | uma regra "respondendo" faria o Claude receber uma pergunta que ninguém respondeu; um `deny` continua valendo |
| o veredito leva `answers` (por id de pergunta), e o **runner** traduz | `session-runner.ts` | a porta não conhece o SDK. `updatedInput = { ...input, answers }`, com a chave pelo texto **original** da pergunta e o valor `[...rótulos originais, ...(other ? [other] : [])].join(', ')` — o rótulo truncado na normalização volta ao original pela posição |
| no vencimento, o `deny` diz "The user did not answer in time. Do not assume an answer; ask again or stop." | `permission-bridge.ts` | o "ninguém respondeu" genérico de uma permissão não diz ao Claude que ele não deve presumir uma resposta |

As respostas ficam em `permission_requests.answers` e na linha de decisão da trilha (no `input`
dela; a linha `recorded` do hook continua com o input original). O histórico as junta à linha da
tool pelo `toolUseId` — nunca pelo texto do `tool_result`, que é formato não documentado.

### A regra fala a gramática canônica, e o dialeto do Claude só traduz o passado

Desde a [F5 do plano 28](../../plans/28-agent-neutral-core/F5-permission-dialect.md), a `PermissionRule`
é escrita na **gramática canônica**, por `kind` — `shell(git status:*)`, `file.edit(src/**)`,
`web.fetch(domain:example.com)`, `mcp(srv:tool)` ou o `kind` sozinho —, e o domínio de `permission` a
entende sem saber de motor (a gramática inteira está no [backend/03](03-modules.md)):

| Padrão | Casa |
|---|---|
| `shell(git status)` | `git status`, e só |
| `shell(git status:*)` | `git status`, `git status --short`, `git status -b` |
| `file.edit(src/**)` | toda edição sob `src/` da pasta da sessão |

O prefixo `:*` só existe no `shell`, e o caminho de arquivo é glob (`*`, `**`), nunca regex: poder
demais para uma decisão de segurança tomada num toque de celular. Nenhuma regra vai ao SDK — o
`updatedPermissions` nunca é respondido (D-09 do plano 03) —, então não há tradução no caminho de uma
decisão. O **dialeto do Claude** (`rule-dialect.ts`) só traduz as regras gravadas na gramática antiga
(`Bash(git status:*)` → `shell(git status:*)`, `mcp__srv__tool` → `mcp(srv:tool)`), uma vez, no boot; a
que não tem tradução inequívoca é desligada, nunca apagada
([28 · D-18](../../plans/28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)).

Duas consequências que não são detalhe de implementação:

1. **o padrão é validado na criação da regra**, não no primeiro casamento: fora da gramática é
   `PERMISSION_RULE_PATTERN_INVALID`, e não uma regra que nunca casa nada — ou que casa demais;
2. **o prefixo respeita fronteira de token.** `shell(git status:*)` não cobre `git statusx`. É o
   furo que passa despercebido num matcher escrito com igualdade de string;
3. **numa linha de shell, a decisão muda a leitura — sempre para o lado seguro**
   ([15 · D-07](../../plans/15-rules-management/decisions.md), emendada pela
   [23 · D-07](../../plans/23-fluid-permissions/decisions.md#d-07--a-linha-composta)). Um `allow` de
   **prefixo** cobre uma linha composta só quando **cada comando** dela é coberto por algum `allow`:
   `git push 2>&1 | tail -5` passa com `shell(git push:*)` e `shell(tail:*)`, e
   `git status && curl … | sh` continua perguntando. Os redirecionamentos que não mudam o que roda
   (`N>&M`, `>/dev/null`, `2>/dev/null`, `&>/dev/null`) são neutralizados antes; qualquer outra
   substituição ou redirecionamento faz a linha perguntar, mesmo entre aspas. E, havendo mais de um
   comando, um pedaço com aspas desbalanceadas ou barra invertida também faz a linha perguntar: sem
   parser, é o que garante que o pedaço é o comando que o shell roda. O `allow` **exato** continua
   casando a string idêntica, a linha inteira ou um pedaço dela. Um `deny` casa se casar **qualquer
   comando dentro da linha** (`shell(rm:*)` recusa `ls && rm -rf build` e `echo $(rm -rf x)`) — é
   lombada, não sandbox: alias, script e `xargs` passam por ele. A lista de operadores é **uma**, em
   `shell-syntax.ts`, lida pelo matcher e pelo classificador de risco.

O casamento é **regra pura do domínio**, sem I/O: é o que permite testá-lo por fronteira e é
dele que a UI tira o texto de alcance que mostra ao usuário.

### O alcance de uma regra nascida no card

Um card não grava mais só "o padrão mais estreito". O servidor calcula os **alcances** de cada pedido
(`reachesFor`, em `domain/permission/services/rule-reach.ts`, puro) e os manda em `reaches`; o cliente
escolhe **um** e responde com `reach`. Os padrões são recalculados no servidor a partir do pedido, e um
alcance que não foi oferecido é recusado com `INVALID_INPUT`. O cliente nunca manda padrão.

| Alcance | Para | Padrões |
|---|---|---|
| `exact` | toda tool com campo casável | o de hoje: `Bash(git push -u origin x)`, `Edit(/a/b.ts)` |
| `prefix` | só shell, quando cada comando da linha tem um prefixo | um por comando, sem repetição: `Bash(git push:*)`, `Bash(tail:*)` |
| `tool` | nunca shell | `Edit`, `WebSearch`, `mcp__x__y` |

O prefixo de um comando tem **até dois tokens**: o primeiro, mais o segundo quando ele é uma palavra
de subcomando (`git push`, `pnpm test`, mas `ls` de `ls -la` e `cat` de `cat file.txt`). Nunca vira
prefixo um comando cujo primeiro token é interpretador, lançador ou elevação (`UNBOUNDED_COMMANDS`,
a lista da [15 · D-09](../../plans/15-rules-management/decisions.md#d-09--o-que-é-largo-demais)), nem
um com atribuição de ambiente. Tool de caminho não tem prefixo: a gramática de caminho continua fora
([15 · D-08](../../plans/15-rules-management/decisions.md#d-08--prefixo-em-tool-de-caminho)).

O alcance vale para `session`, `project` e `always`. Em `project`/`always`, todos os padrões são
validados antes de gravar qualquer um, e se uma gravação falhar no meio, as regras criadas nesta
resposta são revogadas ([23 · D-13](../../plans/23-fluid-permissions/decisions.md#f2--alcance-das-regras)).

---

## A trilha de auditoria é o hook, não o `canUseTool`

**Verificado por spike.** Ver
[descoberta §7.3](../../discovery/01-descoberta-claude-agent-sdk.md#73--canusetool-não-é-chamado-para-toda-tool).

Os dois mecanismos têm papéis diferentes, e confundi-los abre um buraco na auditoria:

| Mecanismo | Cobre | Papel |
|---|---|---|
| `canUseTool` | só o que exige decisão humana | **aprovação** — módulo `permission` |
| Hook `PreToolUse` | **toda** invocação de tool | **auditoria** — módulo `audit` |

Medido na mesma sessão:

```
tool_use emitidos : 6  [Bash, Bash, Read, Read, Bash, Write]
PreToolUse hook   : 6  ← cobertura total
canUseTool        : 2  ← só Bash "perigoso" e Write
```

**Remedido em 2026-09-19, com o gravador de fixtures** (`pnpm fixtures:record`, SDK `0.3.277`),
sobre um prompt diferente:

```
tool_use emitidos : 4  [Read, Bash, Read, Write]
PreToolUse hook   : 4  ← cobertura total
canUseTool        : 1  ← só Write
```

Os **números** dependem do prompt e não se repetem; a **assimetria** se repete, e é ela que a
ADR-011 afirma. A fixture está commitada em `backend/test/fakes/agent-sdk/fixtures/tool-turn.json`
e é o que o fake replica — o dia em que hook e `canUseTool` cobrirem o mesmo conjunto, é esse
arquivo que denuncia.

Ancorar a trilha em `canUseTool` deixaria de fora **toda leitura de arquivo** e todo comando
auto-aprovado. Num sistema que dá acesso ao filesystem do usuário, isso é inaceitável.

```ts
// adapter/outbound/claude/audit-hook.ts
const auditHook: HookCallback = async (input, toolUseId) => {
  await audit.recordToolInvocation({
    sessionId, toolUseId, toolName: input.tool_name, input: input.tool_input, at: clock.now(),
  })
  return { continue: true }
}
```

O hook **registra e deixa passar**; ele não decide. Decisão é do `canUseTool`. Falha de
escrita da auditoria bloqueia a execução — ver [03-modules.md](03-modules.md#audit).

### O hook irmão: `PostToolUse`, para o que resultou

O `PreToolUse` registra a **intenção** — é a trilha. Para tool que escreve em arquivo, um
`PostToolUse` grava o **resultado**: caminho, hash e mtime de como a sessão deixou o arquivo.

Sem isso, o desfazer não tem como distinguir "como a sessão deixou" de "o usuário editou à mão
depois" — e `rewindFiles()` sobrescreve o segundo em silêncio
([§9.5](../../discovery/01-descoberta-claude-agent-sdk.md#95--rewindfiles-sobrescreve-alteração-manual-o-dryrun-não-avisa-e-não-há-filtro-por-arquivo)).
Detalhes em [Desfazer arquivos](#desfazer-arquivos--o-store-é-nosso).

Três diferenças em relação ao hook da trilha, e nenhuma é detalhe:

| | trilha (`PreToolUse`) | estado do arquivo (`PostToolUse`) |
|---|---|---|
| quando | antes da execução | depois, porque o hash só existe então |
| tabela | append-only, imutável | sobrescrita por arquivo — **não** é a tabela da trilha |
| falha ao gravar | **bloqueia** a autorização | não bloqueia: o desfazer fica conservador, e isso é aceitável |

`PostToolUseFailure` **não** atualiza nada: tool que falhou não mexeu no arquivo, e gravar o
hash ali criaria uma linha de base falsa.

Depois de gravar a linha de base, o journal **publica** `session.fileStateRecorded { path, hash, at }`
no barramento interno (`EventEmitter2`). Quem ouve é o `files` (plano 07), que guarda as escritas
recentes do Claude para rotular a origem de uma mudança no disco — sem importar `session`, e sem
que nada do que ele faça alcance o hook: publicar **nunca lança**.

---

## O mapper — a tradução que protege o contrato

`SDKMessage` tem ~38 variantes e o SDK está em `0.3.x`.
[ADR-006](../shared/00-decisions.md#adr-006--protocolo-próprio-não-sdkmessage-cru) proíbe
emitir o tipo cru.

| `SDKMessage` | Nosso evento |
|---|---|
| `system` / `init` | `session.started` |
| `stream_event` | `message.delta` |
| `assistant` (texto) | `message.completed` |
| `assistant` (tool_use) | `tool.started` |
| `tool_progress` | `tool.progress` |
| `user` (tool_result) | `tool.completed` |
| `result` | `turn.completed` (usage, custo **do turno**, duração) — e, fora do contrato, o uso por modelo para o `usage` |
| `compact_boundary` | `session.statusChanged` |
| `rate_limit`, `api_retry` | `session.statusChanged` + `warn` no log |
| variante desconhecida | **descarta e loga `warn`** — nunca derruba a sessão |

A última linha é a regra de sobrevivência: variante nova em atualização do SDK vira log, não
crash. O `smoke-live`, [sob demanda](../shared/06-testing-strategy.md), é quem avisa que
apareceu algo novo para mapear.

### Saída estruturada — `outputFormat`

A capacidade `structuredOutput` ([12-engines](../shared/12-engines.md#capacidades), plano 32 · B-04,
B-25) é, no Claude, o `outputFormat: { type: 'json_schema', schema }` do `query()` — opção da sessão
inteira, nunca de um turno ([32 · D-25](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
O `sdk-options.factory.ts` o monta a partir do `AgentSessionStart.outputSchema`; o
`sdk-message.mapper.ts` lê o `structured_output` do `result` e o entrega como `structured` do turno
concluído. O `result` com `subtype: 'error_max_structured_output_retries'` — o modelo esgotou as
tentativas de devolver no schema — vira o motivo canônico que o workflow traduz em `invalidOutput`.
O que o turno devolveu vai no uso do turno (`EngineTurnUsage.structured`, `outputInvalid`), nunca no
`turn.completed` do WS ([32 · D-48](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
Nada disso sai de `engines/claude/`.

A recusa de uma sessão que roda só com as regras (`via: rulesOnly`, plano 32 · D-26) chega à ponte
sem motivo; a `permission-bridge.ts` escreve a frase que o Claude lê — em inglês técnico, para ele
propor outra coisa, sabendo que ninguém será perguntado.

### Uso e custo — o que o `result` diz

Medido nas fixtures reais do SDK `0.3.277` (`effort-turn`, `compact-turn`, `task-subagent-turn`;
[plano 16 · B-02](../../plans/16-usage-and-cost/F0-contract.md#b-02--a-semântica-do-custo-do-sdk-medida-),
S-07) e escrito no comentário do próprio `sdk.d.ts`:

- `total_cost_usd` é o **acumulado da `query()`**, em USD, de todos os turnos até aqui — nunca o do
  turno. Publicá-lo como custo do turno, como o mapper fez até o plano 16, mostra o número errado a
  partir do segundo turno (R-01). É "uma estimativa, não uma fatura";
- `modelUsage` é o mesmo acumulado, **por modelo**, com tudo que passou pelo pipeline — o loop
  principal, os subagentes (o Haiku de um `Task`) e a compactação —, cada entrada com tokens por tipo,
  `webSearchRequests`, `thinkingTokens`, `costUSD` e `costBasis` (`list`, `managed` — preço contratado
  —, `unknown`). A soma dos `costUSD` é o `total_cost_usd` (a diferença medida é zero ao micro-dólar);
- `usage` é **só o loop principal**, e por turno: deixa o subagente de fora. O SDK diz para preferir
  `modelUsage` na contabilidade;
- `/clear` zera o acumulado no meio da sessão, e o resultado de um crash pode vir zerado; uma sessão
  retomada ou bifurcada "continua do total que o transcript salvou".

Por isso o custo e os tokens do turno são a **diferença** entre os `modelUsage` de dois `result`
consecutivos, modelo a modelo (`turnDelta`, no anel `domain/engines/claude/usage/`), calculada pelo
mapper e entregue já canônica — o `turn.completed.costUsd` é o do turno, e o uso por modelo vai, fora
do contrato, pela callback `onTurnUsage` do início da sessão. A base de cada turno:

| Base | Quando | O que o turno grava |
|---|---|---|
| `exact` | todo acumulado cresceu ou ficou igual | a diferença; o modelo novo entra inteiro, o que não mexeu fica de fora |
| `reset` | algum acumulado **caiu**, ou um modelo do anterior sumiu (`/clear`) | o acumulado atual inteiro — nunca um turno negativo |
| `zeroed` | `is_error` com tudo zerado (crash) | nada; a linha de base anterior fica para o turno seguinte |
| `baselineUnknown` | conversa continuada aqui sem linha de base nossa (fork de conversa de fora), ou o primeiro turno de uma retomada in-place que cresceu mais que o próprio `usage` (gasto no VS Code entre as duas) | os tokens do `usage` do turno, atribuídos ao modelo de maior custo, e custo desconhecido |

A linha de base sobrevive ao processo: o último acumulado de cada turno vai para o banco como o
`engine_baseline` opaco do turno, e a retomada **in-place** de uma conversa nossa o recebe de volta
(`usageBaseline` do início da sessão). O núcleo guarda e devolve sem ler; só esta extensão sabe a forma
(`baselineToJson`/`baselineFromJson`, versionada). Nunca uma tabela de preços nossa: ela duplicaria a
do CLI, envelheceria a cada modelo novo e ignoraria o preço contratado
([16 · D-01](../../plans/16-usage-and-cost/decisions.md#d-01--de-onde-sai-o-custo-e-quão-preciso-ele-é)).

O `rate_limit_event` continua sem publicar `session.statusChanged` (o ciclo 26 do plano 01): ele vira o
aviso `usage.limited` da conversa quando sai do normal, e a leitura da janela vai para o
`RateLimitStore` da extensão — persistido em `claude_rate_limits` — para o painel de limites da conta
([16 · D-09](../../plans/16-usage-and-cost/decisions.md#d-09--limites-de-uso-da-conta-fonte-transporte-e-quem-vê)).

---

## Ciclo de vida e recursos

**Uma `query()` = um subprocesso do CLI.** N sessões = N processos.

**Custo medido: ~222 MB de RSS e exatamente 1 processo por sessão**, com crescimento linear
(3 sessões = +667 MB). `query.close()` devolveu tudo ao baseline, sem processo órfão. Ver
[descoberta §8.5](../../discovery/01-descoberta-claude-agent-sdk.md#85--custo-de-recurso-por-sessão).

| Regra | Por quê | Como |
|---|---|---|
| Limite de sessões simultâneas **derivado da RAM da máquina**, não fixo → `SESSION_LIMIT_REACHED` | ~222 MB cada; 10 sessões ≈ 2,2 GB | `floor(RAM × fração / MB por sessão)`, entre piso e teto; lido no boot, com o limite do cgroup valendo como RAM (`sessionCapacity`, [05 · D-01](../../plans/05-hardening-operations/decisions.md)) |
| `query.close()` **sempre** no finally, inclusive em erro | processo vazado não morre sozinho | `SessionEnder.release` esquece a entrada aconteça o que acontecer |
| Sessão ociosa além do TTL é encerrada, com `session.closed { reason: 'idleTimeout' }` | libera recurso | 30 min desde o último evento do Claude ou comando do dono; só `idle` conta — esperar permissão **nunca** é ociosidade ([05 · D-02](../../plans/05-hardening-operations/decisions.md)) |
| O shutdown fecha todas as sessões, na ordem | shutdown limpo | `GracefulShutdown` — ver [backend/06](06-realtime.md#shutdown) |
| Sessão órfã (backend reiniciou) é detectada no boot e limpa | processo sobrevive ao pai | o subprocesso nasce com `REMOTE_CLAUDE_OWNER` e `REMOTE_CLAUDE_PARENT_PID` no ambiente; no boot, `OrphanSweep` encerra só o que tem a marca **e** cujo backend morreu — nunca por nome de binário, que mataria o Claude Code do terminal |
| O subprocesso **não herda a configuração do backend** | o `pnpm dev` carrega o `.env` inteiro no processo: um `Bash` do Claude com `env` veria a senha do banco e a do admin do provedor | `claudeEnvironment` tira tudo que é do backend — os prefixos `RC_`, `OIDC_`, `DATABASE_`, `PG` e `NODE_ENV`/`LOG_LEVEL` — e mantém o resto da máquina (`PATH`, `HOME`, proxy, CA, `ANTHROPIC_*`, `CLAUDE_CONFIG_DIR`); um teste confere o filtro contra as chaves do schema **e** do `.env.example`, e o `realQueryFactory` recusa `env` ausente ou com variável do backend ([12 · D-10](../../plans/12-integrated-terminal/decisions.md)) |

O registro de sessões vivas é **em memória** (`Map<SessionId, SessionRunner>`), não no
Postgres — é estado de processo, morre com ele. O Postgres guarda metadado e auditoria.

**Um consumidor só para o `Query`, pela vida toda da sessão.** Sair do `for await` — um
`return` ao receber o `result`, por exemplo — **aborta a query**: a chamada seguinte falha com
`Operation aborted`. O `SessionRunner` consome o stream num laço único e coordena os turnos por
promise; nenhum outro ponto do código itera aquele `Query`. Custou um spike descobrir
([§9.5](../../discovery/01-descoberta-claude-agent-sdk.md#95--rewindfiles-sobrescreve-alteração-manual-o-dryrun-não-avisa-e-não-há-filtro-por-arquivo)).

---

## Reconexão e requests pendentes

**Corrigido após spike.** A versão anterior deste documento mandava chamar
`query.reinitialize()` na reconexão. Isso estava errado, e o erro era de modelo mental:

```
[celular] ──(a rede cai AQUI)── [nosso backend] ──(este canal NÃO cai)── [CLI] ── Claude
                                       │
                                a Promise do canUseTool
                                segue pendente aqui
```

O gap que o produto sofre é entre **o cliente móvel e o nosso backend**. O canal SDK↔CLI é
stdio de um subprocesso local — ele não quebra quando o celular perde rede. A `Promise` do
`canUseTool` continua pendente no nosso processo o tempo todo.

Medido: com uma permissão pendente, `reinitialize()` **não** reinvoca o `canUseTool` — e está
certo, porque não há nada a recuperar. Ver
[descoberta §8.3](../../discovery/01-descoberta-claude-agent-sdk.md#83--reinitialize-não-reentrega-o-pedido-e-não-precisamos-dele).

**O fluxo correto na reconexão:**

1. `session.attach` com `resumeFromSeq` → replay do ring buffer.
2. O módulo `permission` republica, do **seu próprio registro**, os requests ainda pendentes.
3. O cliente responde; a `Promise` original resolve.

`reinitialize()` sai do caminho crítico. Ele serve a uma topologia que não é a nossa (SDK
falando com um CLI remoto). A idempotência por `requestId` continua obrigatória — por causa
de múltiplos clientes e de retry do cliente, não do SDK.

---

## Slash commands (`/init`, gerar README e AGENTS.md)

O requisito de "gerar readme, AGENTS.md" se resolve com os próprios comandos do Claude Code.
`query.supportedCommands()` lista o que a instalação oferece, e a UI monta a partir disso —
**não** mantenha lista hardcoded, ela varia por instalação, por versão e pelos skills
instalados (57 comandos numa medição, **54** na seguinte, com `settingSources: ['project']`).
Cada item traz `name`, `description` e `argumentHint`. Chamar não custa token: abre-se a
`query()` e nunca se cede prompt.

**A lista crua não é apresentável.** Ela inclui comando morto — descrição começando em
`(removed)` ou `Renamed to …` — e interno, de prefixo `__`. O filtro é por **metadado**, nunca
por nome: lista de nomes é a lista hardcoded de volta, e envelhece na próxima versão do CLI.
Ver [descoberta §9.6](../../discovery/01-descoberta-claude-agent-sdk.md#96--supportedcommands-traz-comando-morto-e-interno).

**O cache da lista é chaveado pela versão do binário que o SDK spawna** — não pela do `PATH` —
**e pelo workspace**, porque o `.claude/` de um projeto traz comandos e skills próprios. Uma
máquina com o CLI do `PATH` e o da extensão do VSCode em versões diferentes é o caso comum, não o
exótico; cachear pela versão errada serve o menu de outra instalação.

**De onde vem a versão — medido.** O CLI só diz a própria versão no `system:init`, e esse
`system:init` **não chega antes do primeiro prompt**: uma sessão deixada ociosa por 4 s não emitiu
mensagem nenhuma, enquanto `supportedCommands()` respondeu em ~0,5 s. Como abrir o menu numa sessão
recém-aberta é o caso comum, a versão sai do `manifest.json` do próprio SDK — o arquivo que fixa o
binário que ele spawna, com checksum por plataforma (2.1.277, igual ao que o `system:init` reportou).
Quando o `system:init` chega, a palavra do CLI vale mais, e divergência entre as duas é logada em
`warn`.

**Comando que não existe é recusado antes do Claude.** Um prompt `/nome` cujo `nome` a instalação
não tem — nem como nome, nem como alias, e contando os comandos que o menu esconde — é `INVALID_INPUT`
(`session.error.unknownCommand`). Enviado, o CLI responderia com prosa própria, dentro da conversa.
Lista indisponível não recusa nada: o menu é descoberta, não fronteira. Caminho absoluto não é
comando (`/tmp/x está vazio` para no segundo `/`).

**Confirmado por spike:** enviar `"/init"` como prompt **dispara o comando**. A sessão explora
o projeto com `Bash`/`Read` e escreve o arquivo com `Write`, terminando em `result: success`.
Ver [descoberta §7.1](../../discovery/01-descoberta-claude-agent-sdk.md#71--init-funciona-como-slash-command-pelo-sdk).

Consequência prática: o comando passa pelo fluxo normal de permissão. Gerar um `AGENTS.md`
vai pedir autorização de `Write` — e isso é correto, é escrita no projeto do usuário.

---

## Retomada — fork fora, in-place dentro

`resume` continua a conversa **no mesmo arquivo**. Como o JSONL é compartilhado com o VSCode e
com o terminal, isso significa que pode haver dois escritores no mesmo transcript — e o dano
não é cosmético: a cadeia de `parentUuid` bifurca, `getSessionMessages` reconstrói **uma**
cadeia, e um dos lados desaparece da leitura em silêncio.

**Não há como detectar que uma sessão está aberta no editor.** Os locks de `~/.claude/ide/` são
por instância de IDE, nomeados por PID, e guardam credencial — o backend **não os lê**. Eles não
dizem qual `sessionId` está aberto. Logo, a regra não pode depender de detecção:

| Sessão | Como retomamos | Por quê |
|---|---|---|
| **nossa** (temos linha dela no banco) | `resume` puro | um `sessionId`, um transcript, histórico de undo preservado |
| **externa** (VSCode, terminal) | `resume` + `forkSession: true` | nunca escrevemos no arquivo que outro consumidor pode estar usando |

Em opções do SDK, os três casos (`conversationOptions` na `sdk-options.factory`):

| Conversa | Opções |
|---|---|
| nova | `sessionId: <uuid nosso>` |
| nossa, continuada | `resume: <id>` — sem `sessionId`, que o SDK recusa ao lado de `resume` sem fork |
| começada fora | `resume: <origem>`, `forkSession: true`, `sessionId: <uuid nosso>` — o id do fork é cunhado e gravado como nosso **antes** do `query()`, pela mesma regra da sessão nova |

E três regras de execução, porque um segundo escritor no mesmo arquivo é o defeito que isto tudo
existe para evitar:

- **o que está vivo é juntado.** Retomar uma conversa que já tem sessão viva do mesmo usuário
  responde `session.attached` dessa sessão, sem segundo `query()` (S-24). "Viva" vale pelo id da
  conversa e pelo que ela continua — retomar a do editor duas vezes junta-se ao fork que já roda;
- **duas retomadas simultâneas são uma** (S-25): a segunda espera a primeira e junta-se a ela;
- **a retomada é auditada antes do subprocesso** (S-27), e trilha indisponível não retoma — a
  mesma regra que vale para aprovar.

Duas consequências que a UI precisa dizer, não esconder:

- a continuação de sessão externa vive num **`sessionId` novo**, e o editor não verá as
  respostas dadas do celular. A promessa é editor → celular, e sempre foi só essa;
- **fork não copia o histórico de undo.** Coincide com o limite que o desfazer já tinha — só
  alcança o que aquela sessão tocou —, então nada se perde além do que já não era prometido.

Isso promove a procedência de detalhe de UI a **invariante de correção**: origem errada
significa escrever no transcript de outro consumidor. Ver
[descoberta §9.4](../../discovery/01-descoberta-claude-agent-sdk.md#94--não-há-como-saber-que-uma-sessão-está-aberta-no-editor).

### Estacionar e reabrir — a conversa com uma chamada pendente

Uma sessão de workflow que espera uma decisão além do `holdFor` é **estacionada**
([plano 34 · F5](../../plans/34-workflow-chained-work/F5-long-wait.md)), e o adapter faz isso com o
que já tem, medido na [descoberta §16](../../discovery/01-descoberta-claude-agent-sdk.md#16--estacionar-e-retomar-com-uma-chamada-pendente-2026-12-10):

- **estacionar** é `interrupt()` seguido de `close()`. O `signal` do `canUseTool` pendente é abortado,
  e o CLI grava sozinho um `tool_result` de recusa e a linha `[Request interrupted by user for tool
  use]` — o transcript nunca fica com `tool_use` sem resultado. O núcleo guarda só a referência
  opaca da conversa;
- **reabrir** é a retomada `nossa, continuada` da tabela acima (`resume: <id>`), com a resposta como
  primeiro prompt. O CLI acrescenta a linha `assistant` "No response requested." antes dele;
- **um plano aprovado reabre fora do modo `plan`** — a aprovação é a troca de modo, como ao vivo;
- **uma permissão aprovada não é lembrada pelo CLI**: o agente refaz a chamada com o input idêntico, e
  ela passa de novo pelo `PreToolUse` e pelo `canUseTool`. Quem a deixa passar é a regra de sessão que
  o núcleo concede ao reabrir ([34 · D-01](../../plans/34-workflow-chained-work/decisions.md#f0--spike-do-estacionamento));
- **o turno estacionado não emite `result`**, e o custo dele não chega pelo stream: o uso do lote é o
  que os `result` das sessões reabertas somam.

Não é capacidade própria: é o que `resume` promete ([34 · D-02](../../plans/34-workflow-chained-work/decisions.md#f0--spike-do-estacionamento)).
Motor sem `resume` não estaciona — encerra e roda o lote de novo
([34 · D-24](../../plans/34-workflow-chained-work/decisions.md#f5--espera-longa)).

---

## Desfazer arquivos — o store é nosso

"Desfazer" é a rede de segurança que torna aceitável aprovar um `Write` pelo celular. O caminho
óbvio era `rewindFiles()` do SDK, e **ele não serve**. Três fatos, os dois primeiros medidos
contra o Claude real
([§9.5](../../discovery/01-descoberta-claude-agent-sdk.md#95--rewindfiles-sobrescreve-alteração-manual-o-dryrun-não-avisa-e-não-há-filtro-por-arquivo)):

1. **sobrescreve alteração manual, em silêncio.** Arquivo que o usuário editou à mão depois do
   checkpoint volta ao conteúdo do checkpoint, com `canRewind: true` e `skippedLinks: 0`;
2. **`dryRun: true` não denuncia isso** — devolve contagens calculadas contra o checkpoint, e um
   reverte destrutivo parece trivial ali;
3. **não aceita filtro de arquivo.** Uma chamada reverte todos os divergentes do checkpoint.
   "Preservar o que o usuário editou e reverter o resto" não é implementável sobre essa API.

Então o mecanismo é nosso, e do SDK usamos só os hooks:

| Hook | O que guarda |
|---|---|
| `UserPromptSubmit` | abre o checkpoint do turno: `prompt_id` e o texto do prompt, que rotula o ponto de desfazer |
| `PreToolUse` | no primeiro toque do turno num caminho, o **conteúdo anterior** — ou "ausente", para poder apagar o que o turno criou |
| `PostToolUse` | hash e mtime do **resultado**: a linha de base da divergência |
| `PostToolUseFailure` | nada — tool que falhou não mexeu no arquivo |

A chave é `(session_id, prompt_id, path)`. O `prompt_id` vem do `BaseHookInput` em **todo** hook
("UUID correlating a user prompt with all subsequent events until the next prompt"), então o
turno de um snapshot é sabido sem ler o transcript.

Desfazer para um `prompt_id`, então, é voltar ao **momento anterior** àquele turno: para cada
caminho que aquele turno **ou um posterior** tocou — cada um no snapshot do primeiro desses turnos
que o tocou —, comparar o estado atual com o que a sessão deixou por último. Um arquivo que um turno
posterior escreveu também não estava assim naquele momento, e "voltar para antes deste turno" é um
ponto no tempo. O alcance é a sessão viva **e as sessões anteriores da mesma conversa** — uma nossa
continuada in-place —, pela coluna `claude_session_id` do journal; um fork não alcança nada da
origem. Antes de qualquer outra pergunta, o caminho que **já está** como estava no ponto fica como
está: é o que torna o segundo desfazer para o mesmo ponto idempotente —

| Situação | O que fazemos |
|---|---|
| igual ao que a sessão deixou | restaura o snapshot |
| **diferente** — alguém editou depois | **preserva**, e o resultado diz qual arquivo e por quê |
| virou symlink, hard link ou arquivo não regular, ou o pai deixou de resolver | recusa: sem essa checagem, restaurar é caminho para escrever fora do workspace |
| não foi snapshotado (acima do limite de tamanho, ou ilegível) | preserva (`notRestorable`), e a UI não promete o que não pode cumprir |
| nada registra como a sessão o deixou | preserva (`noBaseline`): o desfazer não adivinha |

Mais três regras que o revert próprio obriga:

- **restauração atômica** por arquivo: temporário no mesmo diretório, depois `rename`. Falha no
  meio deixando arquivo truncado é pior que não ter revertido;
- **sob a trava do caminho**, a mesma que o salvar da pessoa pelo editor toma (`PATH_LOCK`, da
  plataforma): restaurar e salvar o mesmo arquivo nunca se intercalam, e o disco termina com uma
  versão inteira — o `ETag` diz qual. A escrita da pessoa é, para o desfazer, **alteração manual**:
  ele a preserva (`modifiedOutside`) — ver [ADR-015](../shared/00-decisions.md#adr-015--o-humano-escreve-no-disco-pela-web);
- **resultado parcial é first-class:** o evento carrega revertidos **e** preservados, com motivo
  — não um booleano;
- **não exige sessão viva.** `rewindFiles` era método de `Query`; nosso store não é. "Sessão
  fechada não desfaz" permanece como **política**, não como limitação;
- **o próprio desfazer é escrita da sessão**: depois de restaurar (ou apagar) um caminho, a linha de
  base passa a ser o que o desfazer deixou — sem isso, um segundo desfazer para um ponto anterior
  leria o arquivo restaurado como edição de outra pessoa;
- **fora de `idle` é recusado** com `SESSION_LOCKED`, e dois desfazeres da mesma sessão também: o
  segundo planejaria contra um disco que o primeiro está reescrevendo.

`enableFileCheckpointing: true` continua ligado, porque é o `/rewind` do próprio usuário no
editor. Ele não é mais o nosso mecanismo.

---

## Logging desta borda

Obrigatório, em `debug` — ver [logging](../shared/03-logging.md):

| `op` | Quando | Cuidado |
|---|---|---|
| `claude.input` | prompt enviado à fila | truncar em 2 KB; pode conter segredo |
| `claude.output` | cada `SDKMessage` recebido | logue `type` e `subtype` sempre; payload truncado |
| `claude.permission.request` | `canUseTool` chamado | logue o `input` **inteiro** — é auditoria |
| `claude.permission.resolve` | decisão devolvida | `decision`, `resolvedBy`, `durationMs` |
| `claude.session.lifecycle` | start / close / crash | `exitReason`, `pid` |

Nunca logue conteúdo de arquivo lido pela tool `Read` — só `path` e `bytes`.
