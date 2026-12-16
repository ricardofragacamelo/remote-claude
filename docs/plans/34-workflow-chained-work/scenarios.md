# Plano 34 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: a [proposta §20](../../discovery/02-workflow-de-sessoes.md) nas linhas do trabalho
encadeado (as três maneiras de dizer os lotes, os perfis × as origens de decisão, cada `kind` de
erro × cada remediação, cada controle do §11.2, `remaining` vazio, `maxVisits` no teto, `holdFor`
vencendo, árvore suja, branch que existe, conversa estacionada que não reabre), mais a dimensão
**motor** da [proposta de múltiplos motores §10.13](../../discovery/03-multiplos-motores-de-agente.md):
o que exige capacidade (`structuredOutput`, `resume`, `cost`) é testado com o motor neutro de teste
declarando e não declarando a capacidade.

Os `kind` de erro de execução (`verificationFailed`, `noProgress`…) aparecem no texto do cenário;
a coluna **Erro esperado** guarda o `code` HTTP/WS do
[catálogo](../../architecture/shared/04-errors-and-http.md), quando há.

---

## Spike do estacionamento — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | com o agente real, uma sessão com pergunta pendente é interrompida e fechada; a conversa retomada com o prompt da resposta segue o trabalho usando a resposta, e o que ficou gravado (o `tool_use` sem resultado ou o resultado sintético) está descrito na discovery 01 | est | e2e | — | B-01 || ✅ |
| S-02 | o mesmo com plano pendente e com permissão de ferramenta pendente: medido se o agente refaz a chamada aprovada, e com que input | eq | e2e | — | B-01 || ✅ |
| S-03 | a conversa retomada é lida inteira pelo histórico (plano 22): nenhuma mensagem some, a chamada interrompida aparece como interrompida | est | e2e | — | B-01 || ✅ |
| S-04 | as fixtures `park-question`, `park-plan` e `park-permission` reproduzem no fake o que o agente real fez, e a seção nova da discovery 01 e o 04a-claude passam no `pnpm docs:check` | eq | unit | — | B-02 || ✅ |

## Contrato e normas dos itens — B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-05 | `workflow.itemUpdated` e os campos de item no registro (`item`, `attempt`, `visit`, `handoff`, `verification`, `commit`) saem iguais em TypeScript e Dart (`pnpm contracts:check`), e o guard dos frame types da raiz conhece o evento novo | eq | unit | — | B-03 || ✅ |
| S-06 | um registro `run@1` exportado pelo plano 32 sem nenhum item continua válido no schema estendido (campo novo é opcional, nada quebra) | idem | unit | — | B-03 || ✅ |
| S-07 | as chaves novas existem em `en` e `pt-BR` no backend (push), no web e no app, nenhuma traz nome de motor (`{agent}`), e o `pnpm i18n:check` passa ao fim de cada fase que as usa | eq | unit | — | B-03 || ✅ |

## A nota de passagem — B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-08 | `output: handoff` vira o schema fixo do §9.3 na chamada ao motor, e uma nota válida (`status: done`, `remaining: []`) fica guardada inteira na saída do passo | eq | unit | — | B-04 || ✅ |
| S-09 | `status: partial` e `status: blocked` são aceitos; `blocked` com `needsDecision` vazio é aceito e marcado para o perfil decidir | eq | unit | — | B-04 || ✅ |
| S-10 | `needsDecision` com 4 perguntas é aceito; com 5, ou com pergunta de 1 opção, a nota é inválida | fron | unit | — | B-04 || ✅ |
| S-11 | nota que não valida (campo faltando, `status` desconhecido, `remaining` que não é lista) falha o passo com `invalidOutput`, guardando a saída crua para "ver a saída" | err | integration | — | B-04 || ✅ |
| S-12 | `{{ run.handoffs \| summaries \| bullets }}` no prompt do lote 3 traz os resumos dos lotes 1 e 2, na ordem, e nada mais da nota | eq | unit | — | B-04 || ✅ |
| S-13 | `run.handoffs` vazio no primeiro lote interpola para nada (não para "undefined"), e o texto delimitado `<<< >>>` continua presente | fron | unit | — | B-04 || ✅ |
| S-14 | um motor que não declara `structuredOutput` não aceita `output: handoff`: a validação semântica do workflow o recusa antes de ativar | err | unit | `WORKFLOW_INVALID` | B-04 || ✅ |
| S-15 | resumo com 20 000 caracteres é truncado no teto do campo, não recusado; o resumo truncado é o que vai para o lote seguinte | fron | unit | — | B-04 || ✅ |

## O lote e o seu estado — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-16 | as transições válidas do lote (§8.3): `pending → running → verifying → done`, `verifying → fixing → verifying`, `→ blocked → running`, `→ skipped`, `→ failed` | est | unit | — | B-05 || ✅ |
| S-17 | transição inválida (`done → running` sem "repetir", `skipped → verifying`) é recusada no domínio e logada | err | unit | — | B-05 || ✅ |
| S-18 | o estado do lote sobrevive ao reinício do backend: um lote `fixing` volta como `fixing`, e a execução `interrupted` oferece retomar | est | integration | — | B-05 || ✅ |
| S-19 | o rótulo do lote guarda a origem (`user`·`agent`): o vindo do formulário é `user`, o vindo do planejador ou de `remaining` é `agent` | eq | unit | — | B-05 || ✅ |
| S-20 | `item` e `item.index` nos templates dentro de um `foreach` resolvem para o lote corrente; fora de um `foreach`, a validação recusa | err | unit | `WORKFLOW_INVALID` | B-05 || ✅ |

## Lista explícita — `foreach` — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-21 | quatro lotes do formulário rodam em ordem, uma sessão nova por lote, e `results[]` tem quatro entradas | eq | integration | — | B-06 || ✅ |
| S-22 | lista vazia: o `foreach` termina com sucesso sem abrir sessão, e o registro diz "nenhum lote" | fron | integration | — | B-06 || ✅ |
| S-23 | um lote só, e 50 lotes (o teto de itens da instalação); 51 é recusado no disparo | fron | integration | `INVALID_INPUT` | B-06 || ✅ |
| S-24 | `items` vindo da saída de um passo anterior (lista de texto) funciona igual à lista do YAML | eq | unit | — | B-06 || ✅ |
| S-25 | `onItemFailure: skip` segue para o próximo lote; `stop` para a execução como `failed`; `escalate` abre a decisão | eq | integration | — | B-06 || ✅ |
| S-26 | `items` que não é lista (texto, objeto) falha o passo com a mensagem do caminho | err | unit | — | B-06 || ✅ |
| S-27 | o mesmo lote não roda duas vezes quando o executor é acordado duas vezes pelo mesmo evento | idem | integration | — | B-06 || ✅ |

## Até concluir — `repeat` — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-28 | `until: remaining isEmpty` com três iterações: a terceira nota traz `remaining: []` e o `repeat` termina com `iterations: 3` | eq | integration | — | B-07 || ✅ |
| S-29 | `remaining` vazio na primeira iteração: termina depois de uma | fron | integration | — | B-07 || ✅ |
| S-30 | `maxIterations: 15` atingido com `remaining` ainda cheio: a execução para com `limitExceeded`, e `raiseLimitAndContinue` segue da iteração 16 | fron | integration | — | B-07 || ✅ |
| S-31 | `maxIterations` acima do teto da instalação (50) é recusado na validação | fron | unit | `WORKFLOW_INVALID` | B-07 || ✅ |
| S-32 | `repeat` sem `until` é recusado na validação semântica | err | unit | `WORKFLOW_INVALID` | B-07 || ✅ |

## Planejador — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-33 | a sessão planejadora devolve 4 lotes; abre uma decisão `batchList`; aprovada sem mudança, os 4 rodam na ordem | eq | integration | — | B-08 || ✅ |
| S-34 | a lista editada na decisão (um removido, dois trocados, um renomeado) é a que roda, e o registro guarda a proposta e a aprovada | est | integration | — | B-08 || ✅ |
| S-35 | rejeitar a lista para a execução como `stopped`, sem abrir sessão de lote | est | integration | — | B-08 || ✅ |
| S-36 | planejador que devolve lista vazia ou mais de 50 lotes vira decisão com o aviso, nunca roda direto | fron | integration | — | B-08 || ✅ |
| S-37 | em `autonomous`, a lista ainda passa pelo humano | eq | unit | — | B-08 || ✅ |

## Aviso de lote — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-38 | lote concluído e verificado publica `workflow.itemUpdated` e, com `itemDone` em `notifyOn`, um push de prioridade baixa com o nome do workflow e o rótulo | eq | integration | — | B-09 || ✅ |
| S-39 | rótulo de origem `agent` não vai no push: o texto diz "lote 3" | eq | unit | — | B-09 || ✅ |
| S-40 | três lotes concluídos em menos de um minuto viram um push só (agrupamento do 31) | conc | integration | — | B-09 || ✅ |
| S-41 | com uma tela do usuário olhando a execução, não sai push | eq | integration | — | B-09 || ✅ |

## A porta `CommandRunner` — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-42 | `npm test` roda em `/bin/sh -c` com `cwd` na pasta da execução, e o resultado traz código de saída, duração e a saída | eq | integration | — | B-10 || ✅ |
| S-43 | a pasta fora da allowlist nunca chega ao runner | err | unit | `WORKSPACE_NOT_ALLOWED` | B-10 || ✅ |
| S-44 | o `timeout` do passo vence: o processo recebe `SIGTERM` e, 2 s depois, `SIGKILL`; o passo falha com `timeout` | fron | integration | — | B-10 || ✅ |
| S-45 | abortar a execução no meio da verificação mata o processo e marca o passo `cancelled` | est | integration | — | B-10 || ✅ |
| S-46 | saída acima do teto é cortada com começo e fim preservados, e a marca de truncado | fron | integration | — | B-10 || ✅ |
| S-47 | comando inexistente sai com 127 e conta como falha de verificação, não como erro do motor | err | integration | — | B-10 || ✅ |
| S-48 | o log de I/O em `debug` traz comando, pasta, código e tamanho, nunca a saída | eq | unit | — | B-10 || ✅ |

## Autorização pelas regras — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-49 | com uma regra `allow shell(npm test)` concedida por humano no projeto, a verificação roda | eq | integration | — | B-11 || ✅ |
| S-50 | sem regra, a verificação não roda e abre a decisão "autorizar `npm test` neste projeto durante a execução?" | err | integration | — | B-11 || ✅ |
| S-51 | resposta "durante a execução" cria uma regra com validade até o fim dela e a revoga quando ela termina (sucesso, falha ou parada) | est | integration | — | B-11 || ✅ |
| S-52 | resposta "sempre neste projeto" cria a regra sem validade; "não" falha o lote com `permissionDenied` | eq | integration | — | B-11 || ✅ |
| S-53 | `npm test && rm -rf build` com regra só para `npm test` não roda: a parte não autorizada vira a decisão | err | unit | — | B-11 || ✅ |
| S-54 | uma regra `deny` para o comando vence qualquer `allow` e falha o lote sem perguntar | err | integration | — | B-11 || ✅ |
| S-55 | o modo `readOnly` da sessão não muda a verificação: quem decide é a regra, não o modo da sessão do lote | eq | unit | — | B-11 || ✅ |
| S-56 | regra revogada pelo humano no meio da execução: a verificação seguinte volta a perguntar | conc | integration | — | B-11 || ✅ |

## `verify` — B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-57 | código 0 → `passed: true`, mesmo com "FAIL" escrito na saída; código 1 → `passed: false`, mesmo com "all tests passed" | eq | unit | — | B-12 || ✅ |
| S-58 | a saída de vitest com 2 falhas vira um `summary` com as duas linhas `✕` e o placar | eq | unit | — | B-12 || ✅ |
| S-59 | pytest e `go test` são reconhecidos; uma saída desconhecida vira as últimas 40 linhas | eq | unit | — | B-12 || ✅ |
| S-60 | o log é guardado com o nome `check-<lote>-<visita>`, compactado, e lido de volta igual | idem | integration | — | B-12 || ✅ |
| S-61 | log no teto (D-11) e um byte acima: o de cima é truncado com começo e fim, e `truncated: true` | fron | integration | — | B-12 || ✅ |
| S-62 | `verify` sem comando no passo usa o `verify` do topo; sem nenhum dos dois, a validação recusa o passo `verify` | err | unit | `WORKFLOW_INVALID` | B-12 || ✅ |
| S-63 | lote sem passo de verificação é aceito pela nota `done`, e o registro diz "não verificado" | eq | integration | — | B-12 || ✅ |
| S-64 | a mesma verificação reexecutada depois de um reinício grava um log de visita nova, sem sobrescrever o anterior | idem | integration | — | B-12 || ✅ |

## Verificação final e trilha — B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-65 | a verificação final roda depois do último lote, com outro comando, e falhar nela deixa a execução `failed` com os lotes `done` intactos | est | integration | — | B-13 || ✅ |
| S-66 | toda verificação vira uma linha na trilha de auditoria: comando, pasta, código, quem autorizou | eq | integration | — | B-13 || ✅ |
| S-67 | execução sem lotes `done` pula a verificação final e diz por quê | fron | integration | — | B-13 || ✅ |

## Correção e `noProgress` — B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-68 | verificação falha uma vez, a sessão de correção (nova) recebe o `summary` e a nota do lote, e a verificação seguinte passa | eq | integration | — | B-14 | ✅ |
| S-69 | três falhas seguidas com saídas diferentes esgotam `maxVisits: 3` e levam ao `onExhausted` (`diagnose`) | fron | integration | — | B-14 | ✅ |
| S-70 | duas falhas seguidas com a mesma saída (só a duração diferente) escalam com `noProgress` antes da terceira | err | unit | — | B-14 | ✅ |
| S-71 | `remaining` igual em duas iterações seguidas do `repeat` escala com `noProgress` | err | integration | — | B-14 | ✅ |
| S-72 | `maxVisits: 10` (o teto) aceito; 11 recusado na validação | fron | unit | `WORKFLOW_INVALID` | B-14 | ✅ |
| S-73 | o erro `verificationFailed` tem a forma do §11.3 (`kind`, `message`, `details`, `log`, `remediations`) | eq | unit | — | B-14 | ✅ |
| S-74 | ferramenta negada (regra, `rules-only` ou humano) e a sessão que não conseguiu seguir viram `permissionDenied`, com o que foi negado | err | integration | — | B-14 | ✅ |
| S-75 | a contagem de visitas sobrevive ao reinício: a correção 2 de 3 continua sendo a 2 | idem | integration | — | B-14 | ✅ |

## `diagnose` — B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-76 | o diagnóstico abre uma sessão só leitura com o erro, o trecho do log, a nota e o diff, e devolve causa, confiança, remediação sugerida e orientação | eq | integration | — | B-15 | ✅ |
| S-77 | a sessão de diagnóstico que tenta escrever um arquivo é recusada pelo gate (modo `readOnly`), e o diagnóstico segue | err | integration | — | B-15 | ✅ |
| S-78 | diagnóstico que falha (saída inválida, sessão que cai) deixa o erro sem `diagnosis`, e as remediações continuam oferecidas | err | integration | — | B-15 | ✅ |
| S-79 | nos modelos do produto o diagnóstico é automático; num workflow do usuário sem passo `diagnose`, não há diagnóstico | eq | integration | — | B-15 · B-27 | ✅ |
| S-80 | `suggestedRemediation` fora das remediações oferecidas é descartada, e a decisão fica sem recomendação | err | unit | — | B-15 | ✅ |
| S-81 | motor sem `structuredOutput` não diagnostica: a validação avisa, e o erro segue sem diagnóstico | eq | unit | — | B-15 | ✅ |

## Remediações de trabalho — B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-82 | `retryWithGuidance` com "use WebP" abre uma correção nova com o texto no prompt (`remediation.guidance`), e a execução volta a `running` | est | integration | — | B-16 | ✅ |
| S-83 | `retryWithGuidance` com texto vazio é recusado | err | integration | `INVALID_INPUT` | B-16 | ✅ |
| S-84 | `skipItem` marca o lote `skipped` e lista os dependentes que também serão pulados | eq | integration | — | B-16 · B-25 | ✅ |
| S-85 | `resumeFrom` com passo e lote escolhidos retoma dali, e os lotes anteriores `done` não rodam de novo | est | integration | — | B-16 | ✅ |
| S-86 | `resumeFrom` para um passo que não existe na versão que roda é recusado | err | integration | `WORKFLOW_STEP_NOT_FOUND` | B-16 | ✅ |
| S-87 | `grantRuleAndRetry` abre a concessão já preenchida com o que foi negado; concedida, o lote roda de novo; recusada, nada muda | eq | integration | — | B-16 | ✅ |
| S-88 | `takeOver` pausa a execução e devolve a sessão do lote; `handback` roda a verificação e segue se passar | est | integration | — | B-16 | ✅ |
| S-89 | `handback` com a verificação falhando volta ao erro do lote, sem contar tentativa de correção | est | integration | — | B-16 | ✅ |
| S-90 | `editAndResume`: versão nova importada e ativada; a execução segue na versão nova, e o registro guarda as duas e o ponto da troca | est | integration | — | B-16 | ✅ |
| S-91 | a mesma remediação aplicada duas vezes ao mesmo erro: a segunda responde `409` | idem | integration | `WORKFLOW_REMEDIATION_STALE` | B-16 | ✅ |
| S-92 | a mesma remediação aplicada no web e no app no mesmo instante: uma vale, a outra recebe `409` com quem aplicou | conc | integration | `WORKFLOW_REMEDIATION_STALE` | B-16 | ✅ |
| S-93 | remediação que o erro não oferece (ex.: `skipItem` num `limitExceeded`) é recusada | err | unit | `WORKFLOW_REMEDIATION_STALE` | B-16 | ✅ |

## Controles por lote e orientação — B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-94 | "pular lote" antes de ele começar marca `skipped`; com o lote rodando, pede abortar antes | est | integration | `WORKFLOW_ITEM_STATE_CONFLICT` | B-17 | ✅ |
| S-95 | "repetir lote" num lote `done` com a execução parada volta-o a `pending`; com a execução rodando, é recusado | est | integration | `WORKFLOW_ITEM_STATE_CONFLICT` | B-17 | ✅ |
| S-96 | orientar com `target: current` entra como prompt na sessão do lote (na fila, se ela estiver no meio de um turno) | eq | integration | — | B-17 | ✅ |
| S-97 | orientar com `target: nextItem` fica guardado e aparece no prompt do próximo lote, uma vez só | eq | integration | — | B-17 | ✅ |
| S-98 | índice de lote inexistente responde `404` | err | integration | `WORKFLOW_ITEM_NOT_FOUND` | B-17 | ✅ |
| S-99 | cada controle aplicado vira uma entrada no registro (quem, de onde, quando) e na trilha | eq | integration | — | B-17 | ✅ |
| S-100 | o mesmo controle repetido (dois cliques) é idempotente: um efeito, dois `ack` | idem | integration | — | B-17 | ✅ |

## Erro escalado vira decisão — B-18

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-101 | um `verificationFailed` escalado abre uma decisão `source: error`, com as remediações como opções, a recomendação e a orientação pré-preenchida do diagnóstico | eq | integration | — | B-18 | ✅ |
| S-102 | responder a decisão aplica a remediação escolhida; aplicar a remediação pelo painel fecha a decisão como `superseded` | conc | integration | — | B-18 | ✅ |
| S-103 | `itemFailed` sai como push de prioridade alta, com o workflow e o lote, sem o texto do erro | eq | integration | — | B-18 | ✅ |
| S-104 | evidências da decisão: o log (`verification`), o diff do lote (`diff`) e a sessão, cada uma abrindo pelo seu `ref` | eq | integration | — | B-18 | ✅ |

## A porta `GitPort` — B-19

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-105 | `status` diz limpa ou suja (com a lista), num repositório de teste | eq | integration | — | B-19 | ✅ |
| S-106 | criar branch, commitar tudo com mensagem e trailer, e ler o sha de volta | eq | integration | — | B-19 | ✅ |
| S-107 | `revert` de um commit cria o commit inverso; revert com conflito falha sem deixar a árvore no meio | err | integration | — | B-19 | ✅ |
| S-108 | `diff` de um commit e de um intervalo (o branch inteiro) | eq | integration | — | B-19 | ✅ |
| S-109 | pasta que não é repositório: a porta responde "não é git", e a política `git` vira aviso no pré-voo | err | integration | — | B-19 | ✅ |
| S-110 | a porta não tem `push`, e o lint de arquitetura prova que o núcleo não chama `git` fora dela | eq | unit | — | B-19 | ✅ |
| S-111 | `worktree add` dentro de uma raiz permitida funciona; fora, é recusado antes de chamar o git | err | integration | `WORKSPACE_NOT_ALLOWED` | B-19 | ✅ |

## Política `git` e trava de pasta — B-20

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-112 | `commit: perItem`: um commit por lote verificado, com o rótulo na mensagem e o sha no lote | eq | integration | — | B-20 | ✅ |
| S-113 | `atEnd`: um commit só ao fim; `never`: nenhum | eq | integration | — | B-20 | ✅ |
| S-114 | lote sem mudança nenhuma não gera commit vazio, e o registro diz "nada a commitar" | fron | integration | — | B-20 | ✅ |
| S-115 | o commit de um lote não duplica depois de um reinício entre commitar e gravar a transição (chave execução + lote + passo + visita) | idem | integration | — | B-20 | ✅ |
| S-116 | "repetir lote" com "reverter o commit" reverte antes de voltar o lote a `pending` | est | integration | — | B-20 | ✅ |
| S-117 | segunda execução de trabalho na mesma pasta sem worktree é recusada com a execução que ocupa | conc | integration | `WORKFLOW_WORKSPACE_BUSY` | B-20 | ✅ |
| S-118 | com `git.worktree: true`, as duas rodam, cada uma na sua worktree, e a pasta do usuário fica intocada | conc | integration | — | B-20 | ✅ |
| S-119 | a trava é liberada quando a execução termina, para ou falha; uma execução `interrupted` continua segurando a pasta | est | integration | — | B-20 | ✅ |
| S-120 | todo commit vira uma linha na trilha | eq | integration | — | B-20 | ✅ |

## Pré-voo — B-21

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-121 | `rulesForCommands` encontra `npm test` sem regra e abre a decisão com as três opções | eq | integration | — | B-21 | ✅ |
| S-122 | `workspaceClean` com árvore suja oferece continuar · usar worktree · cancelar | eq | integration | — | B-21 | ✅ |
| S-123 | `branch` que já existe oferece reusar · criar com sufixo · cancelar; "sufixo" cria `-2` | eq | integration | — | B-21 | ✅ |
| S-124 | `budget` com histórico de 10 execuções estima e avisa acima do orçamento; sem histórico, diz que não estima | fron | integration | — | B-21 | ✅ |
| S-125 | `sessionsAvailable` sem vaga é só aviso | eq | integration | — | B-21 | ✅ |
| S-126 | `review` devolve 2 ambiguidades → 2 decisões com as opções e a recomendação da própria sessão | eq | integration | — | B-21 | ✅ |
| S-127 | todas as decisões do pré-voo chegam numa rodada só, e "aceitar todas as recomendações" responde todas com uma confirmação | eq | integration | — | B-21 | ✅ |
| S-128 | as respostas entram no prompt de todos os lotes (`steps.preflight.output.decisions`) | eq | integration | — | B-21 | ✅ |
| S-129 | pré-voo sem nenhum achado segue direto para o primeiro lote, sem decisão | fron | integration | — | B-21 | ✅ |
| S-130 | "cancelar" em qualquer decisão do pré-voo para a execução como `stopped`, sem branch criado | est | integration | — | B-21 | ✅ |

## Perfis de autonomia — B-22

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-131 | a tabela do §9.7 inteira, linha a linha, nos três perfis, com as linhas do respondedor valendo "humano" (D-21) | eq | unit | — | B-22 | ✅ |
| S-132 | `supervised` com verificação falhando pergunta na hora, sem correção | eq | integration | — | B-22 | ✅ |
| S-133 | `autonomous` com diagnóstico de confiança alta aplica `retryWithGuidance` uma vez sozinho, e a segunda falha vai para o humano | est | integration | — | B-22 | ✅ |
| S-134 | `autonomous` com confiança média ou baixa não aplica nada sozinho | fron | unit | — | B-22 | ✅ |
| S-135 | `autonomous` retoma sozinho, uma vez, depois de um reinício; no segundo reinício pergunta | est | integration | — | B-22 | ✅ |
| S-136 | permissão de ferramenta fora das regras vai para o humano em todo perfil | eq | integration | — | B-22 | ✅ |
| S-137 | `autonomy: { profile: balanced, plans: human }` sobrescreve só a linha dos planos | eq | unit | — | B-22 | ✅ |
| S-138 | linha de perfil desconhecida é recusada na validação | err | unit | `WORKFLOW_INVALID` | B-22 | ✅ |

## Prazos das sessões de workflow — B-23

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-139 | uma pergunta de uma sessão de workflow não vence em `RC_QUESTION_TIMEOUT_MS`: vira decisão e espera | est | integration | — | B-23 | ✅ |
| S-140 | uma permissão de ferramenta numa sessão `rules-then-human` vira decisão `source: permission` e não é negada em `RC_PERMISSION_TIMEOUT_MS` | est | integration | — | B-23 | ✅ |
| S-141 | uma sessão humana (não de workflow) continua com os prazos de hoje | eq | integration | — | B-23 | ✅ |
| S-142 | `holdFor` do passo acima de 6 × `RC_WORKFLOW_HOLD_FOR_MS` é recusado; o padrão vem da variável | fron | unit | `WORKFLOW_INVALID` | B-23 | ✅ |
| S-143 | a variável nova está no `.env.example` com comentário e no catálogo gerado (`pnpm env:docs`) | eq | unit | — | B-23 | ✅ |

## Estacionar e reabrir — B-24

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-144 | resposta antes do `holdFor`: a sessão viva recebe a resposta pelo `canUseTool`, sem estacionar | eq | integration | — | B-24 | ✅ |
| S-145 | `holdFor` vence: a sessão é interrompida e fechada, o lote fica `blocked`, a vaga é liberada e a espera é gravada | est | integration | — | B-24 | ✅ |
| S-146 | resposta chega um instante antes do `holdFor` vencer e outra um instante depois: as duas terminam com o lote seguindo, sem resposta perdida nem dupla | conc | integration | — | B-24 | ✅ |
| S-147 | a resposta de uma pergunta estacionada reabre a conversa com o prompt da D-01 e o lote continua | est | integration | — | B-24 | ✅ |
| S-148 | o mesmo para um plano aprovado e para um rejeitado com motivo | eq | integration | — | B-24 | ✅ |
| S-149 | permissão de ferramenta aprovada depois de estacionar: uma regra `session` é concedida na sessão reaberta, em nome de quem respondeu; a chamada repetida passa sem perguntar de novo, e a regra morre com a sessão (D-01) | eq | integration | — | B-24 | ✅ |
| S-150 | backend reinicia com uma conversa estacionada: a espera sobrevive, e a resposta que chega depois reabre | est | integration | — | B-24 | ✅ |
| S-151 | motor sem `resume`: não estaciona; depois do `holdFor` a sessão é encerrada e a vaga liberada, e a resposta faz o lote rodar de novo numa sessão nova, com a resposta no prompt (D-24) | eq | unit | — | B-24 | ✅ |
| S-152 | a mesma resposta entregue duas vezes reabre a conversa uma vez só | idem | integration | — | B-24 | ✅ |

## Lotes independentes — B-25

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-153 | lote 2 `blocked` com `blocks: item` e lote 3 sem `dependsOn` do 2: o 3 começa; o 2 volta quando a resposta chega, depois do lote em curso | conc | integration | — | B-25 | ✅ |
| S-154 | sem `dependsOn` declarado, o lote seguinte depende do anterior e a execução espera | eq | unit | — | B-25 | ✅ |
| S-155 | `blocks: run` deixa a execução `waiting` | eq | integration | — | B-25 | ✅ |
| S-156 | `dependsOn` para um lote que não existe, ou em ciclo, é recusado na validação | err | unit | `WORKFLOW_INVALID` | B-25 | ✅ |
| S-157 | `needsDecision` em `balanced` não para a execução quando o próximo lote não depende | eq | integration | — | B-25 | ✅ |
| S-158 | todos os lotes restantes dependem do bloqueado: a execução fica `waiting`, sem girar | fron | integration | — | B-25 | ✅ |

## Conversa que não reabre — B-26

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-159 | a conversa estacionada não existe mais no store do motor: o lote falha com `sessionFailed`, oferecendo refazer o lote do zero ou parar | err | integration | — | B-26 | ✅ |
| S-160 | o diagnóstico da instalação lista as conversas estacionadas (execução, lote, desde quando) | eq | integration | — | B-26 | ✅ |
| S-161 | parar uma execução com conversa estacionada descarta a espera e libera a pasta | est | integration | — | B-26 | ✅ |

## Os modelos do produto — B-27

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-162 | os três modelos passam no schema e na validação semântica do `workflow@1` | eq | unit | — | B-27 | ✅ |
| S-163 | as chaves de título, descrição e rótulos existem nos dois idiomas, e nenhuma traz nome de motor | eq | unit | — | B-27 | ✅ |
| S-164 | os modelos são confiáveis: não pedem ativação, e não aparecem como workflow do usuário | eq | integration | — | B-27 | ✅ |
| S-165 | "Implementar em lotes" usa `foreach`, "até concluir" usa `repeat` e "work item" usa o planejador, todos com pré-voo, `verify`, correção ×3 e diagnóstico automático | eq | unit | — | B-27 | ✅ |
| S-166 | o motor padrão sem `structuredOutput` deixa os modelos indisponíveis, com o motivo | err | integration | `ENGINE_CAPABILITY_UNAVAILABLE` | B-27 | ✅ |

## Disparar um modelo — B-28

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-167 | `GET /workflow-templates` devolve os três, com o schema dos `inputs` e as chaves | eq | integration | — | B-28 | ✅ |
| S-168 | `POST /workflow-templates/:id/runs` com inputs válidos responde `202` com o id da execução | eq | integration | — | B-28 | ✅ |
| S-169 | modelo desconhecido responde `404` | err | integration | `WORKFLOW_TEMPLATE_UNKNOWN` | B-28 | ✅ |
| S-170 | sem orçamento, com motor que informa custo, roda sem limite de custo; um orçamento que não é um valor positivo responde `400` com o campo (32 · D-84) | err | integration | `INVALID_INPUT` | B-28 | ✅ |
| S-171 | orçamento acima do teto da instalação é recusado; tempo máximo de 48 h aceito, 48 h + 1 min recusado | fron | integration | `INVALID_INPUT` | B-28 | ✅ |
| S-172 | pasta fora da allowlist e spec fora da pasta são recusadas | err | integration | `WORKSPACE_NOT_ALLOWED` | B-28 | ✅ |
| S-173 | o mesmo disparo repetido com a mesma chave de idempotência não cria segunda execução | idem | integration | — | B-28 | ✅ |

## Personalizar — B-29

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-174 | "Personalizar" cria um workflow do usuário, inativo, com o texto do modelo no idioma de quem pediu | eq | integration | — | B-29 | ✅ |
| S-175 | personalizar duas vezes cria dois workflows, com nomes que não colidem | idem | integration | — | B-29 | ✅ |
| S-176 | o workflow personalizado só roda depois de ativado, como qualquer outro | est | integration | — | B-29 | ✅ |

## Web: Executar — B-30

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-177 | a tela Executar lista os três modelos, e escolher um mostra o formulário gerado dos `inputs` | eq | integration | — | B-30 | ✅ |
| S-178 | o seletor de spec é o seletor de arquivo e pasta que já existe, preso à pasta escolhida | eq | integration | — | B-30 | ✅ |
| S-179 | erro de validação marca o campo, foca o primeiro, e o botão Executar fica desligado no envio (clique duplo) | err | integration | `INVALID_INPUT` | B-30 | ✅ |
| S-180 | a explicação dos perfis de autonomia abre no `(?)`, e o orçamento some com motor sem custo | eq | integration | — | B-30 | ✅ |
| S-227 | os modelos se abrem por "Novo workflow" e pela paleta, têm volta para a lista, acendem Workflows e não têm item próprio na navegação (D-99) | eq | integration | — | B-30 | ✅ |
| S-228 | cada modelo diz quando usar; um modelo que a tela não conhece é listado sem isso (D-99) | fron | integration | — | B-30 | ✅ |
| S-229 | web: "Novo workflow" leva aos modelos; personalizar o mesmo duas vezes cria dois workflows, cada um marcado na lista (D-99) | idem | e2e | — | B-30 | ✅ |

## Web: o painel completo — B-31

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-181 | o cabeçalho mostra lotes feitos/total, tempo, custo contra o orçamento e decisões abertas, e atualiza com `workflow.itemUpdated` | eq | integration | — | B-31 | ✅ |
| S-182 | uma linha por lote; expandir mostra a nota, a verificação, o diff, as decisões e as sessões | eq | integration | — | B-31 | ✅ |
| S-183 | as abas Notas, Erros (os resolvidos inclusive), Commits e Custo | eq | integration | — | B-31 | ✅ |
| S-184 | lote com 0 tentativas, 1 e 10, e execução com 50 lotes, sem quebrar o layout | fron | integration | — | B-31 | ✅ |
| S-185 | terminada, o painel vira o relatório: feito, pulado e por quê, decisões do humano e do agente separadas, erros e como foram resolvidos, custo, commits e o diff do branch | est | integration | — | B-31 | ✅ |
| S-186 | "Assistir" abre a sessão do lote corrente no painel do agente que já existe | eq | integration | — | B-31 | ✅ |
| S-187 | a barra de status mostra o indicador "workflow rodando" com o progresso, e some quando nada roda | est | integration | — | B-31 | ✅ |

## Web: controles, remediações e evidências — B-32

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-188 | o erro mostra as remediações como botões; `retryWithGuidance` abre com a orientação do diagnóstico, editável | eq | integration | — | B-32 | ✅ |
| S-189 | `resumeFrom` escolhido na Linha do tempo (passo e lote) | eq | integration | — | B-32 | ✅ |
| S-190 | pular lote avisa os dependentes; repetir oferece reverter o commit; os destrutivos pedem confirmação | eq | integration | — | B-32 | ✅ |
| S-191 | `409` de remediação já aplicada mostra "aplicada por você, no celular, há 10 s" e recarrega | conc | integration | `WORKFLOW_REMEDIATION_STALE` | B-32 | ✅ |
| S-192 | na caixa, a decisão de lista mostra os lotes do planejador para tirar, reordenar e renomear | eq | integration | — | B-32 | ✅ |
| S-193 | na caixa, a decisão de remediação mostra as opções com a consequência e a recomendada destacada | eq | integration | — | B-32 | ✅ |
| S-194 | "Ver log" e "Ver diff" abrem a evidência; log truncado diz que foi truncado | eq | integration | — | B-32 | ✅ |
| S-195 | assumir e devolver pelo painel | est | integration | — | B-32 | ✅ |

## Web: ajuda e acessibilidade — B-33

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-196 | tópicos de ajuda para perfis, verificação, remediações e pré-voo, abertos de onde o termo aparece | eq | integration | — | B-33 | ✅ |
| S-197 | o painel e o Executar sem violação no axe, nos temas claro e escuro | eq | integration | — | B-33 | ✅ |
| S-198 | lotes navegáveis por teclado (setas, `Enter` expande), remediação pelo teclado | eq | integration | — | B-33 | ✅ |

## App: Executar — B-34

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-199 | o app lista os modelos e mostra o formulário, que cabe numa tela de 360 dp | fron | integration | — | B-34 | ✅ |
| S-200 | o seletor de spec é o navegador de arquivos do app | eq | integration | — | B-34 | ✅ |
| S-201 | erro de validação marca o campo, e o envio repetido não cria duas execuções | idem | integration | `INVALID_INPUT` | B-34 | ✅ |

## App: o painel e as remediações — B-35

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-202 | painel vertical: cabeçalho, lotes, abas, atualizando ao vivo | eq | integration | — | B-35 | ✅ |
| S-203 | os erros com as remediações como botões grandes, e a orientação pré-preenchida | eq | integration | — | B-35 | ✅ |
| S-204 | controles por lote com confirmação nos destrutivos | eq | integration | — | B-35 | ✅ |
| S-205 | log e diff com visualização para tela pequena | eq | integration | — | B-35 | ✅ |
| S-206 | `editAndResume` aparece como "abrir no web" | eq | integration | — | B-35 | ✅ |
| S-207 | reconectar relê a execução e não perde a remediação em rascunho | est | integration | — | B-35 | ✅ |

## App: a caixa com lista e remediação — B-36

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-208 | decisão de lista editável no app | eq | integration | — | B-36 | ✅ |
| S-209 | decisão de remediação no app, com a recomendada destacada | eq | integration | — | B-36 | ✅ |
| S-210 | o push de `itemFailed` abre a decisão do lote pelo deep link | eq | integration | — | B-36 | ✅ |

## Fixtures e projeto de teste — B-37

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-211 | as fixtures `handoff-turn`, `fix-turn`, `diagnosis-turn`, `planner-turn` e `review-turn` produzem saídas estruturadas válidas, e uma `invalid-handoff-turn` uma inválida | eq | unit | — | B-37 | ✅ |
| S-212 | o projeto de teste tem uma verificação que falha até um arquivo ter o conteúdo certo, e passa em menos de um segundo | eq | unit | — | B-37 | ✅ |

## E2E no web — B-38

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-213 | UC-01: dispara "Implementar em lotes" com 3 lotes; os 3 terminam verificados e commitados; o painel vira o relatório | eq | e2e | — | B-38 | ✅ |
| S-214 | UC-01 com o lote 2 falhando 3×: diagnóstico, decisão, `retryWithGuidance` pela caixa, o lote passa e a execução termina | est | e2e | — | B-38 | ✅ |
| S-215 | UC-02: "até concluir" com `remaining` diminuindo até vazio | eq | e2e | — | B-38 | ✅ |
| S-216 | UC-03: o planejador propõe 3 lotes; o usuário tira um na caixa; rodam 2 | eq | e2e | — | B-38 | ✅ |
| S-217 | pré-voo: `npm test` sem regra e árvore suja; "aceitar todas as recomendações"; a regra é revogada no fim | eq | e2e | — | B-38 | ✅ |
| S-218 | pausar, parar e continuar: os lotes `done` não rodam de novo | est | e2e | — | B-38 | ✅ |
| S-219 | estacionar: pergunta sem resposta além do `holdFor` curto do e2e; a resposta pela caixa reabre e o lote termina | est | e2e | — | B-38 | ✅ |
| S-220 | assumir o lote, escrever à mão, devolver; a verificação passa e a execução segue | est | e2e | — | B-38 | ✅ |

## E2E no app — B-39

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-221 | dispara "Implementar em lotes" pelo app e acompanha até o fim | eq | e2e | — | B-39 | ✅ |
| S-222 | o lote falha 3×; a remediação é aplicada pelo app; o web mostra "aplicada pelo celular" | conc | e2e | — | B-39 | ✅ |
| S-223 | pula um lote pelo app, com a confirmação | est | e2e | — | B-39 | ✅ |
| S-224 | para a execução pelo app; o feito fica | est | e2e | — | B-39 | ✅ |

## O agente real — B-40

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-225 | um lote pequeno contra o agente real devolve a nota de passagem válida, e a verificação passa | eq | e2e | — | B-40 | ✅ |
| S-226 | o diagnóstico contra o agente real devolve saída válida para uma falha plantada | eq | e2e | — | B-40 | ✅ |

---

## Dimensões sem cenário — justificativa

O protocolo exige justificar dimensão vazia, não omiti-la.

| Requisito | Dimensão ausente | Por quê |
|---|---|---|
| Spike (B-01, B-02) | `conc`, `idem`, `fron` | não há código de produto: o spike mede um comportamento do motor; concorrência e idempotência do estacionamento são da B-24 (S-146, S-152) |
| Contrato (B-03) | `conc`, `est` | contrato é forma; o comportamento é das tasks que o usam |
| Verificação final (B-13) | `conc`, `idem` | roda uma vez por execução, depois do último lote; repetir é a S-64 |
| Ajuda e acessibilidade (B-33) | `conc`, `idem`, `est` | tela estática; o comportamento ao vivo é da B-31 |
| Modelos (B-27) | `conc`, `idem`, `est` | são texto fixo no código; o disparo (B-28) cobre o resto |
| Fixtures (B-37) | `conc`, `idem`, `est`, `err` | fixture é dado de teste; os comportamentos que ela alimenta estão nas tasks de origem |
| Agente real (B-40) | todas, menos `eq` | o objetivo é medir a cooperação do modelo com a saída estruturada; o resto já está nos níveis abaixo |

---

## Regras

- Cenário descoberto durante a implementação **entra aqui**, não vira teste órfão.
- Cenário coberto muda de estado **na mesma entrega** que o cobriu.
- Todo `err` cita o `code` do [catálogo](../../architecture/shared/04-errors-and-http.md).
