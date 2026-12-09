# Plano 33 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as linhas de exportação, importação e retenção da
[proposta §20](../../discovery/02-workflow-de-sessoes.md) — cada formato de exportação, a execução
nativa e a importada em cada tela, o pacote no teto e um acima, o pacote corrompido, sem `run.yaml`,
com caminho absoluto ou `..`, de tipo errado, de formato futuro, o controle numa importada, a
execução exportada em cada estado, a retenção que preserva a em andamento, exportar no meio de uma
transição, o mesmo pacote em duas abas, o mesmo pacote duas vezes e a ida e volta —, completadas
com a ADR-026 (teto e trilha antes do primeiro byte) e atribuídas a tasks.

Todas as seis dimensões têm cenário. As de concorrência estão na leitura do instante (S-09), na
retenção (S-54), na gravação (S-93, S-94) e no web (S-112); as de idempotência, no pacote
determinístico (S-21), na trilha (S-36), na retenção (S-55) e na importação (S-90…S-92).

---

## Normas e contrato — B-01…B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a ADR nova e as normas emendadas (backend/03, backend/05, 04-errors-and-http, 05-websocket-protocol, 02-i18n) existem, e todo link e âncora novos resolvem (`pnpm docs:check`) | eq | unit | — | B-01, B-02 | ✅ |
| S-02 | cada código novo do catálogo (`WORKFLOW_RUN_EXPORT_TOO_LARGE`, `WORKFLOW_RUN_IMPORT_REJECTED`, `WORKFLOW_RUN_IMPORT_UNSUPPORTED`, `WORKFLOW_RUN_ALREADY_IMPORTED`, `WORKFLOW_RUN_IMPORTED`) tem status, chave e `params` na tabela do 04, e o teste do catálogo confere a tabela contra o código | eq | unit | — | B-02 | ✅ |
| S-03 | o preview, o resultado da importação e o `workflow.runImported` saem iguais em TypeScript e Dart (`pnpm contracts:check`) | eq | unit | — | B-03 | ✅ |
| S-04 | o guard gerado recusa um preview com `alreadyImported` e `sameOriginOf` juntos, `runId` que não é string, ou aviso sem `code`; o `contracts-guards.spec.mjs` da raiz lista o frame novo | err | unit | `INVALID_INPUT` | B-03 | ✅ |
| S-05 | as chaves desenhadas existem em `en` e `pt-BR` no backend, no web e no app, com os pares no mapa, nenhuma órfã ao fim de cada fase, e nenhuma com nome de motor (`pnpm i18n:check`, `pnpm neutral:check`) | eq | unit | — | B-04 | ✅ |

## A leitura do instante — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-06 | uma execução terminada com 3 lotes, 2 decisões, 1 remediação e 4 logs é lida inteira: linha do tempo na ordem do `seq`, decisões, remediação, a lista de logs com tamanhos e o texto da versão que rodou | eq | integration | — | B-05 | ✅ |
| S-07 | a execução de outra pessoa e um id que não existe dão a **mesma** resposta | err | integration | `404` | B-05 | ✅ |
| S-08 | uma execução sem passo nenhum (recém-criada, `queued`) é lida, com a linha do tempo vazia | fron | unit | — | B-05 | ✅ |
| S-09 | uma transição gravada **durante** a leitura (um passo passa a `succeeded`, o custo muda) não aparece pela metade: a leitura vê o antes ou o depois, inteiro | conc | integration | — | B-05 | ✅ |
| S-10 | uma execução importada é lida como a nativa, com os campos da importação | eq | integration | — | B-05 | ✅ |

## O texto da execução — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-11 | com `Accept-Language: pt-BR`, o cabeçalho diz quem disparou, de onde, o resumo e "exportado pelo remote-claude em …"; com `en`, o mesmo em inglês; o corpo é o texto da aba Texto | eq | unit | — | B-06 | ✅ |
| S-12 | idioma não suportado (`fr`) cai no `en`; sem `Accept-Language`, `en` | fron | unit | — | B-06 | ✅ |
| S-13 | exportada em `running`, o cabeçalho diz "em andamento" e o `position` sai no topo | est | unit | — | B-06 | ✅ |
| S-14 | os logs saem referenciados pelo nome (`log: check-3-1`), nunca embutidos | eq | unit | — | B-06 | ✅ |
| S-15 | o nome do arquivo de um workflow "Implementar spec em lotes/ä" é seguro (sem `/`), e o `Content-Disposition` leva o `filename*` em UTF-8 | fron | unit | — | B-06 | ✅ |
| S-16 | o cabeçalho não leva nome de motor; a conversa sai como `conversation { engine, id }`, opaca | eq | unit | — | B-06 | ✅ |

## O pacote — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-17 | o pacote tem exatamente `run.yaml`, `workflow.yaml` e um `logs/<nome>.log` por log do registro | eq | integration | — | B-07 | ✅ |
| S-18 | o `workflow.yaml` é **byte a byte** o texto guardado da versão que rodou, com comentários e `layout` | eq | integration | — | B-07 | ✅ |
| S-19 | uma execução sem logs gera um pacote sem a pasta `logs/` | fron | unit | — | B-07 | ✅ |
| S-20 | um log guardado truncado sai com a marca do teto | fron | unit | — | B-07 | ✅ |
| S-21 | duas exportações da mesma execução terminada dão os mesmos bytes (ordem e horários fixos) | idem | integration | — | B-07 | ✅ |
| S-22 | um pacote de execução com logs somando 100 MiB sai em stream, sem passar de um teto de memória do processo medido no teste | fron | integration | — | B-07 | ✅ |

## O relatório em Markdown — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-23 | o relatório de uma execução com sucesso tem cabeçalho, resumo, um item por lote, decisões do humano e do agente separadas, custo e commits | eq | unit | — | B-08 | ✅ |
| S-24 | o de uma execução que falhou e foi remediada mostra o erro, o diagnóstico e a remediação aplicada com o resultado | eq | unit | — | B-08 | ✅ |
| S-25 | um resumo do agente com `<img src=x onerror=…>` e `[clique](javascript:…)` sai escapado e sem link | err | unit | — | B-08 | ✅ |
| S-26 | um log com uma sequência de 5 crases sai numa cerca de 6, e o texto depois do log continua fora dela | err | unit | — | B-08 | ✅ |
| S-27 | uma linha do tempo com 500 passos sai encurtada, com a contagem do que ficou de fora e "veja o pacote" | fron | unit | — | B-08 | ✅ |
| S-28 | o relatório sai no idioma de quem pede, e os textos do usuário e do agente saem como foram escritos | eq | unit | — | B-08 | ✅ |
| S-29 | o renderizador é alcançável pela porta (o uso do plano 37), sem HTTP | eq | unit | — | B-08 | ✅ |

## As rotas e a trilha — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-30 | `format=yaml`, `bundle` e `md` respondem `200` com o tipo e o nome certos | eq | integration | — | B-09 | ✅ |
| S-31 | `format=pdf` ou ausente | err | integration | `400` | B-09 | ✅ |
| S-32 | a execução de outra pessoa | err | integration | `404` | B-09 | ✅ |
| S-33 | `workflow.run.exported` é gravado com id, formato e tamanho, **antes** do primeiro byte, e sem conteúdo | eq | integration | — | B-09 | ✅ |
| S-34 | com a trilha indisponível, nenhum byte sai | err | integration | `500` | B-09 | ✅ |
| S-35 | o cliente aborta no meio do pacote: a leitura para, o fato continua gravado | est | integration | — | B-09 | ✅ |
| S-36 | exportar duas vezes grava dois fatos | idem | integration | — | B-09 | ✅ |
| S-37 | o log de I/O tem id, formato, tamanho e duração, e nenhum trecho do conteúdo | eq | unit | — | B-09 | ✅ |

## Várias de uma vez — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-38 | três ids geram um `.zip` com três pacotes, nomes sem colisão (dois do mesmo workflow no mesmo minuto) | eq | integration | — | B-10 | ✅ |
| S-39 | exatamente no teto de quantidade sai; um acima, nenhum byte sai | fron | integration | `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` | B-10 | ✅ |
| S-40 | abaixo do teto de quantidade e um byte acima do teto de tamanho somado | fron | integration | `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` | B-10 | ✅ |
| S-41 | lista vazia | err | integration | `400` | B-10 | ✅ |
| S-42 | um id de outra pessoa no meio de dois próprios: o pedido inteiro, sem exportação parcial | err | integration | `404` | B-10 | ✅ |
| S-43 | o mesmo id duas vezes conta e sai uma vez | idem | unit | — | B-10 | ✅ |
| S-44 | **um** fato `workflow.run.exported` com os ids e a contagem, antes do primeiro byte | eq | integration | — | B-10 | ✅ |
| S-45 | os tetos vêm das variáveis de ambiente, com o padrão quando ausentes, e valor inválido derruba o boot com a mensagem do validador | fron | unit | — | B-10 | ✅ |

## Retenção — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-46 | `runs.keep: 3` com 4 execuções terminadas: a mais antiga sai, com linha do tempo, decisões, remediações e logs | eq | integration | — | B-11 | ✅ |
| S-47 | `runs.keep: 30d`: a de 31 dias sai, a de 29 fica | fron | integration | — | B-11 | ✅ |
| S-48 | a mais antiga está `running` (ou `waiting`, `paused`, `queued`): ela fica, e nenhuma outra sai no lugar dela | est | integration | — | B-11 | ✅ |
| S-49 | as importadas contam à parte: 3 nativas e 3 importadas com `keep: 3` não apagam nada | eq | integration | — | B-11 | ✅ |
| S-50 | importadas de versão avulsa seguem o padrão da instalação por usuário | eq | integration | — | B-11 | ✅ |
| S-51 | a versão avulsa que ficou sem execução sai; a que ainda tem uma fica | est | integration | — | B-11 | ✅ |
| S-52 | o `GET` da execução diz `leavesAt` com `keep` por dias, e `leavesWithNextRun` na mais antiga de um workflow no teto por quantidade | eq | integration | — | B-11 | ✅ |
| S-53 | uma falha no meio de apagar uma execução desfaz só aquela execução; o job segue com as outras e loga a falha | err | integration | — | B-11 | ✅ |
| S-54 | uma exportação lendo a execução enquanto o job a apaga: a exportação sai inteira ou é `404`, nunca pela metade | conc | integration | — | B-11 | ✅ |
| S-55 | rodar o job duas vezes seguidas: a segunda não apaga nada | idem | integration | — | B-11 | ✅ |

## Ler o arquivo — B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-56 | um pacote válido e um `.run.yaml` sozinho são aceitos pelo tipo do conteúdo, inclusive com a extensão errada | eq | integration | — | B-12 | ✅ |
| S-57 | um PNG, um PDF ou um binário qualquer | err | integration | `415 UNSUPPORTED_MEDIA_TYPE` | B-12 | ✅ |
| S-58 | upload exatamente no teto entra; um byte acima para a leitura ali | fron | integration | `413 PAYLOAD_TOO_LARGE` | B-12 | ✅ |
| S-59 | pedido sem a parte `file` | err | integration | `400` | B-12 | ✅ |
| S-60 | entrada com `../../etc/passwd` | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-61 | entrada com caminho absoluto, ou com barra invertida | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-62 | entrada que é link simbólico (atributos externos) | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-63 | entrada fora do layout (`notes.txt`, `logs/sub/a.log`) | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-64 | duas entradas com o mesmo nome | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-65 | sem `run.yaml` | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-66 | razão de compressão um acima do teto: recusado ao passar, medido na descompactação, sem ler o resto | fron | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-67 | uma entrada cujo cabeçalho declara 1 KB e descompacta 300 MiB: a medida é a real, e recusa no teto | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-68 | número de entradas no teto entra; um acima recusa | fron | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-69 | zip truncado ou corrompido (CRC errado) | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-12 | ✅ |
| S-70 | o `details[]` diz a regra e o nome da entrada, nunca o conteúdo | eq | unit | — | B-12 | ✅ |

## Validar o conteúdo — B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-71 | um `run.yaml` com campo a mais, tipo errado ou texto acima do `maxLength`, com o caminho do campo em `details[]` | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-13 | ✅ |
| S-72 | `format: remote-claude/run@9` | err | unit | `422 WORKFLOW_RUN_IMPORT_UNSUPPORTED` | B-13 | ✅ |
| S-73 | `format` ausente, ou `remote-claude/workflow@1` no lugar do `run.yaml` | err | unit | `422 WORKFLOW_RUN_IMPORT_UNSUPPORTED` | B-13 | ✅ |
| S-74 | YAML que não parseia (tab no lugar de espaço, âncora recursiva) | err | unit | `422 WORKFLOW_RUN_IMPORT_REJECTED` | B-13 | ✅ |
| S-75 | o cabeçalho em comentário editado à mão não muda nada: o resumo se remonta | eq | unit | — | B-13 | ✅ |
| S-76 | `workflow.yaml` inválido não recusa: vira aviso, e a versão é guardada marcada | err | unit | — | B-13 | ✅ |
| S-77 | passo da linha do tempo que não está no `workflow.yaml` vira aviso | err | unit | — | B-13 | ✅ |
| S-78 | log referenciado que não veio fica "não incluído"; log que veio sem referência é descartado com aviso | fron | unit | — | B-13 | ✅ |
| S-79 | log acima do teto desta instalação é truncado (começo e fim, com a marca) e vira aviso | fron | unit | — | B-13 | ✅ |

## Pré-visualização — B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-80 | a pré-visualização devolve workflow, datas, estado, contagens, custo, tamanho e avisos | eq | integration | — | B-14 | ✅ |
| S-81 | nada é gravado: nenhuma linha nova, nenhum arquivo temporário no disco do backend depois da resposta | eq | integration | — | B-14 | ✅ |
| S-82 | o mesmo pacote já importado: `alreadyImported` com o id da que existe | idem | integration | — | B-14 | ✅ |
| S-83 | mesma origem, outro conteúdo: `sameOriginOf` com o id da anterior | eq | integration | — | B-14 | ✅ |
| S-84 | um zip com três pacotes, um malicioso: o preview diz o resultado de cada um | eq | integration | — | B-14 | ✅ |

## Gravar — B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-85 | um pacote válido cria uma execução com id desta instalação, `origin: imported`, o id de origem e quem e quando importou | eq | integration | — | B-15 | ✅ |
| S-86 | a versão do pacote com o mesmo hash de uma versão do usuário é reaproveitada | eq | integration | — | B-15 | ✅ |
| S-87 | a versão sem igual vira avulsa: fora da lista de workflows, e ativá-la é recusado | est | integration | `404` na ativação | B-15 | ✅ |
| S-88 | a decisão aberta na origem chega marcada "aberta na origem"; os nomes de quem decidiu chegam como texto | eq | integration | — | B-15 | ✅ |
| S-89 | uma falha no meio (log que não grava) desfaz o pacote inteiro: nem execução, nem versão avulsa | err | integration | — | B-15 | ✅ |
| S-90 | o mesmo pacote confirmado de novo | idem | integration | `409 WORKFLOW_RUN_ALREADY_IMPORTED` | B-15 | ✅ |
| S-91 | o mesmo registro com o cabeçalho e a indentação mudados tem o mesmo hash | idem | unit | `409 WORKFLOW_RUN_ALREADY_IMPORTED` | B-15 | ✅ |
| S-92 | exportar → apagar → importar → exportar: o registro sai igual (fora o cabeçalho e os campos da importação) e o `workflow.yaml`, idêntico byte a byte | idem | integration | — | B-15 | ✅ |
| S-93 | o mesmo pacote confirmado em duas abas ao mesmo tempo: uma execução só, a outra aba recebe o `409` | conc | integration | `409 WORKFLOW_RUN_ALREADY_IMPORTED` | B-15 | ✅ |
| S-94 | dois pacotes diferentes com a mesma versão avulsa importados ao mesmo tempo: uma versão só | conc | integration | — | B-15 | ✅ |
| S-95 | num zip de três, um recusado não desfaz os outros dois, e o resultado diz qual | eq | integration | — | B-15 | ✅ |
| S-96 | o fato `workflow.run.imported` (sem conteúdo) e o evento `workflow.runImported` chegam a outra connection do mesmo usuário, e não a de outro usuário | eq | integration | — | B-15 | ✅ |

## Inerte — B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-97 | pausar, retomar, parar, abortar, continuar, orientar, pular ou repetir lote numa importada | est | integration | `409 WORKFLOW_RUN_IMPORTED` | B-16 | ✅ |
| S-98 | aplicar uma remediação ou mudar os limites de uma importada | est | integration | `409 WORKFLOW_RUN_IMPORTED` | B-16 | ✅ |
| S-99 | importada em `queued`: o executor não a tira da fila, nem depois de um reinício do backend | est | integration | — | B-16 | ✅ |
| S-100 | a decisão "aberta na origem" não aparece na caixa do 31 nem por `GET /decisions?status=open` | eq | integration | — | B-16 | ✅ |
| S-101 | o job de lembretes e o push de decisão ignoram a decisão importada | eq | integration | — | B-16 | ✅ |
| S-102 | responder a decisão importada pela rota da caixa | err | integration | `409 WORKFLOW_RUN_IMPORTED` | B-16 | ✅ |
| S-103 | importar uma execução `succeeded` não dispara o gatilho `workflow.runFinished` de nenhum workflow ativo | eq | integration | — | B-16 | ✅ |
| S-104 | o uso e custo do plano 16 não muda depois de importar uma execução de US$ 21,40 | eq | integration | — | B-16 | ✅ |

## A conversa da origem — B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-105 | a conversa existe no store do motor desta máquina: `available: true`, e abre só leitura | eq | integration | — | B-17 | ✅ |
| S-106 | a conversa não existe aqui: `available: false` | eq | integration | — | B-17 | ✅ |
| S-107 | o motor da conversa não está registrado nesta instalação, ou não tem `history`: `available: false`, sem erro | err | unit | — | B-17 | ✅ |

## Diagnóstico e logs — B-18

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-108 | uma importação recusada aparece no diagnóstico com quando, o código e o tamanho, sem conteúdo | eq | integration | — | B-18 | ✅ |
| S-109 | o log de uma importação tem tamanho, entradas, contagens, resultado e duração; a recusa vai em `info` com o código | eq | unit | — | B-18 | ✅ |

## Web — B-19…B-23

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-110 | o serviço baixa o arquivo com o nome do `Content-Disposition`, e mapeia cada código de erro para a chave | eq | unit | — | B-19 | ✅ |
| S-111 | a importação envia o mesmo arquivo no preview e na confirmação, com progresso | eq | unit | — | B-19 | ✅ |
| S-112 | uma importada em outra aba aparece na lista aberta pelo evento, sem recarregar | conc | integration | — | B-19 | ✅ |
| S-113 | o diálogo de exportar oferece os três formatos, o tamanho e o aviso do que sai | eq | unit | — | B-20 | ✅ |
| S-114 | numa execução em andamento, o diálogo diz que sai o instante | est | unit | — | B-20 | ✅ |
| S-115 | "Exportar selecionadas" mostra a contagem e o tamanho; acima do teto, a sugestão de selecionar menos e o botão desligado | fron | unit | — | B-20 | ✅ |
| S-116 | sem nenhuma seleção, "Exportar selecionadas" não aparece | fron | unit | — | B-20 | ✅ |
| S-117 | importar: soltar o arquivo, ver o cartão da pré-visualização, confirmar, abrir a importada | eq | integration | — | B-21 | ✅ |
| S-118 | "já está aqui" com o link para a que existe | idem | unit | — | B-21 | ✅ |
| S-119 | mesma origem, outro conteúdo: o aviso e o link para a anterior | eq | unit | — | B-21 | ✅ |
| S-120 | pacote recusado mostra a regra e a entrada; formato futuro diz "versão mais nova do remote-claude" | err | unit | — | B-21 | ✅ |
| S-121 | zip de vários: o resultado por pacote | eq | unit | — | B-21 | ✅ |
| S-122 | o selo de importada no painel e na lista, com o arquivo e a data | eq | unit | — | B-22 | ✅ |
| S-123 | importada em andamento: "estava em andamento quando foi exportada"; decisões "abertas na origem" | est | unit | — | B-22 | ✅ |
| S-124 | nenhum controle numa importada; um clique vindo de uma tela antiga recebe o `409` e a mensagem, e a tela segue de pé | err | integration | `409 WORKFLOW_RUN_IMPORTED` | B-22 | ✅ |
| S-125 | "abrir a conversa" aparece só com `available: true` | eq | unit | — | B-22 | ✅ |
| S-126 | o filtro de origem mostra só as nativas, só as importadas ou todas | eq | unit | — | B-22 | ✅ |
| S-127 | o aviso de retenção: "sai em 7 dias" no limite, nenhum aviso com 8; "sai na próxima execução" na mais antiga de um workflow no teto | fron | unit | — | B-22 | ✅ |
| S-128 | a trilha explica `workflow.run.exported` e `workflow.run.imported` com quem, qual execução, formato e contagem | eq | unit | — | B-23 | ✅ |
| S-129 | os dois diálogos têm a ajuda dos formatos, da importada inerte, da versão avulsa e da idempotência | eq | unit | — | B-23 | ✅ |

## App — B-24…B-27

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-130 | o sharer entrega o arquivo à folha do sistema e devolve "enviado" | eq | unit | — | B-24 | ✅ |
| S-131 | a pessoa fecha a folha sem escolher: "cancelado", sem mensagem de erro | est | unit | — | B-24 | ✅ |
| S-132 | sem aplicativo que receba o tipo: "indisponível", com a mensagem | err | unit | — | B-24 | ✅ |
| S-133 | "Compartilhar relatório" baixa o Markdown, entrega ao sharer, e o temporário é apagado | eq | unit | — | B-25 | ✅ |
| S-134 | cancelar no meio do download apaga o temporário e não abre a folha | est | unit | — | B-25 | ✅ |
| S-135 | uma recusa do servidor (`404`, `500` da trilha) mostra a mensagem do código e apaga o temporário | err | unit | — | B-25 | ✅ |
| S-136 | o aviso do que sai aparece antes do primeiro byte | eq | widget | — | B-25 | ✅ |
| S-137 | o selo de importada e "estava em andamento" no painel vertical | eq | widget | — | B-26 | ✅ |
| S-138 | nenhum controle numa importada no app | est | widget | — | B-26 | ✅ |
| S-139 | o aviso de retenção com "Compartilhar pacote" | fron | widget | — | B-26 | ✅ |
| S-140 | o evento `workflow.runImported` põe a importada na lista aberta | conc | integration | — | B-26 | ✅ |
| S-141 | as chaves ARB em `en` e `pt`, e o leitor de tela lê o selo, o aviso e as ações | eq | widget | — | B-27 | ✅ |

## E2E — B-28…B-30

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-142 | `scripts/workflow-run-fixtures.mjs --check` confirma que os pacotes commitados são os que o script gera | idem | unit | — | B-28 | ✅ |
| S-143 | web: exportar texto, pacote e Markdown pelo painel; o `run.yaml` parseia, o pacote tem o layout, o Markdown tem o resumo | eq | e2e | — | B-29 | ✅ |
| S-144 | web: duas selecionadas exportadas num `.zip`; acima do teto baixado para o teste, a sugestão e nenhum download | fron | e2e | — | B-29 | ✅ |
| S-145 | web: importar o pacote de outra instalação — pré-visualização, confirmação, o painel com o selo e sem controles | eq | e2e | — | B-29 | ✅ |
| S-146 | web: a segunda aba vê a importada aparecer na lista | conc | e2e | — | B-29 | ✅ |
| S-147 | web: o mesmo pacote de novo diz "já está aqui", e o link abre a que existe | idem | e2e | — | B-29 | ✅ |
| S-148 | web: cada pacote malicioso da fixture é recusado com a regra, e a lista não muda | err | e2e | — | B-29 | ✅ |
| S-149 | web: o pacote exportado em andamento entra com "estava em andamento" e a decisão "aberta na origem" fora da caixa | est | e2e | — | B-29 | ✅ |
| S-150 | web: a trilha mostra `workflow.run.exported` e `workflow.run.imported` | eq | e2e | — | B-29 | ✅ |
| S-151 | app: compartilhar o relatório e o pacote; o sharer fake recebe os bytes certos | eq | e2e | — | B-30 | ✅ |
| S-152 | app: a execução importada pelo web aparece com o selo e sem controles | est | e2e | — | B-30 | ✅ |
| S-153 | app: a trilha registra a exportação feita pelo app | eq | e2e | — | B-30 | ✅ |
| S-154 | app: cancelar o compartilhar no meio do download não deixa temporário nem mensagem de erro — no e2e, recusado antes do primeiro byte; o meio do download fica no unit S-134 ([D-45](decisions.md#f5--e2e)) | est | e2e | — | B-30 | ✅ |
