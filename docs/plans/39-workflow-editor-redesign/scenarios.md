# Plano 39 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: os sete pedidos do usuário de 2026-12-15 e o diagnóstico da sessão que "não retornou"
(D-01) — ver o trabalho do agente, achar a paleta, ver o desenho com erro, desfazer, entender e
corrigir o problema, sem perder a identidade.

---

## Normas, contrato e desenho — B-01…B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas e as ADRs existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | nenhum texto novo das normas e das chaves de i18n nomeia um motor ou uma ferramenta de motor (`pnpm neutral:check`) | eq | unit | — | B-01, B-03 | ✅ |
| S-03 | o guard gerado aceita `workflowBuilder.watch { conversationId }` e recusa sem `conversationId` e com ele vazio | err | unit | `INVALID_INPUT` | B-02 | ✅ |
| S-04 | o guard gerado aceita `workflowBuilder.watching` e `workflowBuilder.changed` com a conversa inteira, e recusa sem `watchId` | eq | unit | — | B-02 | ✅ |
| S-05 | o turno com `sent` 0, 1 e 4 passa; sem `sent`, ou negativo, não | fron | unit | — | B-02 | ✅ |
| S-06 | o grafo com e sem `sketch` lê nos três clientes (o gerado do web e do app aceita servidor antigo sem o campo) | fron | unit | — | B-02 | ✅ |
| S-07 | a ação com `starter` de 4 000 caracteres passa e com 4 001 não | fron | unit | — | B-02 | ✅ |
| S-08 | o problema com `fix` de cada um dos três tipos passa; sem `field`, não; um `kind` desconhecido passa no guard (contrato aberto) e o editor não oferece correção para ele | err | unit | — | B-02 | ✅ |
| S-09 | o teste de contrato da raiz lista os frames novos, e o `protocol.g.dart` compila e formata (portão 1) | eq | unit | — | B-02 | ✅ |
| S-10 | o `answer` está nas normas como `kind` canônico, sem nome de motor no rótulo | eq | unit | — | B-03 | ✅ |
| S-11 | cada token `--flow-*` existe nos dois temas e passa 3:1 (gráfico) sobre o cartão e o fundo, e o texto sobre a faixa tingida passa 4,5:1 | fron | unit | — | B-04 | ✅ |
| S-12 | nenhum componente usa cor literal para a categoria (o lint) | eq | unit | — | B-04 | ✅ |

## Backend — B-05…B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-13 | um passo `decision.request` sem `title` e `questions` desenha pelo esboço: o nó existe, com o tipo humano e os dois erros, e o grafo tem `sketch: true` | eq | unit | — | B-05 | ✅ |
| S-14 | o esboço mantém o `next` e os alvos que são nomes do passo quebrado: as arestas para os vizinhos existem | eq | unit | — | B-05 | ✅ |
| S-15 | dois passos quebrados e um bom: os três desenhados, só os dois marcados | eq | unit | — | B-05 | ✅ |
| S-16 | sem `trigger` (topo que falta): o esboço desenha com o gatilho padrão, e o erro de topo não marca nó | fron | unit | — | B-05 | ✅ |
| S-17 | texto que nem é YAML, ou de outro `format`: sem grafo, como hoje (o último desenho fica no cliente) | err | unit | — | B-05 | ✅ |
| S-18 | um esboço que ainda reprova (o passo quebrado na estrutura de `steps`): sem grafo, sem exceção | err | unit | — | B-05 | ✅ |
| S-19 | texto válido: `sketch` falso e o mesmo grafo de antes (nenhuma regressão do 36) | idem | unit | — | B-05 | ✅ |
| S-20 | o esboço nunca muda `valid`, os erros nem os avisos | idem | unit | — | B-05 | ✅ |
| S-21 | `missingField` de um passo cuja ação tem o campo no `starter` → `fix` `addField` com aquele valor e o caminho do passo | eq | unit | — | B-05 | ✅ |
| S-22 | `missingField` de um campo que o `starter` não tem → sem `fix` | fron | unit | — | B-05 | ✅ |
| S-23 | `missingField` de topo (`name`, `trigger`) → `addField` com o padrão | eq | unit | — | B-05 | ✅ |
| S-24 | `unknownField` → `removeField` com o caminho do campo | eq | unit | — | B-05 | ✅ |
| S-25 | `format` errado mas reconhecível (`workflow@0`) → `setFormat`; outro tipo de erro (semântico, de referência) → sem `fix` | err | unit | — | B-05 | ✅ |
| S-26 | o `POST /workflows/validate` devolve o grafo do esboço e os `fix` no corpo, com o envelope de sempre | eq | integration | — | B-05 | ✅ |
| S-27 | cada `starter` do catálogo, montado num workflow, passa no validador inteiro, sem erro nem aviso de esquema | eq | unit | — | B-06 | ✅ |
| S-28 | uma ação nova no catálogo sem `starter` faz o teste falhar | err | unit | — | B-06 | ✅ |
| S-29 | o `GET /workflow-actions` devolve o `starter` de cada ação | eq | integration | — | B-06 | ✅ |
| S-30 | `watch` da própria conversa responde `watching` com a conversa inteira | eq | integration | — | B-07 | ✅ |
| S-31 | `watch` de conversa de outra pessoa ou que não existe → erro `WORKFLOW_BUILDER_NOT_FOUND` no frame, sem dizer qual | err | integration | `WORKFLOW_BUILDER_NOT_FOUND` | B-07 | ✅ |
| S-32 | um pedido leva o *watch* a receber `changed` em `thinking`, em `fixing` (rodada 1) e em `ready` com a proposta, na ordem | est | integration | — | B-07 | ✅ |
| S-33 | duas conexões olhando a mesma conversa recebem cada `changed` uma vez cada | conc | integration | — | B-07 | ✅ |
| S-34 | `unwatch` para os eventos; `unwatch` de novo, ou de um `watchId` que não existe, não falha | idem | integration | — | B-07 | ✅ |
| S-35 | a conexão cai: o *watch* some sem vazar ouvinte | est | unit | — | B-07 | ✅ |
| S-36 | `sent` conta 1 num turno sem correção e 1 + n com n correções | eq | unit | — | B-07 | ✅ |
| S-37 | a conversa encerrada manda o `changed` com `ended` e o motivo | est | integration | — | B-07 | ✅ |
| S-38 | o *hub* loga em `debug` cada entrada e saída, sem o pedido nem o texto | eq | unit | — | B-07 | ✅ |
| S-39 | a ferramenta da resposta estruturada vira `kind: 'answer'` com o rótulo traduzível, e a origem opaca leva o nome nativo | eq | unit | — | B-08 | ✅ |
| S-40 | as gravações de sessão com a resposta estruturada leem `answer` (o teste das gravações) | idem | integration | — | B-08 | ✅ |

## O editor — B-09…B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-41 | a moldura `fill` não limita a largura e dá ao corpo a altura que sobra; a sem `fill` segue `max-w-4xl`/`7xl` | eq | unit | — | B-09 | ✅ |
| S-42 | a rota do editor usa `fill` e não tem a caixa de altura fixa | eq | integration | — | B-09 | ✅ |
| S-43 | a barra diz "Salvo" sem mudança e "Não salvo" com mudança, e volta a "Salvo" depois de salvar | est | integration | — | B-10 | ✅ |
| S-44 | a barra diz "Válido" e "n problemas" (singular e plural), e clicar abre e foca o painel de problemas | eq | integration | — | B-10 | ✅ |
| S-45 | desfazer e refazer pela barra desfazem e refazem o texto; desligados sem histórico | est | integration | — | B-10 | ✅ |
| S-46 | o tooltip de desfazer e refazer diz o atalho; os dois têm `aria-label` traduzido | eq | integration | — | B-10 | ✅ |
| S-47 | o botão do assistente alterna a coluna e diz se está aberta (`aria-pressed`) | est | integration | — | B-10 | ✅ |
| S-48 | abaixo de `md`, o que não cabe vai para o menu ⋯ e continua alcançável | fron | integration | — | B-10 | ✅ |
| S-49 | o modo Desenho mostra paleta, canvas e inspetor; o modo Texto, o texto e o desenho ao vivo | eq | integration | — | B-11 | ✅ |
| S-50 | trocar de modo mantém o texto, a seleção e o histórico de desfazer | est | integration | — | B-11 | ✅ |
| S-51 | o modo, os tamanhos e o que está aberto voltam ao reabrir o editor | idem | unit | — | B-11 | ✅ |
| S-52 | um valor guardado que não se reconhece (modo desconhecido, tamanhos tortos) cai no padrão, sem erro | err | unit | — | B-11 | ✅ |
| S-53 | a paleta mostra cada ação disponível no seu grupo, com ícone, nome e a linha do que faz | eq | integration | — | B-12 | ✅ |
| S-54 | buscar filtra pelo nome e pela linha do que faz, sem diferenciar acento e caixa; sem resultado, diz isso | fron | integration | — | B-12 | ✅ |
| S-55 | `N` com o foco no editor (fora do texto) foca a busca; dentro do texto, `N` escreve | conc | integration | — | B-12 | ✅ |
| S-56 | clicar numa ação com um passo escolhido insere depois dele; sem passo, no fim; a paleta diz onde vai entrar | eq | integration | — | B-12 | ✅ |
| S-57 | o passo inserido nasce do `starter`, e o texto continua válido | eq | integration | — | B-12 | ✅ |
| S-58 | as indisponíveis ficam no grupo recolhido, desligadas, com o plano | eq | integration | — | B-12 | ✅ |
| S-59 | recolher a paleta deixa a faixa de ícones, com tooltip, e arrastar dela ainda funciona | est | integration | — | B-12 | ✅ |
| S-60 | a barra do canvas: Desenho/Lista, zoom, enquadrar, Reorganizar, e a legenda abre num popover | eq | integration | — | B-13 | ✅ |
| S-61 | minimapa só acima de 12 nós (12 sem, 13 com) | fron | unit | — | B-13 | ✅ |
| S-62 | o canvas sem passos ensina a arrastar da paleta | eq | unit | — | B-13 | ✅ |
| S-63 | o grafo do esboço desenha sem acinzentar, com a nota, e aceita os gestos | est | integration | — | B-13 | ✅ |
| S-64 | texto que não se lê mantém o último desenho acinzentado, como no 36 | err | integration | — | B-13 | ✅ |
| S-65 | o nó mostra o nome do passo e o rótulo da ação, com a cor da categoria | eq | unit | — | B-14 | ✅ |
| S-66 | o nó com erro tem borda de alerta, ícone e a contagem, e o tooltip lista as mensagens | eq | unit | — | B-14 | ✅ |
| S-67 | o nó na execução mostra o estado (cor, ícone e texto) sobre o cartão novo, e o "está aqui" | eq | unit | — | B-14 | ✅ |
| S-68 | o nome longo corta com reticências e aparece inteiro no tooltip | fron | unit | — | B-14 | ✅ |
| S-69 | o inspetor tem Passo · Teste · Versões numa linha; sem passo, ensina | eq | integration | — | B-15 | ✅ |
| S-70 | Ver no texto troca para o modo Texto com o trecho do passo selecionado | est | integration | — | B-15 | ✅ |
| S-71 | cada problema mostra linha, passo, campo e mensagem; o de um campo do catálogo mostra a ajuda e o exemplo | eq | integration | — | B-15 | ✅ |
| S-72 | clicar num problema leva ao texto (linha e coluna) e escolhe o nó | eq | integration | — | B-15 | ✅ |
| S-73 | Corrigir aplica o `fix` (campo incluído com o valor, ou retirado), numa edição desfazível, preservando comentário | eq | integration | — | B-15 | ✅ |
| S-74 | Corrigir tudo aplica todos os `fix` numa edição só: um desfazer volta tudo | idem | integration | — | B-15 | ✅ |
| S-75 | um `fix` que não se aplica mais (o texto mudou) é recusado com o aviso, sem estragar o texto | conc | integration | — | B-15 | ✅ |
| S-76 | problema sem `fix` não tem Corrigir; sem nenhum `fix`, Corrigir tudo não aparece | fron | integration | — | B-15 | ✅ |
| S-77 | a ação rápida do editor de texto (`Ctrl+.`) oferece o mesmo `fix` na linha do problema | eq | integration | — | B-15 | ✅ |
| S-78 | Pedir ao assistente abre a coluna com o pedido pronto, que lista os problemas | est | integration | — | B-15 | ✅ |

## O assistente ao vivo — B-16…B-19

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-79 | a conversa da sessão, exportada, desenha mensagens, ferramentas e subagentes como nas pastas | eq | unit | — | B-16 | ✅ |
| S-80 | o ponto de troca do prompt recebe a ordem de cada prompt e desenha o que devolve | eq | unit | — | B-16 | ✅ |
| S-81 | o `kind` escondido não aparece; os outros, sim | eq | unit | — | B-16 | ✅ |
| S-82 | a conversa das pastas desenha o `answer` como a linha compacta | eq | unit | — | B-16 | ✅ |
| S-83 | o hook abre o *watch* ao ter a conversa e aplica cada `changed` no cache | est | unit | — | B-17 | ✅ |
| S-84 | a coluna troca o 1º prompt de cada turno pelo pedido e os seguintes pela linha da correção, por `sent` | eq | unit | — | B-17, B-18 | ✅ |
| S-85 | nenhum `refetchInterval`: sem *watch*, nada de polling | idem | unit | — | B-17 | ✅ |
| S-86 | reconectar reabre o *watch* e relê a conversa pelo `GET` | est | unit | — | B-17 | ✅ |
| S-87 | o *watch* recusado (conversa que sumiu depois de reiniciar o backend) mostra "a conversa acabou" e oferece começar outra | err | unit | — | B-17 | ✅ |
| S-88 | sair do editor fecha o *watch* e encerra a conversa uma vez | idem | unit | — | B-17 | ✅ |
| S-89 | a coluna mostra o texto do agente e um cartão de ferramenta enquanto ele trabalha, antes da proposta | est | integration | — | B-18 | ✅ |
| S-90 | a faixa de estado diz "pensando" e "corrigindo (n de 3)" | eq | integration | — | B-18 | ✅ |
| S-91 | Parar interrompe o turno; Encerrar pede confirmação e encerra | est | integration | — | B-18 | ✅ |
| S-92 | a proposta aparece como cartão com o diff acima da caixa; Aplicar troca o texto, Descartar some com ela | eq | integration | — | B-18 | ✅ |
| S-93 | a caixa recebe o pedido pronto do painel de problemas sem mandar sozinha | est | integration | — | B-18 | ✅ |
| S-94 | fechar a coluna não encerra a conversa, e reabrir mostra a mesma | idem | integration | — | B-18 | ✅ |
| S-95 | a ajuda do editor tem as quatro partes, cita os modos, a paleta, os problemas, o assistente e os atalhos lidos do registro | eq | unit | — | B-19 | ✅ |
| S-96 | todo texto novo existe em `en` e `pt-BR`, chaves de até 3 segmentos, escritas por extenso (`i18n:check`, web i18n.spec) | eq | unit | — | B-19 | ✅ |

## E2E e portões — B-20, B-21

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-97 | web: arrastar uma ação da paleta para o canvas cria o passo válido; desfazer e refazer pela barra | eq | e2e | — | B-20 | ✅ |
| S-98 | web: um passo com erro de esquema aparece no desenho marcado; Corrigir tudo deixa o texto válido | est | e2e | — | B-20 | ✅ |
| S-99 | web: o axe passa no editor (Desenho e Texto) e na coluna do assistente, nos dois temas | eq | e2e | — | B-20 | ✅ |
| S-100 | web: o assistente mostra o trabalho do agente ao vivo (texto e cartão de ferramenta) e depois a proposta, aplicada e salva | est | e2e | — | B-20 | ✅ |
| S-101 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com código 0 | eq | e2e | — | B-21 | ✅ |
