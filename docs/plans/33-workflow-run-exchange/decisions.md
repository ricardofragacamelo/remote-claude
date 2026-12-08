# Plano 33 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Os IDs são deste plano. Quando a decisão vem da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md), a coluna Resultado cita
"proposta D-xx". As decididas no planejamento (2026-12-06) seguem a recomendação da proposta, ou a
precedência de um plano concluído, que a linha cita.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Exportar e importar execuções: fase do 32 ou plano próprio? | — | o plano | 2026-12-06, no planejamento: **plano próprio**, depois do 32. O 32 já é grande (motor, persistência, formatos, telas), e a importação de execuções é uma superfície de segurança inteira (entrada hostil, inércia). A importação e a exportação **de workflows** ficam no 32: é por elas que o usuário escreve um workflow antes do editor | ✅ |
| D-02 | A exportação de execuções vira ADR? | — | B-01 | 2026-12-06, no planejamento: **sim, antes de qualquer task de código**. É a regra que o plano 03 deixou e a ADR-026 cumpriu: exportação é superfície nova de vazamento. O número da ADR é o próximo livre na gravação (outros planos do workflow também abrem ADR) | ✅ |
| D-03 | Em que idioma sai o texto que o backend escreve (cabeçalho do `.run.yaml`, relatório em Markdown)? | — | B-02, B-06, B-08 | 2026-12-06, no planejamento: segue a **proposta D-39** — o catálogo `i18next` do backend, pelo `Accept-Language` de quem exporta. A linha "só push" do [02-i18n](../../architecture/shared/02-i18n.md) passa a "push, exportação e email" na B-02. O 37 usa o mesmo catálogo para o corpo do email | ✅ |
| D-04 | Códigos e status da exportação e da importação | — | B-02, B-03 | 2026-12-06, no planejamento: o **precedente do catálogo** vale sobre a proposta §18 (que dizia `400` para "não se lê como o formato"). Como na importação de regras: `413 PAYLOAD_TOO_LARGE` acima do teto de upload, `415 UNSUPPORTED_MEDIA_TYPE` para tipo errado, `422 WORKFLOW_RUN_IMPORT_UNSUPPORTED` (formato desconhecido ou futuro, `params.format`), `422 WORKFLOW_RUN_IMPORT_REJECTED` (layout, tetos do zip, schema; `details[]`), `409 WORKFLOW_RUN_ALREADY_IMPORTED` (`params.runId`), `409 WORKFLOW_RUN_IMPORTED` (controle numa importada), e, como na trilha, `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` (`params.limit`, `count`, `bytes`, `maxBytes`). `400` só para o pedido malformado (sem a parte `file`, `format` inválido, lista vazia) | ✅ |
| D-23 | Onde mora a regra "a execução importada não aceita controle" (`409 WORKFLOW_RUN_IMPORTED`) | o 32 não deixou um ponto único de "a execução aceita controle" ([R-01](README.md#riscos-e-decisões-em-aberto)) | B-02, B-15 | 2026-12-08: **no domínio** — um método da entidade da execução (ex.: `assertControllable()`), que falha com `origin = 'imported'`, chamado por **todo** use case de controle (pausar, retomar, cancelar, repetir, responder decisão). Um teste da regra e um cenário por comando conferindo a chamada. Fora do adapter, para que um caminho novo (push, lembrete) não escape dela | ✅ |
| D-24 | Onde fica o layout do pacote, se o 32 não criou um documento dos formatos | o F0 dizia "no documento dos formatos que o 32 criou" — ele não existe | B-02 | 2026-12-08: na seção `workflow` do [backend/03](../../architecture/backend/03-modules.md#workflow), ao lado da troca de workflows do 32 — o lugar em que o `run@1` já é descrito. Um documento só para isso seria um terceiro lugar a manter | ✅ |
| D-25 | Que status responde a recusa de um pacote: o do erro, ou `201` com `refused`? | — | B-03, B-12…B-15 | 2026-12-08: **um pacote só** (um `.run.yaml` ou um pacote) responde o status do erro (`409`, `422`), como qualquer rota; **um `.zip` de pacotes** responde `201` com `refused` por pacote, cada um com o `code`, os `params` e os `details` que ele teria sozinho. O arquivo em si (`413`, `415`, um `.zip` ilegível) é sempre o status do erro | ✅ |
| D-26 | Como o contrato diz `alreadyImported` **ou** `sameOriginOf`, nunca os dois | o gerador de contrato não expressa exclusão entre campos | B-03 | 2026-12-08: um campo só, `existing: { relation: 'sameContent' \| 'sameOrigin', runId } \| null` — os dois juntos ficam impossíveis por construção, em vez de recusados por um guard. O S-04 confere o guard do `runId` e do aviso sem `code` | ✅ |
| D-27 | O `x-route` do resultado da importação na F0, sem controller | o portão de rotas (`contracts:check`) recusa um schema que nomeia uma rota que ninguém registra | B-03 | 2026-12-08: o `x-route` entra **com o controller**, na F2 (B-12); na F0 o schema existe sem ele, e o portão fica verde entre as fases | ✅ |
| D-28 | O `run@1` ganha os campos da importada, da retenção e da conversa disponível? | — | B-03, B-11, B-17 | 2026-12-08: sim, **opcionais** no formato: `imported` (origem, quando, por quem, o arquivo), `retention` (`leavesAt`, `leavesWithNextRun`) e `session.available`. `retention` e `available` são desta instalação: só a resposta do `GET`, nunca um arquivo exportado; `imported` sai no arquivo (exportar uma importada leva a origem dela) | ✅ |

## F1 — Exportar

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Forma do pacote | — | B-07 | 2026-12-06, no planejamento: segue a **proposta D-37** — `.zip` com `run.yaml`, `workflow.yaml` (a versão que rodou) e `logs/<nome>.log`. Sem manifesto: o `run.yaml` identifica o pacote (proposta §17.5) | ✅ |
| D-06 | A exportação é determinística? | — | B-07 | 2026-12-06, no planejamento: **sim** — entradas em ordem fixa e o horário de cada entrada fixado no começo da execução. É o que deixa a ida e volta ser conferida byte a byte (S-21, S-92), e duas exportações iguais não parecem dois arquivos diferentes para quem os guarda | ✅ |
| D-07 | Os tetos: exportar várias, upload, zip (por entrada, total, número de entradas, razão de compressão) | ainda não existe um pacote real de trabalho encadeado (o 34 gera os logs grandes) para medir | B-10, B-12 | 2026-12-06, no planejamento: **padrões por variável de ambiente**, para o e2e poder baixá-los e a medida do [R-02](README.md#riscos-e-decisões-em-aberto) poder corrigi-los sem código: exportar até **200 execuções** e **512 MiB** somados; upload até **64 MiB**; descompactado até **256 MiB** no total e **32 MiB** por entrada; até **2 000 entradas**; razão de compressão até **100:1** por entrada. Cada variável com comentário no `.env.example` e `pnpm env:docs` (regra 13 do AGENTS). Valores revistos quando o 34 fechar | ✅ |
| D-08 | Como o Markdown trata o texto do usuário e do agente | — | B-08 | 2026-12-06, no planejamento: segue a **proposta §15.5** ("o texto vira dado, nunca markup"): escapado, link do agente como texto, logs em cerca mais longa que a maior sequência de crases do conteúdo | ✅ |
| D-09 | Como avisar a saída pela retenção, se o `runs.keep` pode ser por quantidade | a proposta §7.5 diz "nos últimos dias", o que só existe com `keep` por dias | B-11, B-22, B-26 | 2026-12-06, no planejamento: com `keep` por dias, `leavesAt`, e o aviso a partir de **7 dias** antes; com `keep` por quantidade, `leavesWithNextRun` na mais antiga de um workflow que já está no teto — "sai na próxima execução deste workflow". Os dois com o atalho para exportar o pacote | ✅ |
| D-10 | Retenção das importadas e das versões avulsas | — | B-11 | 2026-12-06, no planejamento: segue a **proposta §7.5** — mesma retenção, contadas **à parte** das nativas. A importada cuja versão pertence a um workflow usa o `runs.keep` dele; a de versão avulsa, o padrão da instalação (50) por usuário. A versão avulsa sem execução sai junto | ✅ |
| D-29 | Onde e como ficam os logs de uma execução, se o 34 (que os escreve) vem depois | o 34 ainda não definiu o formato | B-07, B-13 | 2026-12-08: o 33 define o que os dois lados leem — `workflow_run_logs.content` é o **gzip** dos bytes, `original_size` o tamanho antes, o nome no padrão `[A-Za-z0-9][A-Za-z0-9_-]{0,127}` (`check-<lote>-<visita>`), e o corte guarda começo e fim com a linha `[remote-claude: N bytes omitted]` (dado do log, não frase de tela). Tudo em `domain/workflow/services/run-log.ts`, que o 34 usa ao gravar | ✅ |
| D-30 | O que a retenção pode apagar | a proposta diz "em andamento, pausadas ou esperando nunca" — e a `interrupted`, e a importada? | B-11 | 2026-12-08: uma nativa só em `succeeded`, `failed` ou `stopped` — `interrupted` fica, porque uma pessoa ainda pode continuá-la; uma **importada sempre pode sair**, qualquer estado que tenha trazido, porque nunca roda. O grupo sem workflow (versão avulsa, workflow apagado) é por usuário, com o padrão 50 | ✅ |
| D-31 | O `run.yaml` do pacote leva o instante da exportação? | o cabeçalho do `.run.yaml` diz "exportado em …", e o pacote tem de dar os mesmos bytes duas vezes (D-06, S-21) | B-06, B-07 | 2026-12-08: o `.run.yaml` avulso leva o instante; o do **pacote** diz "exportada pelo remote-claude" sem ele. O horário das entradas é o da criação da execução | ✅ |
| D-32 | Como as decisões de uma execução saem com ela na retenção, sem unidade de trabalho entre módulos | a tabela `decisions` é do `decision`; a retenção apaga a execução numa transação (§7.5) | B-11, B-15 | 2026-12-08: o adapter de persistência do `workflow` apaga (e, na importação, grava) as linhas de `decisions` da execução **na mesma transação**, pelo schema compartilhado — o código do `decision` não é importado, e a caixa continua lendo só `origin = 'native'` pelo próprio repositório | ✅ |

## F2 — Importar

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | A pré-visualização guarda o arquivo para a confirmação? | — | B-14, B-19 | 2026-12-06, no planejamento: **não** — a confirmação envia o arquivo de novo. É a alternativa que a ADR-026 descartou para a trilha (arquivo parado no backend esperando alguém): um segundo lugar com conteúdo de outra máquina, sem dono nem prazo | ✅ |
| D-12 | De que se calcula o hash de idempotência | — | B-15 | 2026-12-06, no planejamento: do **registro parseado e canônico** (JSON com chaves ordenadas), não dos bytes. O cabeçalho em comentário (que muda a cada exportação) e a formatação não entram (S-91) | ✅ |
| D-13 | Mesma origem, conteúdo diferente (a mesma execução exportada em andamento e depois de terminar) | — | B-14, B-15 | 2026-12-06, no planejamento: **entra como outra importada**, com o aviso e o link para a anterior. Escrever por cima é o que a proposta §17.4 proíbe; recusar perderia o estado final de uma execução que alguém exportou cedo | ✅ |
| D-14 | Onde guardar as decisões e as remediações importadas | — | B-02, B-15, B-16 | 2026-12-06, no planejamento: **nas mesmas tabelas** das nativas, com a coluna `origin`, e o filtro `origin = 'native'` na consulta do repositório da caixa, dos lembretes e do push. O painel lê de um lugar só; a proposta §17.4 só exige que não entrem na caixa ([R-07](README.md#riscos-e-decisões-em-aberto)) | ✅ |
| D-15 | Importar várias de uma vez (um `.zip` de pacotes, a saída da B-10)? | — | B-12, B-14, B-15 | 2026-12-06, no planejamento: **sim**, com o resultado por pacote, e um recusado não desfaz os outros. É o par da exportação de várias, e o caso de levar o histórico para outra instalação (proposta UC-13) | ✅ |
| D-16 | Log do pacote acima do teto desta instalação | — | B-13 | 2026-12-06, no planejamento: **truncar como um nativo** (começo e fim, com a marca) e avisar. Recusar o pacote inteiro por um log perderia o resto do histórico | ✅ |
| D-17 | O que vai para a trilha na importação | — | B-15, B-18 | 2026-12-06, no planejamento: o **sucesso** grava `workflow.run.imported` (id de origem, contagens, tamanho — nunca o conteúdo). A **recusa** não é fato da conta: vai para o log em `info` e para o diagnóstico (B-18) | ✅ |
| D-18 | A importada conta no uso e custo? | — | B-16 | 2026-12-06, no planejamento: segue a **proposta D-35** — **não**; o custo já foi contado na origem. O painel mostra o custo dela, com o selo | ✅ |
| D-33 | Como o `run@1` fica **estrito** na importação, se o schema do contrato aceita campo a mais | o schema do 32 não fecha os objetos (o `GET` e a exportação também o usam) | B-13 | 2026-12-08: o adapter `AjvRunSchema` carrega o schema do contrato e **fecha todo objeto que declara propriedades** (`additionalProperties: false`), deixando abertos os que não declaram (inputs, dados do gatilho, saída); `x-nullable` vira "ou `null`". Por cima, o que o banco recusaria e o schema não diz: instantes que não são datas, valores que não são decimais, `seq` repetido, e o estado/autor/canal da decisão fora do que a caixa guarda — cada um um `schema` no caminho do campo, nunca um `500` | ✅ |
| D-34 | Um `.run.yaml` sozinho, sem o `workflow.yaml`: que versão a importada usa? | a execução precisa de uma versão (`version_id` não nulo) | B-15 | 2026-12-08: uma versão avulsa **vazia** (texto `""`, inválida), uma por usuário pelo hash do vazio, com o aviso `workflowMissing` na pré-visualização. O hash da versão no registro reexportado passa a ser o do vazio — a origem não mandou o texto | ✅ |
| D-35 | Quem responde `409 WORKFLOW_RUN_IMPORTED` a uma resposta da caixa, se o `decision` não conhece o `workflow` | o `decision` é do núcleo e não importa `workflow` (31 · D-01) | B-16 | 2026-12-08: o `decision` sabe a **origem da decisão** (a coluna `origin`) e recusa com o próprio erro `DecisionOfImportedRunError`, de código `WORKFLOW_RUN_IMPORTED` e chave `workflow.error.runImported` — o código que o cliente já explica. A caixa, o prazo e os lembretes leem só `origin = 'native'`; o `find` lê as duas, para a recusa dizer o que é | ✅ |
| D-36 | O `limits` do `run@1` não declarava `maxIterations` nem `visits`, que o motor do 32 grava | a ida e volta (S-92) recusava a própria exportação pelo schema estrito | B-13 | 2026-12-08: os dois entram no schema, **opcionais** — `maxIterations` (inteiro) e `visits` (objeto aberto, por passo). Achado pelo teste da ida e volta | ✅ |
| D-37 | Como saber que a conversa de uma importada "existe aqui" sem nome de motor | — | B-17 | 2026-12-08: pelo registro dos históricos (`TranscriptStoreRegistry`): o motor tem um store habilitado, o id é um que ele dá, e o store acha a conversa. Qualquer outra coisa é `available: false`, sem erro | ✅ |

## F3 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | *(nenhuma decisão em aberto: as escolhas da tela seguem as da F1 e da F2 — D-09, D-11 — e o gesto da exportação da trilha, plano 14, B-32)* | — | — | — | — |

## F4 — Mobile

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-19 | Como o app entrega um arquivo à folha de compartilhamento | o canal do [plano 18](../18-logs-and-diagnostics/README.md) já existe? | B-24 | 2026-12-08: **reusar o canal `remote_claude/share` do plano 18 (D-53)** — a porta `Sharer` e o `ChannelSharer`, que já fazem `ACTION_SEND` com o `content://` do FileProvider `${applicationId}.share` sobre `cache/share/`. O planejamento supunha o canal "salvar como" do 25; o do 18 já resolve o compartilhar, sem pacote novo e **sem mudança de manifest** (fecha o [R-08](README.md#riscos-e-decisões-em-aberto)). A B-24 grava o arquivo em `cache/share/` e chama o canal; se o lint de arquitetura não deixar a feature `workflow` importar a `diagnostics`, a porta sobe para `core/` | ✅ |
| D-20 | O app importa execuções? | — | — | 2026-12-06, no planejamento: segue a **proposta D-38** — **não**; o app exporta (Markdown e pacote, pela folha de compartilhamento), e importar fica no web | ✅ |
| D-22 | E no iOS, onde o canal `remote_claude/share` não existe (o `AppDelegate.swift` só registra `remote_claude/save`)? | — | B-24, B-25 | 2026-12-08: **cai no "salvar como" do [plano 25](../25-mobile-file-browser/README.md)** (`remote_claude/save`, [25 · D-14](../25-mobile-file-browser/decisions.md)). Mesma ação no menu, destino diferente: no Android a folha de compartilhamento, no iOS o seletor de pasta. Sem Swift novo; o e2e roda no Android | ✅ |

## F5 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-21 | De onde vêm os pacotes de teste, os maliciosos inclusive | — | B-28 | 2026-12-06, no planejamento: **de um script determinístico** com `--check` (regra 10 do AGENTS), não de arquivos montados à mão. Um pacote malicioso por regra da B-12 | ✅ |
