# Motores de agente — núcleo neutro e extensões

O que é de um agente de código só, e onde isso mora. Vale para backend, web e app. A decisão é o
[ADR-025](00-decisions.md#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas);
o porquê e a medição de 2026-10-10 estão na
[discovery 10](../../discovery/10-nucleo-canonico-e-agentes-isolados.md), e o
[plano 28](../../plans/28-agent-neutral-core/README.md) é quem leva o código até aqui.

Voltar para o [índice transversal](README.md).

> **Estado:** as regras deste documento valem desde a F0 do plano 28: o portão e o lint já reprovam.
> A forma-alvo (a porta de motor, o `kind`, as pastas `engines/`) chega fase a fase, e cada seção
> diz em que fase. O que ainda não chegou está no baseline do portão, com a fase que o remove.

---

## Os três anéis

```
             ┌──────────────── composição ────────────────┐
             │ registra as extensões habilitadas           │
             └──────┬──────────────────────────────┬───────┘
                    │ importa                      │ importa
                    ▼                              ▼
  ┌──────── núcleo (neutro) ────────┐   ┌──── engines/<motor>/ ────┐
  │ conversa, permissão, histórico, │◄──│ o que só esse motor tem:  │
  │ auditoria, arquivos, workbench  │   │ adapter, classificador,   │
  │ desenha pelo `kind`; registros  │   │ telas próprias, chaves    │
  │ onde a extensão se pendura      │   │ de i18n próprias          │
  └─────────────────────────────────┘   └───────────────────────────┘
        nunca importa engines/                nunca importa outra extensão
```

| Anel | Backend | Web | App |
|---|---|---|---|
| **Núcleo** | tudo fora de `*/engines/` | `features/`, `shared/`, `app/` | `core/`, `features/`, `app/` |
| **Extensão** | `domain/engines/<motor>/`, `application/engines/<motor>/`, `adapter/inbound/http/engines/<motor>/`, `adapter/outbound/engines/<motor>/` | `engines/<motor>/` | `engines/<motor>/` |
| **Composição** | `infrastructure/modules/engines/` | `app/engines/index.ts` | `app/engines.dart` |

O backend é organizado por camada, então a extensão é um **recorte por motor dentro de cada camada**, e
a Dependency Rule continua valendo dentro dela. O web e o app são organizados por feature, então a
extensão é uma pasta, que só importa o barril das features do núcleo.

**Hoje:** o adapter do Claude está em `adapter/outbound/engines/claude/` desde a F1, com o
classificador de ferramentas desde a F2. O antigo `claude-config` já está dividido (F6, B-36): o
núcleo tem `domain/agent-settings/` e `application/agent-settings/` (padrões e MCP, por motor), e a
extensão tem `domain/engines/claude/` e `application/engines/claude/` (conta, instalação, teste de
modelo, output style — plugins, skills e o `.claude/` do projeto chegam com o
[plano 13](../../plans/13-claude-settings/README.md)). No web, o antigo `features/claude-settings/`
virou `web/src/engines/claude/`, registrado por `web/src/app/engines/index.ts` nos registros do núcleo —
`features/agent-settings/` (telas, i18n), `app/global-navigation.ts`, `app/command-hosts.ts` e
`shared/lib/sensitive-files.ts`. O `engines/` do app continua vazio, com o lint (F0, D-15) — nenhuma
tela de motor existe nele ainda.

---

## O que é núcleo e o que é extensão

**É núcleo** o que faz sentido para qualquer motor: a conversa, a permissão, o histórico, a auditoria,
os arquivos, o workbench, os padrões da sessão (modelo, modo, esforço) e o MCP, que é um protocolo
aberto.

**É extensão** o que só um motor tem. No Claude:

- o adapter sobre o Agent SDK, com o classificador de ferramentas e o dialeto de regra;
- a conta, a instalação e o teste de modelo;
- plugins, skills, output styles e o `.claude/` do projeto.

O núcleo não fala o nome de nenhum motor. Onde um texto para a pessoa precisa dele, o nome entra como
o parâmetro `{agent}`, com o `displayName` que o `GET /engines` devolve
([02-i18n](02-i18n.md)). As chaves de i18n de uma extensão moram em `engines.<motor>.*`.

---

## Como criar uma extensão

Uma extensão **se pendura** nos registros do núcleo, e o núcleo nunca a conhece pelo nome:

| Ponta | Registro do núcleo | O que a extensão registra |
|---|---|---|
| Backend | `EngineRegistry` (F1) | o adapter da porta `AgentEnginePort`, o `RuleDialect`, os health checks |
| Web | `agentSettingsSections`, `defaultsExtraFields`, `globalNavigation`, `commandHosts`, `agentSettingsShortcuts`, `sensitiveFiles` (F6, B-38), `engineHealthExtensions` (plano 18), `usagePanels` (plano 16) | as seções da tela de configuração do motor, o campo extra do formulário de padrões, a entrada na navegação, um host de atalhos, os arquivos sensíveis que só esse motor declara, a sonda da tela de saúde, e os painéis da tela de uso (aviso de assinatura, limites da conta) com as partes da ajuda |
| App | — (nenhuma tela de motor hoje) | — |

A composição de cada ponta importa a extensão e a registra. Nenhum outro arquivo do núcleo a importa.

---

## O `kind` e as convenções canônicas

As convenções do [plano 27](../../plans/27-conversation-losses/README.md) valem para o contrato inteiro:

1. **`kind` aberto.** Toda ferramenta, interação e aviso tem um `kind` canônico (`file.edit`, `shell`,
   `question`, `plan`, `agent`, `other`…). O que o cliente não conhece é desenhado pela linha genérica.
2. **`origin { engine, native }` opaco.** O nome nativo viaja para diagnóstico e para o dialeto de
   regra, e nenhum cliente decide por ele.
3. **`messageKey` + `params` quando o texto é nosso, `text` quando é do agente.** O backend monta o
   rótulo da ferramenta, e o cliente só traduz.
4. **Todo `kind` serve a outro motor, ou é genérico**
   ([27 · D-10](../../plans/27-conversation-losses/decisions.md#f2--contrato)).
5. **O input cru é `rawInput`, opaco**: só para a entrada exata e a exportação.

O detalhe de cada evento está no [05-websocket-protocol](05-websocket-protocol.md), escrito pela fase que
o implementa.

---

## Capacidades

Capacidade é declarada, nunca suposta. O motor anuncia o que tem em `GET /engines` e em
`session.started.capabilities` (F1). O cliente esconde o que o motor da sessão não tem. Com o Claude
como motor único, nada some da tela.

Pedir uma capacidade que o motor não tem é `ENGINE_CAPABILITY_UNAVAILABLE` (409), nunca 500
([04-errors-and-http](04-errors-and-http.md)).

**`structuredOutput`** ([plano 32 · B-04](../../plans/32-workflow-engine/F0-norms.md#b-04--a-capacidade-structuredoutput-)):
ao fim do turno, o agente devolve um objeto validado contra um schema dado **na abertura da sessão**
— por sessão, nunca por turno ([32 · D-25](../../plans/32-workflow-engine/decisions.md#f5--ações-e-controles)).
É o que um passo de workflow lê. A porta recebe o schema em `AgentSessionStart.outputSchema` (só se
a sessão tem a capacidade) e entrega o objeto no evento interno do turno concluído (`structured`),
que **não** vai para o WebSocket — na conversa, a ferramenta pela qual o motor entrega o objeto sai
com o `kind` canônico **`answer`** e o rótulo do núcleo, nunca como `other` com o nome nativo
([plano 39 · D-12](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)); o motor de workflow valida o objeto de novo, do lado de cá. No
Claude, é o `outputFormat` do `query()` ([04a-claude](../backend/04a-claude.md)).

### A lista `allow` do perfil `auto`

Um workflow aprova ferramenta só numa sessão que ele abriu com `permissions: auto`, e só o que casa a
lista `allow` do passo ([ADR-027](00-decisions.md#adr-027--workflows-e-execuções-no-banco-com-aprovação-só-pela-lista-allow-do-perfil-auto)).
Cada item é um **`kind` canônico** e um escopo, nunca o nome de uma ferramenta: `under` para os
`file.*` (um caminho dentro da pasta do passo), `command` para `shell` (um glob). O casamento usa o
`kind` do pedido e o **alvo canônico** que o adapter do motor já extrai para as regras — o caminho de
um `file.*`, o comando de um `shell`. Um `kind` cujo alvo o motor não extrai não pode ter escopo, e a
validação do workflow o recusa.

### As respostas de um workflow

Um workflow responde **pergunta e plano**, nunca ferramenta
([ADR-030](00-decisions.md#adr-030--um-workflow-ativado-responde-pergunta-e-plano-nunca-ferramenta),
[plano 35](../../plans/35-workflow-auto-answers/README.md)). O núcleo decide pelo `interaction.kind`
(`question`, `plan`) — nunca pelo nome da ferramenta que o motor usa para perguntar ou para apresentar
um plano. As ações dependem de capacidades declaradas: `question.answer` sob um motor com
`questions`, `plan.decide` sob um com `planApproval` (sem elas, a validação avisa: o workflow nunca
dispara), e o **respondedor** — a sessão que escolhe a resposta — exige `structuredOutput`: sem ela, a
validação recusa o workflow, porque responder por texto livre lido com expressão regular é a porta de
injeção que o enum dos rótulos fecha. O respondedor abre em `readOnly`.

### O nó de sessão no editor e no fluxo

O desenho de um workflow ([plano 36](../../plans/36-workflow-visual-editor/README.md),
[ADR-029](00-decisions.md#adr-029--editor-visual-de-workflow-o-texto-é-a-fonte-o-backend-projeta-e-posiciona))
mostra o nó de sessão **pelas capacidades** do motor que o passo usará — `questions`, `planApproval`,
`structuredOutput` —, que o grafo leva nos parâmetros do nó; nunca pelo nome dele. Onde uma tela
precisa dizer **qual** motor (o aviso de que o motor escolhido não tem saída estruturada), o nome vem
do diretório de motores (`GET /engines`), e a frase fala de `{agent}`. O catálogo de ações diz a
capacidade que cada ação exige, e o formulário decide por ela, com `hasCapability` — nenhuma chave de
i18n, rótulo de ação ou texto da ajuda nomeia um motor.

### O assistente de construção

O assistente do editor ([plano 38](../../plans/38-workflow-builder-assistant/README.md),
[ADR-032](00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica))
é uma sessão do motor de origem `builder` e exige, como o respondedor, `structuredOutput` **e**
`readOnly`: sem uma delas, abrir é `409 ENGINE_CAPABILITY_UNAVAILABLE`, antes de qualquer processo,
e o painel diz isso com o `{agent}`. O guia da linguagem e as instruções que a sessão recebe são do
núcleo e não nomeiam motor nem ferramenta; a lista de modelos vem do catálogo do motor
(`GET /engines/:engine/models`), e a falta dele não impede abrir — valem os padrões.

---

## O portão de neutralidade

`pnpm neutral:check` roda no **portão 11** e reprova o build. Ele lê três coisas:

- o código do núcleo nas três pontas: identificadores, literais e comentários;
- todos os schemas de `packages/contracts/schema/`;
- as chaves e os valores de i18n, fora dos namespaces `engines.*`.

Ele compara o que leu com o vocabulário de `scripts/engine-vocabulary.json`, que guarda o motivo de
cada termo e onde a coisa deveria morar. Há quatro modos de casar:

- `word` (o nome do motor, em qualquer caixa);
- `token` (a chave crua de input, o modo do CLI);
- `literal` (o nome nativo de uma ferramenta, como string inteira);
- `access` (no código, ler um campo do `rawInput` — `.x`, `?.x`, `['x']`: o input cru é opaco,
  [28 · D-33](../../plans/28-agent-neutral-core/decisions.md#f2--ferramentas-canônicas)).

**Fora da leitura:**

- `engines/` nas três pontas;
- o código gerado;
- os testes e as fixtures;
- os nomes do produto (`remote-claude`, `remote_claude`, `RemoteClaudeApp`), uma lista de exceções
  permanentes, cada uma com o motivo.

**A catraca, fechada.** `scripts/engine-neutrality-baseline.json` guardou, de 2026-10-10 ao fim da
F7, as violações do dia por arquivo e termo, com a contagem e a fase do plano 28 que removia cada
uma — e o `--write-baseline` que o escrevia. Fechada a janela do protocolo anterior (F7, B-47), o
baseline está **vazio** e a opção saiu do script: `pnpm neutral:check` reprova qualquer violação,
sem exceção além dos nomes do produto de `engine-vocabulary.json`. Uma entrada nova, se um dia
precisar existir, é uma pessoa escrevendo o JSON à mão — nunca um script.

---

## O contrato de segurança

Todo adapter de motor cumpre o mesmo contrato de seis itens — gate bloqueante, auditoria antes da
ferramenta, sem autoaprovação do motor, escopo de pasta, credencial fora do backend e a configuração do
motor como arquivo sensível ([ADR-011](00-decisions.md#adr-011--settingsources-project-obrigatório-e-auditoria-ancorada-no-hook-pretooluse)).
A porta declara `security { configFiles, assert() }`, e o registro de motores confere o `assert()` na
subida: o motor que falha fica `unavailable` com o motivo, e os outros sobem
([28 · D-46](../../plans/28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)). Os `configFiles`
de todo motor registrado entram nos arquivos sensíveis do `files`. A regra de permissão é canônica, e o
`RuleDialect` de cada motor só traduz as regras gravadas na gramática dele.

---

## O lint dos três anéis

| Ponta | Regra | Proíbe |
|---|---|---|
| Backend (`dependency-cruiser`) | `engine-extension-is-isolated` | importar `*/engines/<motor>/` de fora dele, exceto a composição em `infrastructure/modules/engines/` |
| Backend | `engines-do-not-know-each-other` | `engines/<a>/` importar `engines/<b>/` |
| Backend | `adapters-do-not-know-each-other` | um adapter de saída importar arquivo de outro adapter de saída |
| Web (ESLint) | `core-cannot-import-engines` | `features/`, `shared/` e `app/` (menos `app/engines/index.ts`) importarem `engines/` |
| Web | `engines-are-isolated` | `engines/<a>/` importar `engines/<b>/`, ou um caminho profundo de `features/` |
| App (`import_lint`) | `core_cannot_import_engines`, `features_cannot_import_engines` | `core/` e `features/` importarem `engines/` |
| App | `engines_are_isolated` | `engines/<a>/` importar `engines/<b>/` |

O detalhe e os testes que provam cada regra estão no [09-code-quality](09-code-quality.md#regras-de-arquitetura-como-lint).

---

## O motor de teste

Só um motor que não é o Claude **prova** que o núcleo é neutro: a ausência de palavra prova pouco. O
motor de teste (F7) é um adapter falso, registrado só pela composição de teste, com outros nomes nativos
de ferramenta, menos capacidades e outro `displayName`. O e2e do web e do app abre uma sessão nele e
confere que a conversa é desenhada pelo `kind`, que os controles sem a capacidade somem e que nenhuma tela
diz "Claude" ([06-testing-strategy](06-testing-strategy.md)).
