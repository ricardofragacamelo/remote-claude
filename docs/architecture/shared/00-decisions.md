# Decisões de arquitetura (ADR-lite)

Registro do **que** foi escolhido e **por quê**. Leia antes de propor substituir qualquer
tecnologia — provavelmente a alternativa já foi considerada aqui.

Formato: uma decisão por seção. Quando uma decisão for revista, não apague — marque como
`Substituída por ADR-N` e escreva a nova abaixo.

---

## ADR-001 — Claude Agent SDK, não CLI direto nem Managed Agents

**Status:** aceita · 2026-09-13

> **Alterada por [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)** (2026-10-10): o Agent SDK deixa de ser *a* porta e passa a ser a implementação do Claude da porta de motor (`AgentEnginePort`), a partir da [F1 do plano 28](../../plans/28-agent-neutral-core/F1-engine-port.md). O conteúdo continua válido para o Claude.

O backend fala com o Claude local via `@anthropic-ai/claude-agent-sdk`.

**Por quê:** é o Claude Code empacotado como biblioteca. Entrega pronto o loop do agente,
as tools nativas, o streaming, os control requests (interrupt, setModel) e — o ponto
decisivo — o callback `canUseTool`, que permite delegar a aprovação de permissão para um
dispositivo remoto. Sem isso, o app mobile não existe.

**Alternativas descartadas:**
- `claude -p --output-format stream-json` (CLI direto): é o que o SDK faz por baixo. Exigiria
  reimplementar aprovação de permissão, retomada de sessão e control requests.
- Managed Agents: a Anthropic hospeda o loop e um sandbox. Contraria o requisito central —
  queremos a máquina local, com os arquivos locais.
- Tool Runner da API: não tem filesystem nem tools nativas.

**Consequências:** o SDK está em `0.3.x`, pré-1.0. Ver ADR-006.

Detalhes: [../../discovery/01-descoberta-claude-agent-sdk.md](../../discovery/01-descoberta-claude-agent-sdk.md).

---

## ADR-002 — NestJS como framework do backend

**Status:** aceita · 2026-09-13

**Por quê:** DI nativo (essencial para inverter dependências na Clean Architecture sem
container caseiro), estrutura modular que casa com "um módulo por domínio", suporte
first-class a WebSocket gateways, e ecossistema maduro de validação e testes.

**Alternativas descartadas:** Fastify (mais enxuto, pino nativo, mas o container de DI
seria caseiro); Express (WebSocket e tipagem exigiriam montagem manual).

**Consequência — e o risco a administrar:** as camadas do NestJS (`Module`/`Controller`/
`Provider`) **competem conceitualmente** com as camadas da Clean Architecture. A regra que
neutraliza isso: decorator do Nest só existe em `adapter/` e `infrastructure/`. `domain/` e
`application/` são TypeScript puro, sem um único import de `@nestjs/*`. Ver
[backend/01-clean-architecture.md](../backend/01-clean-architecture.md).

---

## ADR-003 — PostgreSQL 18 desde o início, com Drizzle ORM

**Status:** aceita · 2026-09-13

**Por quê o banco:** as sessões do Claude já persistem em `~/.claude/projects/*.jsonl`, mas
autenticação multi-dispositivo, push tokens, regras de permissão persistidas e — sobretudo —
**trilha de auditoria** não têm onde morar. Dado que o sistema executa comando arbitrário na
máquina, auditoria não é opcional.

**Por quê Drizzle e não Prisma/TypeORM:** o repositório fica na camada `adapter`, e o schema
Drizzle é TypeScript puro, sem geração de cliente nem entidades decoradas vazando para o
domínio. TypeORM (idiomático em NestJS) empurra decorators para dentro das entidades, o que
contamina a camada de domínio — exatamente o que ADR-002 tenta evitar.

**Consequências:** migrations versionadas via `drizzle-kit`; testes de integração sobem
Postgres real com testcontainers (ver ADR-004).

---

## ADR-004 — Testcontainers para testes de integração

**Status:** aceita · 2026-09-13

Teste de integração roda contra Postgres **real**, em container efêmero, não contra mock nem
SQLite. Banco em memória mente sobre transação, constraint, tipo e concorrência.

**Consequências:** exige Docker na máquina de dev e no CI; suíte de integração é mais lenta
que a de unit — por isso rodam em alvos separados.

---

## ADR-005 — WebSocket como transporte principal

**Status:** aceita · 2026-09-13

**Por quê:** o fluxo central é bidirecional e iniciado pelo servidor — o Claude pergunta
"posso executar `rm -rf build/`?" e **bloqueia** esperando resposta humana. SSE resolve o
stream servidor→cliente, mas não o round-trip de permissão.

HTTP permanece para o que é genuinamente request/response e cacheável: listar workspaces,
listar sessões, autenticar, buscar histórico.

Contrato: [05-websocket-protocol.md](05-websocket-protocol.md).

---

## ADR-006 — Protocolo próprio, não `SDKMessage` cru

**Status:** aceita · 2026-09-13

> **Estendida por [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)** (2026-10-10): o contrato próprio passa a cobrir nomes de ferramenta (`kind`), modos, ids de conversa e unidade de custo, com as convenções do plano 27 (`origin`, `kind` aberto, `messageKey` ou `text`), fase a fase no [plano 28](../../plans/28-agent-neutral-core/README.md#fases).

O backend **normaliza** os eventos do Agent SDK para um union próprio e versionado antes de
emitir no WebSocket.

**Por quê:** `SDKMessage` tem ~38 variantes, a maioria irrelevante para a UI, e o SDK está em
`0.3.x` — quebra sem cerimônia. Expor o tipo cru acoplaria web e Flutter a um alvo móvel, e
uma atualização de patch do SDK quebraria o app publicado na loja.

**Consequência:** existe um custo de tradução no backend, concentrado em um único adapter.
É o preço de ter um contrato estável.

---

## ADR-007 — pnpm workspaces (com o Flutter fora)

**Status:** aceita · 2026-09-13

`backend/`, `web/`, `e2e/` e `packages/contracts/` são workspaces pnpm. O `mobile/` fica
fora, com `pub` próprio — Dart não participa de workspace Node.

**Por quê:** os tipos do protocolo WebSocket precisam ser **um** artefato compartilhado entre
backend e web (`packages/contracts/`). Duplicar contrato é garantir divergência.

**Consequência:** o Flutter não consegue importar `packages/contracts/`. A paridade é mantida
por **geração de código**: o contrato é descrito em JSON Schema, e o Dart é gerado a partir
dele. Ver [05-websocket-protocol.md](05-websocket-protocol.md).

---

## ADR-008 — Riverpod como gerenciamento de estado no Flutter

**Status:** aceita · 2026-09-13

**Por quê:** é o padrão de mercado atual para projetos Flutter novos. Compile-safe (erro de
dependência aparece em build, não em runtime), testável sem `WidgetTester`, e o
`riverpod_generator` elimina o boilerplate que historicamente afastava do Provider.

**Alternativas descartadas:** BLoC (mais verboso, e o padrão event→state é redundante quando
a fonte já é um stream de eventos do WebSocket); Provider (antecessor, sem type-safety);
`setState` (não escala além de estado local de widget).

---

## ADR-009 — Logging estruturado com paridade entre as três pontas

**Status:** aceita · 2026-09-13

`pino` no backend e no web; `logging` (pacote oficial do Dart) com formatter JSON no Flutter.

**Por quê o mesmo schema de campos nas três:** um problema no app mobile começa no celular,
passa pelo WebSocket, chega no NestJS e termina no Agent SDK. Sem `traceId` comum e nomes de
campo idênticos, correlacionar isso é trabalho manual.

**Por quê não `logger` ou `talker` no Flutter:** ambos são orientados a legibilidade no
console, não a JSON estruturado. `logging` + formatter próprio dá controle total do schema.

Schema: [03-logging.md](03-logging.md).

---

## ADR-010 — OpenID Connect, agnóstico de provedor; Auth0 como alvo inicial

**Status:** aceita · 2026-09-13

Autenticação via **OIDC**. O código conhece o protocolo, não o fornecedor. **Auth0** é o
provedor do primeiro deploy — configuração, não dependência.

**Por quê OIDC em vez de autenticação própria:** este backend dá acesso a execução de comando
arbitrário na máquina do usuário. Delegar para um provedor entrega MFA, rotação de credencial,
detecção de credencial vazada, revogação central e trilha de login sem escrevermos nada. Uma
implementação caseira de senha aqui seria o elo mais fraco de todo o sistema.

**Por quê agnóstico:** o produto roda na máquina do usuário e pode precisar de um provedor
corporativo (Keycloak, Entra ID, Okta) ou self-hosted. Amarrar ao SDK de um fornecedor
transformaria essa troca em reescrita. Usando discovery
(`/.well-known/openid-configuration`) e validação de JWT por JWKS, trocar de provedor é
trocar `OIDC_ISSUER`.

**Por quê Auth0 primeiro:** tier gratuito suficiente, discovery e JWKS conformes, e PKCE
bem suportado nos SDKs de web e mobile. Nada nele é usado que não seja OIDC padrão.

**Consequências:**
- Não existe tabela de senha. O backend é **Resource Server**: valida, nunca emite.
- Identidade local é ancorada em `sub`, nunca em e-mail.
- Autorização (quem abre qual workspace, quem aprova permissão) continua **nossa**, local —
  não usamos role vinda do provedor, para não acoplar o modelo de acesso ao fornecedor.
- Testes usam provedor OIDC **fake** em container. Nunca o Auth0 real.

**Emenda · 2026-09-26 — o alvo passa a ser um Keycloak próprio.** Decisão do usuário
([05 · D-05](../../plans/05-hardening-operations/decisions.md)): o provedor real é um **Keycloak
hospedado junto da instalação e administrado por quem a opera**; o Auth0 deixa de ser o alvo. Nada no
código muda — é a troca de `OIDC_ISSUER` que o "agnóstico" acima promete —, e o teste automatizado
continua no Keycloak local do desenvolvimento, nunca na instância real. O que muda é de quem é a
operação: MFA, política de senha, rotação de chave e recuperação de acesso passam a ser
responsabilidade de quem administra o Keycloak, não de um fornecedor.

Detalhes: [08-authentication.md](08-authentication.md).

---

## ADR-011 — `settingSources: ['project']` obrigatório, e auditoria ancorada no hook `PreToolUse`

**Status:** aceita · 2026-09-13 · **decorre de spike, não de leitura de tipos** · reescrita em
2026-10-10 pelo [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)
([28 · B-35](../../plans/28-agent-neutral-core/F5-permission-dialect.md#b-35--o-adr-011-reescrito-como-contrato-de-segurança-por-motor-))
como o contrato de segurança que **todo** adapter de motor cumpre

### O contrato de segurança por motor

Os seis itens que todo adapter de motor garante, e que a abertura de uma sessão confere
([discovery 03 §6.6](../../discovery/03-multiplos-motores-de-agente.md#66-segurança-por-motor)):

1. **gate bloqueante** — nenhuma ferramenta que precisa de licença roda sem passar pelo nosso
   `permission`, e o motor espera a resposta;
2. **auditoria antes da ferramenta** — toda chamada entra na trilha antes de rodar; sem trilha, a
   ferramenta é recusada;
3. **sem autoaprovação do motor** — nenhuma regra ou configuração do próprio motor aprova no lugar do
   nosso gate (no máximo recusa, como segunda camada);
4. **escopo de pasta** — a sessão roda na pasta liberada, e o motor não lê configuração de fora dela;
5. **credencial fora do backend** — o login é do motor, na máquina; o backend nunca guarda a credencial;
6. **a configuração do motor é arquivo sensível** — os arquivos de configuração que o motor declara
   entram na lista de sensíveis do `files`.

O motor cuja asserção falha fica `unavailable`, com o motivo, no `describe()`, e os outros sobem.
Abaixo, as duas decisões que são **a implementação do Claude** desse contrato, vindas de um mesmo
experimento contra o Claude local. Ver
[descoberta §7](../../discovery/01-descoberta-claude-agent-sdk.md#7--resultados-do-spike-2026-09-13) e
[04a-claude](../backend/04a-claude.md).

### A — Toda `query()` passa `settingSources: ['project']`

**O problema:** omitindo `settingSources`, o SDK carrega as settings de `user`, `project` e
`local` da máquina. Uma regra `allow` em `~/.claude/settings.json` (por exemplo
`"allow": ["Bash(*)", "Write"]`, comum em máquina de quem usa o Claude Code no terminal)
auto-aprova a tool **antes** de o `canUseTool` ser chamado.

Medido: com essa configuração presente, `Bash` e `Write` executaram e o `canUseTool` **não
foi invocado nenhuma vez**. Sem erro, sem aviso. O mecanismo de aprovação sobre o qual o
produto inteiro se apoia estava desligado por um arquivo de configuração pessoal.

**A primeira decisão foi `[]`, e estava larga demais.** Medição posterior mostrou que `[]`
também desliga o **`CLAUDE.md` do projeto** — as sessões ignorariam as instruções do próprio
repositório do usuário. Escopo por escopo:

| `settingSources` | `canUseTool` | `CLAUDE.md` |
|---|---|---|
| omitido | ❌ | ✅ |
| `['user']` | ❌ | ❌ |
| **`['project']`** | **✅** | **✅** |
| `[]` | ✅ | ❌ |

**A decisão:** `settingSources: ['project']` é obrigatório e não configurável, verificado por
regra de `semgrep`. É o único escopo que preserva aprovação humana **e** contexto do projeto.

**Consequência aceita:** a sessão não herda plugins, skills nem regras de permissão pessoais
do usuário (`user`). Quem decide permissão é o módulo `permission`.

**Incerteza residual:** o `allow` de escopo `project` não dispensou o `canUseTool` nos testes,
mas os diretórios não estavam marcados como confiados (`hasTrustDialogAccepted`). Verificar em
diretório confiado antes de produção. Ver
[descoberta §8.2](../../discovery/01-descoberta-claude-agent-sdk.md#82--a-assimetria-allow-vs-deny-entre-escopos).

### B — Auditoria usa o hook `PreToolUse`, não o `canUseTool`

**O problema:** mesmo com `settingSources: []`, o CLI auto-aprova tools de baixo risco por
classificação própria. Medido na mesma sessão: **6 tool calls, 2 chamadas de `canUseTool`,
6 disparos do hook `PreToolUse`**.

Isso está correto para aprovação — ninguém quer autorizar cada `Read`. Mas significa que uma
trilha de auditoria construída sobre `canUseTool` **não registraria nenhuma leitura de
arquivo** nem comando auto-aprovado.

**A decisão:** papéis separados, explicitamente.

| Mecanismo | Cobre | Módulo |
|---|---|---|
| `canUseTool` | só o que exige decisão humana | `permission` |
| Hook `PreToolUse` | **toda** invocação de tool | `audit` |

**Consequência:** o hook registra e deixa passar; não decide. Num sistema com acesso ao
filesystem do usuário, auditoria parcial é pior que ausência de auditoria, porque dá falsa
confiança.

### Emenda · 2026-09-26 — skills de usuário e de sistema entram sem ampliar `settingSources`

Decisão do usuário ([13 · D-20](../../plans/13-claude-settings/decisions.md)): as sessões carregam
skills do **projeto**, do **usuário** e do **sistema**. `settingSources` **continua** `['project']`:
a fonte `user` traria junto as regras `allow` e os hooks de `~/.claude/settings.json`, que furam o
`canUseTool` e a trilha — o mesmo furo medido na D-11 do plano 01.

O caminho é a opção `plugins: [{ type: 'local', path, skipMcpDiscovery: true }]` do SDK: o backend
monta, por usuário, um plugin local sintético que expõe **só** as skills de `~/.claude/skills` e as
de sistema (as dos plugins instalados e as gerenciadas da instalação) — sem hooks, sem MCP. As skills
do projeto (`.claude/skills`) já chegam pela fonte `project`. Quais ficam ligadas é a opção `skills`
do `query()`.

Fica em aberto, e bloqueia ligar as skills de usuário e de sistema: se o shell embutido de uma skill
(os blocos `!`) passa pelo `canUseTool` e pelo `PreToolUse`. Se não passar, ele é desligado por
`managedSettings` para essas origens ([13 · D-21](../../plans/13-claude-settings/decisions.md)).

**Medido em 2026-10-09** ([descoberta §11](../../discovery/01-descoberta-claude-agent-sdk.md#11--quinta-rodada-de-spikes-2026-10-09),
#7 e #8): o bloco `!` de um comando ou skill com `allowed-tools` roda na expansão **sem** `canUseTool` e
**sem** `PreToolUse` — de qualquer origem, a do projeto inclusive —, e `managedSettings` **não** o
desliga. Toda sessão leva `settings: { disableSkillShellExecution: true }`, pela camada de flag, para
todas as origens ([13 · D-24](../../plans/13-claude-settings/decisions.md#d-24--shell-inline-desligado-pela-camada-de-flag)).
O plugin sintético carrega as skills do usuário como `rc-user-skills:<nome>`, e a `allow` pessoal
continua sem dispensar o `canUseTool`. Ver a [ADR-018](#adr-018--a-extensão-do-claude-só-entra-pelo-produto).

---

## ADR-012 — Reconexão não usa `reinitialize()`; o registro de pendentes é nosso

**Status:** aceita · 2026-09-13 · **corrige a ADR-011 e o desenho de reconexão**

O desenho anterior mandava chamar `query.reinitialize()` quando um cliente reatava, para
recuperar permission requests órfãos. **Medição mostrou que isso não funciona — e que não é
necessário.**

O erro era de modelo mental: o gap acontece entre o **cliente móvel e o backend**. O canal
SDK↔CLI é stdio de um subprocesso local e **não quebra** quando o celular perde rede. A
`Promise` do `canUseTool` permanece pendente no nosso processo o tempo todo, e o SDK deduplica
requests em voo — por isso não reentrega: não há o que recuperar.

**A decisão:** a republicação de permissões pendentes na reconexão é responsabilidade do
módulo `permission`, a partir do seu próprio registro, disparada pelo `session.attach`.
`reinitialize()` sai do caminho crítico.

**A idempotência por `requestId` continua obrigatória** — agora por causa de múltiplos
clientes e de retry do cliente, não de reentrega do SDK.

Ver [descoberta §8.3](../../discovery/01-descoberta-claude-agent-sdk.md#83--reinitialize-não-reentrega-o-pedido-e-não-precisamos-dele).

---

## ADR-013 — O desfazer não usa `rewindFiles()`; o store de checkpoint é nosso

**Status:** aceita · 2026-09-16 · **muda o mecanismo do desfazer, não a promessa** · alterada por
[ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas) em 2026-10-10
(os caminhos vêm do `changes` canônico)

O desenho anterior ligava `enableFileCheckpointing: true` para usar `query.rewindFiles()` como
o desfazer do produto. **Medição contra o Claude real mostrou que essa API não sustenta a
promessa** — e um dos três motivos é a própria assinatura, não comportamento:

1. **sobrescreve alteração manual, em silêncio.** Arquivo que o usuário editou à mão depois do
   checkpoint volta ao conteúdo do checkpoint, com `canRewind: true` e `skippedLinks: 0`;
2. **`dryRun: true` não denuncia isso** — as contagens são calculadas contra o checkpoint, e um
   reverte destrutivo aparece como `insertions: 1, deletions: 1`;
3. **não aceita filtro de arquivo.** Uma chamada reverte todos os divergentes do checkpoint.

O terceiro é o que fecha a questão: "preservar o que o usuário editou e reverter o resto" não é
difícil sobre essa API — é **impossível**. E o desfazer existe justamente para ser rede de
segurança de quem aprova de longe; rede que destrói trabalho manual é risco, não rede.

**A decisão:** o store de checkpoint é nosso. Do SDK usamos só os hooks —
`UserPromptSubmit` abre o checkpoint do turno, `PreToolUse` guarda o conteúdo anterior no
primeiro toque de cada caminho, `PostToolUse` guarda hash e mtime do resultado, e
`PostToolUseFailure` não guarda nada. A chave é `(session_id, prompt_id, path)`, e o
`prompt_id` vem do `BaseHookInput` em todo hook — então o turno de um snapshot é sabido **sem
ler o transcript**, o que preserva a regra de nunca fazer parser do JSONL.

**Quais caminhos** ([28 · B-16](../../plans/28-agent-neutral-core/F2-canonical-tools.md#b-16--o-domínio-pelo-kind-e-pelo-filechange-)):
os do `changes` da ferramenta canônica, que o adapter do motor monta — o arquivo de cada `FileChange`,
e o destino de um `move` —, nunca uma tabela de nomes de ferramenta no núcleo. Só caminho absoluto
entra: um relativo resolveria contra a pasta do backend, não a da sessão. Uma chamada sem `changes` (um
`shell`, uma tool de MCP) fica fora do desfazer: prometer desfazer um caminho que não se identifica é
pior que dizer que não se pode.

O revert é arquivo por arquivo: restaura o que está como a sessão deixou, **preserva** o que
divergiu, e informa os dois.

**O que passou a ser nossa responsabilidade**, e não era antes:

| | Por quê |
|---|---|
| Recusar symlink, hard link, arquivo não regular e pai que deixou de resolver | era o `skippedLinks` do SDK; sem isso, restaurar é caminho para escrever fora do workspace |
| Restauração atômica por arquivo — temporário no mesmo diretório, depois `rename` | falha no meio deixando arquivo truncado é pior que não ter revertido |
| Teto e purga do store de snapshots | referência medida: o store equivalente do CLI ocupa 6,6 MB para 54 sessões |

**`enableFileCheckpointing: true` continua ligado**, e deixa de ser load-bearing: ele preserva o
`/rewind` do próprio usuário no editor. E o desfazer deixou de exigir sessão viva —
`rewindFiles` era método de `Query`, nosso store não é —, então "sessão fechada não desfaz"
passou de limitação a **política**.

Ver [descoberta §9.5](../../discovery/01-descoberta-claude-agent-sdk.md#95--rewindfiles-sobrescreve-alteração-manual-o-dryrun-não-avisa-e-não-há-filtro-por-arquivo)
e [D-06 do plano 04](../../plans/04-transcript-and-resume/decisions.md#d-06--desfazer-sem-destruir).

---

> **Numeração.** As ADRs 014 a 019 foram reservadas em 2026-09-26 pelos planos que as abrem, na
> ordem dos planos: 014 no [06](../../plans/06-workbench/README.md), 015 no
> [07](../../plans/07-explorer-and-editor/README.md), 016 no [10](../../plans/11-search/README.md),
> 017 no [11](../../plans/12-integrated-terminal/README.md), 018 no
> [12](../../plans/13-claude-settings/README.md) e 019 no [13](../../plans/14-audit-explained/README.md).
> Por isso a 014 e a 017, cujas decisões já foram tomadas, aparecem aqui antes das outras.

## ADR-014 — O web vira um workbench, construído em React

**Status:** aceita · 2026-09-26 · decisão do usuário ([06 · D-01](../../plans/06-workbench/decisions.md#d-01--construir-o-workbench-ou-embutir-o-vs-code)) ·
completada em 2026-09-28 pelo [plano 06 · B-01](../../plans/06-workbench/F0-contract.md#b-01--adr-014-o-web-vira-um-workbench-construído-em-react-),
com as decisões de apresentação

A primeira versão rodando foi recusada pelo usuário como "muito pobre": uma coluna de cartões, a
sessão aberta numa pasta de rascunho, e telas de trilha e regras sem detalhe nem ajuda. O pedido foi
um **cliente do Claude no molde do VS Code**.

**A decisão:**

- **construir o workbench em React, sobre a stack fechada — e não embutir openvscode-server ou
  code-server.** O argumento que decide é de segurança, não de esforço: o VS Code embutido traz
  terminal e extensões que executam na máquina **fora** do `canUseTool` e do hook `PreToolUse`, e
  furariam a trilha e a permissão ([ADR-011](#adr-011--settingsources-project-obrigatório-e-auditoria-ancorada-no-hook-pretooluse));
- **o workbench de painéis substitui a coluna única a partir de `md`**; abaixo disso, uma view por
  vez, dentro da mesma aba ([06 · D-08](../../plans/06-workbench/decisions.md#d-08--o-workbench-em-tela-pequena));
- **cada pasta aberta é uma aba com um workbench completo** — explorer, editor e o chat do Claude
  lado a lado, na mesma aba, com as sessões da pasta —, várias abertas ao mesmo tempo. **Não** é
  multi-root workspace (várias raízes numa árvore só), que continua fora. O chat nunca é tela nem
  rota própria;
- **uma tela por assunto**: a navegação global leva a Workbench, Auditoria, Regras, Dispositivos,
  Uso e custo ([plano 16](../../plans/16-usage-and-cost/README.md)), Logs e diagnóstico,
  Configuração do Claude ([plano 13](../../plans/13-claude-settings/README.md)) e Configurações do
  app — e, pelo menu de gerenciar, Sobre. Cada uma com tela e rota próprias. **Configurações do app
  e configuração do Claude nunca dividem uma tela**;
- **a paridade com o VS Code é a de arquivos** — abrir, criar, funções de arquivo e editar (decisão
  do usuário de 2026-09-26). Da casca entra o que serve a isso: abas de pasta, menu **Arquivo**,
  command palette, centro de notificações e estado restaurado por aba. Editor de atalhos, vários
  temas, zen mode, layout configurável, menu completo e walkthrough ficam fora; inteligência de
  linguagem, depuração e controle de versão também, por decisão do usuário;
- o seletor de pasta navega **só dentro das raízes da allowlist**
  ([06 · D-03](../../plans/06-workbench/decisions.md#d-03--alcance-do-seletor-dentro-das-raízes-ou-a-máquina-inteira)) —
  a allowlist continua sendo a primeira linha de defesa, e "a máquina toda" é declarar o `$HOME`
  como raiz no arquivo.

**A alternativa descartada — embutir o VS Code** (openvscode-server ou code-server num `iframe`).
Dá fidelidade imediata, e custa a premissa do produto: terminal, tarefas e extensões executam na
máquina fora do `canUseTool`, do `PreToolUse` e da trilha, e "nenhuma tool sensível roda sem um
humano dizer sim" deixaria de valer para metade da tela. Desligá-los não é garantia verificável — a
configuração do VS Code é do usuário, e extensões se instalam por ele. Viria ainda outro servidor,
outra autenticação e outra linguagem de UI, sem resposta no celular e fora da stack fechada. O
mesmo motivo tira o **marketplace de extensões**: extensão executa fora da permissão e da trilha.

**As decisões que a completam**, todas do usuário:

| Decisão | Resultado |
|---|---|
| [06 · D-01](../../plans/06-workbench/decisions.md#d-01--construir-o-workbench-ou-embutir-o-vs-code) | 2026-09-26 · **construir em React**; o VS Code embutido traria terminal e extensões fora da aprovação e da trilha |
| [06 · D-06](../../plans/06-workbench/decisions.md#d-06--a-url-do-workbench) | 2026-09-28 · a pasta da aba ativa na **search**: `/workbench?folder=` |
| [06 · D-07](../../plans/06-workbench/decisions.md#d-07--o-destino-da-home-e-das-rotas-antigas) | 2026-09-28 · `/` abre a aba ativa ou a boas-vindas; `/sessions/$sessionId` e `/history…` **saem sem deep link**, e o histórico volta ao web com o [plano 08](../../plans/08-claude-panel/README.md) |
| [06 · D-08](../../plans/06-workbench/decisions.md#d-08--o-workbench-em-tela-pequena) | 2026-09-28 · abaixo de `md`, **uma view por vez** — Explorer, Editor, Claude, Painel —, barra de views embaixo e seletor de abas no topo, um store para os dois layouts |
| [06 · D-10](../../plans/06-workbench/decisions.md#d-10--onde-persiste-o-conjunto-de-abas-abertas) | 2026-09-28 · o **conjunto e a ordem das abas no servidor**; a aba ativa na URL; o estado de dentro de cada aba por visitante |
| [06 · D-11](../../plans/06-workbench/decisions.md#d-11--o-que-uma-aba-inativa-mantém-vivo-e-o-teto-de-abas) | 2026-09-28 · a aba inativa mantém as sessões e os terminais anexados e libera o resto; teto de **8** abas |

**O que fica de fora, e para onde vai:**

| Fora deste desenho | Onde mora |
|---|---|
| explorer, editor e funções de arquivo | [plano 07](../../plans/07-explorer-and-editor/README.md) — o 06 reserva a view e a área |
| o painel do Claude completo, e o histórico de volta ao web | [plano 08](../../plans/08-claude-panel/README.md) |
| busca | [plano 11](../../plans/11-search/README.md) |
| terminal | [plano 12](../../plans/12-integrated-terminal/README.md), sob a [ADR-017](#adr-017--existe-um-terminal-fora-do-modelo-de-permissão-com-travas) |
| configuração do Claude, uso e custo | planos [12](../../plans/13-claude-settings/README.md) e [15](../../plans/16-usage-and-cost/README.md) — o 06 só reserva a posição |
| o redesenho da auditoria e das regras; a profundidade de dispositivos e de logs | planos [13](../../plans/14-audit-explained/README.md), [14](../../plans/15-rules-management/README.md), [16](../../plans/17-devices/README.md) e [17](../../plans/18-logs-and-diagnostics/README.md) |
| LSP, depuração, git, multi-root, notebooks, colaboração, settings sync, editar a allowlist pela UI, as telas novas no app Flutter | fora do produto ([06 · Não entra](../../plans/06-workbench/README.md#não-entra)) |

**Consequências:** a coluna única deixa de ser o layout do produto a partir de `md`. O detalhe é
normativo em [web/03 · Workbench](../web/03-ui-system.md#workbench) (a moldura, a anatomia, os
registros), [web/04 · Estado de aba de pasta](../web/04-state-and-data.md#estado-de-aba-de-pasta) e
[web/04 · O mapa de rotas](../web/04-state-and-data.md#o-mapa-de-rotas), e
[web/02](../web/02-folder-structure.md) (onde cada feature mora). No backend, a listagem de subpastas
relativiza o "não varre disco" do módulo `workspace` — um nível, sob demanda, dentro da allowlist
([backend/03 · workspace](../backend/03-modules.md#workspace)).

## ADR-015 — O humano escreve no disco pela web

**Status:** aceita · 2026-09-30 · aberta pelo [plano 07 · B-01](../../plans/07-explorer-and-editor/F0-contract.md#b-01--adr-015-o-humano-escreve-no-disco-pela-web-),
sobre as decisões do usuário de 2026-09-28 ([07 · decisões](../../plans/07-explorer-and-editor/decisions.md))

Até o plano 07, quem escrevia no disco do usuário era **o Claude**, sob o `canUseTool` e com o hook
`PreToolUse` registrando ([ADR-011](#adr-011--settingsources-project-obrigatório-e-auditoria-ancorada-no-hook-pretooluse)).
O explorer e o editor trazem um ator novo sobre a mesma máquina: **a pessoa**, salvando, criando,
renomeando, movendo, copiando e apagando arquivos da pasta aberta pela web. A pergunta "quem mudou
este arquivo?" passa a ter uma resposta que a trilha precisa saber dar.

**A decisão:**

- **a fronteira é a allowlist e a pasta aberta**, conferidas no servidor **a cada operação**: a
  pasta pela mesma regra do `ResolveWorkspaceUseCase` (lida a cada uso, nunca em cache); o caminho
  relativo pela regra pura do `FilePath`, antes de qualquer I/O; e de novo no disco — o `realpath`
  do que se toca precisa ficar dentro da pasta, e o que se abre é conferido **no descritor**
  (`/proc/self/fd`), o que pega a troca de um diretório por symlink entre checar e abrir. Subpasta
  aberta é fronteira mais estreita que a raiz: um `path` que sobe acima dela é recusado mesmo dentro
  da mesma raiz ([07 · D-05](../../plans/07-explorer-and-editor/decisions.md#d-05--symlinks-e-hard-links),
  [D-11](../../plans/07-explorer-and-editor/decisions.md#d-11--a-raiz-do-explorer-é-a-pasta-aberta));
- **toda escrita vai para a trilha antes do disco**, sem conteúdo — caminho real e relativo,
  tamanhos, hashes antes e depois, origem e destino, contagem, `sensitive`. Trilha que não grava é
  escrita que não acontece (`503` com `Retry-After`); disco que falha depois do registro deixa um
  `file.failed` apontando o fato, para a trilha nunca afirmar uma escrita que não houve.
  **Leitura não vai para a trilha** — o volume seria o de cada clique na árvore, e o que a pessoa
  lê na própria máquina não é o risco que a trilha existe para cobrir; vai para o log de I/O em
  `debug`, com caminho e bytes e **nunca** o conteúdo ([07 · D-02](../../plans/07-explorer-and-editor/decisions.md#d-02--a-escrita-humana-na-trilha));
- **concorrência por conteúdo**: `ETag` forte (sha256 dos bytes lidos) e `If-Match` obrigatório no
  salvar — sem ele, ou com `*`, é `428`; versão diferente, inclusive arquivo apagado, é `412` com a
  versão atual; o reenvio idêntico depois de resposta perdida é `200` sem segunda escrita
  ([07 · D-03](../../plans/07-explorer-and-editor/decisions.md#d-03--a-semântica-de-concorrência));
- **a relação com o desfazer** ([ADR-013](#adr-013--o-desfazer-não-usa-rewindfiles-o-store-de-checkpoint-é-nosso)):
  para o desfazer de uma sessão, a escrita humana é **alteração manual** — muda o hash, o estado que
  a sessão deixou diverge, e o desfazer a preserva (`modifiedOutside`). Isso é cenário provado
  (plano 07, S-124), não acidente. O salvar humano e a restauração do desfazer escrevem pelo mesmo
  processo e se serializam por uma **trava por caminho real**, fornecida pela plataforma aos dois
  módulos (S-125); escritor de fora do processo — o CLI do Claude escreve direto no disco — não passa
  por ela, e a janela residual está no [R-01 do plano 07](../../plans/07-explorer-and-editor/README.md#riscos-e-decisões-em-aberto);
- **os arquivos que mudam o que o Claude pode fazer** (`.claude/settings.json`,
  `.claude/settings.local.json`, `.mcp.json`) são editáveis com segundo passo explícito, e o fato
  na trilha leva `sensitive: true` ([07 · D-15](../../plans/07-explorer-and-editor/decisions.md#d-15--arquivos-que-mudam-a-permissão));
- **o editor é construído no web**, pela mesma razão da [ADR-014](#adr-014--o-web-vira-um-workbench-construído-em-react)
  de não embutir o VS Code, e **sem inteligência de linguagem** — completar, diagnóstico, formatador,
  símbolos e depurador ficam fora, decisão do usuário de 2026-09-26: o editor tem realce de sintaxe
  e nada que execute código do projeto.

**O que esta decisão não é:** um caminho para o Claude escrever fora do `canUseTool` — o módulo
`files` não tem seta para `session` e só ouve, pelo barramento interno, o que o Claude escreveu
(`session.fileStateRecorded`), para rotular a origem de uma mudança. Nem um terminal: a pessoa
escreve arquivos, não executa nada.

**Consequências:** módulo `files` no catálogo, com `files → workspace` por porta e `files → audit`
escrevendo ([backend/03 · files](../backend/03-modules.md#files)); seis kinds `file.*` em
`audit_events` por migration nova ([backend/05](../backend/05-persistence.md#os-fatos-de-conta));
os códigos novos no [catálogo](04-errors-and-http.md#catálogo-de-erros-de-domínio); o stream de
mudança no [protocolo](05-websocket-protocol.md#a-pasta-assistida--workspace).

**Baixar é leitura que entra na trilha** (plano 07 · F7): `file.downloaded` antes do primeiro byte de
um `download=true` ou de um zip, porque tira conteúdo da máquina — que é o que a trilha existe para
contar. A prévia e a página do hexadecimal continuam leitura, fora dela, como abrir no editor.

### O histórico local — o backend passa a guardar conteúdo da pessoa

**Acrescentado em 2026-10-01** pelo [plano 07 · B-55](../../plans/07-explorer-and-editor/F8-local-history.md#b-55--o-contrato-do-histórico-e-a-adr-),
sobre a [D-17](../../plans/07-explorer-and-editor/decisions.md#d-17--o-histórico-local).

Até aqui o backend nunca guardava conteúdo de arquivo da pessoa: o `files` lia e escrevia o disco da
pasta aberta, e o que ficava era trilha sem conteúdo. O histórico local muda isso, de propósito, e
com a mesma disciplina do store de snapshots do desfazer
([ADR-013](#adr-013--o-desfazer-não-usa-rewindfiles-o-store-de-checkpoint-é-nosso)):

- **o quê:** a versão que uma escrita da pessoa vai **perder** — salvar, apagar, restaurar, upload
  com substituição —, guardada **antes** da escrita. A escrita do Claude não entra: ela já tem o
  store do desfazer da sessão, e duas cópias do mesmo fato divergem;
- **onde:** o metadado em tabela (caminho, hash, tamanho, motivo, quem, quando — nenhuma coluna de
  conteúdo) e o conteúdo em blob no disco do backend, **endereçado por hash**, fora da pasta aberta
  e fora do Postgres — o banco não cresce com o repositório de ninguém
  ([backend/05](../backend/05-persistence.md#o-histórico-local));
- **teto e retenção:** por arquivo, total e por idade, configurados (50 versões, 512 MB, 30 dias),
  com purga por job; arquivo acima do teto de snapshot não entra, e a entrada diz por quê;
- **quem vê:** quem alcança **agora** a pasta da entrada, revalidada a cada pedido — a versão foi
  escrita por alguém com acesso àquela raiz, e quem a alcança hoje já lê o arquivo atual. O autor de
  cada versão fica à vista;
- **por quê:** é a rede de segurança da pessoa, como o desfazer é a das escritas do Claude, e é o que
  troca a confirmação do apagar por um **Desfazer** — o princípio do produto
  ([D-06](../../plans/07-explorer-and-editor/decisions.md#d-06--apagar-definitivo-ou-lixeira));
- **e quando falha:** o histórico é conforto, a trilha é garantia. A falha dele não impede salvar
  (a tela avisa que aquela versão não entrou), mas impede o apagar sem confirmação — nunca se apaga
  achando que há volta.

Restaurar é escrita comum: `If-Match` do atual, o atual guardado antes, `file.restored` na trilha
antes do disco.

---

## ADR-016 — O ripgrep roda por subprocesso, com disciplina fixa e um único adapter

**Status:** aceita · 2026-09-28 · aberta pelo [plano 11 · B-01](../../plans/11-search/F0-contract.md#b-01--adr-016-o-ripgrep-por-subprocesso-com-disciplina-fixa-),
sobre a [D-01](../../plans/11-search/decisions.md#d-01--de-onde-vem-o-ripgrep) e a
[D-02](../../plans/11-search/decisions.md#d-02--como-o-resultado-chega)

Até o plano 11, o único programa que o backend executa na máquina do usuário é o próprio Claude,
sob o `canUseTool`. O Quick Open e a busca em texto precisam de um motor de regex linear, que
respeite `.gitignore` e seja rápido em pasta grande — o que o VS Code resolve com o `ripgrep`. É a
**primeira vez que o backend executa um programa que não é o Claude**, com entrada vinda do
usuário (padrão, globs, caminhos, texto de substituição), e a disciplina de execução precisa ser
arquitetura, não detalhe de implementação.

**A decisão:**

- **origem do binário ([D-01](../../plans/11-search/decisions.md#d-01--de-onde-vem-o-ripgrep)):**
  `@vscode/ripgrep`, versão fixada (`1.18.0`, sem `^`), o mesmo pacote e o mesmo binário que o VS
  Code usa. **Medido na F0:** esta versão **não** baixa nada por *postinstall* — o binário chega
  como um pacote `optionalDependencies` por plataforma (`@vscode/ripgrep-<plataforma>-<arquitetura>`,
  sem `scripts` nenhum), então o `onlyBuiltDependencies` do pnpm **não precisa ser aberto** para
  ela: a preocupação do R-05 com a cadeia de suprimentos fica menor do que a decisão original
  previu. `RC_RIPGREP_PATH` é a sobreposição explícita para quem prefere o do sistema, validada
  **no boot** (existe, executa, versão mínima): caminho inválido **derruba o boot**, como a
  allowlist. Nunca o `rg` do `PATH` desta máquina (medido: resolve para uma função de shell que
  executa o `claude` com outro `argv0`) e nunca o que o SDK do Claude carrega (medido: não existe
  como arquivo);
- **argv em array, `shell: false`, sempre** — nenhum texto do usuário é interpretado por shell. O
  padrão entra como `--regexp=<padrão>`, os globs como `--glob=<glob>`, e `--` antes de todo
  caminho: padrão, glob ou nome de arquivo que começa com `-` é **dado**, nunca opção;
- **binário por caminho absoluto**, resolvido **uma vez no boot**, nunca procurado no `PATH` a cada
  chamada;
- **flags sempre presentes:** `--no-config` (ignora `RIPGREP_CONFIG_PATH` do ambiente de quem
  roda), `--json`, nunca `-L` (não segue symlink), teto de tamanho de arquivo, `--max-columns` com
  a prévia, `--regex-size-limit` e `--dfa-size-limit` (regex compilada tem teto, nunca cresce sem
  limite). **Flags nunca usadas:** `--pre`/`--pre-glob` (executam programa por arquivo — um segundo
  subprocesso que este ADR não governa), `-z`/`--search-zip` (executa descompressor), `-P`/`--pcre2`
  (motor com *backtracking*, reabre o ReDoS que o motor do Rust fecha);
- **env mínimo, por lista de permissão** (`PATH`, `HOME`, `LANG`, `LC_ALL`, `TMPDIR`) — nenhuma
  variável `RC_*`, nenhuma credencial de banco, OIDC ou push chega ao filho;
- **prazo em toda execução**, `SIGTERM` e depois `SIGKILL` se não sair; teto de bytes lidos; o
  filho morre quando a requisição que o pediu é abortada;
- **dois lugares, e só dois, importam `node:child_process`** — `adapter/outbound/process/`, novo
  neste plano, para o subprocesso de vida longa e em fluxo que a busca precisa (`SIGTERM` e depois
  `SIGKILL`, teto de bytes, morto no abort); e `shared/process/` (`execFileText`, já existente desde
  o [plano 13](../../plans/13-claude-settings/README.md)), para a chamada curta e só-leitura de um
  CLI (a versão de um motor, `git`) — a mesma disciplina, para um processo que só devolve texto e
  termina sozinho. Nenhum terceiro lugar: verificado por `dependency-cruiser`
  (`child-process-is-isolated`) e pela regra própria do `scan:security` que reprova `shell: true`,
  `exec(`, `execSync(` e `spawn` com uma string única de comando em `backend/src` — ambas com um
  arquivo-probe que viola a regra e é reprovado (B-05);
- **o substituir usa o mesmo motor da prévia** ([D-04](../../plans/11-search/decisions.md#d-04--um-motor-só-para-prévia-e-aplicação)):
  `--replace` e `--json`, nunca `RegExp` do JavaScript nem um segundo motor — o Node só costura os
  bytes nos offsets que o ripgrep devolve;
- **o resultado chega em fluxo** ([D-02](../../plans/11-search/decisions.md#d-02--como-o-resultado-chega)):
  `POST /search/text` e `POST /search/replace/preview` respondem em HTTP de fluxo (NDJSON), uma
  linha por arquivo, porque o `rg` roda em paralelo e os casamentos de uma pasta grande demoram
  para fechar; o fluxo sempre fecha com uma linha final (`end` ou `error`), que é a exceção
  registrada à regra "nunca `200` com erro no corpo" ([04-errors-and-http](04-errors-and-http.md#catálogo-de-erros-de-domínio)).

**O que esta decisão não é:** um segundo caminho até um motor de regex. A prévia e a aplicação do
substituir nunca divergem, porque são o mesmo processo e a mesma sintaxe (a do Rust, sem
*backtracking*) — a diferença entre "ver" e "aplicar" é só se o ripgrep recebe `--replace`.

**Consequências:** módulo `search` no catálogo, com `search → workspace` (resolver a pasta) e
`search → files` (ler com ETag e escrever o resultado do substituir), sem ciclo
([backend/03 · search](../backend/03-modules.md#search)); os códigos `SEARCH_PATTERN_INVALID` e
`SEARCH_ENGINE_FAILED` no [catálogo](04-errors-and-http.md#catálogo-de-erros-de-domínio); a entrada
do `@vscode/ripgrep` no `onlyBuiltDependencies`, com a justificativa aqui citada em qualquer
supressão de `semgrep` sobre o `execFile` do adapter (R-05, R-07 do [plano 11](../../plans/11-search/README.md#riscos-e-decisões-em-aberto)).
Se o binário é baixado na instalação ou empacotado no artefato final é pergunta do
[plano 19](../../plans/19-distribution/README.md), avisado por nota, não decidido aqui.

---

## ADR-017 — Existe um terminal, fora do modelo de permissão, com travas

**Status:** aceita · 2026-09-26 · decisão do usuário ([12 · D-01](../../plans/12-integrated-terminal/decisions.md)),
que aceitou a exceção abaixo por escrito

**O que esta decisão aceita, sem eufemismo:** o terminal está **fora** do `canUseTool`, da allowlist
e da trilha por comando. O shell faz `cd` para qualquer lugar e lê o que a conta do sistema lê —
`~/.ssh`, `~/.claude/.credentials.json`, o `.env` do backend. **Ligar o terminal para um `sub` é
entregar a essa pessoa a conta do sistema que roda o backend**, inclusive as raízes que a allowlist
nunca liberou para ela.

**O que não piora:** quem tem um access token válido do web já executa comando arbitrário — abre uma
sessão, pede um `Bash` e aprova o próprio pedido. O modelo de permissão protege contra o **Claude**
fazer o que ninguém pediu, não contra o humano autenticado. O que o terminal tira é o **rastro por
comando** e a propriedade "um humano leu isto antes".

**As travas**, para o terminal não ser o caminho mais fácil de quem não deveria chegar nele:

| Trava | Protege contra |
|---|---|
| desligado por padrão; ligado **por usuário** no arquivo de configuração | ninguém ganhar um shell por omissão |
| reautenticação recente (step-up) para abrir e para reanexar | token velho ou roubado |
| só pelo navegador, nunca pelo app | quem achou um celular desbloqueado |
| ambiente do shell **sem os segredos do backend** | leitura de variável de ambiente |
| trilha de abrir, reanexar e fechar — **nunca as teclas** | senha digitada indo para a trilha |
| limites, TTL de ociosidade e nenhum shell sem dono | processo esquecido rodando para sempre |

Cada trava tem o seu limite dito no [plano 12](../../plans/12-integrated-terminal/README.md) — a
"só do web" não barra quem tem as credenciais do usuário. Job desacoplado pelo próprio usuário
(`nohup`, `setsid`) sobrevive ao fechamento, como em qualquer terminal; um PTY não sobrevive ao
restart do backend.

---

## ADR-018 — A extensão do Claude só entra pelo produto

**Status:** aceita · 2026-10-09 · **decorre de spike** ([plano 13 · B-01](../../plans/13-claude-settings/F0-contract.md),
[descoberta §11](../../discovery/01-descoberta-claude-agent-sdk.md#11--quinta-rodada-de-spikes-2026-10-09)),
e da ADR-011 · **reclassificada pelo [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)**
como ADR da extensão `engines/claude/`, na [F6 do plano 28](../../plans/28-agent-neutral-core/F6-engine-extensions.md), B-36

> O que o MCP **é** — o servidor, o segredo, a aprovação do `.mcp.json`, com o resto dos padrões da
> sessão — é núcleo, por motor ([agent-settings](../backend/03-modules.md#agent-settings),
> [28 · D-06](../../plans/28-agent-neutral-core/decisions.md#f6--extensões-isoladas)). O que esta ADR
> continua a documentar é só **como o `query()` do Claude** mantém essa configuração fora do argv —
> uma garantia do SDK deste motor, não do domínio de MCP.

**Contexto.** Servidor MCP, plugin, skill, subagent, hook e camada de flag são, cada um, uma forma de o
Claude rodar código na máquina ou de a aprovação ser decidida por outra coisa que não o `canUseTool`.
O produto já aprendeu três vezes que essas portas desligam a aprovação **em silêncio** — o
`settingSources` omitido, a marca de confiança do diretório e o `allowedTools` de nome simples. A
medição do plano 13 achou mais três: o `.mcp.json` que o próprio repositório auto-aprova
(`enableAllProjectMcpServers`), o subagent de projeto que pede `permissionMode: acceptEdits` e
escreve sem o `canUseTool`, e o bloco `!` de comando e skill que roda sem `canUseTool` e sem
`PreToolUse`. E uma de vazamento: o `mcpServers` do `query()` vai para o **argv** do CLI
(`--mcp-config`), legível em `/proc/<pid>/cmdline` por qualquer usuário da máquina.

**Decisão.** O conjunto do que uma sessão carrega é **composto pelo backend**, e por nada mais:

| Porta | Regra | Medido |
|---|---|---|
| servidores MCP | toda `query()` passa `strictMcpConfig: true` e `mcpServers` **vazio**; os servidores da sessão — o store nosso e as entradas do `.mcp.json` **aprovadas por nós**, por digest — chegam por `setMcpServers()` logo depois do início, pelo canal de controle (stdin), nunca pelo argv. `${VAR}` é expandido pelo backend, contra o ambiente do subprocesso | com o strict só sobe o passado, nem os conectores claude.ai; `setMcpServers()` em ~0,5 s, tools prontas antes do primeiro turno; ele não expande `${VAR}` |
| plugins | só pela opção `plugins`, como `type: 'local'` e com `skipMcpDiscovery: true`; os de marketplace **baixados pelo backend** para diretório próprio, por usuário, só de marketplace declarado no arquivo da allowlist, fixados no commit — nunca `claude plugin install`, nunca `~/.claude` | com `['project']`, plugin instalado pelo CLI não carrega, nem habilitado pelo `.claude/settings.json` |
| skills de usuário e de sistema | um plugin local sintético, por usuário, que expõe **só** `skills/` (emenda à ADR-011) | carregam como `rc-user-skills:<nome>`; a `allow` pessoal não dispensa o `canUseTool` |
| camada de flag | `Options.settings` só pelo montador de flag settings, com allowlist de chave: `outputStyle` e `disableSkillShellExecution` — nunca `permissions`, `hooks`, `env`, `enabledPlugins` ou chave de MCP. `applyFlagSettings` não é usado (no meio da sessão ele reinicia a query e perde os hooks, §10.3); `updateSettings` e `managedSettings` são proibidos | o estilo pela flag vale e mantém os hooks; `managedSettings` não desliga o `!` |
| shell inline (`!`) | desligado em toda sessão e sonda: `settings: { disableSkillShellExecution: true }` | sem a flag, roda sem aprovação e sem trilha |
| modo de subagent | o hook `PreToolUse` da trilha responde `permissionDecision: 'ask'` quando o `permission_mode` da chamada é mais largo que o da sessão | com o `ask`, a escrita do subagent volta ao `canUseTool` |
| configuração de projeto | permissões, hooks e plugins do `.claude/settings.json` são **mostrados**, não editados por tela estruturada (o arquivo continua editável pelo editor do plano 07) | o hook `PreToolUse` de projeto roda nas sessões — risco aberto, dito na tela |
| superfície não pública | nenhum control request sem método em `Query` (`get_hooks_listing`, `list_permission_rules`, `get_settings`) | — |

**Verificado por máquina** ([09-code-quality](09-code-quality.md#segurança-estática)): `pnpm scan:security`
reprova `query(` sem `strictMcpConfig: true`, `updateSettings(`, `managedSettings`, `applyFlagSettings(`,
`settings:` fora do montador, `permission_policy`, `alwaysLoad`, plugin local sem `skipMcpDiscovery: true`
e os control requests não públicos. **E impedido em tempo de execução:** o `realQueryFactory` recusa
opções sem `strictMcpConfig: true`, com `mcpServers` não vazio, com `managedSettings`, com chave de
`settings` fora da allowlist ou com plugin sem `skipMcpDiscovery` — a máquina lê, o processo impede.

**Consequências aceitas.** O hook de projeto continua rodando nas sessões: desligá-lo é decisão de
produto maior, e o time conta com ele ([R-03 do plano 13](../../plans/13-claude-settings/README.md#riscos-e-decisões-em-aberto)).
O shell inline fica desligado também para o que o próprio usuário escreveu: o bloco vira um marcador, e
a ajuda diz isso. Um servidor MCP sobe meio segundo depois da sessão, e um prompt chegado antes espera
por ele.

---

## ADR-019 — Aviso de dependência sem versão corrigida: exceção datada, por ADR

**Status:** aceita · 2026-10-03 · decisão do usuário, no ciclo 8 do
[plano 09](../../plans/09-chat-layout/progress.md#histórico-de-validação)

**Contexto.** O portão 10 reprova qualquer aviso `high` do `pnpm audit` e qualquer aviso do
`osv-scanner`, e a instrução do script é "atualize a dependência; nunca ignore o id". Em 2026-10-03
saiu o GHSA-vfj7-8cjw-p6xm — `braces` ≤ 3.0.3, *stack exhaustion* por padrão muito aninhado — **sem
versão corrigida**: a 3.0.3 é a última. Ele só entra por `jscpd` 4.3.0 → `@jscpd/finder` →
`fast-glob` → `micromatch` → `braces`, dependência de desenvolvimento do portão de duplicação, que
expande só os padrões do nosso `.jscpd.json`. Não há para onde atualizar, e o repositório inteiro
parou no portão 10.

**Alternativas consideradas.**

| Alternativa | Por que não |
|---|---|
| `jscpd` 5.x, que vem empacotado e não declara dependência | é outro motor: com o mesmo config acha 131 clones (em `web/src`, `backend/src`, `mobile/lib` e no lockfile) onde a 4.3.0 acha 0. Adotá-lo pede refatorar tudo isso ou recalibrar o limiar do portão 5 — e recalibrar para passar é proibido. E o código do `braces` pode seguir lá dentro, sem o scanner ver |
| `pnpm.overrides` para outra versão | não existe versão corrigida para onde apontar |
| ignorar o id no `pnpm audit` / no osv | a exceção ficaria sem dono, sem prazo e larga demais: qualquer caminho até o `braces` passaria |
| esperar a correção com o portão vermelho | nenhuma tarefa de nenhum plano fecharia até lá, por um risco que não alcança o produto |

**Decisão.** Um aviso sem versão corrigida pode ser aceito **por um tempo**, por uma ADR, e por
nada mais estreito que isto — em `scripts/accepted-advisories.json`, lido por
`scripts/lib/accepted-advisories.mjs`:

- o **id**, o **pacote** e a **versão**, os três;
- só pelos **caminhos** de dependência que a entrada nomeia (prefixos do `pnpm audit`): o mesmo pacote
  chegando por outra dependência é risco novo, e reprova;
- até uma **data**, depois da qual reprova de novo, com o motivo, saia a correção ou não;
- dito a **cada execução** do portão (`! braces@3.0.3 GHSA-… — accepted by ADR-019 until …`).

O `osv-scanner` não diz o caminho; o `pnpm audit` diz e o julga, e os dois rodam sempre. Nada do
lockfile do app (`pubspec.lock`) é coberto por exceção.

**A exceção aceita hoje:** GHSA-vfj7-8cjw-p6xm, `braces` 3.0.3, só por `.>jscpd>`, até
**2026-11-02**. Ao vencer, o portão volta a reprovar, e a escolha é de novo do usuário: a correção
publicada, outra ferramenta de duplicação, ou uma emenda a esta ADR com outra data.

**O que não muda.** Aviso **com** versão corrigida continua sendo atualizado, nunca aceito — a regra
não ganha uma porta, ganha uma exceção para o caso em que a porta não existe.

## ADR-020 — Diagrama Mermaid é SVG inline, sanitizado em três camadas

**Status:** aceita · 2026-10-03 · decisão do usuário, contra a recomendação, na
[D-02 do plano 21](../../plans/21-rich-previews/decisions.md#f0--normas)

**Contexto.** O `Markdown` único do produto desenha a prévia de arquivo, a resposta do Claude e o plano
para aprovar — e a resposta do Claude é **conteúdo não confiável**: o modelo leu o que ninguém revisou, e
uma injeção de prompt escreve no que ele responde ([08 · R-01](../../plans/08-claude-panel/README.md)).
A [D-18 do plano 07](../../plans/07-explorer-and-editor/decisions.md#d-18--servir-conteúdo-do-usuário-para-prévia)
manda SVG entrar **só** por `<img src=blob:>`, onde script nenhum roda. Um bloco `mermaid` desenhado
pelo Mermaid **é** um SVG, gerado na página a partir de texto do modelo, e o Mermaid tem histórico de
CVE de XSS.

**Alternativas consideradas.**

| Alternativa | Por que não |
|---|---|
| SVG como imagem isolada (`<img src=blob:>`) — a recomendação | isola tudo, mas o texto do diagrama não se seleciona nem se copia, e os links do diagrama não funcionam. O usuário escolheu o contrário |
| `iframe` com `sandbox` | um documento por diagrama, altura que não acompanha o conteúdo, tema e foco que não atravessam a fronteira; mais peso para o mesmo isolamento da imagem |
| deixar o bloco como código | é o que o usuário pediu para mudar |

**Decisão.** O diagrama entra como **SVG inline**, e só depois de passar por três camadas, cada uma
suficiente contra uma classe de ataque e as três provadas por teste (21 · S-56):

1. **O Mermaid em `securityLevel: 'strict'`**, `startOnLoad: false`, `maxTextSize` de 20 000 e
   rótulos em texto SVG (`htmlLabels: false`): HTML nos rótulos é codificado, `click` não chama função,
   e uma diretiva `%%{init}%%` do texto não troca tema, CSS nem fonte (chaves em `secure`).
2. **Um passe do DOMPurify nosso** sobre o SVG que o Mermaid devolve, perfil SVG: sem `<script>`, sem
   atributo `on*`, sem `<iframe>`, `<object>`, `<embed>`, `<foreignObject>` nem `<image>`; `href` fora
   de `<a>` só para `#` do próprio SVG; e nenhum `url()` nem `@import` no CSS que aponte para fora dele —
   a regra da imagem remota do `Markdown`: um diagrama não faz a página chamar um host. O que um CVE
   futuro do Mermaid deixar passar, este passe tira.
3. **Os `<a>` reescritos pela regra de link do `Markdown`** (`kindOfUrl`): só `http`, `https` e `mailto`
   ficam com `href`, em nova aba com `rel="noopener noreferrer nofollow"`; `javascript:`, `data:`,
   `file:` e o resto perdem o `href`.

O Mermaid carrega por `import()`, fora do primeiro chunk, e desenha um diagrama por vez. A D-18 do 07
continua valendo para SVG **de arquivo** (prévia de `.svg`): esta ADR abre a exceção só para o SVG que
o próprio app gera a partir de um bloco `mermaid`.

**O que a revoga.** Um CVE do Mermaid sem versão corrigida que alcance o SVG mesmo em `strict`, ou um
script que escape do S-56 — nos dois casos o diagrama volta a ser imagem isolada (a alternativa
recomendada), e esta ADR fica `Substituída`.


## ADR-021 — O backend aceita uma lista explícita de issuers, do mesmo realm

**Status:** aceita · 2026-10-03 · decisão do usuário, na
[D-15 do plano 10](../../plans/10-mobile-chat-layout/decisions.md#f5--endereço-de-conexão),
condicionada ao spike da B-25 — que a confirmou. **Emenda a regra "um issuer"** da
[validação no backend](08-authentication.md#validação-no-backend).

**Contexto.** O app passa a escolher, em tempo de execução, por qual origem fala com o servidor — a
interna, a externa ou outra —, e dessa origem saem a API, o WebSocket e o login
([plano 10 · D-13](../../plans/10-mobile-chat-layout/decisions.md#f5--endereço-de-conexão)). O mesmo
realm é alcançado por mais de uma origem: a porta do próprio provedor e o servidor que encaminha
`/realms` até ele. Sem hostname fixo, o provedor escreve no `iss` a origem pela qual foi chamado. O
backend validava o `iss` contra **um** issuer, então só a origem configurada passava.

**O que o spike mediu** (B-25, Keycloak 26.2.5, sem `KC_HOSTNAME`, com `KC_PROXY_HEADERS=xforwarded`,
o realm do repositório, o encaminhamento do Vite com `changeOrigin` desligado):

| | direto na porta (`:18181`) | pelo encaminhamento do Vite (`:39031`) |
|---|---|---|
| `issuer` do discovery | `http://localhost:18181/realms/remote-claude` | `http://localhost:39031/realms/remote-claude` |
| endpoints do discovery (`authorization`, `token`, `jwks_uri`, `end_session`) | na origem `:18181` | na origem `:39031` |
| JWKS | 2 chaves, `kid` `3908f50I…`, `3KS5AZ8O…` | **byte a byte a mesma** (mesmo md5) |
| `iss` de um token pedido ali | `http://localhost:18181/realms/remote-claude` | `http://localhost:39031/realms/remote-claude` |
| `kid` / `alg` / `aud` do token | `3KS5AZ8O…` / `RS256` / `https://api.remote-claude.local` | os mesmos |

Mais três medidas: com `X-Forwarded-Proto: https` e `X-Forwarded-Host` pelo encaminhamento, o
discovery sai na origem pública (`https://<host>/realms/…`), que é o caminho do túnel e o da
infraestrutura de produção; a página de login pelo encaminhamento manda o formulário para a origem do
encaminhamento e pede o tema por `/resources/…` relativo; e um refresh token emitido por uma origem e
apresentado na outra é recusado pelo provedor (`invalid_grant`, "Invalid token issuer") — quem renova
renova na mesma origem em que entrou, o que o app e o web já fazem.

**Decisão.** A configuração do backend ganha a **lista explícita** dos issuers aceitos:
`OIDC_ISSUER` (o primário — o do web, cujo token endpoint o backend chama pelo navegador) e
`OIDC_ADDITIONAL_ISSUERS` (os outros, separados por vírgula; vazio é nenhum). Para cada issuer da
lista:

- **o seu discovery e o seu cache de JWKS**, cada um com a leitura em voo compartilhada e a regra
  de manter o último documento bom — **por issuer**: a revalidação que falha num não toca no outro;
- a **mesma `aud`**: é a mesma API, e o realm é um só.

O `iss` do token, ainda não verificado, apenas **escolhe** uma entrada da lista; ele nunca acrescenta
uma. Fora da lista → `401 UNAUTHENTICATED` antes de qualquer leitura de rede, e o motivo só no log.
Dentro dela, a assinatura é conferida com as chaves **daquele** issuer, e o `iss` comparado byte a
byte com o que o discovery dele declara — um `iss` forjado não compra nada.

Lista com um issuer só (`OIDC_ADDITIONAL_ISSUERS` vazio) é exatamente o comportamento de antes. Lista
inválida — entrada que não é URL `http(s)`, entrada vazia, issuer repetido (com ou sem a barra final,
o `OIDC_ISSUER` incluído) — não deixa o processo subir.

**Alternativas consideradas.**

| Alternativa | Por que não |
|---|---|
| `KC_HOSTNAME` fixo, um issuer só, todas as origens emitindo o mesmo `iss` | o issuer fixo é uma origem que o celular precisa alcançar para o login; com a origem escolhida no app, o login sairia por um endereço diferente do que ele escolheu |
| aceitar qualquer `iss` cujo caminho seja o do realm | é confiar no token sobre de onde ele vem: qualquer provedor com um realm de mesmo nome passaria a ser candidato |
| um cache de JWKS só, compartilhado | a JWKS medida é a mesma, mas o documento de cada issuer aponta o seu `jwks_uri`, e cache por issuer é o que mantém a falha de uma origem longe da outra |

**Consequências.**

- O provedor fica **sem hostname fixo e atrás dos cabeçalhos de proxy** (`KC_PROXY_HEADERS=xforwarded`)
  no `docker-compose.yml`. O modo público do plano 20 continua passando o `KC_HOSTNAME` dele
  ([20 · D-08](../../plans/20-dev-public/decisions.md)).
- O dev e o e2e listam os dois issuers: o direto, que o web usa, e o do servidor do web
  (`http://localhost:<porta do web>/realms/<realm>`), por onde o celular entra pelo `adb reverse`
  ([plano 10 · D-16](../../plans/10-mobile-chat-layout/decisions.md#f5--endereço-de-conexão)).
- A infraestrutura de produção que publica o endereço externo
  ([19 · D-04](../../plans/19-distribution/decisions.md)) encaminha os mesmos caminhos e manda os
  `X-Forwarded-*`; a origem externa entra na lista.
- Trocar de origem no app é um login novo: o token e o refresh são do issuer de onde vieram.

Detalhes: [08-authentication.md](08-authentication.md#validação-no-backend).

---

## ADR-022 — Permitir tudo é um modo nosso, não o `bypassPermissions` do SDK

**Status:** aceita · 2026-10-07 · decisão do usuário, na
[D-01 do plano 23](../../plans/23-fluid-permissions/decisions.md#f0--normas-e-contrato). **Emenda a regra
"`bypassPermissions` nunca"** dos planos 08 (S-170), 09 (S-25), 10 (S-33) e 13 (S-40): o produto passa a
oferecer um modo que não pergunta, e continua sem oferecer o do SDK.

> **Alterada por [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)** (2026-10-10, [28 · B-26](../../plans/28-agent-neutral-core/F4-modes-and-usage.md#b-26--os-modos-canônicos-no-backend-e-no-banco-)):
> os modos são os canônicos — `ask` · `acceptEdits` · `readOnly` · `allowAll` —, e cada motor traduz os
> seus (no Claude: `default`, `acceptEdits`, `plan` e, para `allowAll`, `default`). `allowAll` continua
> nosso, pelo mesmo desenho: o motor segue perguntando, e o servidor responde. `bypassPermissions` **saiu
> do enum**: não é mais um valor do contrato, e o pedido dele é `INVALID_INPUT` (nos padrões salvos,
> `DEFAULT_MODE_NOT_ALLOWED`). O `readOnly` é garantido pelo servidor, que recusa antes das regras toda
> escrita de arquivo e todo `shell` (`via: 'readOnly'`). Onde este texto diz `default` e `plan`, leia
> `ask` e `readOnly`.

**Contexto.** Em 2026-10-07 o usuário relatou que o web e o mobile pedem aprovação o tempo todo, apesar
de ele aprovar e criar regras, e pediu uma opção nas duas telas que permita tudo, e que ele possa
desligar. O banco de desenvolvimento mostrou 47 aprovações de Bash "para esta sessão" em 14 dias, e 11
regras persistidas, todas com a linha exata do comando, nenhuma voltando a casar. Até aqui, o único
modo sem perguntas era o `bypassPermissions` do SDK, que nunca foi oferecido: ele desliga o
`canUseTool`, que é o produto.

**Alternativas consideradas.**

| Alternativa | Por que não |
|---|---|
| oferecer o `bypassPermissions` do SDK, com `allowDangerouslySkipPermissions: true` | o CLI para de chamar o `canUseTool`: um `deny` nosso deixa de recusar, nenhuma aprovação fica em `permission_requests`, e voltar a perguntar no meio da sessão depende do CLI aceitar a troca. A flag ficaria configurável, e uma flag assim acaba ligada |
| `acceptEdits` | só cobre edição de arquivo. É exatamente o que o usuário já tinha e continuava sendo perguntado |
| só alargar as regras | resolve a repetição, não o pedido: o usuário quer uma chave que desligue as perguntas, e outra que as religue |

**Decisão.** Um modo novo no contrato, **`allowAll`**, implementado pelo backend:

- o SDK recebe `default` na abertura e em toda troca de modo. O `canUseTool` continua sendo chamado
  para toda tool, e `allowDangerouslySkipPermissions` continua `false`, escrito uma vez;
- a ordem de um pedido é idempotência → regras → modo. Um `deny` que casa ainda recusa, um `allow` de
  regra ainda responde como regra, e só depois o modo aprova;
- `AskUserQuestion` e `ExitPlanMode` continuam abrindo o card: são o Claude pedindo uma resposta, não
  uma permissão;
- a aprovação por modo é uma resolução como as outras: `auto: true`, o dono como autor, `via: 'allowAll'`
  no `permission.resolved`, e uma linha em `permission_requests`;
- ligar resolve os cards já abertos da sessão pelas mesmas regras. Desligar vale na próxima tool, porque
  o modo é lido a cada pedido;
- o modo vale **para a sessão**, escolhido no chip. Não é padrão em configuração nenhuma.

**O que não muda.** `bypassPermissions` continua no contrato com o significado do SDK, nunca oferecido
pelas telas e nunca aceito como padrão; o `pnpm scan:security` continua reprovando
`allowDangerouslySkipPermissions` fora de `false` e `bypassPermissions` como padrão. A trilha de
auditoria continua sendo o hook `PreToolUse`, que não depende do modo.

**Consequências.**

- Uma sessão em `allowAll` roda qualquer comando que nenhuma regra recuse. O chip fica em tom
  destrutivo, com ícone e texto, e o atalho que gira os modos não passa por ele
  ([23 · D-10](../../plans/23-fluid-permissions/decisions.md#f3--web)).
- Um `deny` nas settings do projeto continua recusando antes de nós. É o certo, mas a tela não sabe
  dizer por quê (R-04 do plano 23).

Detalhes: [backend/04a-claude.md](../backend/04a-claude.md#os-modos-canônicos-e-o-permitir-tudo--allowall).

---

## ADR-023 — Portão rápido por fase, portão completo no fim do plano

**Status:** aceita · 2026-10-07 · decisão do usuário, durante as F0…F2 do
[plano 22](../../plans/22-live-history/progress.md#decisões-tomadas-durante-a-execução). **Emenda** o
[protocolo de validação](11-validation-protocol.md), a [Definition of Done](10-definition-of-done.md) e o
[AGENTS.md](../../../AGENTS.md), que pediam `pnpm verify:full` ao fim de toda fase.

**Contexto.** O `pnpm verify:full` leva ~25 min, sobe stacks efêmeras e roda o e2e, que divide portas,
`web/dist` e `e2e/.env` com qualquer outra execução na mesma árvore. Rodado ao fim de cada fase, ele
custava mais tempo que a fase em vários planos, e duas sessões na mesma máquina derrubavam o portão uma
da outra sem defeito nenhum no código. O usuário já pedia, plano a plano, para rodá-lo só no fim do lote
(planos 07, 10 e 22).

**Decisão.**

- **Fim de cada fase: o portão rápido**, `pnpm verify` (portões 1-7 — formatação, lint, tipos,
  arquitetura, duplicação, unit e cobertura) e as checagens baratas que a fase tocou (`pnpm docs:check`,
  `pnpm contracts:check`, `pnpm i18n:check`). Vermelho reinicia do portão 1, como sempre.
- **Fim do plano: o portão completo**, `pnpm verify:full` (portões 1-11) e os e2e que o plano exige
  (`pnpm test:e2e:mobile`, `pnpm test:e2e:live`), uma vez, depois da última task do plano.
- **Todo plano termina com a fase de E2E**, e ela é sempre a última: fase nova entra **antes** dela, e
  a de E2E é renumerada para o fim. É nela que o portão completo roda. `pnpm plan new` já cria o plano
  com a fase `e2e` no fim. Planos concluídos antes desta decisão ficam como estão.

**O que não muda.** A conjunção da DoD continua: nada é desligado, nenhum limiar baixa, e o plano só
está **concluído** com `pnpm verify:full` verde. Uma fase verde no portão rápido está pronta como fase;
o plano só está pronto no fim.

**Consequências.**

- Uma regressão de integração ou de e2e pode atravessar várias fases antes de aparecer. O preço é
  aceito: a fase de E2E é a última, e é onde ela aparece.
- Os e2e e o portão completo deixam de disputar a máquina a cada fase com outras sessões.


---

## ADR-024 — O app desenha Mermaid num WebView fora da tela, sem rede e sem navegação

**Status:** aceita · 2026-10-09 · decorrência da [D-10 do plano 25](../../plans/25-mobile-file-browser/decisions.md#f0--spike-dos-motores),
pelo critério que o usuário escolheu: o `merman` se a fidelidade passasse, senão o WebView. **Delimita**
a regra "WebView é proibida" do [mobile/07](../mobile/07-auth.md#webview-é-proibida), que é sobre
**login**, e não a revoga.

**Contexto.** O app passa a mostrar a prévia de markdown da pasta, e um bloco `mermaid` vira diagrama
([plano 25 · B-21](../../plans/25-mobile-file-browser/F4-markdown.md)). Não existe Mermaid nativo maduro
em Flutter. O spike ([25 · F0](../../plans/25-mobile-file-browser/progress.md#medidas-do-spike-f0))
mediu as duas saídas no emulador:

- o **`merman`** (Rust por FFI) gera um SVG fiel ao `mermaid.js` 12.1 — com `theme: default` explícito,
  os oito tipos saem praticamente iguais —, mas o pacote publicado só gera SVG (o PNG é de um build
  próprio), e esse SVG estiliza os nós por `<style>` com classes, que o `flutter_svg` ignora: no
  aparelho, fluxograma, estado, ER, Gantt e mindmap saem com os nós pretos. Desenhar fiel exigiria um
  motor de CSS nosso, e ainda somaria 17,5 MB por ABI ao APK;
- o **WebView com o `mermaid.min.js`** é o mesmo motor do web: os oito tipos saem iguais aos do
  navegador, o PNG sai do `<canvas>` da própria página, e o custo é 1,6 MB de asset comprimido.

**Decisão.** O app desenha Mermaid num **WebView que nunca entra na árvore de widgets**, e só a imagem
que ele devolve aparece na tela. O WebView é delimitado assim, e cada item é verificado:

1. **Fora da tela.** O `WebViewController` é criado sem `WebViewWidget`: ninguém toca, rola, digita ou
   foca nele, e nenhum campo de texto existe na página.
2. **Só o asset local.** A página e o `mermaid.min.js` são assets do app, carregados por
   `loadFlutterAsset`. Toda navegação que não seja `file:///android_asset/` é recusada pelo
   `NavigationDelegate`.
3. **Sem rede.** CSP `default-src 'none'`, com `script-src` só para o arquivo local e o código inline da
   página, `img-src data:` para o SVG virar imagem dentro dela. O app não pede nada a host nenhum por
   causa de um diagrama.
4. **O Mermaid como no web** ([ADR-020](#adr-020--diagrama-mermaid-é-svg-inline-sanitizado-em-três-camadas)):
   `securityLevel: 'strict'`, rótulos em texto SVG (`htmlLabels: false`), `suppressErrorRendering` e as
   chaves `secure` que um `%%{init}%%` do texto não troca. A versão é a do `web/` ([25 · D-20](../../plans/25-mobile-file-browser/decisions.md#f4--markdown-e-mermaid)).
5. **Um canal só.** A página responde por um único `JavaScriptChannel`, com o id do pedido; o app não
   expõe nenhum outro objeto ao JavaScript. Resposta de pedido que o app já deu por vencido é
   descartada.
6. **Imagem, não documento.** O diagrama chega ao Flutter como PNG e é mostrado por `Image.memory`:
   nem script nem link do diagrama alcançam o app ([25 · D-18](../../plans/25-mobile-file-browser/decisions.md#f4--markdown-e-mermaid)).

**O que a regra do login continua dizendo.** Login é sempre pela aba externa do sistema (Custom Tabs,
`ASWebAuthenticationSession`). Um WebView visível, ou que receba o que a pessoa digita, continua
proibido; esta ADR vale só para o motor de diagramas, nos seis itens acima.

**Consequências.**

- O Android usa **um processo de renderização por app** para todos os WebViews: um desenho que não
  termina prende também um WebView novo. A UI do Flutter não trava (medido: 60 quadros por segundo com
  o JavaScript em laço), mas o motor fica indisponível até o desenho terminar. Por isso o app aplica os
  tetos do Mermaid antes de pedir (tamanho do código, `maxEdges`) e um *timeout* por pedido.
- O primeiro diagrama paga a subida do WebView (~1,3 s no emulador); os seguintes, 35–350 ms.
- O `flutter test` não roda WebView: o motor fica atrás da porta `DiagramEngine`, com fake, e o motor
  real só roda no e2e.

**O que a revoga.** Um motor nativo que desenhe os oito tipos fiel e sem WebView — o `merman` com PNG
no pacote publicado, por exemplo. Aí esta ADR fica `Substituída`.

---

## ADR-025 — Núcleo neutro de agente, extensões isoladas por motor nas três pontas

**Status:** aceita · 2026-10-10 · [plano 28](../../plans/28-agent-neutral-core/README.md), a partir da
[discovery 10](../../discovery/10-nucleo-canonico-e-agentes-isolados.md). **Altera** o
[ADR-001](#adr-001--claude-agent-sdk-não-cli-direto-nem-managed-agents) e **estende** o
[ADR-006](#adr-006--protocolo-próprio-não-sdkmessage-cru).

**Contexto.** A Clean Architecture do backend estava respeitada no **import** (o SDK só entra pelo
adapter, e o `sdk-is-isolated` confere), mas não no **vocabulário**. O Claude como produto entrou no
meio do sistema por nome de ferramenta, de modo e de campo:

- o `domain/permission` usa a gramática de regra e os nomes de ferramenta do Claude;
- o `domain/session` lê o input do `Edit` para o diff;
- o `ClaudeSessionId` está em 29 arquivos fora do adapter;
- o contrato leva `toolName` e `input` crus.

Por isso, quem interpretava o Claude eram os clientes, e duas vezes: 10 pares de lógica duplicada
entre TypeScript e Dart ([discovery §4](../../discovery/10-nucleo-canonico-e-agentes-isolados.md#4-inventário-de-2026-10-10)).
Cada motor novo custaria essa interpretação duas vezes, e cada uma podia divergir da outra.

**Decisão.**

1. **Três anéis em cada ponta.** O **núcleo** é neutro. A **extensão de motor**
   (`engines/<motor>/`) guarda o que só aquele motor tem e só depende do núcleo. A **composição** é o
   único ponto que conhece as extensões: `infrastructure/modules/engines/` no backend, `app/engines/index.ts`
   no web e `app/engines.dart` no app. A seta aponta para o núcleo, nas três pontas.
2. **O cliente desenha pelo `kind`.** Toda ferramenta, interação e aviso chega com um `kind` canônico,
   que é uma string aberta: o que o cliente não conhece é desenhado pela linha genérica (`other`). O
   nome nativo só viaja como texto opaco em `origin { engine, native }`, para diagnóstico e para o
   dialeto de regra. Nenhum cliente decide por `engine`, `origin.native` ou nome de ferramenta. Todo
   `kind` serve a pelo menos um motor além do Claude, ou é genérico
   ([27 · D-10](../../plans/27-conversation-losses/decisions.md#f2--contrato)).
3. **Quem interpreta o motor é o adapter dele.** O backend entrega pronto:
   - o rótulo (`messageKey` + `params`);
   - o assunto normalizado;
   - os caminhos que mudam e o diff;
   - as tarefas, o plano e a pergunta.

   O input cru só viaja como `rawInput` opaco, para a "entrada exata" e a exportação, e nenhum
   cliente lê campo dele.
4. **A regra de permissão tem gramática canônica**, por `kind`: `shell(git status:*)`,
   `file.edit(src/**)`, `mcp(srv:tool)`, `web.fetch(domain:…)`. O domínio a entende sem saber de
   motor. A porta `RuleDialect`, implementada por cada adapter, traduz a regra canônica para o formato
   do motor e a sugestão nativa do motor para a canônica (na execução, só o `translate` foi construído: nada
   vai ao motor, [28 · D-43](../../plans/28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)). As regras já gravadas na gramática do Claude
   são migradas, e a que não tem tradução inequívoca é desligada, nunca apagada
   ([28 · D-11, D-18](../../plans/28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)).
5. **O contrato é nosso, WS e REST.** O pacote `contracts` passa a gerar também os tipos de **todas**
   as rotas REST, para as duas pontas ([28 · D-09](../../plans/28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)).
6. **Nenhum kind de auditoria tem nome de motor.** Os do núcleo seguem o módulo; os da extensão são
   `engine.*`, com o motor no payload ([28 · D-10](../../plans/28-agent-neutral-core/decisions.md#f6--extensões-isoladas)).
7. **Verificado por máquina.** São três verificações:
   - o **portão de neutralidade** (`pnpm neutral:check`, portão 11) lê o código do núcleo, os schemas
     do contrato e o i18n contra o vocabulário de `scripts/engine-vocabulary.json`. As violações de
     2026-10-10 estão num baseline que só encolhe, cada uma com a fase do plano 28 que a remove;
   - o **lint de arquitetura** das três pontas proíbe o núcleo de importar `engines/`, e uma extensão
     de importar outra;
   - o **motor de teste**, um adapter falso que não é o Claude, prova no e2e das duas pontas que a
     conversa é desenhada igual. Ausência de palavra não prova neutralidade.

**O que altera.** O [ADR-001](#adr-001--claude-agent-sdk-não-cli-direto-nem-managed-agents) continua
válido para o Claude, mas o Agent SDK deixa de ser *a* porta: é a implementação do Claude da porta de
motor (`AgentEnginePort`). O [ADR-006](#adr-006--protocolo-próprio-não-sdkmessage-cru) passa a cobrir
nomes de ferramenta, modos, ids de conversa e unidade de custo, com as convenções do
[plano 27](../../plans/27-conversation-losses/README.md) (`origin`, `kind` aberto, `messageKey` ou
`text`).

**Alternativas descartadas.**

- **Neutralizar só o backend**: os clientes continuariam interpretando o Claude, duas vezes.
- **Um segundo motor real como prova**: custa a [discovery 03](../../discovery/03-multiplos-motores-de-agente.md)
  inteira antes de saber se o núcleo está neutro. O motor de teste prova o mesmo antes.
- **Teste de vocabulário só sobre os schemas novos**, como previa a 27 · B-07: deixaria o código e o
  i18n de fora, que é onde o acoplamento mora.

**Consequências.**

- Remover `claudeSessionId`, `toolName` e `input` e trocar os modos quebra o contrato: sobe `v`, com
  uma janela de `v-1` ([28 · D-08](../../plans/28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)).
- Os nomes do produto (`remote-claude`, `remote_claude`, `RemoteClaudeApp`, os bundle ids) ficam: são
  do produto, não do motor, e o portão os lista como exceção permanente. Renomear o produto é outra
  decisão ([03 · ME-12](../../discovery/03-multiplos-motores-de-agente.md#18-decisões-em-aberto)).
- Os planos seguintes nascem sobre o núcleo canônico. A ordem está no
  [índice dos planos](../../plans/README.md#ordem-de-execução).

Detalhes: [shared/12-engines.md](12-engines.md).

---

## ADR-026 — Exportar a trilha: o recorte filtrado, com teto, gravado antes do primeiro byte

**Status:** aceita · 2026-12-06 · decisão do usuário na
[D-14 do plano 14](../../plans/14-audit-explained/decisions.md#d-14--exportar) (2026-12-05), escrita
na [B-30](../../plans/14-audit-explained/F3-events-and-export.md). Cumpre a condição que o
[plano 03](../../plans/03-rules-and-audit/README.md) deixou: a exportação é superfície nova de
vazamento, e vira ADR antes de virar task.

**Contexto.** A trilha é o registro do que rodou nesta máquina: cada comando, cada caminho, e o input
exato de cada chamada — o de um `Write` é um arquivo inteiro. Na tela, ela é lida aos pedaços e com
a lista de permissão de cada `kind`; num arquivo, ela sai da máquina inteira de uma vez, para onde a
pessoa levar. Pedir uma auditoria fora da tela (uma planilha, uma ferramenta) é legítimo; uma
exportação descuidada é o vazamento que a trilha existe para evitar.

**Decisão.**

- **O que sai é o recorte que a lista traria** com o mesmo filtro (sessão, pasta, tipo, ferramenta,
  decisão, desfecho, busca, período), lido página a página pelo mesmo leitor, escopado pelo dono —
  nunca a trilha de outra pessoa (`403`). Cada invocação leva o input pela **mesma lista de permissão
  da tela**: de um `file.read`, o `subject` e a janela, nunca o conteúdo lido.
- **Dois formatos**: JSON Lines (para ferramenta) e CSV (para planilha), com as células que começam
  com `=`, `+`, `-`, `@`, tab ou CR neutralizadas contra injeção de fórmula.
- **Teto de 10 000 invocações por arquivo.** Contado antes; acima, `422 AUDIT_EXPORT_TOO_LARGE` com o
  teto e a contagem, sem um byte enviado — a tela diz a contagem antes e sugere estreitar o filtro.
- **Exportar é fato da trilha**: `audit.exported`, com o filtro e a contagem — nunca o conteúdo —,
  gravado **antes** do primeiro byte. Trilha que não grava não exporta. Exportar duas vezes são dois
  fatos.
- **Sem exportação agendada.** Um arquivo com a história inteira da máquina saindo sozinho, sem
  ninguém olhando, é o contrário do que a trilha existe para garantir. Exportar é um ato de uma
  pessoa, na tela, uma vez.

**Alternativas descartadas.**

- **Exportação sem teto, assíncrona**, com um arquivo montado no servidor e baixado depois: o arquivo
  ficaria parado no disco do backend, um segundo lugar com a trilha inteira, e a decisão de quanto sai
  deixaria de ser visível a quem pede.
- **Só CSV, ou só JSON**: a planilha e a ferramenta são os dois usos reais; um formato só empurra
  conversões feitas fora, sem a neutralização.
- **Não gravar a exportação** porque é uma leitura: `file.downloaded` já estabeleceu que tirar
  conteúdo da máquina é o que a trilha conta ([plano 07 · F7](../../plans/07-explorer-and-editor/README.md)).

**Consequências.**

- `GET /audit/export` entra no contrato de [backend/03 · audit](../backend/03-modules.md#audit),
  citando esta ADR; o registro de tipos de fato ganha `audit.exported`.
- O arquivo exportado é tão sensível quanto a trilha: a ajuda da tela diz o que ele contém e por que a
  própria exportação fica gravada.

---

## ADR-027 — Workflows e execuções no banco, com aprovação só pela lista `allow` do perfil `auto`

**Status:** aceita · 2026-12-06 · decisões do usuário na revisão da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md) (proposta D-04, D-31) e nas
perguntas do [plano 32](../../plans/32-workflow-engine/decisions.md) (D-08, D-23), escrita na
[B-01](../../plans/32-workflow-engine/F0-norms.md).

**Contexto.** Um workflow encadeia sessões do agente, decisões humanas e avisos: é código que roda
depois, sem ninguém olhando. Duas escolhas de fronteira decidem o que ele pode estragar. Onde ele
mora — a proposta original o guardava em arquivo no projeto, onde uma sessão do agente poderia
reescrevê-lo — e o que ele pode aprovar sozinho — a proposta dizia "nunca uma ferramenta".

**Decisão.**

- **Workflow e execução moram no banco, do começo ao fim**, num módulo `workflow` novo do núcleo
  ([backend/03 · workflow](../backend/03-modules.md#workflow)). Cada versão guarda o **texto YAML
  inteiro**, imutável, com o hash — comentários, ordem e `layout` sobrevivem à ida e volta. O
  registro da execução é escrito só pelo motor, uma transição por transação. **Arquivos só na
  entrada e na saída**: importar e exportar; a ferramenta nunca observa nem relê o arquivo que
  exportou.
- **Toda versão nasce inativa** — salva, importada ou restaurada — e só roda depois que uma pessoa
  ativa aquela versão exata, vendo o texto ou o diff contra a ativa. Uma execução roda a versão com
  que começou.
- **Um workflow só aprova ferramenta numa sessão que ele abriu com `permissions: auto`, e só o que
  casa a lista `allow` daquele passo.** Cada item é um `kind` canônico com escopo obrigatório —
  `under` (um caminho dentro da pasta do passo) para os `file.*`, `command` (um glob) para `shell` —,
  nunca o nome de uma ferramenta do motor. A lista é avaliada pelo módulo `permission`, que não
  conhece workflow, **depois das regras e antes de o pedido existir**: o que ela aprova nunca vira
  pedido, e o que ela não aprova segue como `rules-then-human`. Um comando composto só passa se
  cada parte casar; o caminho é normalizado antes; o `readOnly` vence a lista; a lista congela na
  abertura da sessão. **Nenhuma rota, comando ou porta** deixa uma execução responder um pedido já
  publicado.
- **Cada aprovação pela lista vai para a trilha**, como decisão da política da sessão, com a
  execução e o passo — a mesma trilha que diz quem aprovou o resto.

**Alternativas descartadas.**

- **O workflow em arquivo no projeto**, relido quando muda (a primeira proposta): uma sessão do
  agente escreveria o próprio workflow, e a lista de arquivos sensíveis teria de protegê-lo. Também
  descartados a escrita atômica do arquivo da execução e o índice reconstruído a partir dos arquivos:
  transação, idempotência e consulta moram melhor num lugar só.
- **Nunca aprovar ferramenta** (proposta D-01): fiel, mas força cada execução sem pessoa por perto
  a passar pelas regras permanentes do [plano 15](../../plans/15-rules-management/README.md) — uma
  autorização que sobra depois da execução. A lista `allow` vale só na sessão que o próprio workflow
  abriu, e só enquanto ela vive.
- **A lista pelo nome da ferramenta do motor**, ou pelo dialeto das regras: prenderia o workflow a
  um motor, contra a [ADR-025](#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas).
- **O workflow respondendo o pedido publicado**, pela mesma porta das telas: abriria um segundo
  caminho de resposta, que a cerca de "quem observa a sessão" não vê.

**Consequências.**

- O módulo `workflow` escuta o barramento e chama `session`, `permission`, `decision`,
  `notification` e `audit` por portas próprias; `session` e `permission` não o importam. As regras
  entram no `dependency-cruiser`.
- As tabelas do workflow ([backend/05](../backend/05-persistence.md)) entram por migration
  versionada; o backup da instalação passa a cobrir os workflows.
- A tela de ativação destaca `permissions: auto` e cada item da lista `allow` como ações sensíveis,
  ao lado das pastas, do motor e dos avisos.
- O formato do workflow (`remote-claude/workflow@1`) e o da execução (`remote-claude/run@1`) são do
  núcleo, sem nome de motor, e têm JSON Schema em `packages/contracts/schema/formats/`.

---

## ADR-028 — Exportar e importar execuções: o registro do dono, a importada inerte, o pacote como entrada hostil

**Status:** aceita · 2026-12-08 · decidida no planejamento do
[plano 33](../../plans/33-workflow-run-exchange/README.md) ([D-02](../../plans/33-workflow-run-exchange/decisions.md#f0--normas-e-contrato)),
escrita na [B-01](../../plans/33-workflow-run-exchange/F0-norms.md). Segue a
[ADR-026](#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte):
exportar é superfície nova de vazamento, e vira ADR antes de virar task.

**Contexto.** Depois da [ADR-027](#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto),
uma execução de workflow mora no banco e só vira arquivo quando alguém pede. O registro dela leva
prompts, resumos, saídas e logs de comando — conteúdo do projeto, que pode ter um segredo impresso
por um teste. E o caminho de volta, importar o arquivo de outra máquina, é a entrada mais hostil que
a ferramenta recebe: um `.zip` escrito por qualquer pessoa, com conteúdo que um agente produziu.

**Decisão.**

- **O que sai é o registro de uma execução do próprio usuário**, escopado pelo dono — a de outra
  pessoa responde como a que não existe (`404`), para a existência não vazar. Três formas: o texto
  `run@1` (`.run.yaml`, com um cabeçalho em comentário no idioma de quem pede), o **pacote** (`.zip`
  com `run.yaml`, `workflow.yaml` — a versão que rodou, byte a byte — e `logs/<nome>.log`) e o
  **relatório** em Markdown. O pacote é **determinístico**: entradas em ordem fixa, horário fixo.
- **Lida num instante só**: uma transação de leitura; uma transição gravada no meio aparece inteira
  ou não aparece.
- **Teto contado antes** de exportar várias de uma vez (quantidade e tamanho somado, por variável de
  ambiente); acima, `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` com o teto e a contagem, sem um byte enviado.
- **Exportar é fato da trilha**: `workflow.run.exported`, com o id, o formato e o tamanho — nunca o
  conteúdo —, gravado **antes** do primeiro byte. Trilha que não grava não exporta. Exportar duas
  vezes são dois fatos.
- **O texto do usuário e do agente vira dado, nunca marcação**: o relatório escapa a marcação, não
  faz link do que o agente escreveu, e põe cada log numa cerca mais longa que a maior sequência de
  crases do conteúdo.
- **Importar é entrada hostil**: o tamanho é medido enquanto se descompacta, nunca lido do cabeçalho;
  tetos de upload, de entrada, do total e da razão de compressão; caminho absoluto, `..`, barra
  invertida, link simbólico, nome repetido e entrada fora do layout fechado são recusados; cada campo
  passa pelo schema do formato, e um formato futuro é recusado, não adivinhado. A pré-visualização
  não grava nada nem guarda o arquivo — a confirmação o envia de novo.
- **A importada é inerte por construção**: `origin = 'imported'`, gravada já num estado final ou
  `interrupted`; o motor, os gatilhos, a recuperação no boot, a caixa de decisões, os lembretes, o
  push e o uso e custo filtram pela origem no repositório, e todo controle responde
  `409 WORKFLOW_RUN_IMPORTED` por uma regra do domínio. Importar é idempotente pelo conteúdo: o mesmo
  registro duas vezes é `409 WORKFLOW_RUN_ALREADY_IMPORTED`; a mesma origem com conteúdo diferente
  entra como outra importada, **nunca por cima**.
- **Sem exportação agendada**, nem automática antes da retenção: a retenção avisa que a execução vai
  sair e oferece exportar; quem exporta é uma pessoa.

**Alternativas descartadas.**

- **Montar o arquivo e guardá-lo no servidor para baixar depois**: um segundo lugar com o conteúdo do
  projeto, parado no disco do backend, e a decisão de quanto sai deixa de ser visível a quem pede —
  o mesmo motivo da ADR-026.
- **Pré-visualização que deixa o arquivo parado no backend** à espera da confirmação: conteúdo de
  outra máquina sem dono nem prazo. Reenviar o arquivo custa um upload; guardar custa uma superfície.
- **Importar por cima da execução que existe** (a mesma origem, exportada de novo depois de
  terminar): apagaria o que alguém já leu aqui; a nova entra ao lado, com o aviso e o link para a
  anterior.
- **Deixar a importada retomável**: uma execução de outra máquina que voltasse a rodar abriria
  sessões nesta com prompts que ninguém daqui escreveu.

**Consequências.**

- `GET /workflow-runs/:id/export`, `POST /workflow-runs/export` e `POST /workflow-runs/import` entram
  no contrato de [backend/03 · workflow](../backend/03-modules.md#workflow), citando esta ADR; o
  registro de tipos de fato ganha `workflow.run.exported` e `workflow.run.imported`.
- `workflow_runs` ganha as colunas da importação e a restrição única do conteúdo; `decisions` e
  `workflow_remediations` ganham `origin` ([backend/05](../backend/05-persistence.md)).
- O backend escreve texto para humano fora do push: o cabeçalho e o relatório, pelo catálogo do
  backend, no idioma do `Accept-Language` ([02-i18n](02-i18n.md)).
- A ajuda das telas diz o que o pacote contém, por que a exportação fica gravada e que filtrar
  segredos dos logs fica com quem exporta.

## ADR-029 — Editor visual de workflow: o texto é a fonte, o backend projeta e posiciona

**Status:** aceita · 2026-12-13 · decidida no planejamento do
[plano 36](../../plans/36-workflow-visual-editor/README.md) ([D-01…D-06](../../plans/36-workflow-visual-editor/decisions.md#f0--normas-adr-e-contrato),
[D-16](../../plans/36-workflow-visual-editor/decisions.md#f5--fluxo-no-app)), escrita na
[B-01](../../plans/36-workflow-visual-editor/F0-norms.md). Segue a
[ADR-027](#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto):
o que se guarda de um workflow é o **texto**, e o editor visual não pode mudar isso.

**Contexto.** Até o plano 36, um workflow se escreve num editor qualquer e entra por importação, e
uma execução se acompanha por listas. A proposta (§16) pede um canvas sincronizado com o YAML e o
mesmo desenho colorido pelo registro da execução — no web, que edita, e no app, que só lê. Quatro
perguntas decidem a forma: quem é a fonte da verdade, onde o grafo é montado e posicionado, com que
biblioteca, e como o app desenha.

**Decisão.**

- **O texto é a fonte da verdade.** O canvas não tem modelo próprio: cada gesto nele é uma edição do
  `Document` da lib `yaml` aplicada como **uma** edição do modelo de texto do editor (a porta
  `CodeEditorEngine` do plano 07). Um desfazer só serve aos dois lados, e o texto fora do trecho
  editado sai byte a byte igual — comentários, aspas, blocos `|` e `>` e a ordem. Posição manual
  vai para o bloco `layout`, sempre no fim, que o motor ignora.
- **O backend projeta o grafo e calcula o layout** — uma implementação só para o editor, o painel e
  o app. A projeção (`workflow-graph`) e o estado da execução sobre ela (`run-overlay`) são funções
  puras do domínio; o layout é a porta `GraphLayout`, e o grafo vai pronto, com as posições e os
  pontos de dobra, em `GET /workflows/:id`, `GET /workflows/:id/versions/:n`,
  `POST /workflows/validate` e `GET /workflow-runs/:id/graph`.
- **Layout pelo `@dagrejs/dagre` (MIT)**, no backend. A proposta recomendava o `elkjs`; ele é
  **EPL-2.0**, e entrar no pacote da distribuição pediria aceite e aviso de licença. Com o dagre, um
  grupo (`foreach`, `repeat` — toda ação que o catálogo marca como contêiner) é **desenhado como
  moldura em volta dos filhos**: o layout posiciona cada grupo por dentro e depois o grafo de fora,
  com o grupo como um nó do tamanho dos filhos. O layout é determinístico (sem semente, ordem
  estável) e tem teto de passos e prazo; passou do prazo, posições de reserva em grade e o aviso
  `layoutDegraded` — nunca um `500`.
- **React Flow (`@xyflow/react`, MIT) no web**, atrás de `import()`, junto da lib `yaml` e do
  `monaco-yaml`: nada disso chega ao primeiro chunk, e o `editor-bundle` reprova o build que os
  puser lá.
- **O Monaco completa e explica pelo `monaco-yaml`**, com o JSON Schema do `workflow@1`
  ([D-04](../../plans/36-workflow-visual-editor/decisions.md#f0--normas-adr-e-contrato)); os
  **marcadores de erro são só os do backend** — os diagnósticos do worker ficam desligados, e há uma
  validação só. O worker entra pelo mesmo carregador do Monaco, no chunk dele.
- **Formulário, paleta e ajuda vêm de um catálogo de ações do backend** (`GET /workflow-actions`),
  derivado do mesmo JSON Schema que valida o formato. O web não conhece ação pelo nome; ação nova
  aparece no editor sem tela nova.
- **O app desenha nativo** com as posições do backend: um `CustomPainter` para as arestas e widgets
  posicionados para os nós, dentro de um `InteractiveViewer`. Não se repete o WebView da
  [ADR-024](#adr-024--o-app-desenha-mermaid-num-webview-fora-da-tela-sem-rede-e-sem-navegação): lá o
  WebView existe porque o layout do Mermaid só roda em JavaScript; aqui as posições chegam prontas,
  e nó nativo é tocável e tem `Semantics` sem ponte. O app nunca edita (proposta §11.4).

**Alternativas descartadas.**

- **Um modelo de grafo próprio, serializado para YAML** a cada gesto: perde comentário, ordem e
  estilo de string — exatamente o que a ADR-027 guarda ao guardar o texto.
- **Layout em cada cliente**: duas implementações (TypeScript e Dart) que divergem, e o app sem a
  biblioteca de layout a não ser por um WebView.
- **`elkjs`**: grupos mais bem desenhados, ao custo de uma licença EPL-2.0 na distribuição.
- **Validar no worker do `monaco-yaml`** além do backend: duas validações que discordam; a do
  backend é a que conhece a instalação (motores, pastas, tetos).
- **WebView com React Flow no app**: uma ponte para cada toque e cada rótulo de acessibilidade, para
  desenhar posições que já chegam calculadas.

**Consequências.**

- O módulo `workflow` do backend ganha `workflow-graph`, `run-overlay`, `dry-run`, o catálogo de
  ações e a porta `GraphLayout` com o adaptador do dagre
  ([backend/03](../backend/03-modules.md#workflow)).
- O contrato ganha `workflow-graph`, `workflow-action-catalog`, `workflow-dry-run` e
  `workflow-run-graph`; o `graph` é **acréscimo** às respostas do plano 32, nunca troca.
- O web ganha as features `workflow-flow` (o desenho, com e sem estado) e `workflow-editor`
  ([web/03](../web/03-ui-system.md#editor-de-workflow-e-fluxo)); o app, `workflow_flow`
  ([mobile/04](../mobile/04-ui.md#fluxo-de-workflow)).
- Nenhum evento WebSocket novo: o desenho se atualiza pelos eventos `workflow.*` do plano 32 e relê
  pelo REST ([05](05-websocket-protocol.md)).

**Emenda · 2026-12-15 · [plano 39](../../plans/39-workflow-editor-redesign/README.md)
([D-08](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)).** Um texto
que é YAML do nosso formato e reprova no **esquema** deixa de congelar o desenho: o validador monta um
**esboço** — cada passo com erro recebe um corpo neutro que passa, mantidos o nome, a ação, o `next` e
os alvos que são nomes, e o topo que falta recebe o padrão — e projeta o grafo dele com `sketch: true`,
os nós com o tipo da ação original e as marcas dos erros. O esboço só desenha: nunca é salvo, nunca
muda `valid` nem os erros. Só um texto que nem é YAML, ou de outro `format`, mantém o último desenho
acinzentado. O texto continua a fonte da verdade.

**Emenda · 2026-12-15 · [plano 40](../../plans/40-workflow-canvas-editing/README.md)
([D-01](../../plans/40-workflow-canvas-editing/decisions.md#f0--normas-formato-e-contrato),
[D-05](../../plans/40-workflow-canvas-editing/decisions.md#f1--backend)).** O `layout` ganha duas chaves
que nenhum passo pode ter, porque nome de passo nunca começa com `$`: **`$direction`** (`down` ou
`right`), que o layout do backend segue (`rankdir` `TB` ou `LR`), e **`$notes`**, as notas soltas no
canvas (até 50, de até 2 000 caracteres, com `id` e posição). As duas ficam no texto, versionadas e
exportadas com ele, e o motor as ignora como ignora as posições. O grafo leva `direction` e `notes`; a
nota nunca é um nó, nunca entra no dry-run nem no estado de uma execução. A descrição de um passo é o
`notes` que todo passo já tem
([D-04](../../plans/40-workflow-canvas-editing/decisions.md#f0--normas-formato-e-contrato)), e o formato
não muda por ela. Os **padrões prontos** da paleta vêm do backend (`GET /workflow-patterns`), como o
catálogo de ações, e cada um passa no validador inteiro num teste.

## ADR-030 — Um workflow ativado responde pergunta e plano; nunca ferramenta

**Status:** aceita · 2026-12-12 · decidida no planejamento do
[plano 35](../../plans/35-workflow-auto-answers/README.md) ([D-03](../../plans/35-workflow-auto-answers/decisions.md#f0--normas-e-contrato)),
escrita na [B-01](../../plans/35-workflow-auto-answers/F0-norms.md). Abre uma exceção à fronteira
que o [plano 24](../../plans/24-structured-questions/decisions.md) (D-25) e o
[plano 28](../../plans/28-agent-neutral-core/README.md) fecharam (`HUMAN_ONLY_KINDS`): até aqui, só
uma pessoa respondia uma pergunta estruturada ou aprovava um plano.

**Contexto.** Um trabalho encadeado ([plano 34](../../plans/34-workflow-chained-work/README.md))
roda por horas, sessão após sessão, e cada pergunta e cada plano de cada lote param a execução até
alguém pegar o celular. A [proposta de workflow](../../discovery/02-workflow-de-sessoes.md) (§13)
pede que um workflow responda essas perguntas — com uma resposta fixa ou com uma sessão
respondedora — sem abrir o que não pode abrir: rodar um comando continua sendo das regras e do
humano.

**Decisão.**

- **O que muda:** um pedido cuja `interaction` é de `kind` `question` ou `plan` pode ser
  **reivindicado** por um workflow que um humano ativou, do **dono** da sessão, cujo gatilho
  (`session.questionAsked`, `session.planProposed`) casa com o pedido e que tem uma ação de resposta
  (`question.answer`, `plan.decide`) alcançável. O pedido reivindicado vai à tela marcado
  (`handledBy`), **sem push**, com o prazo do respondedor no lugar do humano.
- **O que não muda:** uma regra de `allow` e o Permitir tudo continuam sem responder esses `kind`;
  uma regra de `deny` que casa continua recusando **antes** de qualquer workflow; e a permissão de
  **ferramenta** nunca é reivindicada — `claimable()` só é verdadeiro para `HUMAN_ONLY_KINDS`, o que
  torna isso verdade por construção, não por cuidado de quem chama. Um plano aprovado por um
  workflow não aprova nenhuma ferramenta que o agente chamar depois, e o modo seguinte nunca é
  `allowAll`.
- **A resposta passa pelo pedido que já existe:** a mesma validação do humano (`validateAnswers`),
  a mesma regra de que recusar exige motivo, a mesma liquidação (`PermissionSettlement`) e a primeira
  resposta vence — o humano pode responder antes, e a resposta tardia do workflow é um no-op. A
  resolução sai com `auto: true`, `via: 'workflow'`, `resolvedBy` = o dono que ativou o workflow
  (como numa regra — 35 · D-28) e `answeredBy` (o workflow, a execução, o passo).
- **Quem não sabe devolve, com recomendação:** `unsure`, confiança baixa, resposta fora das opções,
  saída inválida, tempo, falha ou dois workflows em conflito → `permission.handedOver` com o motivo
  (código fechado) e, quando houve, a recomendação; o push que a reivindicação segurou sai agora, e o
  prazo humano começa ali, inteiro.
- **O respondedor é uma sessão `readOnly`**, com saída estruturada nativa presa a um enum dos
  rótulos válidos; o texto da pergunta entra delimitado e rotulado como dado; uma pergunta do
  próprio respondedor é recusada na hora.

**Alternativas descartadas.**

- **Responder pergunta por regra de `allow`** (como uma ferramenta): uma regra não sabe qual opção
  escolher, e uma regra "sempre `pnpm`" esconderia a decisão de quem a lê. O workflow diz o que
  responde, e é ativado por versão.
- **Republicar `permission.requested` na devolução:** o mesmo `requestId` chegaria duas vezes com
  conteúdo diferente, e a idempotência dos clientes descartaria o segundo.
- **Deixar o prazo humano correr enquanto o workflow responde:** o humano receberia a pergunta com o
  relógio quase vencido.
- **Responder por texto livre lido com expressão regular:** a porta de injeção que o enum fecha — o
  respondedor exige a capacidade `structuredOutput`.

**Consequências.**

- O `permission` declara a porta `QuestionResponder`; o `workflow` a implementa num adapter, e
  responde pelo caso de uso próprio (`AnswerAsWorkflowUseCase`) — `application/permission` nunca
  importa `application/workflow` ([backend/03](../backend/03-modules.md)).
- O contrato ganha `handledBy` em `permission.requested`, `via: 'workflow'` e `answeredBy` em
  `permission.resolved` e o evento `permission.handedOver`
  ([05-websocket-protocol](05-websocket-protocol.md#o-fluxo-de-permissão)).
- `permission_requests` grava a reivindicação, a recomendação, o motivo da devolução e quem
  respondeu; a trilha explica "respondida pelo workflow «nome», execução «id»".

---

## ADR-031 — Email por SMTP genérico, só para o próprio usuário

**Status:** aceita · 2026-12-18 · decidida no planejamento do
[plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md)
([D-02](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato), que segue a
D-06 da [proposta de workflow](../../discovery/02-workflow-de-sessoes.md)) e, nos detalhes, com o
usuário em 2026-12-18 ([D-06, D-07, D-08, D-16 e D-23](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email));
escrita na [B-01](../../plans/37-workflow-mail-webhook-schedule/F0-norms.md). O número foi reservado
em 2026-12-06, na reconciliação dos planos 31…37.

**Contexto.** Um workflow roda por horas sem ninguém olhando, e o resumo dele ao fim (UC-09 da
proposta) tem de chegar a quem o ativou. O push só leva metadado, e a central só existe com o app ou o
web abertos. O email é o primeiro canal pelo qual o produto manda, sozinho, **conteúdo** do projeto
para fora da máquina — e um workflow é texto que se importa e se compartilha, escrito às vezes a partir
do que uma sessão do agente disse: uma injeção de prompt que convença uma sessão a "mandar o diff para
fulano" não pode ter para onde mandar.

**Decisão.**

- **O canal é SMTP genérico**: host, porta, segurança (`starttls`, `tls`, ou `none` só para
  `localhost`), usuário, a senha **em arquivo** e o remetente — as variáveis `RC_MAIL_*`. Nenhum nome
  de provedor no código. O adapter usa o `nodemailer` atrás da porta `MailSender`
  (`application/mail/ports/`), com a conferência de licença, dependências, tamanho e `STARTTLS`
  obrigatório feita antes de entrar.
- **Sem configuração, o boot segue**, como o push: o email está desligado, a rota de teste responde
  `503 SERVICE_UNAVAILABLE`, a saúde da instalação diz por quê, e o workflow que usa `email.send` é
  inválido (`mailNotConfigured`).
- **O destinatário é sempre o próprio usuário**: o endereço que o provedor de identidade afirmou
  verificado (`email` com `email_verified: true`) no token **mais recente** dele, guardado para esse uso
  só ([08-authentication](08-authentication.md#identidade-e-o-modelo-local)). No workflow, `to: me` — o
  padrão — ou esse endereço por extenso; qualquer outro é `recipientNotVerified`. O endereço que o
  provedor deixou de afirmar deixa de valer.
- **Conteúdo só por opção** (proposta D-03): interpolar um campo de conteúdo (`text`, `lastMessage`,
  `summary`, `details`, a nota de passagem, o `body` de um webhook) sem `includeContent: true` é
  workflow inválido (`contentWithoutOptIn`). A regra é uma função pura do domínio, a mesma do
  `webhook.call`.
- **O corpo é Markdown, mandado como HTML sanitizado com a parte em texto**: renderizado sem HTML cru
  e passado por um sanitizador de lista permitida — títulos, parágrafos, listas, ênfase, código,
  citação, tabela, regra e link só `http`/`https`/`mailto`; nada de imagem (imagem remota é rastreio),
  `style`, atributo de evento, script, iframe ou formulário. A mensagem é `multipart/alternative`, com
  a parte `text/plain` levando o mesmo Markdown. As peças são `remark-parse` + `remark-gfm` →
  `remark-rehype` → `rehype-sanitize` → `rehype-stringify`, atrás da porta `MailBodyRenderer`:
  sanitizar na árvore, sem DOM no Node. Com `includeContent`, o Markdown da execução
  ([plano 33](../../plans/33-workflow-run-exchange/README.md)) vai no corpo **e** anexado como `.md`. O
  assunto é texto puro, sem quebra de linha (injeção de cabeçalho).
- **Uma entrega por passo e visita**: a linha de `workflow_deliveries` é gravada `sending` **antes**
  da chamada, já com o `Message-ID`; o passo reexecutado depois de um reinício a encontra e não manda
  de novo. A entrega achada em `sending` no boot é reenviada **uma** vez, com o mesmo `Message-ID`; se
  ficar incerta de novo, o passo falha com `deliveryFailed` (`outcome: unknown`). As falhas passageiras
  seguem a política de nova tentativa do push; esgotadas, ou recusadas, o passo falha com
  `deliveryFailed` e as remediações `retry` e `ignoreAndContinue`.
- **O que fica escrito**: a trilha e o log dizem quem, que workflow, que execução, o destino em hash,
  o tamanho e o resultado — nunca o assunto nem o corpo.

**Alternativas descartadas.**

- **A API HTTP de um provedor de email** (proposta D-06): um nome de fornecedor no código, uma
  credencial de API por fornecedor e um adapter por fornecedor — para fazer o que o SMTP de qualquer
  um já faz.
- **Destinatários extras verificados por código**: um fluxo de verificação novo, nosso, e a porta de
  saída que a restrição ao próprio usuário fecha. O endereço que o provedor já verifica basta.
- **Corpo em texto puro** (a recomendação original da D-08): o usuário escolheu o HTML, e o risco que
  ele traz (R-11 do plano) é fechado pelo sanitizador e pela parte em texto, não pela falta de HTML.
- **`dompurify` com `jsdom`**, como no web: um DOM inteiro no backend só para sanitizar.
- **Reenviar sem limite, ou nunca, a entrega incerta**: sem limite, a mesma queda repete o email
  indefinidamente; nunca, o resumo de um trabalho de horas se perde em silêncio. Um reenvio com o mesmo
  `Message-ID` aceita a duplicata possível (R-03 do plano) e para.

**Consequências.**

- Um módulo novo, `mail` ([backend/03](../backend/03-modules.md#mail)): o endereço verificado de cada
  usuário (`UserAddressBook`, tabela `user_mail_addresses`), o `MailSender` e o `MailBodyRenderer`, o
  estado (`GET /mail/status`) e o email de teste (`POST /mail/test`). O `workflow` chama o `mail` por
  uma porta sua; o `mail` nunca importa o `workflow`.
- O `auth` passa adiante o endereço verificado de cada token, sem guardá-lo no `Principal`.
- Os erros `MAIL_NO_ADDRESS` e o `SERVICE_UNAVAILABLE` do email, e os achados de validação do
  workflow ([04-errors-and-http](04-errors-and-http.md#achados-da-validação-de-um-workflow--email-webhook-e-agendamento)).
- O email pode chegar duas vezes depois de uma queda no instante errado — e só então.

---

## ADR-032 — Assistente de construção de workflow: o agente local propõe, o backend valida, a pessoa aplica

**Status:** aceita · 2026-12-14 · as quatro escolhas centrais são do usuário
([plano 38, D-01…D-04](../../plans/38-workflow-builder-assistant/decisions.md#f0--normas-adr-e-contrato));
o resto foi decidido no planejamento do [plano 38](../../plans/38-workflow-builder-assistant/README.md)
e está escrito na [B-01](../../plans/38-workflow-builder-assistant/F0-norms.md). A ADR-031, reservada
então para o [plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md), é a do email.

**Contexto.** O editor do [plano 36](#adr-029--editor-visual-de-workflow-o-texto-é-a-fonte-o-backend-projeta-e-posiciona)
desenha e valida, mas escrever um workflow ainda pede saber a linguagem `workflow@1` — os gatilhos,
as ações, os templates, os limites. O usuário pediu, no editor, um campo onde descreve o que quer e
um modelo monta o workflow, numa sessão que recebe como a linguagem funciona e o que esta instalação
oferece.

**Decisão.**

- **Roda no agente local**, pela porta de motor, como qualquer sessão: mesmo login, mesma conta, o
  mesmo catálogo de modelos e o teto de sessões do [plano 05](../../plans/05-hardening-operations/README.md).
  Nenhuma credencial nova, nenhuma chamada direta à API de um provedor.
- **Uma origem nova, `builder`**, ao lado de `human` e `workflow` no `SessionStarter`, com o dono e o
  workflow. Uma sessão `builder` **não dispara gatilho** de workflow (os fatos dela não entram no
  casamento), **não recebe os servidores MCP** da pessoa, é **somente leitura** (`readOnly`, política
  `rulesOnly`) com a pasta escolhida como diretório de trabalho, e aparece na lista ao vivo como
  "Assistente de workflow".
- **A resposta é saída estruturada**, fixa por sessão: `{ reply, yaml }` — o que o assistente diz,
  em Markdown com teto, e o workflow inteiro proposto ou `null`. Exige as capacidades
  `structuredOutput` e `readOnly`; sem uma delas, `409 ENGINE_CAPABILITY_UNAVAILABLE` antes de abrir.
- **Validar é um laço do backend, não uma ferramenta do produto.** Cada proposta passa pelo
  `WorkflowValidator` — o mesmo do editor e do `POST /workflows/validate`. Com erros, a mesma sessão
  recebe os erros (código, caminho, linha) e o pedido do texto completo corrigido, até **3 rodadas**
  por pedido da pessoa; esgotado o teto, a proposta chega marcada inválida, com os erros.
- **O contexto vai inteiro só no primeiro turno:** o guia da linguagem (neutro de motor, em código,
  testado contra o esquema), o esquema `workflow@1`, o catálogo de ações, os modelos do produto
  renderizados, os modelos do motor, os perfis de autonomia, o texto atual e os erros dele. Nos
  turnos seguintes, só o pedido — e o texto atual quando a pessoa o mudou. O pedido vai delimitado,
  e o prompt diz que o que vem de arquivo lido é dado, não instrução.
- **Nada entra no texto sem o clique.** O editor mostra a proposta como diff contra o texto atual;
  "Aplicar" troca o texto numa edição só, desfazível, e não salva. Salvar continua sendo da pessoa, e
  salvar não ativa.
- **A conversa vive em memória**, junto da sessão — sem tabela. Reiniciar o backend a esquece; o
  texto que importa está no editor ou numa versão. O web acompanhava o andamento por polling do
  `GET` da conversa enquanto ela pensava — trocado pelo WebSocket na emenda abaixo.

**Alternativas descartadas.**

- **A API do provedor com chave própria da instalação:** mais rápida, mas cria uma credencial que o
  produto não tem e foge da premissa de operar o agente local.
- **Uma ferramenta `validate` dentro da sessão:** exigiria um servidor MCP no processo, e a
  [ADR-018](#adr-018--a-extensão-do-claude-só-entra-pelo-produto) obriga
  `mcpServers` vazio e estrito, com guarda em tempo de execução. O laço do backend dá o mesmo
  resultado — nenhuma proposta chega quebrada sem aviso — sem abrir essa porta.
- **Aplicar direto no texto:** uma resposta ruim apagaria o que a pessoa escreveu até ela desfazer.
- **Um frame `workflow.builder` no WebSocket:** mudaria o contrato nas três pontas por um painel que
  só o web tem; o polling curto, só enquanto a conversa pensa, já é o padrão da lista de sessões.
- **Gravar a conversa no banco:** uma tabela e uma retenção por uma conversa descartável.

**Consequências.**

- `domain/session` ganha a variante `builder` do `SessionStarter`; `session.started`, a lista de
  sessões ao vivo e `session_origins.origin_kind` aceitam `builder` (migration nova; a de 0041 não
  muda).
- `application/workflow/builder` declara a porta `BuilderSessions` e mantém as conversas; o
  `session` continua sem importar `workflow` ([backend/03](../backend/03-modules.md)).
- O contrato HTTP ganha `/workflow-builder/conversations` e os códigos `WORKFLOW_BUILDER_NOT_FOUND`,
  `WORKFLOW_BUILDER_BUSY`, `WORKFLOW_BUILDER_ENDED` e `WORKFLOW_BUILDER_OUTPUT_INVALID`
  ([04-errors-and-http](04-errors-and-http.md)).
- O editor web ganha a aba "Assistente", atrás do mesmo `import()` do editor; o app só mostra a
  origem na lista de sessões.

**Emenda · 2026-12-15 · [plano 39](../../plans/39-workflow-editor-redesign/README.md)
([D-01, D-10…D-12](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)).**
O uso real mostrou o custo do polling: a sessão trabalhou minutos — leu a pasta, abriu subagentes — e o
painel só dizia "pensando", até a pessoa desistir. O andamento passa ao **WebSocket**, em duas partes:
o **trabalho do agente** chega pelo `session.attach` de sempre, e o web desenha a conversa da sessão do
assistente com os componentes da conversa das pastas; o **estado da conversa** chega por um *watch*
próprio — `workflowBuilder.watch` → `workflowBuilder.watching`, e `workflowBuilder.changed` a cada
mudança, com a conversa inteira ([05](05-websocket-protocol.md#o-assistente-de-construção-plano-38-e-plano-39)).
O polling sai; o `GET` fica para reabrir. Cada turno conta os prompts que mandou à sessão (`sent`), e
o web troca cada prompt montado pelo pedido da pessoa ou pela linha da correção — o guia e o esquema
nunca aparecem na conversa. A resposta estruturada ganha o `kind` canônico `answer`
([12-engines](12-engines.md#o-kind-e-as-convenções-canônicas)). A alternativa descartada acima (um
frame no WebSocket) foi revista: o painel que só o web tem pesou menos do que a pessoa ver o agente
trabalhar.

**Emenda · 2026-12-16 · [plano 41](../../plans/41-workflow-assistant-modes/README.md)
([D-01…D-06](../../plans/41-workflow-assistant-modes/decisions.md#f0--normas-e-contrato), D-14…D-20).**
O assistente passa a ajudar em todo o ciclo do workflow, com a mesma sessão, a mesma pasta só de leitura
e a mesma validação:

- **A conversa tem um propósito** (`purpose`): `build` (ajudar com o workflow do editor), `create`
  (escrever um do zero, sem workflow até a pessoa criá-lo — a conversa então **passa** para ele),
  `review` (os riscos de uma versão) e `diagnose` (por que uma execução falhou, com `runId`).
- **O pedido tem uma intenção** (`intent`): `build`, `explain` (responde e não propõe), `review`
  (responde **achados** estruturados: gravidade, passo, texto) e `describe` (propõe só a `description`:
  o backend escreve a linha no texto da pessoa e recusa a proposta que mudou outra coisa). Uma proposta
  que ninguém pediu é descartada pelo backend, com uma linha no log.
- **O pedido pode apontar** um passo (`focus`) e **mencionar arquivos** da pasta (`attachments`): até 5,
  64 KiB cada e 192 KiB no total, lidos pelo módulo `files` — a allowlist, a cerca no caminho real e a
  regra do que é texto são as dele. Vão cercados, como dado. **Um arquivo com segredo não é recusado
  pelo nome** (decisão do usuário, 41 · D-14): um `.env` mencionado vai no prompt por escolha de quem o
  mencionou, e a sessão, que lê a pasta, já poderia abri-lo. O log leva o caminho e o tamanho.
- **O diagnóstico** só abre para o dono da execução, e só se ela falhou ou parou com erro; a importada
  fica de fora. Leva o caminho dos passos, o erro, o diagnóstico e o texto da versão que rodou —
  **nunca o log**. A pasta é a do passo que falhou.

**Emenda · 2026-12-17 · pedida pelo usuário, sem plano.** O uso do diálogo "Descrever o que quero"
mostrou três faltas, corrigidas no diálogo e no painel do editor, que dividem as mesmas peças:

- **A caixa do pedido nunca fecha.** Enquanto o assistente responde, o que a pessoa manda espera numa
  **fila visível no cliente** ("Aguardando envio", cada item removível) e vai, um por vez, quando a
  resposta termina; **Parar** continua ao lado. O backend segue recusando um segundo pedido durante a
  resposta (`WORKFLOW_BUILDER_BUSY`, S-54) — a fila respeita isso, não o contorna. Um envio que falha
  para a fila, e o próximo enviado à mão vai na hora. Isso substitui a caixa desligada durante a
  resposta do [plano 39, D-13](../../plans/39-workflow-editor-redesign/decisions.md).
- **A conversa acompanha o fim** enquanto a pessoa está nele, pelo mesmo `useFollowTail` das sessões;
  rolar para cima para de puxar e mostra **Ir para o mais recente**.
- **A conversa abre com o agente escolhido** — motor, modelo e esforço, cada um com o padrão
  configurado daquele agente à vista ([ADR-034](#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)).
  `WorkflowBuilderOpen` e `WorkflowBuilderConversation` ganham `engine` e `effort`; o modelo listado no
  contexto do primeiro turno é o do motor escolhido.

---

## ADR-033 — Configuração da instalação: o ambiente é o padrão, a tabela guarda o que a tela trocou

**Status:** aceita · 2026-12-17 · pedida pelo usuário **sem plano**, com as respostas a quatro
perguntas no mesmo dia. As regras, a API e a matriz de cenários estão em
[14-installation-settings](14-installation-settings.md).

**Contexto.** Até aqui, a configuração do backend nascia só do ambiente: `loadConfig` lia e
validava as variáveis uma vez, na subida, e cada módulo copiava o que precisava. Mudar um limite
(um teto de custo de workflow, o nível de log) exigia editar o `.env` e reiniciar, e o que cada
variável faz só se lia no `.env.example` ou no
[catálogo gerado](13-environment-variables.md). O usuário pediu uma seção da configuração com todas
as variáveis, com nomes legíveis, explicação e impacto, em que as que fazem sentido possam ser
trocadas em execução, mantendo o arquivo de ambiente como padrão.

**Decisão.**

- **O ambiente continua valendo para todas as variáveis, e é o padrão.** A tabela
  `installation_settings` guarda só o que a tela trocou, uma linha por variável. A linha vence o
  ambiente enquanto existe, e restaurar apaga a linha.
- **A linha de comando vence tudo** (pedido do usuário): `--set CHAVE=VALOR` no comando do
  backend. A precedência é linha de comando > banco de dados > ambiente > padrão do código, e a
  tela mostra de onde vem cada valor. **`--env-only`** ignora a tabela inteira: é o caminho de
  recuperação de um valor guardado que tranca todo mundo para fora, no lugar de um script que
  apagasse linhas direto no banco.
- **Três classes por variável, fixadas num catálogo do backend:** `runtime` (vale na hora, para o
  que começa depois), `restart` (vale na próxima subida, que lê a tabela antes de `loadConfig`) e
  `file` (só pelo ambiente). São `runtime`, por escolha do usuário, os limites de workflow, os de
  sessão e de permissão, os de terminal e de WebSocket, as retenções e `LOG_LEVEL`. São `file` as
  que existem antes do banco, as que o Compose, os scripts ou o build também leem e
  `RC_OPERATOR_SUBS`, que decide quem altera esta própria tela.
- **Todos veem, só o operador altera** (escolha do usuário). Segredo nunca sai do backend (escolha
  do usuário): aparece como "definida" ou "vazia".
- **Um valor só é gravado se a configuração inteira continuar válida**, pelo mesmo `loadConfig` da
  subida. Na subida, uma linha que deixou de valer é descartada com aviso, em vez de travar o
  backend; um valor válido mas errado no sentido se desfaz subindo com `--env-only`.
- **O valor em execução é trocado no lugar.** Os módulos já recebem pedaços do mesmo objeto de
  configuração; trocar uma `runtime` reescreve, nesse objeto, as folhas que ela alimenta. Um
  consumidor de `runtime` lê a folha no momento em que começa algo, nunca uma cópia guardada no
  construtor. Toda troca passa pela trilha antes de valer.

**Alternativas descartadas.**

- **Tudo editável em execução.** Cada consumidor precisaria ser refeito, inclusive os que abrem
  porta, pool de banco ou cliente de OIDC na subida, para um ganho que só os limites têm.
- **A tabela como fonte e o `.env` só como semente.** Quebra o pedido do usuário (o arquivo é o
  padrão) e deixaria uma instalação sem banco legível sem configuração.
- **Editar o próprio `.env` pela tela.** O backend escreveria num arquivo que o Compose e os scripts
  também leem, e uma instalação de produção nem tem `.env`.
- **Um serviço de configuração com assinatura por módulo.** Mais genérico, e com 140 pontos de
  injeção a migrar; reescrever as folhas do objeto que eles já recebem cobre o mesmo com menos
  superfície.

---

## ADR-034 — Agente, modelo e esforço andam juntos, e o padrão é o configurado do agente

**Status:** aceita · 2026-12-17 · pedida pelo usuário, sem plano: "sempre tem que ter agente, modelo e
effort, em qualquer lugar que se possa usar um agente; o modelo e o effort dependem do agente, e para
cada agente vale o padrão da configuração quando não especificado".

**Contexto.** O formato `workflow@1` tinha `engine` no topo e `engine`/`model`/`effort` só no
`session.start`. O responder de uma pergunta e os do perfil aceitavam `model`, mas a sessão deles abria
**sem** ele (defeito corrigido aqui), e as sessões só de leitura (diagnóstico, revisão do preflight,
notas do arquiteto) abriam sempre com o motor do workflow e nada mais. O assistente escolhia só o
modelo, sempre do motor padrão.

**Decisão.**

- **Onde uma sessão de agente é escrita, os três aparecem juntos**: o motor, o modelo entre os que
  aquele motor oferece, e o esforço entre os níveis que aquele modelo aceita. Vale para o topo do
  workflow (`engine`, `model`, `effort`), o `session.start`, o responder de `question.answer` e
  `plan.decide`, os responders do perfil (`responders.architect`/`reviewer`, que ganham `engine` e
  `effort`) e o assistente de workflow.
- **Vazio é o padrão configurado do agente** — pasta, usuário, instalação, na ordem que a abertura de
  sessão já aplica ([plano 28](../../plans/28-agent-neutral-core/README.md)). O produto nunca grava um
  padrão no texto: a tela mostra qual é ("O padrão do agente — Opus (o seu padrão)").
- **O modelo e o esforço do topo valem para as sessões do mesmo agente** que não escolhem os seus. Uma
  sessão de outro motor nunca os herda — o modelo de um motor não existe no outro —, e cai nos padrões
  configurados do seu agente. A regra é uma função pura do domínio (`sessionAgent`) e o web a espelha
  para mostrar a herança ("O modelo do workflow — X").
- **Trocar o motor limpa o modelo e o esforço** no seletor; trocar o modelo limpa o esforço que ele não
  aceita. A abertura de sessão continua recusando o que o motor não anuncia.

**Alternativas descartadas.**

- **Gravar no texto o padrão em uso.** Congelaria um padrão que a pessoa muda na configuração, e o
  mesmo workflow rodaria diferente em outra instalação.
- **Herdar o modelo do topo também entre motores diferentes.** Mandaria a um motor um modelo que ele
  não tem; a sessão seria recusada na abertura.
- **Mostrar modelo e esforço só quando há motor escolhido.** Esconde o que vai rodar de fato; o pedido
  foi o contrário.

**Consequências.**

- O formato ganha `model` e `effort` no topo e `engine`/`effort` nos responders do perfil; o
  `WorkflowDefinition` ganha `model` e `effort`.
- `readOnlyOpening` e a abertura do `session.start` passam por `sessionAgent`; o responder abre com o
  `engine`, o `model` e o `effort` que escreve.
- Executar e personalizar um modelo do produto (`/workflow-templates/:id/runs` e `/customize`) aceitam
  `model` e `effort` ao lado do `engine` e os escrevem no topo do texto; o formulário do web tem o
  `AgentPicker`, que vive em `features/agent-settings` (com os selects de modelo e esforço) para o
  `workflow` e o `workflow-editor` o usarem. O app ainda não escolhe agente nesses formulários
  ([plano 44, D-09](../../plans/44-workflow-create-organize/decisions.md)).
- O catálogo do editor desenha `model` e `effort` com controles próprios (tipos `model` e `effort`), e
  o assistente ganha o seletor de agente ([web/03](../web/03-ui-system.md#formulários-do-editor-de-workflow)).

**Cenários** (cobertos por teste nas três camadas):

| Dimensão | Cenários |
|---|---|
| Equivalência | sessão sem nada escrito (tudo padrão); passo com os três; responder com os três; só o topo escrito |
| Fronteira | `model` vazio ou só espaços conta como ausente; motor do passo igual ao do topo herda; motor `null` no passo e no topo (o padrão) herda |
| Erro | modelo que o motor não lista (`MODEL_NOT_AVAILABLE`); esforço que o modelo não aceita (recusado na abertura); motor sem `structuredOutput`/`readOnly` para o assistente |
| Transição de estado | trocar o motor limpa modelo e esforço; trocar o modelo limpa o esforço que ele não aceita; trocar a pasta mantém o motor e limpa o resto |
| Concorrência | pedido enviado durante a resposta vai para a fila e sai quando ela termina, um por vez; outro pedido que chegou antes vence (`WORKFLOW_BUILDER_BUSY`) e a fila para |
| Idempotência | a fila nunca manda o mesmo pedido duas vezes; repintar sem mudança de estado não envia nada |

---

## ADR-035 — O formulário do editor de workflow é desenhado pelo tipo de cada campo, até o fim

**Status:** aceita · 2026-12-17 · pedida pelo usuário, sem plano: controles claros para qualquer
propriedade de qualquer passo, com explicação, verificação de erro e o texto como alternativa.

**Decisão.**

- **O backend deriva o catálogo de campos do JSON Schema, recursivo** (`children`, `item`, `entry`,
  `discriminator`, até 3 níveis), e o `type` diz o controle — pelo schema, pelo `x-control` ou pelo
  que o campo significa (`model`, `effort`, `cron`, `timezone`, os textos longos `longText` e
  `longTemplate`). Os valores que o schema não lista vêm do catálogo, por campo: os tipos de
  ferramenta de `allow`/`where` e as remediações.
- **O web tem um controle por tipo** e nenhum campo desenhado pelo nome. Todo campo estruturado tem
  "Editar como texto", e os controles com forma textual natural (duração, cron) oferecem digitar.
- **Nunca texto puro onde há um conjunto conhecido; o padrão sempre visível; o erro no campo.** As
  regras e a tabela de controles ficam em [web/03 · Formulários do editor de workflow](../web/03-ui-system.md#formulários-do-editor-de-workflow).

**Alternativas descartadas.**

- **Editar objetos só pelo YAML do campo** (o que havia): pedia conhecer a linguagem, que é o que o
  formulário existe para poupar.
- **Formulários escritos à mão por ação:** um campo novo no formato exigiria mudar a tela; derivado
  do schema, ele aparece sozinho.

**Consequências.**

- O contrato `workflow-action-field` ganha os campos recursivos e os tipos novos — mudança nas três
  pontas (o Dart é gerado).
- Campo novo no formato com tipo novo entra no contrato, no catálogo, num controle e nos textos dos dois
  idiomas (regra 7 em web/03).
