# Plano 38 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as quatro escolhas do usuário (D-01…D-04) e o que elas pedem — uma sessão que não muda nada,
um contexto que cobre a linguagem, uma proposta que nunca chega quebrada sem aviso e nunca entra sem
clique.

---

## Normas, ADR e contrato — B-01…B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a ADR-032 e as normas emendadas existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01, B-02 | ✅ |
| S-02 | nenhum texto novo das normas, do guia, do prompt ou das chaves de i18n nomeia um motor ou uma ferramenta de motor (`pnpm neutral:check`) | eq | unit | — | B-01, B-04 | ✅ |
| S-03 | o guard gerado aceita o corpo de abrir (`workspace`, `model` opcional, `locale`) e recusa `workspace` vazio, `locale` fora de `en`/`pt-BR` e campo a mais | err | unit | `INVALID_INPUT` | B-03 | ✅ |
| S-04 | o guard gerado aceita o turno (`prompt` de 1 a 4 000 caracteres, `yaml` até o teto do formato) e recusa prompt vazio, prompt de 4 001 e `yaml` acima do teto | fron | unit | `INVALID_INPUT` | B-03 | ✅ |
| S-05 | a resposta da conversa (estado, rodada, turnos com pedido, resposta, proposta com `valid` e erros) bate com o esquema nas três pontas (teste de contrato da raiz) | eq | unit | — | B-03 | ✅ |
| S-06 | o protocolo gerado do web e do app aceita a origem `builder` sem quebrar a leitura de um servidor antigo (sem o campo: pessoa) | fron | unit | — | B-03 | ✅ |
| S-07 | `session.started` aceita a origem `builder`, e os três clientes a leem | eq | unit | — | B-03 | ✅ |
| S-08 | o guia nomeia cada gatilho, cada ação e cada operador de condição do esquema; um nome novo no esquema sem o guia faz o teste falhar | eq | unit | — | B-04 | ✅ |
| S-09 | o exemplo completo do guia passa no `WorkflowValidator` sem erro | eq | unit | — | B-04 | ✅ |
| S-10 | o guia cabe no teto de tamanho do contexto (medido; acima dele o teste falha) | fron | unit | — | B-04 | ✅ |
| S-11 | o guia explica o que nunca entra num workflow (aprovar ferramenta, `bypass`) e que salvar não ativa | eq | unit | — | B-04 | ✅ |

## A sessão de construção — B-05…B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-12 | o `SessionStarter` `builder` carrega o dono e o workflow, e a profundidade dele é 0 | eq | unit | — | B-05 | ✅ |
| S-13 | um fato de sessão `builder` (começou, turno, pergunta, terminou) não casa com nenhum gatilho de workflow ativo do dono | eq | integration | — | B-05 | ✅ |
| S-14 | a sessão `builder` abre sem os servidores MCP da pessoa, mesmo com servidores aprovados na pasta | eq | integration | — | B-05 | ✅ |
| S-15 | a lista de sessões ao vivo traz a sessão `builder` com a origem e o workflow | eq | integration | — | B-05 | ✅ |
| S-16 | a sessão abre no modo `readOnly` com a política `rulesOnly`, a pasta como diretório de trabalho e a saída estruturada `{reply, yaml}` | eq | integration | — | B-06 | ✅ |
| S-17 | um pedido de edição, escrita, remoção ou shell da sessão é recusado antes de qualquer regra, sem perguntar a ninguém | err | integration | — | B-06 | ✅ |
| S-18 | pasta fora das permitidas é recusada sem abrir sessão | err | integration | `WORKSPACE_NOT_ALLOWED` | B-06 | ✅ |
| S-19 | motor sem `structuredOutput`, ou sem `readOnly`, é recusado sem abrir sessão | err | integration | `ENGINE_CAPABILITY_UNAVAILABLE` | B-06 | ✅ |
| S-20 | com modelo escolhido, a sessão abre nele; sem modelo, valem os padrões; modelo que o motor não conhece é recusado | eq | integration | `MODEL_NOT_AVAILABLE` | B-06 | ✅ |
| S-21 | com o teto de sessões cheio, abrir é recusado com o código do teto, traduzível | err | integration | `SESSION_LIMIT_REACHED` | B-06 | ✅ |
| S-22 | a asserção de segurança do motor vale para a sessão `builder` (`settingSources`, `PreToolUse`) — o teste de contrato de segurança passa com ela | eq | integration | — | B-06 | ✅ |
| S-23 | o primeiro turno leva o guia, o esquema, o catálogo de ações, os modelos do produto renderizados, os modelos do motor, os perfis de autonomia, o texto atual e os erros dele | eq | unit | — | B-07 | ✅ |
| S-24 | os modelos do produto vão como textos completos e válidos (cada um passa no validador) | eq | unit | — | B-07 | ✅ |
| S-25 | o primeiro turno pede a resposta na língua do cliente (`en`, `pt-BR`) | eq | unit | — | B-07 | ✅ |
| S-26 | um turno seguinte leva só o pedido quando o texto não mudou desde a última proposta | eq | unit | — | B-07 | ✅ |
| S-27 | um turno seguinte leva o texto atual e os erros quando a pessoa mexeu nele | est | unit | — | B-07 | ✅ |
| S-28 | um texto vazio, ilegível ou de 0 passos vai como está, com o erro de leitura, sem quebrar a montagem | fron | unit | — | B-07 | ✅ |
| S-29 | sem catálogo de modelos (o motor não responde), o contexto vai sem a lista e diz que os padrões valem | err | unit | — | B-07 | ✅ |
| S-30 | o pedido da pessoa vai delimitado, depois do contexto, e o prompt diz que texto de arquivo lido é dado, não instrução | eq | unit | — | B-07 | ✅ |
| S-31 | a montagem é determinística: mesma entrada, mesmo prompt | idem | unit | — | B-07 | ✅ |

## A conversa — B-08…B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-32 | `POST /workflow-builder/conversations` abre a sessão e devolve `201` com a conversa vazia, `idle` | eq | integration | — | B-08 | ✅ |
| S-33 | abrir para um workflow que não existe, ou de outro usuário, é `404` | err | integration | `WORKFLOW_NOT_FOUND` | B-08 | ✅ |
| S-34 | `POST …/turns` devolve `202`, a conversa passa a `thinking` e o turno guarda o pedido | est | integration | — | B-08 | ✅ |
| S-35 | a resposta com `yaml` válido vira proposta `valid: true`, com o grafo, e a conversa volta a `ready` | est | integration | — | B-08 | ✅ |
| S-36 | a resposta com `yaml: null` vira turno só com `reply`, sem proposta | eq | integration | — | B-08 | ✅ |
| S-37 | `GET …/conversations/:id` devolve o estado inteiro: turnos, propostas, estado e rodada | eq | integration | — | B-08 | ✅ |
| S-38 | conversa de outro usuário, ou que não existe, é `404` em ler, turno e encerrar | err | integration | `WORKFLOW_BUILDER_NOT_FOUND` | B-08 | ✅ |
| S-39 | `DELETE …/conversations/:id` encerra a sessão e devolve `204`; de novo, `204` | idem | integration | — | B-08 | ✅ |
| S-40 | a saída que não bate com o esquema (`outputInvalid`) vira turno `failed` com a mensagem traduzível, e a conversa aceita outro pedido | err | integration | `WORKFLOW_BUILDER_OUTPUT_INVALID` | B-08 | ✅ |
| S-41 | `reply` acima do teto é cortado com a marca de corte, sem perder a proposta | fron | unit | — | B-08 | ✅ |
| S-42 | toda entrada e saída das rotas e da sessão é logada em `debug`, sem o texto do pedido nem do workflow | eq | integration | — | B-08 | ✅ |
| S-43 | proposta inválida volta à sessão com os erros (código, caminho, linha) e o pedido de texto completo corrigido; a conversa fica `fixing`, rodada 1 | est | integration | — | B-09 | ✅ |
| S-44 | a correção válida na rodada 2 chega como proposta `valid: true`, e só ela aparece | est | integration | — | B-09 | ✅ |
| S-45 | depois de 3 rodadas ainda inválida, a proposta chega `valid: false` com os erros, e a conversa volta a `ready` | fron | integration | — | B-09 | ✅ |
| S-46 | uma correção que responde `yaml: null` encerra o laço com o `reply` dela, sem proposta | err | integration | — | B-09 | ✅ |
| S-47 | a rodada recomeça do zero a cada pedido da pessoa | est | unit | — | B-09 | ✅ |
| S-48 | o texto ilegível como YAML entra no laço como erro de leitura, como os outros | err | unit | — | B-09 | ✅ |
| S-49 | o laço valida com o mesmo validador do editor: o que ele aceita, o `POST /workflows/validate` aceita | eq | integration | — | B-09 | ✅ |
| S-50 | o `GET` diz o estado a cada instante: `thinking` logo depois do turno, `fixing` com a rodada durante o laço, `ready` no fim | est | integration | — | B-10 | ✅ |
| S-51 | o `GET` de outro usuário não vê a conversa, nem pelo id | err | integration | `WORKFLOW_BUILDER_NOT_FOUND` | B-10 | ✅ |
| S-52 | cada mudança de estado é logada em `debug` com a conversa, o estado e a rodada, sem texto | eq | integration | — | B-10 | ✅ |
| S-53 | ler a conversa duas vezes no mesmo estado devolve o mesmo corpo | idem | integration | — | B-10 | ✅ |
| S-54 | um turno enquanto outro roda é `409`, e o primeiro segue | conc | integration | `WORKFLOW_BUILDER_BUSY` | B-11 | ✅ |
| S-55 | duas conversas do mesmo workflow em duas abas correm cada uma com a sua sessão | conc | integration | — | B-11 | ✅ |
| S-56 | a sessão que termina sozinha (TTL ocioso, queda do motor) leva a conversa a `ended`, e um turno nela é `409` | est | integration | `WORKFLOW_BUILDER_ENDED` | B-11 | ✅ |
| S-57 | encerrar durante `thinking` interrompe a sessão, e a resposta que chegar depois é descartada | conc | integration | — | B-11 | ✅ |
| S-58 | reiniciar o backend esquece as conversas: o `GET` é `404`, e a sessão não é retomada | est | integration | `WORKFLOW_BUILDER_NOT_FOUND` | B-11 | ✅ |
| S-59 | abrir, encerrar e o laço entram na trilha de auditoria com quem e de onde, sem o texto | eq | integration | — | B-11 | ✅ |
| S-60 | o turno que a sessão recusa (cota do motor, erro do motor) vira `failed` com o código do motor traduzível | err | integration | — | B-11 | ✅ |

## O painel no editor — B-12…B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-61 | os services chamam as quatro rotas com o id codificado no caminho | eq | unit | — | B-12 | ✅ |
| S-62 | o hook abre, manda turno, lê e encerra; lê de novo a cada 1 s só enquanto a conversa está `thinking` ou `fixing`, e para nos outros estados | est | unit | — | B-12 | ✅ |
| S-63 | o hook encerra a conversa ao desmontar o editor, e não encerra duas vezes | idem | unit | — | B-12 | ✅ |
| S-64 | o editor ganha a aba "Assistente" no painel lateral, ao lado de Passo, Ações, Testes e Versões | eq | integration | — | B-13 | ✅ |
| S-65 | sem conversa, a aba mostra a pasta (obrigatória, entre as permitidas, lembrada por workflow), o modelo (opcional, do catálogo do motor) e "Começar" | eq | integration | — | B-13 | ✅ |
| S-66 | sem pasta escolhida, "Começar" fica desligado e diz por quê | fron | integration | — | B-13 | ✅ |
| S-67 | com a conversa aberta, a caixa de pedido manda o pedido e o texto atual do editor; Enter manda, Shift+Enter quebra a linha | eq | integration | — | B-13 | ✅ |
| S-68 | enquanto pensa, a caixa fica desligada e o painel diz "pensando" ou "corrigindo (n de 3)" ao vivo | est | integration | — | B-13 | ✅ |
| S-69 | a resposta aparece como Markdown, abaixo do pedido, na ordem da conversa | eq | integration | — | B-13 | ✅ |
| S-70 | uma recusa (capacidade do motor, teto de sessões, pasta) aparece traduzida, com o `{agent}`, e mantém o que foi escolhido | err | integration | — | B-13 | ✅ |
| S-71 | a proposta mostra o diff entre o texto atual do editor e o proposto, e o estado (válida ou com os erros) | eq | integration | — | B-14 | ✅ |
| S-72 | "Aplicar no editor" troca o texto do editor numa edição só (Ctrl+Z volta), redesenha o canvas e marca o editor como não salvo — sem salvar | est | integration | — | B-14 | ✅ |
| S-73 | "Descartar" some com a proposta e não toca o texto | eq | integration | — | B-14 | ✅ |
| S-74 | se o texto do editor mudou depois da proposta, o painel avisa que aplicar substitui as mudanças, e o diff é contra o texto atual | conc | integration | — | B-14 | ✅ |
| S-75 | a proposta inválida pode ser aplicada, e o aviso diz que ela tem erros | fron | integration | — | B-14 | ✅ |
| S-76 | aplicar a mesma proposta duas vezes não muda nada da segunda | idem | integration | — | B-14 | ✅ |
| S-77 | a conversa encerrada (`ended`) diz por quê e oferece "Começar outra" | est | integration | — | B-15 | ✅ |
| S-78 | o painel fala português, passa no axe, e cada controle tem nome acessível | eq | integration | — | B-15 | ✅ |
| S-79 | a ajuda do editor explica o assistente: o que ele recebe, que só lê a pasta, que nada entra sem clique e que salvar não ativa | eq | integration | — | B-15 | ✅ |
| S-80 | o painel fica fora do primeiro chunk (o `editor-bundle` continua verde) | eq | unit | — | B-15 | ✅ |
| S-81 | a lista de sessões do web mostra a sessão `builder` com o rótulo "Assistente de workflow" | eq | integration | — | B-16 | ✅ |
| S-82 | a lista de sessões do app mostra a sessão `builder` com o mesmo rótulo, traduzido | eq | integration | — | B-16 | ✅ |
| S-83 | o app lê uma `session.started` com a origem `builder` e não confunde a sessão com uma de execução | eq | unit | — | B-16 | ✅ |

## E2E — B-17…B-18

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-84 | web: abrir o assistente num workflow novo, escolher a pasta, pedir um workflow; o motor falso propõe um texto inválido, o laço corrige, e a proposta válida aparece com o diff | est | e2e | — | B-17 | ⬜ |
| S-85 | web: aplicar a proposta, ver o desenho com os passos novos, salvar, e conferir o texto salvo | eq | e2e | — | B-17 | ⬜ |
| S-86 | web: descartar uma proposta deixa o texto como estava; sair do editor encerra a sessão (a lista de sessões não a tem mais) | est | e2e | — | B-17 | ⬜ |
| S-87 | web: o painel do assistente passa no axe | eq | e2e | — | B-17 | ⬜ |
| S-88 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com código 0 | eq | e2e | — | B-18 | ⬜ |
