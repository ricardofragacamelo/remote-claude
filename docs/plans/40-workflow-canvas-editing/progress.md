# Plano 40 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** — (plano concluído em 2026-12-16)
**Última atualização:** 2026-12-16
**Bloqueios:** nenhum — o plano 39 está concluído

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-backend.md) | B-04…B-06 | 3/3 | ✅ |
| [F2](F2-canvas-gestures.md) | B-07…B-13 | 7/7 | ✅ |
| [F3](F3-modes-and-views.md) | B-14…B-21 | 8/8 | ✅ |
| [F4](F4-e2e.md) | B-22, B-23 | 2/2 | ✅ |
| **Total** | **B-01…B-23** | **23/23** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 113 | 0 | 0 | 113 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 22 | 0 | 0 | 22 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-15 | F0, F1 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 877 s) |
| 2 | 2026-12-15 | F2 | 7 — cobertura | cinco arquivos abaixo de 90 %: `useCanvasEditing`, `useEditorTools`, `document-gestures`, `FlowNoteNode` e `ActionPicker` — caminhos sem teste (o "Adicionar depois", o "Ver no texto", a colagem e a cópia recusadas, as listas inline, o `layout` que não é mapa, a saída de esgotamento, o nome em uso de uma cópia e de um grupo) e dois ramos que nunca acontecem | os testes dos caminhos e o código sem os ramos impossíveis; a F3, pronta na cópia, entrou junto, e a F2 e a F3 fecham no mesmo verify | ❌ |
| 3 | 2026-12-15 | F2, F3 | 7 — cobertura | `ConfigurationPanel` em 89,28 % dos ramos: o campo estruturado sem teste de sair sem mudar e de esvaziar | os dois casos no teste do painel | ❌ |
| 4 | 2026-12-15 | F2, F3 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 686 s) |
| 5 | 2026-12-15 | F4 | 8 — integração | dois testes de backend de outros planos: o S-97 (`terminal-reaper`, 15 s esperando um token vencer) passou 3 de 3 sozinho; o S-118 (`session-changes`, plano 08) falhou 2 de 3 sozinho com a máquina livre — um `lstat` que cai entre os dois nomes de um `rename` vê o arquivo com `nlink` 0, e a regra "um nome só" contra hard link o recusava como inseguro (403) | `NodeUndoDisk` olha de novo, até três vezes, um arquivo que ficou sem nome enquanto era olhado; teste de integração com leitores contínuos contra reescritas reais (reprova o código antigo 3 de 3) e teste de unidade das duas saídas | ❌ |
| 6 | 2026-12-15 | F4 | 3 — tipos | TS2339 no teste de integração novo do S-118: o `Promise.all` misturava a promessa das escritas (`void`) com a dos leitores | leitores e escritas esperados em separado | ❌ |
| 7 | 2026-12-16 | F4 | 9 — e2e | 327 de 328: o 35·S-117 (`workflow-auto-answers`, plano 35) esperou `skipped` e leu `waiting` em 15 s; sozinho, o spec passou 15 de 15 (três rodadas de 5) — intermitente sob a carga da suíte, sem mudança do plano 40 no caminho | nenhuma; o `verify:full` recomeça do portão 1 | ❌ |
| 8 | 2026-12-16 | F4 | 7 — cobertura | o S-38/S-41 do plano 34 (`workflow-chained-api`, integração do backend) leu só a notificação da "fase 1": o aviso do lote é disparado sem espera e gravado por um ouvinte, então a execução pode chegar a `succeeded` antes da notificação do último lote — o teste lia o banco uma vez só; sozinho passou 50 de 50 | o teste espera as duas notificações (`vi.waitFor`, 5 s), 30 de 30 sozinho; corrigido fora do escopo, como o S-118 | ❌ |
| 9 | 2026-12-16 | F4 | 9 — e2e | 324 de 325 (mais 3 sem rodar, o arquivo é em série): o 39·S-97 (`workflow-editor-redesign`) arrastou a ação da paleta e o nó não nasceu — o soltar nunca chegou ao desenho (o `add` só recusa por regra do texto, válido ali, e o nome nasce `notify` com ou sem tradução); o `dragTo` simulado com um só movimento solta antes de o arrasto começar quando a página está lenta; sozinho, 16 de 16 | o arrasto em 10 passos (`dragTo(canvas, { steps: 10 })`): 12 de 12 sozinho e verde com toda a CPU ocupada | ❌ |
| 10 | 2026-12-16 | F4 | 10 — segurança | portões 1 a 9 verdes (e2e do web 328 de 328); o osv-scanner achou o GHSA-rfgr-cjwv-66j6 (ReDoS no `semver`, publicado em 2026-12-15) no `semver@6.3.1` e no `semver@7.8.5`, dependências transitivas | `pnpm.overrides` `semver@6` → `^6.3.2` e `semver@7` → `^7.8.6`, as versões corrigidas; `pnpm scan:security` sozinho exit 0 | ❌ |
| 11 | 2026-12-16 | F4 | 8 — integração | o S-39/S-38/S-59 do plano 38 (`workflow-builder-api`) achou um `workflow.builderClosed` a mais antes do `builderOpened`: o `beforeEach` fecha a sessão do teste anterior, o fechamento vai à trilha em segundo plano e cai depois do `reset` | o teste lê só os fatos da própria conversa (`details->>'conversation'`); 24 de 24 sozinho | ❌ |
| 12 | 2026-12-16 | F4 | `test:e2e:mobile` | `verify:full` verde (os 11 portões, e2e do web 328 de 328); o app deu 65 de 66: o 28·S-125 achou "Ask Claude Code…" na caixa de uma sessão do motor de teste — a corrida conhecida desde o plano 31 (quarta vez): o `ChatComposer` nomeia o motor padrão enquanto o `session.started` não chegou e `facts.engine` é `null` | na sessão, `ComposerState.engineUnsaid` (o motor ainda não dito) e a caixa não nomeia motor nenhum — chave nova `composerPlaceholderUnnamed`; o rascunho continua nomeando o padrão escolhido. Três testes de widget novos; o `engine_neutral` sozinho 2 de 2. Corrigido fora do escopo, como o S-118 | ❌ |
| 13 | 2026-12-16 | F4 | `test:e2e:mobile` | `verify:full` verde de novo; o app, 65 de 66: o 28·S-125 achou agora "Claude Code" sozinho, o autor da resposta — o motor da sessão seguia `null` depois de respondida: o `session.started` passa pelo rascunho antes de a tela da sessão existir e nem sempre é repetido a ela, então a tela nunca sabia o motor | o `session.started` que o rascunho (e o fork) recebe entrega o motor e as capacidades pelo `FirstPrompts` (`takeOpened`), e a sessão nasce com eles; o `engineUnsaid` do ciclo 12 fica para a sessão aberta em outro lugar. Cinco testes novos (`first_prompts`, `draft_controller`, `live_session_controller`); o app inteiro 3 065 de 3 065; o `engine_neutral` sozinho 3 de 3 | ❌ |
| 14 | 2026-12-16 | F4 | 7 — cobertura | o S-28 do plano 14 (`drizzle-audit-trail.reader`, integração do backend): um bloco de 10 000 linhas do preparo da trilha grande estourou o `statement_timeout` de 10 s do pool com a suíte inteira no banco | o preparo numa transação com `SET LOCAL statement_timeout = 0`, como o `usage-integration-db` já faz, e 60 s para os três testes da trilha grande; 4 de 4 sozinho | ❌ |
| 15 | 2026-12-16 | F4 | 7 — cobertura | o S-150 do plano 32 (`workflow-controls-api`): pausar e parar juntos deram 409 e 202 — os controles vão em fila (`exclusive`) na ordem em que chegam; com o parar primeiro, a pausa de uma pessoa é recusada por não se aplicar (o projetado, como no S-151) e fica uma intervenção só. O teste supunha a pausa primeiro | o teste aceita as duas ordens, cada uma com o seu resultado: parar sempre 202; pausar 202 (duas intervenções) ou 409 `WORKFLOW_RUN_STATE_CONFLICT` (uma) — a ordem inversa sondada à parte; 3 de 3 | ❌ |
| 16 | 2026-12-16 | F4 | 7 — cobertura | o S-108 do plano 16 (`session-budgets`, integração do backend) viu 3 dos 4 pushes de orçamento em 5 s; a máquina mais carregada (os portões 1 a 5 levaram o dobro) | as duas esperas do arquivo (os pushes e o uso do turno) em 15 s — o prazo é de entrega, não o que se mede; 4 de 4 sozinho | ❌ |
| 17 | 2026-12-16 | F4 | 7 — cobertura | todos os testes verdes; o `workflows_menu_item.dart` do app (plano 34) em 80 % — o toque em "Executar um modelo" não tinha teste, e o construtor `const` dele conta ou não conforme a execução: com ele contado, 90 % exatos, que passavam | um teste que abre o menu e toca em "Executar um modelo", com o construtor sem `const`: 10 de 10 linhas | ❌ |
| 18 | 2026-12-16 | F4 | 8 — integração | o pedido largado por um turno interrompido (`permission.gateway`, plano 01) se resolveu em 4,2 s, contra o prazo de 1,5 s da suíte, que o teste media no relógio; outra sessão rodava suítes inteiras na mesma máquina | o caso ganhou uma aplicação com prazo de 5 min: a resposta que chega só pode ter vindo da interrupção, e nada mede o relógio; 18 de 18, três vezes | ❌ |
| 19 | 2026-12-16 | F4 | — (interrompido no 6, sem falha) | os portões 1 a 5 verdes; o usuário pediu para segurar o e2e até os outros itens ficarem prontos. Antes dele, os e2e de workflow à parte: 59 de 60 — o 32·S-267, novo, escolhia uma pasta que ninguém tinha aberto | o S-267 abre a pasta antes (`suite.openTab`) | ❌ |
| 20 | 2026-12-16 | F4 | 7 — cobertura | portões 1 a 6 verdes, agora também com a tela de workflows refeita (32 · D-85, 34 · D-99); o 00·S-58 (`run-e2e-local`) achou a allowlist temporária de um e2e morto no meio por fora — sobra da máquina, não do código | o arquivo apagado; o `verify:full` recomeça do portão 1 | ❌ |
| 21 | 2026-12-16 | F4 | 8 — integração | portões 1 a 7 verdes (cobertura em 1 709 s); um de 2 739 do web: a ação da paleta solta no desenho (`FlowCanvas`, 36 · B-16) não foi aceita — o ouvinte do soltar era ligado num `useEffect`, depois de o desenho já estar na tela, e o teste soltou nesse intervalo; sozinho passou 6 de 6 | defeito real, de milissegundos: o ouvinte é ligado com o desenho (`useLayoutEffect`). O S-113, novo, solta no instante em que o desenho aparece: 3 de 3 vermelho antes, 3 de 3 verde depois | ❌ |
| 22 | 2026-12-16 | F4 | — (interrompido no 7, sem falha) | portões 1 a 6 verdes; o usuário achou no `pnpm dev:public` a tela de workflows com um erro que não dizia a causa (32 · S-277) | a correção entra antes do gate; o `verify:full` recomeça do portão 1 | ❌ |
| 23 | 2026-12-16 | F4 | 6 — unit | o catálogo de variáveis de ambiente fora de sincronia: um `prettier --write` rodado de dentro de `web/` não lê o `.prettierignore` da raiz e reformatou `docs/` inteiro | os documentos devolvidos ao que eram, só com as edições de verdade (conteúdo conferido arquivo a arquivo) | ❌ |
| 24 | 2026-12-16 | F4 | 10 — segurança | portões 1 a 9 verdes (333 de 333 no e2e web); o `vite` 8.3.5 caiu no GHSA-p4f5-76q4-ffq7, crítico: com o servidor de desenvolvimento exposto à rede, como o `pnpm dev` o expõe, um pedido HTTP executa código na máquina | `vite` 8.3.8 no lockfile, com o mínimo em 8.3.7 no `package.json` da raiz e no do web; o portão 10, os tipos, o build e o teste do servidor do Vite verdes à parte; o `verify:full` recomeça do portão 1 | ❌ |
| 25 | 2026-12-16 | F4 (`pnpm verify:full`) | — | os onze portões numa rodada só: e2e web 333/333, cobertura em 2 066 s, integração em 1 095 s | — | 🔄 falta o e2e do app |
| 26 | 2026-12-16 | F4 (`pnpm test:e2e:mobile`) | o e2e do app (64/66) | 17·S-116, a falha intermitente dos fechamentos do 31, do 32 e do 39; e 34·S-221: o `POST` da execução levou 28,8 s, gastos quase todos em gravações no banco (leituras em milissegundos), contra os 30 s do teste | os dois arquivos à parte, 8/8; no S-116, a primeira explicação (o teste lia o registro cedo demais) levou a mudar o teste | ❌ |
| 27 | 2026-12-16 | F4 (`pnpm test:e2e:mobile`) | o e2e do app (65/66) | 17·S-116 com o teste mudado: o app e o backend discordaram por 10 s — defeito real: com a pergunta de notificação do Android ainda na tela, o app a lia como recusada. O S-221 passou; o disco lento se confirmou no `vmstat` (uma gravação de 20,7 s com até 21 processos parados no disco) | corrigido no app (17 · S-142, S-143), com o teste de volta ao que era; o e2e do app e o `verify:full` recomeçam | ❌ |
| 28 | 2026-12-16 | F4 (`pnpm test:e2e:mobile` e `pnpm verify:full`) | — | o e2e do app 66/66; os onze portões numa rodada só, com a correção dentro (e2e web 333/333) | — | ✅ |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-15 | F0 e F1 fecham juntas, num `pnpm verify` só | o contrato da F0 declara `GET /workflow-patterns`, e a checagem de rotas reprova enquanto o controller da F1 não existe | F0, F1 |
| 2026-12-15 | as posições das notas no **grafo** são inteiras; no texto continuam `number` | o gerador de contrato não aceita `number`, e as posições dos nós no grafo já são inteiras (arredondadas pelo backend) | B-02, S-06 |
| 2026-12-15 | a nota repetida é aviso sem correção, e a posição que não é número é erro de esquema ([D-18](decisions.md#f1--backend)) | o ajv recusa `.nan` como `number`; tirar um item de lista não é correção de campo | B-06, S-22, S-23 |
| 2026-12-15 | o contexto `workflowEditor` liga pelo foco (`useFocusKeyContext`), não pela montagem | os contextos de antes eram por montagem; o do editor vale só com o foco no canvas ou na paleta (D-03) | B-03, S-09 |
| 2026-12-15 | a F2 foi preparada numa cópia de rascunho enquanto o verify da F0 e da F1 rodava, e copiada para a árvore depois do commit delas | a árvore fica parada durante um verify (memória do projeto) | F2 |
| 2026-12-15 | o nó do grafo ganha `description` ([D-19](decisions.md#f2--gestos-no-desenho)) | a busca acha pela descrição, e o nó e o app a mostram do mesmo grafo | B-11, B-15, plano 43 |
| 2026-12-15 | as operações do texto viraram três módulos: `yaml-text.ts` (onde as coisas estão e como se trocam), `workflow-document.ts` (as do 36 e do 39) e `document-gestures.ts` (as deste plano) | as onze operações novas dobrariam um arquivo de 830 linhas; os auxiliares repetidos (aplicar em sequência, nome livre, nome válido, tirar a posição) moram num lugar só, e a duplicação voltou aos 2 clones antigos | B-07…B-13 |
| 2026-12-15 | o ⋯ do nó fica ao lado do nó, não dentro dele; renomeando, o nó deixa de ser botão | o axe reprovou controle dentro de controle (`nested-interactive`) | B-08, S-38 |
| 2026-12-15 | Apagar um passo só usa a mesma remoção de vários, que religa a sequência e tira a posição dele do `layout` | a remoção antiga não religava; uma regra só para um e para vários | B-08, S-36 |
| 2026-12-15 | o canvas mostra só a recusa dos gestos dele (colar, renomear no nó, o "+", duplicar, a área de transferência), lida na hora por `lastRefusal()` | mostrar a recusa de todo gesto repetia a do inspetor | B-10, S-35, S-49 |
| 2026-12-15 | a busca, de nenhum escolhido, vai ao primeiro com Enter e ao último com Shift+Enter | o teste achou o Shift+Enter indo ao penúltimo | B-11, S-55 |
| 2026-12-15 | o S-42 (o laço com Shift) é do próprio React Flow e não roda no jsdom: fica no E2E da F4 | o gesto de arrastar do canvas não existe no jsdom | B-09, S-42 |
| 2026-12-15 | os campos estruturados do topo se editam pelo YAML deles ([D-20](decisions.md#f3--modos-e-vistas)); a imagem é um SVG desenhado do grafo, sem biblioteca ([D-21](decisions.md#f3--modos-e-vistas)); o nome novo é o verbo da ação ([D-22](decisions.md#f3--modos-e-vistas)) | o controle escrito só mostrava; instalar `html-to-image` exigia rede e lockfile; o exemplo do `starter` não serve de nome | B-14, B-19, B-20 |
| 2026-12-15 | na forma completa, o nó mostra a descrição no lugar do tipo; o tipo fica no ícone, no tooltip e no nome acessível | o nó tem 64 px: o nome, o tipo e duas linhas de descrição não cabem | B-15, S-73 |
| 2026-12-15 | o histórico guarda, em cada entrada, as versões do texto que ela cobre, e ir a uma entrada é desfazer ou refazer no próprio texto até a versão dela | o Ctrl+Z do editor de texto e a lista nunca divergem (R-03) | B-17, S-85 |
| 2026-12-15 | o comando "Histórico" não entrou na paleta do app: o histórico é o menu ⏱ da barra | abrir um menu da barra a partir da paleta não tem como se ligar sem estado compartilhado novo; os outros 14 comandos entraram | B-18, D-16 |
| 2026-12-15 | o S-71 (editar no texto atualiza o formulário sem tirar o foco) fica no E2E da F4 | o caso pede as duas vistas na tela e o foco real do navegador | B-14, S-71 |
| 2026-12-15 | nos testes do editor, os menus de ícone abrem pelo teclado | as colunas redimensionáveis leem todo clique da página pela posição, e no jsdom tudo está em 0,0 — sobre a alça | B-17, B-19 |
| 2026-12-15 | o "+" de uma ligação só avisa o editor de qual ligação foi tocada e onde; a lista de ações abre por cima do desenho (`overlay` do `FlowPanel`), fora das ligações | o E2E achou o menu sumindo: o React Flow monta de novo as etiquetas das ligações a cada desenho, e o menu, dentro do botão, morria com ele | B-07, S-107 |
| 2026-12-15 | o canvas só escolhe vários quando a pressão do ponteiro teve Shift (`onNodesChange`, não `onSelectionChange`); qualquer outra pressão é um clique que o editor responde | o E2E achou o F2 e o menu do nó perdendo o passo escolhido: o React Flow propunha a própria seleção a cada clique e apagava a do editor | B-09, S-41, S-42, S-107 |
| 2026-12-15 | o S-42 e o S-71 ganharam também teste de integração, além do E2E | o clique com Shift no canvas real e o desfazer pela paleta de comandos rodam no jsdom; o laço arrastado fica só no E2E | B-09, B-14 |
| 2026-12-15 | o campo de texto do formulário segue o valor do texto quando ele muda por outro caminho (desfazer, o modo Texto, uma proposta), menos o campo em que alguém escreve, que guarda as palavras até ser deixado | o teste do S-71 achou o formulário parado no valor de quando foi montado | B-14, S-71 |
| 2026-12-15 | o E2E abre o segundo workflow de um teste pelo endereço, na página já logada | abrir de novo pelo login esperava um botão "Entrar" que não existe com a sessão aberta | B-22 |
| 2026-12-15 | a falha intermitente do S-118 (plano 08) foi corrigida neste plano, fora do escopo dele | ela reprovou o portão 8 do fechamento e, investigada, era defeito real do backend, não carga: um arquivo salvo por `rename` podia ser lido como inseguro | `NodeUndoDisk`, S-118 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | um gesto reescreve linhas que não são dele (comentários, aspas, ordem) | ✅ fechado (S-29, S-45) | cada gesto é uma operação de `workflow-document.ts`, que só troca as linhas de que trata; os testes comparam byte a byte o resto do texto |
| R-02 | colar de outro workflow traz um `next` para um passo que não existe | ✅ fechado (S-47…S-50) | a colagem renomeia o que colide e corta as ligações para fora do que foi copiado; o passo colado nunca aponta para um nome inexistente |
| R-03 | o histórico com rótulo diverge do desfazer do editor de texto | ✅ fechado (S-85) | o histórico é uma camada de rótulos sobre a pilha do próprio modelo; voltar a um ponto é desfazer N vezes, nunca restaurar um texto guardado |
| R-04 | exportar imagem pesa no pacote do editor | ✅ fechado: não há biblioteca | a imagem é um SVG desenhado a partir do grafo ([D-21](decisions.md#f3--modos-e-vistas)), no lugar do `html-to-image` da D-13 |
| R-05 | as notas e a direção quebram o desenho de um texto antigo | ✅ fechado (S-12, S-16) | as duas são opcionais, e o backend ignora no `layout` toda chave que não é nome de passo |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).
