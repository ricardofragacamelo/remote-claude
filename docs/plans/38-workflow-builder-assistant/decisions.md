# Plano 38 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

As quatro primeiras são do usuário (2026-12-14, por perguntas interativas). As outras foram
decididas no planejamento pelo que o código e as normas de hoje pedem, com o motivo escrito.

---

## F0 — Normas, ADR e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Onde roda a sessão de construção | — | B-06 | 2026-12-14, pelo usuário: **no agente local**, pela porta de motor — mesmo login, mesma conta, mesmo seletor de modelo, contando no teto de sessões. A alternativa (a API do provedor com chave própria) criaria uma credencial nova e fugiria da premissa do produto | ✅ |
| D-02 | Como o que o modelo escreve entra no workflow | — | B-14 | 2026-12-14, pelo usuário: **proposta com diff** — o modelo devolve um texto completo; o editor valida e mostra o diff e o desenho; a pessoa aplica ou descarta. Nada entra no texto sem o clique, e salvar continua sendo da pessoa | ✅ |
| D-03 | O que vai no contexto, além do formato `workflow@1` | — | B-07 | 2026-12-14, pelo usuário: **tudo o que foi oferecido** — o texto atual e os erros dele, o catálogo de ações da instalação, os modelos do produto (plano 34) e os modelos e perfis de agente que os passos podem usar | ✅ |
| D-04 | Que ferramentas a sessão usa | uma ferramenta do produto dentro da sessão exige um servidor MCP no processo, e a ADR-018 obriga `mcpServers` vazio e estrito, com guarda em tempo de execução | B-06, B-09 | 2026-12-14, pelo usuário: **validar + ler a pasta**. Implementação, decidida no planejamento: **ler** é a sessão somente leitura com a pasta escolhida como diretório de trabalho (o modo `readOnly` do núcleo recusa edição, escrita, remoção e shell antes de qualquer regra); **validar** é o **laço do backend** (D-05), não uma ferramenta — o efeito para a pessoa é o mesmo (o modelo confere e corrige antes de propor), sem afrouxar a ADR-018. Se um dia a porta de motor ganhar ferramentas do produto, o laço vira ferramenta numa ADR nova | ✅ |
| D-05 | O laço de validação | — | B-09 | 2026-12-14, no planejamento: cada proposta passa pelo `WorkflowValidator`; com erros, o backend manda à mesma sessão os erros (código, caminho, linha) e pede o texto completo corrigido, **até 3 rodadas automáticas** por pedido da pessoa. Esgotado o teto, a proposta chega **marcada inválida, com os erros** — a pessoa pode aplicar mesmo assim (o editor aceita texto inválido, e salvar o marca, 32 · D-10) ou pedir outra coisa. O painel mostra "corrigindo (n de 3)" | ✅ |
| D-06 | Que sessão é essa para o resto do produto | as sessões internas de hoje recebem os servidores MCP da pessoa e publicam fatos que os gatilhos de sessão ouvem | B-05 | 2026-12-14, no planejamento: **origem nova `builder`** no `SessionStarter` (ao lado de `human` e `workflow`), com o dono e o workflow. Ela **não dispara gatilho** de workflow, **não recebe os servidores MCP** da pessoa e **aparece** na lista de sessões ao vivo com o rótulo "Assistente de workflow" — a vaga que ela ocupa fica visível, como a dos respondedores do 35 | ✅ |
| D-07 | Onde a conversa vive | — | B-08 | 2026-12-14, no planejamento: **em memória**, junto da sessão — sem tabela. Reiniciar o backend encerra a conversa, e o painel diz isso e oferece começar outra. O texto que importa já está no editor ou salvo como versão | ✅ |
| D-08 | Como o web sabe do andamento | o feed de workflow é por *watch* (`watchId`), e um frame novo mudaria o contrato WS nas três pontas | B-10 | 2026-12-14, no planejamento: **polling do `GET` da conversa, a cada 1 s, só enquanto ela está `thinking` ou `fixing`**, e parado nos outros estados — como a lista de sessões e a de aparelhos já fazem ([web/04](../../architecture/web/04-state-and-data.md)). Um turno leva de segundos a minutos; um segundo de atraso não se nota, e o mesmo `GET` reabre o estado depois de recarregar. Nenhum frame novo: o contrato WS muda só na origem `builder` de `session.started` | ✅ |
| D-09 | A forma da resposta | — | B-07, B-09 | 2026-12-14, no planejamento: **saída estruturada fixa por sessão** (`structuredOutput`, 12-engines), `{ reply: string, yaml: string \| null }` — `reply` é o que o assistente diz (Markdown, teto de 8 000 caracteres), `yaml` é o workflow inteiro proposto ou `null` quando ele só responde ou pergunta | ✅ |
| D-10 | Quando o contexto vai | o esquema tem ~40 KB | B-07 | 2026-12-14, no planejamento: **o contexto inteiro vai só no primeiro turno** (guia, esquema, catálogo, modelos do produto, modelos e perfis, texto atual e erros); nos seguintes, só o pedido e — quando a pessoa mexeu no texto desde a última proposta — o texto atual e os erros dele | ✅ |
| D-11 | Em que língua o assistente responde | — | B-07 | 2026-12-14, no planejamento: **na do cliente** (`en` ou `pt-BR`), mandada ao abrir; o texto do workflow segue o que a pessoa escreve. O guia e as instruções do prompt são do código, em inglês | ✅ |
| D-12 | Quantas conversas e por quanto tempo | — | B-11 | 2026-12-14, no planejamento: **uma conversa por aba do editor**, sem teto próprio — o teto de sessões do plano 05 governa, e a recusa dele chega traduzida. Sair do editor encerra a conversa; o TTL ocioso das sessões é a rede de segurança. Um turno enquanto outro roda é `409 WORKFLOW_BUILDER_BUSY` | ✅ |
| D-13 | Pasta e modelo | — | B-06, B-13 | 2026-12-14, no planejamento: **pasta obrigatória**, entre as permitidas (a resolução de workspace de sempre), lembrada por workflow no navegador; **modelo opcional** — vazio, valem os padrões (pasta, usuário, instalação) | ✅ |
| D-14 | Capacidade do motor | — | B-06 | 2026-12-14, no planejamento: exige `structuredOutput` **e** `readOnly`; sem uma delas, `409 ENGINE_CAPABILITY_UNAVAILABLE` antes de abrir sessão, traduzido no painel com o `{agent}` | ✅ |
| D-15 | A ADR | — | B-01 | 2026-12-14, no planejamento: **ADR-032** (a 031 está reservada para o plano 37) | ✅ |
| D-16 | Onde a origem `builder` fica gravada | `session_origins.origin_kind` tem a restrição `IN ('human', 'workflow')` (migration 0041) | B-05 | 2026-12-14, no planejamento: **migration nova** que troca a restrição por `IN ('human', 'workflow', 'builder')`; a linha de uma sessão `builder` guarda só o tipo (sem execução, sem lote, profundidade 0) | ✅ |
| D-17 | A forma da origem `builder` | — | B-05 | 2026-12-14, na execução da F0: **`{ kind: 'builder', workflowId }`**, sem o `userId` que o planejamento listou — o dono já é o da sessão (`ownerId`), e guardá-lo duas vezes abriria a chance de discordarem | ✅ |
| D-18 | Quando os envelopes HTTP entram | o portão de contrato recusa um `x-route` que nenhuma rota registra | B-03, B-08 | 2026-12-14, na execução da F0: as **definições** (abrir, turno, conversa, turno, proposta, falha) e a origem em `session.started` na F0; os **envelopes** `http/` com `x-route` na F2, junto do controller, e o `DELETE` (`204`, sem corpo) nas exceções de rota | ✅ |
| D-19 | Quem recusa campo a mais e `locale` desconhecido | o gerador de guard aceita campos desconhecidos e não confere `enum` nem `minLength` | B-03 | 2026-12-14, na execução da F0: **o zod do backend** (`workflow-builder.dto.ts`, `.strict()`), testado em S-03 e S-04; o guard gerado confere o que sabe (obrigatórios e tetos) no teste de contrato da raiz | ✅ |

## F1 — A sessão de construção

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-20 | Onde ficam os fatos da trilha do assistente | a S-59 pede abrir, encerrar e o laço na trilha, e `audit_events.kind` tem `CHECK` | B-05, B-11 | 2026-12-14, na execução da F1: três tipos novos — `workflow.builderOpened`, `workflow.builderProposed` (válida ou não, quantas rodadas) e `workflow.builderClosed` —, na mesma migration `0055` que aceita a origem `builder`, e explicados na tela da trilha | ✅ |
| D-21 | Onde o modelo desconhecido é recusado | o `StartSessionUseCase` não confere o modelo contra o catálogo | B-06 | 2026-12-14, na execução da F1: no caso de uso da conversa, antes de abrir a sessão — `422 MODEL_NOT_AVAILABLE` quando o catálogo do motor responde e não tem o modelo; sem catálogo, o modelo vai como veio | ✅ |
| D-22 | Que motor a sessão usa | — | B-06 | 2026-12-14, na execução da F1: **o padrão da instalação**; o assistente não oferece escolha de motor — o modelo é escolhido no catálogo dele | ✅ |

## F2 — A conversa

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-23 | Quantos turnos uma conversa guarda | a conversa vive em memória e não tem teto | B-08 | 2026-12-14, na execução da F2: **100**; passado disso, o mais antigo sai — o texto que importa está no editor | ✅ |
| D-24 | O que diz um turno que o motor não completou | o fato traz só o `outcome` canônico, não o código do motor | B-11 | 2026-12-14, na execução da F2: `code` `AGENT_UNAVAILABLE` e a chave `workflow.builder.<outcome>` (`failed`, `limitReached`, `budgetExceeded`, `cancelled`), com o `{agent}`; uma recusa da sessão ao receber o pedido vai com o código e a chave dela; uma saída que o motor desistiu de moldar é `WORKFLOW_BUILDER_OUTPUT_INVALID`, mesmo com o turno `failed` | ✅ |
| D-25 | Qual resposta leva o turno quando o laço corrige | a correção também traz um `reply` | B-09 | 2026-12-14, na execução da F2: **a primeira** (a explicação à pessoa); a de uma correção só aparece quando ela encerra o laço sem texto (S-46) | ✅ |

## F3 — O painel no editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-26 | Onde a conversa vive no web | o painel é uma aba, e trocar de aba desmontaria quem a guarda | B-12, B-13 | 2026-12-14, na execução da F3: **no editor** (`useEditorActions`), passada ao painel — trocar de aba mantém a conversa; sair do editor a encerra, uma vez. Uma recarga da página não desmonta nada: a sessão fica até o TTL ocioso (D-12) | ✅ |
| D-27 | Onde a pasta fica lembrada | — | B-13 | 2026-12-14, na execução da F3: no armazenamento do navegador do produto (`visitor-storage`, `workflowBuilder.folder.<id>`) — um caminho, nunca um token; trocar de pasta zera o modelo escolhido | ✅ |
| D-28 | Como a lista de sessões mostra a origem | — | B-16 | 2026-12-14, na execução da F3: um **texto** "Assistente de workflow" ao lado da linha, no web e no app — sem link, porque a conversa não tem endereço próprio | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-29 | O que fazer com o contraste do diff que o axe reprovou | a proposta como diff (S-87) mostrou o tema claro do Monaco abaixo de 4,5:1: a chave do YAML (`#008080`) sobre o fundo verde da linha inserida, 4,1:1 — nenhum outro e2e tinha passado o axe com um diff aberto | B-17 | 2026-12-14, na execução da F4: **corrigir o tema**, como o escuro já era (plano 07, S-289) — `remote-claude-light`, o `vs` com as chaves, os números, os comentários e os nomes de atributo mais escuros e os fundos do diff mais pálidos; o teste do motor confere cada token corrigido a 4,5:1 sobre o branco e sobre cada fundo do diff | ✅ |
| D-30 | Como o e2e roteiriza a correção que o backend manda sozinho | a correção do laço é um prompt do backend, sem etiqueta: o SDK falso repetiria a gravação padrão | B-17 | 2026-12-14, na execução da F4: a etiqueta `[fixtures~:…]` — uma sequência que a **sessão** guarda: o pedido toca a primeira gravação, e cada prompt seguinte da mesma sessão sem etiqueta toca a próxima; e as duas gravações escritas à mão do assistente (`builder-broken-turn`, `builder-valid-turn`) | ✅ |
