# Persistência — PostgreSQL 18 + Drizzle

Voltar para o [índice do backend](README.md).

---

## O que vai no banco (e o que não vai)

| Vai para o Postgres | Fica fora |
|---|---|
| Usuários, devices, tokens | **Transcript das conversas** — vive no JSONL do Claude |
| Regras de permissão persistidas | Sessões **vivas** — estado de processo, em memória |
| Histórico de permission requests | Conteúdo de arquivo do workspace — inclusive o do histórico local, que é blob no disco |
| **Trilha de auditoria** | Credencial do Claude — é do SO, em `~/.claude/` |
| Metadados de workspace (allowlist, último uso) | |
| **Uso por turno — números, nunca texto** ([plano 16](../../plans/16-usage-and-cost/README.md)): tokens por modelo, custo em `numeric(20,9)`, a base do custo e a linha de base opaca do motor; os orçamentos, seus alertas e o fuso do usuário. Não duplica transcript: nenhuma coluna guarda o que foi dito, só ids, caminho, nome de modelo e vocabulário fechado | O custo de sessões externas (VS Code, terminal) — nunca passa por aqui |
| Configuração do Claude por usuário: padrões, servidores MCP (segredo **cifrado**), aprovações do `.mcp.json`, plugins, preferências de skills | O conteúdo de arquivos de `.claude/` e de plugins — lido do disco a cada pedido |

**Não duplique o transcript.** O Claude já persiste em `~/.claude/projects/*.jsonl`, e é o
mesmo arquivo que o VSCode usa. Copiar para o Postgres cria duas fontes de verdade que
divergem. Leia via funções do SDK. Ver [04a-claude.md](04a-claude.md).
A regra é de máquina: `pnpm lint:arch` reprova (`transcript-is-never-persisted`) qualquer arquivo
de `adapter/outbound/persistence/` ou `infrastructure/database/` que alcance o que lê uma conversa
— os casos de uso e o store do `transcript`, os adapters sobre o SDK, o tipo da mensagem. Nomear
uma conversa pelo id (`@domain/transcript`) continua permitido.

**O que o banco guarda sobre sessão de Claude é procedência, não conteúdo:** que *nós*
iniciamos aquele `sessionId`. O SDK não informa a origem de uma sessão, e é esse registro que
permite rotular "nossa" e "externa" na lista — e escolher a estratégia de retomada. Uma linha
de metadado não é duplicar transcript.

Esse registro é a tabela `session_origins` — `claude_session_id` (chave), `session_id`,
`user_id`, `workspace_path`, `opened_at`, e nenhuma coluna de conteúdo. Dona é `session`, que a
grava **antes** do `query()`, com o UUID que ela mesma cunhou e passou ao SDK como `sessionId`;
falha ao gravar não abre a sessão. Gravar a mesma conversa duas vezes mantém o primeiro dono.
Uma **retomada por fork** grava a linha do id novo antes do `query()`, pela mesma regra; a conversa
de origem, começada fora, continua sem linha — não é nossa. Uma retomada **in-place** não grava
nada: a linha foi escrita quando a conversa foi aberta.

A migration `0021` ([plano 28 · B-11](../../plans/28-agent-neutral-core/F1-engine-port.md#b-11--conversationref-nas-portas-e-no-banco-)) nomeia a
conversa por **motor**: `session_origins` ganha `engine` e `conversation_id` (não nulos, com índice
único por `(engine, conversation_id)`), e as duas tabelas do journal ganham os mesmos dois campos,
anuláveis juntos como a coluna antiga. Cada linha anterior foi copiada de `claude_session_id`, com
`engine = 'claude'`, e a própria migration confere a contagem — linha que perdesse a conversa aborta
tudo. O motor não tem default: o código sempre diz qual. A coluna `claude_session_id` continua escrita
ao lado das novas, e é lida por ninguém, até a janela do protocolo anterior fechar; uma migration da
F7 a remove e faz de `(engine, conversation_id)` a chave.

A migration `0022` ([plano 28 · B-26](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-26--os-modos-canônicos-no-backend-e-no-banco-))
guarda os modos **canônicos**: em `claude_defaults.permission_mode`, `default` vira `ask` e `plan` vira
`readOnly`, e a `CHECK` `claude_defaults_mode_known` dá lugar à `claude_defaults_mode_canonical`
(`ask`, `acceptEdits`, `readOnly`, `allowAll`). É idempotente: rodada duas vezes, não muda nada.

A migration `0055` ([plano 38 · B-05](../../plans/38-workflow-builder-assistant/F1-builder-session.md#b-05--a-origem-builder-))
troca a `CHECK` `session_origins_origin_kind_known` da `0041` — que aceitava `human` e `workflow` — por uma
que aceita também `builder`: a sessão do assistente do editor grava só o tipo, sem execução, sem lote e
com profundidade 0. A conversa dela vive em memória e não tem tabela
([ADR-032](../shared/00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica)).

A migration `0012` acrescenta `session.resumed` e `session.forked` ao CHECK de
`audit_events.kind`: retomar é fato da trilha, gravado antes do subprocesso, com a conversa
continuada como sujeito e o workspace como rótulo — nunca o resumo, que é o primeiro prompt.

**E guarda o estado em que a sessão deixou cada arquivo** — caminho, hash e mtime, gravados no
hook `PostToolUse`. É o que permite ao desfazer distinguir "como a sessão deixou" de "alterado
à mão depois", porque o store de checkpoint do CLI guarda conteúdo puro e não sabe quem
escreveu. Ver [04a-claude.md](04a-claude.md#desfazer-arquivos--o-store-é-nosso).

Esse registro é **tabela própria, dona é `session`**, e **não** entra na trilha de auditoria:
a linha é sobrescrita a cada nova escrita no mesmo arquivo, e a trigger append-only da trilha
aborta `UPDATE` — misturar as duas quebraria uma das duas garantias. Uma é "o que resultou,
agora"; a outra é "o que aconteceu, para sempre".

**E guarda o conteúdo anterior**, por turno, chaveado por `(session_id, prompt_id, path)`: é o
snapshot que o desfazer restaura, arquivo por arquivo. Ele existe porque o `rewindFiles()` do
SDK não aceita filtro de arquivo — reverter alguns e preservar outros só é possível com store
próprio. Conteúdo grande **não** vai para o Postgres: a linha guarda o metadado e aponta para o
blob em disco, com teto e purga que nunca alcança sessão viva (referência medida: o store
equivalente do CLI ocupa 6,6 MB para 54 sessões).

A migration `0013` ([plano 04 · F4](../../plans/04-transcript-and-resume/F4-checkpoint.md)) muda
três coisas, uma razão cada:

- **`claude_session_id` nas duas tabelas do journal.** Uma conversa nossa continuada in-place é
  uma sessão viva **nova** sobre a **mesma** conversa, e os pontos de desfazer das sessões
  anteriores são dela também: o alcance do desfazer é a sessão viva **mais** a conversa que ela é.
  Anulável — linha anterior à `0013` não nomeia conversa e só é alcançada pela própria sessão;
- **`session_file_states.hash` anulável.** `NULL` diz que a sessão deixou **nenhum arquivo** ali: o
  próprio desfazer removeu um que o turno desfeito criara. Continua sendo linha de base — sem ela,
  um segundo desfazer para um ponto anterior leria o arquivo ausente como obra de outra pessoa;
- **`audit_events.details` (jsonb) e o tipo `session.filesRewound`.** Desfazer muda o disco e
  entra na trilha **antes** de escrever, com o ponto e cada caminho com o que acontecerá a ele —
  nunca conteúdo de arquivo, nunca mensagem da conversa. Trilha indisponível não desfaz.

A purga do store de snapshots roda num job interno (`SnapshotPurgeJob`, a cada 10 minutos, o
primeiro um minuto depois do boot) e preserva o que qualquer sessão viva alcança — as dela e as das
sessões anteriores da mesma conversa. As linhas do que ela remove saem junto, para nenhum
checkpoint apontar para blob que não existe.

---

## Drizzle, não Prisma nem TypeORM

Ver [ADR-003](../shared/00-decisions.md#adr-003--postgresql-18-desde-o-início-com-drizzle-orm).
Em resumo: o schema Drizzle é TypeScript puro, sem geração de cliente e sem decorator em
entidade — nada vaza para `domain/`.

### Schema mora em `infrastructure/`, não em `domain/`

```
src/infrastructure/database/schema/
├── auth.schema.ts
├── permission.schema.ts
├── workspace.schema.ts
├── audit.schema.ts
└── index.ts
```

A tabela **não é** a entidade. `Session` (domínio) e `sessions` (tabela) são coisas
diferentes, ligadas por um mapper no adapter:

```
domain/session/entities/session.entity.ts  ←─ mapper ─→  infrastructure/database/schema/session.schema.ts
                        (adapter/outbound/persistence/session/session.mapper.ts)
```

Parece cerimônia até a primeira vez em que a tabela precisa mudar sem que a regra de negócio
mude — ou o contrário.

---

## Repositório

Interface em `application/<domínio>/ports/`, implementação em
`adapter/outbound/persistence/<domínio>/`:

```ts
// src/application/permission/ports/permission-rule.repository.ts
export interface PermissionRuleRepository {
  grant(rule: PermissionRule, now: Date): Promise<RuleGrant>          // atômico: a equivalente ativa, ou esta
  findById(ruleId: string): Promise<PermissionRule | null>
  findApplicable(userId: UserId, projectPath: string | null, now: Date): Promise<PermissionRule[]>
  listFor(userId: UserId): Promise<PermissionRule[]>
  saveRevocation(rule: PermissionRule): Promise<void>
}
export const PERMISSION_RULE_REPOSITORY = Symbol('PermissionRuleRepository')
```

Regras:

- Repositório devolve **entidade de domínio**, nunca row do Drizzle.
- Um repositório por agregado, não por tabela.
- Query específica de leitura para tela não precisa passar pelo agregado — pode ser um
  *read model* que devolve DTO direto. Forçar toda leitura pelo agregado gera N+1 e
  hidratação inútil.
- **Sem lógica de negócio no repositório.** Ele busca e grava.

---

## Migrations

```
src/infrastructure/database/migrations/
├── 0000_initial.sql
├── 0001_add_permission_rules.sql
└── meta/
```

- Geradas por `drizzle-kit generate` a partir do schema; **revisadas à mão** antes do commit.
- **Nunca edite uma migration já aplicada.** Crie a próxima.
- Toda migration precisa ser reversível, ou trazer o plano de reversão no comentário do topo.
- Mudança destrutiva (drop de coluna) em **duas** entregas: primeiro para de usar, depois
  remove. Cliente antigo ainda está no ar durante o deploy.
- Migration roda no start do processo, atrás de advisory lock — duas instâncias subindo
  juntas não corrompem o schema.

---

## Convenções de schema

| Item | Convenção |
|---|---|
| Tabela | `snake_case`, plural: `permission_rules` |
| Coluna | `snake_case`: `created_at` |
| PK | `id`, tipo `uuid`, default `gen_random_uuid()` |
| FK | `<singular>_id`: `user_id` |
| Timestamp | `timestamptz`, **sempre**. Nunca `timestamp` sem fuso |
| Booleano | prefixo `is_` / `has_`: `is_revoked` |
| Enum | `text` + CHECK constraint, não `enum` nativo (migrar enum do PG é doloroso) |
| Soft delete | só onde é requisito; então `deleted_at timestamptz` |
| JSON | `jsonb`, nunca `json` — exceto onde a **ordem das chaves é o dado**, que o `jsonb` desfaz: `workflow_versions.parsed` ([32 · D-78](../../plans/32-workflow-engine/decisions.md#f9--e2e)) |

Colunas de auditoria em toda tabela: `created_at`, `updated_at`. Onde houver ator:
`created_by`, `updated_by`.

**Índice é decisão explícita.** Toda FK usada em join tem índice; toda coluna de filtro
frequente tem índice; índice novo entra junto com a query que o justifica, na mesma migration.

### O device do celular

A unicidade do aparelho é o **índice único composto `(user_id, install_id)`**, não o `install_id`
sozinho. A identidade é do aparelho, mas a aprovação é do usuário: com a chave simples, o
registro do usuário B no mesmo celular sobrescreveria a linha já aprovada do usuário A, e a
aprovação seria herdada em silêncio. O índice nasce composto na migration que cria a tabela —
depois seria migração em tabela com dado. Ver
[08-authentication](../shared/08-authentication.md#device-e-o-canal-mobile).

**Transição de estado é `UPDATE` condicional; o resto nunca toca o `status`**
([17 · B-05](../../plans/17-devices/F1-devices-backend.md#b-05--transição-de-estado-com-guarda-no-banco-)).
Um `save()` que regrava a linha inteira grava o `status` que o use case **leu** — e uma revogação que
entrou entre a leitura e a escrita é desfeita: o app reabrindo, ou o token recusado sendo esquecido,
devolveria `approved` a um aparelho revogado. A entidade prova que revogado é terminal em memória;
quem prova no banco é a instrução:

- **aprovar** é `UPDATE … SET status = 'approved' WHERE status = 'pending'`, e **revogar** é
  `UPDATE … SET status = 'revoked' WHERE status <> 'revoked'` — o número de linhas diz se houve
  transição, e é o banco que garante o terminal;
- **escrita que não é transição** — reabrir o app (`refresh`), esquecer token, último acesso, desfecho
  do push, rótulo — é um `UPDATE` só **dos seus** campos;
- **esquecer token recusado** é *compare-and-clear*: só apaga se o token gravado ainda é o recusado,
  senão a rotação que chegou no meio perde o token novo;
- **último acesso** só anda para a frente e uma vez por janela de 5 minutos:
  `SET last_seen_at = greatest(last_seen_at, $at) WHERE last_seen_at < $at - janela`;
- o registro novo continua sendo o `INSERT` com a chave `(user_id, install_id)`.

**As colunas do plano 17**, numa migration nova, todas **anuláveis** — as linhas de hoje não têm nada
disso, e nenhum aparelho muda de estado ao migrar ([17 · B-06](../../plans/17-devices/F1-devices-backend.md#b-06--migration-e-entidade-o-aparelho-se-reconhece-)):

| Coluna | O que é |
|---|---|
| `label` | o rótulo do dono; `null` exibe o nome informado. O `name` de sempre passa a ser lido como **nome informado** pelo app, e o registro nunca escreve o rótulo |
| `model`, `os_version` | o que o app informa (≤ 100 e ≤ 50 caracteres, como o contrato) |
| `notification_permission` | `text` + `CHECK` (`granted`, `denied`, `notAsked`, `unavailable`); `null` é "o app não disse", nunca `denied` |
| `last_push_at`, `last_push_outcome` | o instante e o desfecho da última entrega (`CHECK`: `delivered`, `tokenRejected`, `rejected`, `failed`) — nunca conteúdo |

O **código de verificação** não é coluna: é recalculado do `installId` por função pura do domínio,
e não guardar é o que garante que ele nunca diverge do aparelho. "Conectado agora" também não: vem do
registro de connections em memória. E o último acesso guarda **só o instante** — nem IP, nem user
agent, nem localização ([17 · D-02](../../plans/17-devices/decisions.md#d-02--último-acesso)).

### Os fatos de conta

`audit_events` é irmã de `audit_entries`, não um alargamento dela. A trilha de invocação é moldada
em torno de **uma invocação** — uma sessão, um nome de tool, um input exato —, e nenhuma das três
colunas tem valor honesto para "este celular foi aprovado". Tornar as três anuláveis transformaria
cada `NOT NULL` da tabela cuja razão de existir é poder ser confiada em um talvez.

O que a irmã copia é a disciplina: `seq` que ordena enquanto `at` filtra, ULID cunhado pelo
`IdGenerator` do domínio em vez de default do banco, e as mesmas duas triggers — `UPDATE` aborta
sempre, `DELETE` aborta dentro do piso de 90 dias. Ver
[03-modules](03-modules.md#audit) e
[08-authentication](../shared/08-authentication.md#logging).

**A escrita da pessoa nos arquivos** entra aqui também, pela migration `0016_file_events`, que só
acrescenta ao `CHECK` os kinds `file.created`, `file.written`, `file.moved`, `file.copied`,
`file.deleted` e `file.failed` — sem tocar na `0013`, já aplicada. O `subject_id` é o caminho real, o
`subject_label` o relativo à pasta aberta, e `details` leva tamanhos, hashes antes e depois, origem e
destino, contagem e `sensitive` — **nunca conteúdo de arquivo**: o conteúdo do workspace continua
fora do banco. O fato é gravado **antes** do disco; `file.failed` aponta (`details.failedEventId`)
o fato cuja escrita o disco recusou depois ([ADR-015](../shared/00-decisions.md#adr-015--o-humano-escreve-no-disco-pela-web)).
A leitura é `GET /audit-events`, no módulo de consulta ([03-modules](03-modules.md#audit)).

A F7 e a F8 do plano 07 acrescentam dois kinds, cada um por migration nova: `file.downloaded`
(`0017_file_downloads`) — baixar tira conteúdo da máquina, e entra antes do primeiro byte — e
`file.restored` (`0018_file_history`), a restauração de uma versão do histórico local. O upload
grava os `file.created`/`file.written` de sempre, com `details.source: upload`.

**A gestão de regras** ([plano 15](../../plans/15-rules-management/README.md), B-05) acrescenta três
kinds pela `0029_rules_management`: `permission.ruleExpiryChanged` (`details`: `from`, `to` — encurtar
ou estender a validade), `permission.rulesExported` (`details`: `count`, os filtros usados) e
`permission.rulesImported` (`details`: `count`, `created`, `existing`). Os que já existem ganham
`details` quando há o que dizer: `permission.ruleGranted` com `grantedVia`, `templateId`,
`restoredFrom`; `permission.ruleRevoked` com `batchId`. Uma regra restaurada não tem kind próprio — é
um `permission.ruleGranted` novo, com `restoredFrom` apontando para a que foi desfeita. Nunca input de
tool, conteúdo de arquivo, nem padrão ou pasta de outra pessoa.

**O terminal integrado** ([plano 12](../../plans/12-integrated-terminal/README.md), B-12, D-03)
acrescenta três kinds pela `0031_terminal`: `terminal.opened` — gravado **antes** do spawn; `details`:
pasta, perfil, shell, tamanho, `connectionId`, `clientKind` (`web`/`app`) e o endereço **do socket**,
nunca de um cabeçalho —, `terminal.attached` (outra connection tomou o terminal; `details`: a connection
nova e o endereço) e `terminal.closed` (`details`: `durationMs`, `code`, `signal`, `reason` — os
motivos de `terminal.exited` mais `spawnFailed` — e `bytesIn`/`bytesOut`, **contagens**). Nenhum kind
leva uma tecla ou a saída: a senha digitada no `sudo` seria uma. Sem trilha, não abre nem reanexa;
indisponível no fechamento, o shell morre assim mesmo e o `error` vai para o log. A mesma migration cria
`terminal_settings` (uma linha por usuário: `custom_profiles` jsonb — nome, caminho, argumentos, nunca
variáveis de ambiente —, `default_profile` e `shell_integration`), que segue o usuário, não o navegador
([06 · D-13](../../plans/06-workbench/decisions.md)); quem nunca salvou não tem linha e lê os padrões.

**Os aparelhos** ([plano 17](../../plans/17-devices/README.md)) acrescentam dois kinds, cada um por
migration nova: `device.renamed` (`0033`; `details`: o rótulo anterior e o novo) e `device.pushTested`
(`0034`; `details`: só o desfecho — `delivered`, `tokenRejected`, `rejected`, `failed` —, nunca título,
corpo nem token). A revogação automática do inativo é um `device.revoked` como outro, com
`details: { by: 'job', reason: 'inactive' }`.

**Os logs e diagnóstico** ([plano 18](../../plans/18-logs-and-diagnostics/README.md), B-06) acrescentam
dois kinds pela `0036_diagnostics_kinds`, que recria o `CHECK` sem tocar nas anteriores:
`diagnostics.logLevelChanged` (`details`: `from`, `to` — cada mudança efetiva do nível do backend em
execução e cada volta; o nível elevado não tem prazo, e a trilha é o que impede que seja esquecido) e
`diagnostics.logsExported` (`details`: o filtro **sem** o texto da busca, a contagem e se cortou no
teto). A sonda ativa de um motor é o `engine.diagnosticsProbed` da extensão, que o `CHECK` já tinha
desde a `0025_neutral_audit_kinds` do plano 28 — resultado e duração, o motor no payload. Nenhum dos três
leva uma linha de log nem texto do agente: o log não é persistido no banco
([18 · D-03](../../plans/18-logs-and-diagnostics/decisions.md#d-03--onde-os-logs-ficam-para-serem-lidos)).

**Uso e custo** ([plano 16](../../plans/16-usage-and-cost/README.md), B-04) acrescenta três kinds pela
`0037_usage`, que recria o `CHECK` sem tocar nas anteriores: `usage.budgetCreated`,
`usage.budgetUpdated` e `usage.budgetDeleted` — criar, editar e apagar um orçamento é mexer num
controle sobre as sessões (um orçamento bloqueante recusa prompts). Entram **antes** de valer, com
`details` de escopo, pasta, período, unidade, limite antes e depois e modo; trilha indisponível não
muda o orçamento (S-98). A recusa de um prompt por orçamento **não** entra: seria repetida a cada
tentativa, e é log `warn` e erro traduzido
([16 · D-13](../../plans/16-usage-and-cost/decisions.md#d-13--mudança-de-orçamento-na-trilha)).

As tabelas do módulo, na mesma `0037_usage`: `usage_turns` (um turno, chave `turn_id` — a reentrega
não duplica —, com `engine` + `conversation_id`, `outcome` canônico do plano 27, `cost_usd`
`numeric(20,9)` anulável, `cost_basis` e `engine_baseline jsonb` opaco), `usage_turn_models` (por
`(turn_id, model)`, cada categoria de token anulável — o motor que não a informa grava nulo, nunca
zero), `usage_settings`, `usage_budgets` (apagado é `deleted_at`, para o desfazer; um vivo por escopo
e período, por índice único parcial), `usage_budget_alerts` (único por `(budget_id, period_start,
threshold)` — é o que faz o alerta sair uma vez, e o `seen_at` do dono vale em todo aparelho) e, na
extensão do Claude, `claude_rate_limits` (a última leitura de cada janela da conta da máquina). Os
índices nascem com a consulta que os justifica: `(user_id, completed_at)` para resumo, série e quebra;
`(user_id, workspace_path, completed_at)` para o filtro por pasta; `(session_id)` para o detalhe da
sessão; `(engine, conversation_id, completed_at)` para o detalhe da conversa e a linha de base da
retomada.

**A configuração do Claude** ([plano 13](../../plans/13-claude-settings/README.md)) acrescenta os kinds
`claude.defaultsChanged`, `claude.mcpServerAdded`, `claude.mcpServerChanged`, `claude.mcpServerRemoved`,
`claude.mcpServerToggled`, `claude.mcpServerTested`, `claude.mcpProjectServerApproved`,
`claude.mcpProjectServerRejected`, `claude.pluginAdded`, `claude.pluginUpdated`, `claude.pluginToggled`,
`claude.pluginRemoved` e `claude.skillSourceToggled`, pela `0020_claude_config`. São autorização
antecipada do mesmo peso de uma regra `always`: cada um amplia o que roda antes de alguém ser perguntado.
Entram **antes** do efeito; `details` leva o comando, os argumentos (redigidos quando têm forma de
segredo) e a URL por extenso e só os **nomes** das variáveis e cabeçalhos — nunca um valor.

### A configuração do Claude

As tabelas da `0020_claude_config`, todas **por usuário** — o CLI da máquina tem um login, e o que uma
pessoa configurou nunca chega à sessão de outra:

| Tabela | O quê | Chave |
|---|---|---|
| `claude_defaults` | o padrão do usuário (`folder_path` nulo) e a sobreposição de uma pasta, que vale para as subpastas: modelo, modo (nunca `bypassPermissions`, pelo `CHECK`), esforço, thinking, output style, modelo reserva; campo nulo é "não definido aqui" | `(user_id, folder_path)` `NULLS NOT DISTINCT` |
| `mcp_servers` | o store de servidores: nome, escopo `user`/`folder` (e a pasta), transporte, comando e argumentos, ou URL, ligado | `(user_id, scope, folder_path, name)` `NULLS NOT DISTINCT` |
| `mcp_server_secrets` | os valores de env e de cabeçalho, **AES-256-GCM** com a chave lida de um arquivo (`RC_MCP_SECRET_KEY_FILE`): `ciphertext`, `iv`, `tag` — nunca o valor em claro, e nunca de volta pela API ([13 · D-02](../../plans/13-claude-settings/decisions.md#d-02--segredo-de-servidor-mcp)) | `(server_id, kind, name)`, apagada com o servidor |
| `mcp_project_approvals` | a aprovação **nossa** de uma entrada do `.mcp.json` de uma pasta, pelo digest da entrada normalizada: mudou, volta a pendente | `(user_id, folder_path, name)` |
| `claude_plugins` | plugin local (diretório da allowlist) ou de marketplace (baixado pelo backend para `RC_CLAUDE_PLUGINS_DIR`, fixado no commit), o digest **aprovado**, ligado | `(user_id, path)` |
| `claude_skill_preferences` | quais origens de skill estão ligadas e quais skills desligadas, do usuário ou de uma pasta | `(user_id, folder_path)` `NULLS NOT DISTINCT` |

Uma escrita concorrente vence por inteiro: cada gravação é um `INSERT … ON CONFLICT DO UPDATE` da linha
inteira, nunca campo a campo.

### O histórico local

`file_history_entries` (migration `0018_file_history`) guarda o **metadado** de cada versão que uma
escrita da pessoa perderia: o caminho real (o sujeito, como na trilha), o relativo à pasta da
escrita (o rótulo), o tipo da entrada (`file`·`directory`), o sha256 e o tamanho, o motivo (`save`,
`delete`, `restore`, `upload`), se foi guardada (`yes`, ou `tooLarge` acima do teto de snapshot),
quem e quando, e o `batch_id` que junta os itens de um mesmo apagamento. **Nenhuma coluna de
conteúdo**: o conteúdo vai para um blob no disco do backend, endereçado pelo sha256 — a mesma razão
do store de snapshots do desfazer, que é a desta tabela não estar no Postgres com o conteúdo junto.
Não é trilha: a purga apaga linhas (por arquivo, por idade e pelo total dos blobs), e o fato que
importa para sempre — que a pessoa salvou, apagou ou restaurou — já está em `audit_events`
([ADR-015](../shared/00-decisions.md#o-histórico-local--o-backend-passa-a-guardar-conteúdo-da-pessoa)).

- O id é ULID do domínio e um `seq` (identity) ordena as páginas e a purga, como nas trilhas; o
  `created_at` é do relógio da aplicação, porque a retenção conta dele.
- `CHECK`s: tipo, motivo e `kept` conhecidos; arquivo sempre com `hash` e `size_bytes`, pasta sem
  os dois e sempre `kept = 'yes'`; `hash` só hex de 64 (é o nome do blob, nunca um caminho); só o
  `delete` tem `batch_id`, e só ele guarda pasta.
- Índices: `(path, seq DESC)` para as versões de um caminho, `path text_pattern_ops` para o prefixo
  `LIKE '<pasta>/%'` (os caracteres de padrão do nome da pasta são escapados), `batch_id`,
  `created_at` (retenção) e `hash` (o que a varredura deixa).
- **Uma trava para os dois lados:** guardar toma `pg_advisory_xact_lock_shared` na chave do
  histórico enquanto grava o blob (temporário + `rename`, ao lado) e a linha; a purga toma
  `pg_advisory_xact_lock` exclusivo na mesma chave e só então varre. Uma guarda que falha no meio
  desfaz as linhas e deixa, no máximo, um blob que ninguém nomeia — que a próxima varredura leva.

### As regras de permissão

`permission_rules` guarda só o que precisa sobreviver ao processo — escopo `project` e `always`. A
regra de `session` fica em memória e morre com o subprocesso, que é o que ela significa.

- `user_id` e `expires_at` são **`NOT NULL`**: regra é de uma pessoa, e toda regra expira. O teto da
  validade é configuração, conferida na criação — um `CHECK` congelaria o número numa migration.
- **Nunca se apaga uma regra.** Revogar grava `revoked_at` e a linha fica: `permission_requests.rule_id`
  aponta para a regra que resolveu, e "qual regra deixou isto rodar?" precisa de resposta depois da
  revogação.
- **Sem índice único**, de propósito: "a mesma regra duas vezes é uma" vale entre as **ativas**, e
  estar ativa depende do relógio, que um índice não lê. O repositório serializa a concessão da
  mesma regra com um *advisory lock* de transação sobre usuário, escopo, projeto, padrão e decisão.
- O escopo e o projeto concordam por `CHECK`: `project` tem `project_path`, `always` não.
- Cinco colunas anuláveis, da `0029` ([plano 15](../../plans/15-rules-management/README.md), B-07):
  `granted_via` (`approval`/`request`/`import`/`restore`, por `CHECK`; `NULL` numa regra anterior à
  migration — "origem não registrada", nunca um palpite), `granted_from_request_id` (o pedido que um
  card respondeu), `template_id` (o modelo do catálogo, se veio de um), `restored_from` (a regra
  revogada que um `restore` desfaz — [D-11](../../plans/15-rules-management/decisions.md#d-11--desfazer-a-revogação))
  e `expiry_reminded_at` (quando o job de lembrete avisou por último sobre esta regra — estender a
  regra a limpa, como uma concessão nova nunca a grava — [D-18](../../plans/15-rules-management/decisions.md#d-18--por-onde-o-lembrete-de-expiração-chega)).

Ver [a F0 do plano 03](../../plans/03-rules-and-audit/F0-rules.md) e a
[D-10](../../plans/03-rules-and-audit/decisions.md#d-10--dois-caminhos-para-nascer-uma-rotina).

### As pastas que o usuário abriu

`workspace_folders` (migration `0014`) é uma linha **por pasta**, e ela é duas coisas ao mesmo tempo:
um recente e — enquanto a aba está aberta — uma aba de pasta
([06 · D-14](../../plans/06-workbench/decisions.md#d-14--onde-gravar-recentes-e-pastas-abertas)). Duas
tabelas seriam duas linhas para o mesmo fato "esta pessoa abriu esta pasta". A `workspaces`, que diz
qual **raiz** foi usada, não muda.

- A chave é `(user_id, path)`, como a de `workspaces`: abrir a mesma pasta duas vezes, ou de duas
  janelas ao mesmo tempo, atualiza a linha em vez de somar outra. É também o índice que toda
  consulta lê — toda consulta é "as pastas de um usuário".
- `last_opened_at` é nulo para a pasta tirada dos recentes com a aba aberta, e `tab_position` é nulo
  com a aba fechada; três `CHECK` repetem no banco o que o domínio garante: linha que não é recente
  nem aberta não fica, fixada é recente, posição não é negativa.
- As escritas que decidem contra as outras pastas do usuário — abrir contra o teto de abas,
  reordenar contra o conjunto aberto, podar os recentes além do teto — rodam numa transação atrás
  de um **advisory lock de transação sobre o usuário**. Sem ele, duas janelas abrindo duas pastas
  ao mesmo tempo leriam sete abas e abririam a oitava cada uma. As decisões são do domínio
  (`decideOpening`, `reorderTabs`, `recentBeyondLimit`); o repositório só as torna atômicas.

### O histórico de notificações

`notifications` (migration `0015`) guarda o centro de notificações do web por usuário
([06 · D-17](../../plans/06-workbench/decisions.md#d-17--o-que-vira-notificação-e-onde-vive-o-histórico)):
uma chave e os parâmetros dela, **nunca** conteúdo de conversa nem comando — a chave vem de um
catálogo fechado que o domínio confere antes de gravar
([06 · D-19](../../plans/06-workbench/decisions.md#d-19--o-catálogo-de-chaves-das-notificações)).

- O `id` é um ULID cunhado pelo domínio, como o das trilhas; `seq` é por onde a página é cortada,
  pela mesma razão de lá — duas entradas caem no mesmo milissegundo.
- `(user_id, client_id)` é único: o cliente que não recebeu a resposta manda de novo, e fica uma.
- `created_at` **não tem default**: é carimbado pelo relógio da aplicação, e a retenção conta dele.
- O teto de **200** é aplicado na transação que grava, atrás de um advisory lock sobre o usuário —
  duas gravações simultâneas com o usuário no teto não deixam 201. A retenção de **30 dias** (720
  horas, pelo mesmo motivo do piso da trilha) é um job de hora em hora.
- Índices, cada um com a consulta que o justifica: `(user_id, seq DESC)` para as páginas,
  `created_at` para a purga, e o par único para a gravação idempotente.

### A caixa de decisões

`decisions` (migration `0040`) guarda as decisões **abertas por quem precisa da resposta**
([plano 31](../../plans/31-workflow-decisions/README.md)). Os pedidos de permissão pendentes **não**
estão aqui: são projetados do registro em memória na hora da leitura, e morrem com o processo, como o
pedido ([31 · D-02](../../plans/31-workflow-decisions/decisions.md#f0--normas-e-contrato)).

- O `id` é um ULID cunhado pelo domínio. `(user_id, idempotency_key)` é único: quem abre com a mesma
  chave recebe a mesma decisão, sem segunda linha nem segundo evento.
- `questions`, `recommendation` (dentro de cada pergunta), `evidence`, `source_ref` e `answer` são
  `jsonb` — a forma é do contrato, e o banco não a consulta por dentro, exceto o `source_ref ? 'runId'`
  da retenção.
- **Responder é atômico entre processos**: `UPDATE … SET status = 'answered' … WHERE id = ? AND status =
  'open'`; nada atualizado → a mesma transação lê o vencedor. O job de prazo escreve pelo mesmo
  predicado, e quem chegar primeiro vence.
- `reminders_sent` é o número de degraus de lembrete já enviados, gravado **antes** do envio — um job
  reiniciado nunca manda o mesmo degrau duas vezes.
- `created_at` **não tem default**: é carimbado pelo relógio da aplicação, como o das notificações.
- **Retenção** ([31 · D-12](../../plans/31-workflow-decisions/decisions.md#f1--backend)): 30 dias depois
  de `closed_at` (respondida, retirada, cancelada ou vencida), por um job de hora em hora; a que tem
  `source_ref ? 'runId'` sai com a execução, pela retenção das execuções (plano 33). Aberta nunca sai.
- Nunca título, contexto, texto livre nem resposta no log: o I/O diz ids, estados e contagens.
- Índices, cada um com a consulta que o justifica: `(user_id, status)` para a caixa e o contador,
  `deadline` das abertas (parcial) para o job de prazo, `created_at` das abertas que bloqueiam e não
  foram vistas (parcial) para o lembrete, `closed_at` (parcial) para a retenção e as recentes, e o
  par único para a abertura idempotente.

### Os workflows

As tabelas do módulo `workflow` ([plano 32](../../plans/32-workflow-engine/README.md),
[ADR-027](../shared/00-decisions.md#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto)),
numa migration versionada da [B-11](../../plans/32-workflow-engine/F2-persistence.md):

| Tabela | O que guarda |
|---|---|
| `workflows` | o workflow do usuário: o `name` da versão mais recente (para listar), a versão ativa ou nenhuma, criado em, apagado em |
| `workflow_versions` | cada versão: o **texto YAML inteiro** (`source`), o `content_hash`, o formato, a forma parseada (`json`, na ordem escrita — D-78), válida ou não, os erros e avisos (`jsonb`), a origem (`editor`·`import`·`template`·`restore`), o nome do arquivo importado, criada em e por. Único `(workflow_id, number)`; `workflow_id` anulável (a versão avulsa do plano 33) |
| `workflow_activations` | o histórico de ativações: versão, ativada em e por, desativada em, motivo |
| `workflow_runs` | a execução: workflow, versão, origem (`native`·`imported`), gatilho (`jsonb`), estado (`CHECK` com os oito do §8.3), posição, profundidade, execução pai, inputs, limites efetivos, custo (`amount`, `unit`), resumo, idioma, começo, fim, `row_version`; da importada (plano 33), `origin_run_id`, `content_hash`, `imported_at`, `imported_by` e `imported_file_name`, com o único `(user_id, origin_run_id, content_hash)` |
| `workflow_run_items` | os lotes de uma execução ([plano 34](../../plans/34-workflow-chained-work/README.md), migration `0049`): chave `(run_id, loop_seq, index)` — a entrada do laço e o lugar do lote —, o rótulo e quem o escreveu (`user`·`agent`), o valor da lista (`jsonb`), o estado (`CHECK` com os oito do §8.3), tentativas e visitas, os horários, a nota de passagem, a verificação e o commit (`jsonb`) |
| `workflow_run_steps` | a linha do tempo: uma linha por execução de passo, na ordem (`seq`), com o passo, o lote, a visita e a tentativa, o estado, os horários, o custo, a sessão e a conversa, o prompt, a saída e o erro (`jsonb`, a forma do §11.3) |
| `workflow_remediations` | cada controle e remediação aplicados: o erro, a ação, o texto, quem, de onde, quando, o resultado, a origem (`native`·`imported`) |
| `workflow_run_decisions` | o vínculo com a decisão do `decision`: a decisão, a execução, o passo e o lote ([32 · D-13](../../plans/32-workflow-engine/decisions.md#f2--persistência)) — o `decision` não conhece o workflow |
| `workflow_trigger_keys` | único `(workflow_id, event_id)`: o disparo idempotente |
| `workflow_waits` | o que uma execução em `waiting` espera, e até quando |
| `workflow_held_triggers` | a fila da pausa global ([32 · D-18](../../plans/32-workflow-engine/decisions.md#f3--gatilhos)): o fato guardado, até quando vale; único `(workflow_id, event_id)` |
| `workflow_settings` | o interruptor global, por usuário |
| `workflow_run_logs` | os logs de verificação e diagnóstico, compactados — quem escreve é o 34, e a importação do 33 |
| `workflow_test_cases` | os casos de teste de um workflow ([plano 42](../../plans/42-workflow-data-test-run/README.md), migration `0060`): o nome (até 80, único por workflow), as entradas, as escolhas, as falhas simuladas, o passo de início e o caminho esperado (`jsonb`, opcional), do dono; até 50 por workflow. São do workflow, não de uma versão |

- **Uma versão não se altera**: não há `UPDATE` de `workflow_versions`; salvar cria a próxima numa
  transação que lê a mais recente com trava de linha.
- **Uma transição de execução é uma transação**, que grava o estado, a posição, o custo, a linha nova
  de `workflow_run_steps` e, quando há, os lotes que mudou, os logs que guardou, a espera e a
  remediação; a concorrência é pela `row_version`.
  Uma leitura vê a execução antes ou depois de uma transição, nunca no meio.
- A chave do gatilho é gravada **na mesma transação** que cria a execução.
- Os limites que uma remediação aumenta (`raiseLimitAndContinue`) são gravados em `limits` na mesma
  transição que fecha o erro; as visitas aumentadas de um passo ficam em `limits.visits.<passo>`, e as
  iterações aumentadas de um `repeat` em `limits.iterations.<passo>` (plano 34).
- A migration `0050` (plano 34, F2) dá a `decisions` a chave do título (`title_key`, `title_params`)
  das decisões que o backend abre, acrescenta `command` à `CHECK` de `workflow_waits` e
  `workflow.verified` à de `audit_events`.
- A migration `0051` (plano 34, F3) acrescenta `workflow_runs.next_guidance`: a orientação que uma
  pessoa deu ao próximo lote (`POST …/guidance` com `target: nextItem`), gravada até ele começar e
  limpa na mesma transição que a passa à primeira entrada dele ([34 · D-49](../../plans/34-workflow-chained-work/decisions.md#f3--erros-e-remediação)).
- A migration `0052` (plano 34, F4) acrescenta `workflow_runs.work_folder` — a pasta que uma execução
  de trabalho trava, com o índice único parcial `workflow_runs_work_folder_busy` (`finished_at` nulo):
  a segunda execução na mesma pasta é recusada pelo banco, inclusive na corrida —, `workflow_runs.git`
  (onde trabalha, em que branch) e `workflow.committed` à `CHECK` de `audit_events`.
- A migration `0053` (plano 34, F6) acrescenta `workflows.template`: o workflow de um usuário que
  carrega as execuções de um modelo do produto — um por modelo e usuário (índice único parcial
  `workflows_template_key`), nunca listado nem ativado, com uma versão por texto que uma execução usou
  ([34 · D-75](../../plans/34-workflow-chained-work/decisions.md#f6--modelos)).
- A migration `0054` ([plano 35](../../plans/35-workflow-auto-answers/README.md)) acrescenta a
  `permission_requests` o que um workflow fez com uma pergunta ou um plano: `handled_by` (o workflow
  que a pegou, enquanto responde), `recommendation` e `handed_over_reason` (o que recomendou e por que
  a devolveu à pessoa — código fechado, com `CHECK`) e `answered_by` (o workflow, a execução e o passo
  que respondeu); `via` ganha `workflow`. A `CHECK` de `audit_events` ganha
  `permission.workflowClaimed`, `permission.workflowAnswered` e `permission.handedOver`. Uma resposta de
  workflow grava `resolved_by` = o dono que o ativou, como uma regra — a `CHECK`
  `permission_requests_auto_allow_needs_author` vale igual ([35 · D-28](../../plans/35-workflow-auto-answers/decisions.md#f1--a-porta-de-resposta)).
- A migration `0042` acrescenta à `CHECK` de `audit_events` os quatro fatos da trilha do workflow:
  `workflow.activated`, `workflow.deactivated`, `workflow.triggered` e `workflow.remediated`
  ([32 · B-24](../../plans/32-workflow-engine/F4-engine.md#b-24--trilha-log-e-avisos-)).
- A migration `0043` acrescenta `workflow.controlled` à mesma `CHECK` e a coluna
  `permission_requests.via` — por que ninguém foi perguntado: `rule`, `allowAll`, `readOnly`, ou a
  política da sessão aberta por um workflow (`sessionPolicy`, `rulesOnly`); `NULL` quando uma pessoa
  respondeu ou o prazo venceu ([32 · D-50, D-55](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
- A migration `0044` acrescenta à mesma `CHECK` `workflow.exported`, `workflow.imported` e
  `workflow.importRefused` — a troca na trilha ([32 · B-34](../../plans/32-workflow-engine/F6-exchange.md)).
- A migration `0047` ([plano 33](../../plans/33-workflow-run-exchange/README.md)) acrescenta as colunas
  da importada a `workflow_runs`, com o único `(user_id, origin_run_id, content_hash)` — o mesmo pacote
  importado duas vezes, mesmo ao mesmo tempo, grava uma vez; a coluna `origin` (`native` por padrão) a
  `decisions` e a `workflow_remediations` — a caixa, os lembretes, o prazo e o push consultam só
  `origin = 'native'`, no repositório ([33 · D-14](../../plans/33-workflow-run-exchange/decisions.md#f2--importar));
  e `workflow.run.exported` e `workflow.run.imported` à `CHECK` de `audit_events`.
- **A retenção das execuções** apaga uma execução por transação — a execução, e em cascata a linha do
  tempo, os vínculos, as remediações e os logs; as decisões dela pelo `source_ref`; a versão avulsa
  que ficou sem execução. Nunca uma execução que não terminou.
- A migration `0045` acrescenta `workflow_run_steps.session_workspace` — a pasta em que a sessão do
  passo roda, o que o "Assistir" do painel da execução abre; `NULL` num passo sem sessão e nos
  escritos antes dela ([32 · D-63](../../plans/32-workflow-engine/decisions.md#f7--web)).
- A migration `0046` passa `workflow_versions.parsed` de `jsonb` a `json`: a ordem dos passos é o
  fluxo — o primeiro é a entrada, e um passo sem `next` segue para o escrito depois dele —, e o
  `jsonb` reordena as chaves de um objeto (as mais curtas primeiro). Uma versão gravada antes fica na
  ordem que o `jsonb` deu; gravá-la ou importá-la de novo a conserta
  ([32 · D-78](../../plans/32-workflow-engine/decisions.md#f9--e2e)).
- A migration `0060` ([plano 42](../../plans/42-workflow-data-test-run/README.md)) cria
  `workflow_test_cases` — o único `(workflow_id, name)` faz de duas abas que criam o mesmo nome ao
  mesmo tempo uma que passa e outra que recebe `409` —, acrescenta `workflow_run_steps.agent`
  (`jsonb`: o motor, o modelo e o esforço **efetivos** com que a sessão do passo abriu, gravados na
  abertura; `NULL` num passo sem sessão e nos anteriores, que as estatísticas contam como agente
  desconhecido — [ADR-034](../shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente))
  e o índice `workflow_runs_stats_idx` `(workflow_id, finished_at DESC)` das execuções terminadas e
  nativas, que as estatísticas por passo leem. A `workflow_activations` já existia desde a `0041`, escrita
  a cada ativação e desativação na mesma transação: o histórico de ativações a lê como está
  ([42 · D-17](../../plans/42-workflow-data-test-run/decisions.md#f0--normas-e-contrato)).
- Ler uma execução inteira (o cabeçalho, a linha do tempo, as remediações, as decisões e a espera) é
  uma transação `repeatable read` só de leitura: uma transição no meio é vista inteira ou nada (S-161).
- Nunca o texto do workflow, prompt, saída nem conteúdo de arquivo no log: o I/O diz ids, estados,
  tamanhos e contagens.

### A configuração da instalação

`installation_settings` (migration `0056`, [ADR-033](../shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou)):
uma linha por variável de ambiente que a tela de configuração trocou — `key` (o nome da variável,
`CHECK` de forma), `value` (texto, até 4096; `""` é um valor), `revision` (um ULID novo a cada
escrita: o que o `If-Match` nomeia), `updated_by` e as colunas de auditoria. Restaurar o padrão
apaga a linha. Nunca guarda uma variável da classe `file` — segredo incluído.

É lida **antes** do container do Nest existir, por um cliente `pg` próprio
(`infrastructure/config/installation-settings/boot.ts`): a configuração depende dela, e o pool do
Drizzle depende da configuração. Sem a tabela (a primeira subida, antes da migration), não há
linhas. Uma linha que o validador recusa é descartada com `warn`, nunca derruba a subida. Escrita e
remoção são condicionais à revisão lida (`UPDATE … WHERE revision = $1`, `INSERT … ON CONFLICT DO
NOTHING`), e cada uma vai à trilha (`installationSetting.changed`, `installationSetting.reset`)
antes de acontecer.

### A trilha de auditoria

A tabela de auditoria foge de duas convenções acima, e foge de propósito.

**Ela tem um sequencial próprio** — `seq bigint`, gerado pelo banco — **além** do `id`. O
identificador continua sendo a PK, e é um ULID em coluna `text` como as outras identidades deste
schema: ele é cunhado pelo `IdGenerator` do domínio, e um default do banco significaria que é o
banco quem decide quem é a entrada; o `seq` existe porque a consulta paginada precisa de uma ordenação
total e monotônica, e `at` não é nenhuma das duas: dois registros caem no mesmo milissegundo, e
o relógio da máquina do usuário pode ser ajustado para trás. `at` filtra, `seq` ordena. Ver
[a consulta](03-modules.md#audit).

**Ela é protegida por trigger, não por convenção:**

```
BEFORE UPDATE → aborta sempre
BEFORE DELETE → aborta se a linha estiver dentro do piso de retenção (90 dias = 2160 horas)
```

O piso é medido em **horas**, não em dias de calendário: para `timestamptz`, `interval '90 days'` é
aritmética no fuso da sessão, e atravessando um horário de verão são 2159 ou 2161 horas — enquanto
o código conta 90 × 24. A `0010` reescreveu as duas funções com `interval '2160 hours'`
([03 · D-21](../../plans/03-rules-and-audit/decisions.md#d-21--o-piso-são-2160-horas-não-90-dias-de-calendário)).

E um índice único sobre `(session_id, tool_use_id)`: o SDK reentrega uma invocação pendente depois
de um gap de transporte, e uma segunda linha faria a trilha afirmar que o comando rodou duas
vezes. Ele é total e não parcial, apoiado no `NULLS DISTINCT` que é o default do PostgreSQL —
`tool_use_id` é nulo quando o SDK não deu um, duas linhas sem id não colidem, e uma lacuna na
trilha é pior que uma duplicata.

A trigger vale para **quem quer que** esteja conectado — nenhum papel restrito, nenhuma segunda
string de conexão. É o que torna o append-only uma propriedade do banco em vez de uma promessa
do código, e é também o que dá passagem à purga: ela apaga fora do piso, e só fora dele.

O piso (90 dias) mora na trigger e é imutável em tempo de execução. A janela efetiva mora na
configuração e só pode ser ≥ piso. **Uma decide o que a purga tenta apagar, a outra decide o que
o banco deixa apagar** — e é a segunda que sobrevive a um bug nosso, a uma migration distraída
ou a um `DELETE` digitado à mão.

A trigger é barreira, não permissão: quem tem o papel de owner pode desligá-la. Ela impede o
acidente e o bug, não o ato deliberado de quem já controla o banco.

**O que a purga apaga fica escrito em `audit_purges`**, uma linha por lote, e a linha é gravada pela
**mesma instrução** que apaga — um CTE que seleciona o lote, apaga e insere a contagem do que o
`DELETE` devolveu. Uma instrução é uma transação: não existe instante em que a trilha perdeu linhas
e nada diz quem as tirou. A tabela recusa `UPDATE` e `DELETE` sempre, e repete o piso num `CHECK`
(`retention_days >= 90`). As duas trilhas ganharam índice em `at`, que é por onde o lote é escolhido
([03 · D-19](../../plans/03-rules-and-audit/decisions.md#d-19--a-purga-se-registra-na-mesma-instrução-que-apaga)).

**A entrada de decisão carrega o próprio veredito** — `request_id`, `auto`, `rule_id`, `scope`,
`resolved_by`, `resolved_from` e, desde a `0035`, `resolved_by_device_id` —, e toda entrada carrega o
`trace_id` em escopo quando foi gravada.
São colunas anuláveis, acrescentadas pela `0009` sem reescrever linha
([03 · D-15](../../plans/03-rules-and-audit/decisions.md#d-15--a-correlação-nasce-com-a-entrada)). Duas
`CHECK` repetem no banco o que o domínio garante: entrada `recorded` não tem veredito, e só decisão
automática aponta regra. O `trace_id` é carimbado pelo repositório, a partir do contexto: o domínio
não sabe o que é um trace.

**Qual aparelho respondeu** ([17 · D-08](../../plans/17-devices/decisions.md#d-08--histórico-do-aparelho)):
`resolved_by_device_id` é o id do aparelho aprovado cuja connection respondeu — `NULL` para o
navegador, para quem ninguém respondeu e em toda entrada `recorded` (o `CHECK` do veredito passou a
nomeá-la). Entrou por `ADD COLUMN` anulável, sem default: nenhuma linha é reescrita, a trigger que
recusa `UPDATE` não tem o que recusar, e entrada anterior à coluna não é atribuída a aparelho nenhum.
**Sem chave estrangeira** para `devices`, de propósito: o pendente vencido é apagado e a trilha continua
dizendo quem respondeu. O índice parcial `(resolved_by_device_id, seq DESC) WHERE resolved_by_device_id
IS NOT NULL` serve o histórico do aparelho, paginado como a trilha.

Um índice parcial novo, da `0029` ([plano 15](../../plans/15-rules-management/README.md), D-05):
`(user_id, rule_id, seq DESC) WHERE rule_id IS NOT NULL`. O uso de uma regra e o histórico de
invocações que ela respondeu leem exatamente este recorte, e a maioria das entradas não tem
`rule_id` — `CREATE INDEX` não reescreve linha nem dispara a trigger de `UPDATE`, seguro de rodar
numa tabela que já tem dado.

**O desfecho, o vínculo e a busca — a `0038`** ([plano 14](../../plans/14-audit-explained/README.md),
D-01, D-04, D-05, D-06, D-08, D-11). A trilha passa a dizer o que aconteceu com cada invocação e onde ela
nasceu, sem afrouxar nada do que está acima:

- **O desfecho mora na mesma tabela**, como uma terceira linha da invocação: `decision = 'concluded'`,
  com `outcome` (`succeeded` · `failed` · `interrupted` · `refused`), `duration_ms` e `exit_code`. O
  índice único `(session_id, tool_use_id, decision)` já garante **um** desfecho por invocação; a
  trigger, o piso e a purga valem para ela porque valem para a tabela, sem uma linha nova de SQL neles.
  `input` continua `NOT NULL`, e a linha de desfecho grava `'{}'` — repetir o input de um `Write` numa
  terceira linha seria peso morto. Grava-se status, duração e código de saída, **nunca** a saída da tool;
- **o vínculo é gravado com a entrada**, em colunas anuláveis: `workspace_path`, `engine` e
  `conversation_id` (a `ConversationRef` do [plano 28](../../plans/28-agent-neutral-core/README.md),
  nunca um id de motor no nome da coluna), `prompt_id` (o turno, opaco) e `tracks_outcome` — `true` na
  linha `recorded` gravada desde que o desfecho existe: é a linha dizendo de si mesma que um desfecho
  era esperado. Entrada anterior fica com tudo nulo, e a leitura junta `session_origins` como melhor
  esforço para a pasta. O **título** da conversa nunca entra: é o primeiro prompt, e o
  `transcript-is-never-persisted` do `lint:arch` reprova a cópia;
- **o IP de quem respondeu** vai na coluna `ip` que existe desde a `0003`, só na linha de decisão:
  o endereço da conexão que respondeu, web ou celular. `recorded` e `concluded` nascem num hook,
  sem cliente, e o mantêm nulo. Qual aparelho respondeu continua sendo `resolved_by_device_id`; a
  coluna `device_id` da `0003` segue nula, para não haver duas colunas dizendo a mesma coisa (D-06);
- **as `CHECK` novas** repetem no banco o que o domínio garante: só a linha `concluded` carrega
  `outcome` (e ela sempre o carrega), `duration_ms` e `exit_code`; a linha `concluded` não tem veredito
  e tem `input = '{}'`; `tracks_outcome` só aparece numa `recorded`; `outcome` é do vocabulário fechado;
- **índices**, cada um com a consulta que o justifica: `(user_id, at)` para resumo e facetas;
  `(user_id, workspace_path, seq DESC)` para o filtro e a ordenação por pasta;
  `(user_id, duration_ms DESC, seq DESC) WHERE decision = 'concluded'` para a ordenação por duração; e
  um GIN de trigramas (`pg_trgm`) sobre `(input::text)` para a busca no input, com termo mínimo de três
  caracteres. A extensão `pg_trgm` é *trusted* desde o PostgreSQL 13: o dono do banco a cria, sem
  superusuário;
- **`audit.exported`** entra no `CHECK` de `audit_events.kind`, para a exportação da F3.

Tudo entrou por `ADD COLUMN` anulável sem default, `ADD CONSTRAINT` e `CREATE INDEX`: nenhuma linha é
reescrita, a trigger que recusa `UPDATE` não tem o que recusar, e as funções das triggers não foram
tocadas. Os cenários S-14…S-16 do plano 14 o provam no banco.

---

## Transações

- Fronteira transacional é o **use case**, aplicada no adapter por interceptor. O use case
  declara `@Transactional()`; ele não abre nem fecha conexão.
- Repositório **nunca** abre transação própria.
- Sem transação de longa duração. Nunca segure transação esperando I/O externo — em
  particular, **nunca** esperando decisão de permissão (que pode levar minutos).
- Isolamento default (`READ COMMITTED`) basta; `SERIALIZABLE` só onde houver invariante
  entre linhas, e com retry.

---

## Auditoria — append-only

A tabela `audit_entries` é a garantia de que dá para responder *"quem autorizou este comando?"*.

- Sem `UPDATE`, sem `DELETE` — garantido por **trigger** no banco, que vale para quem quer que
  esteja conectado ([01 · D-06](../../plans/01-live-session/decisions.md#d-06--append-only-de-verdade)),
  não por permissão de role nem por convenção de código. Ver [a trilha](#a-trilha-de-auditoria).
- A linha `recorded` é gravada **antes** da tool, no hook `PreToolUse`, e falhou a gravação, falhou a
  autorização. A linha de **decisão** é gravada depois, quando a pergunta se resolve, sem ser esperada
  (`RecordDecisionOnResolved`): quem autoriza já está gravado na `recorded`, e a decisão é prestação de
  contas. A linha de **desfecho** também não é esperada, e nunca recusa nada — a tool já rodou.
- Retenção mínima: 90 dias. Expurgo é job explícito e ele próprio auditado.

---

## Conexão e pool

- Pool com máximo explícito; `min` em 0 para não segurar conexão ociosa.
- Timeout de query obrigatório (`statement_timeout`) — query pendurada trava o pool.
- Healthcheck faz `SELECT 1`, não query de negócio.
- Falha de conexão no boot **impede o processo de subir**. Não suba degradado.

---

## Ambiente de desenvolvimento e teste

- Dev: Postgres 18 via `docker-compose.yml` na raiz.
- Teste de integração: **testcontainers**, container efêmero por suíte. Nunca SQLite, nunca
  mock. Ver [ADR-004](../shared/00-decisions.md#adr-004--testcontainers-para-testes-de-integração)
  e [07-testing.md](07-testing.md).
- Isolamento entre testes: transação com rollback ao final, ou schema dedicado por worker.

---

## Logging

Toda query loga em `debug`, com `op: "db.query"`, o SQL **parametrizado** (nunca com valores
interpolados) e `durationMs`. Query acima de 200 ms loga `warn` — é o que denuncia índice
faltando antes de virar incidente. Ver [logging](../shared/03-logging.md).
