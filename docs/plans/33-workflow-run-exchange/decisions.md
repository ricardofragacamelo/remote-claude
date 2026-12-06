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

## F1 — Exportar

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Forma do pacote | — | B-07 | 2026-12-06, no planejamento: segue a **proposta D-37** — `.zip` com `run.yaml`, `workflow.yaml` (a versão que rodou) e `logs/<nome>.log`. Sem manifesto: o `run.yaml` identifica o pacote (proposta §17.5) | ✅ |
| D-06 | A exportação é determinística? | — | B-07 | 2026-12-06, no planejamento: **sim** — entradas em ordem fixa e o horário de cada entrada fixado no começo da execução. É o que deixa a ida e volta ser conferida byte a byte (S-21, S-92), e duas exportações iguais não parecem dois arquivos diferentes para quem os guarda | ✅ |
| D-07 | Os tetos: exportar várias, upload, zip (por entrada, total, número de entradas, razão de compressão) | ainda não existe um pacote real de trabalho encadeado (o 34 gera os logs grandes) para medir | B-10, B-12 | 2026-12-06, no planejamento: **padrões por variável de ambiente**, para o e2e poder baixá-los e a medida do [R-02](README.md#riscos-e-decisões-em-aberto) poder corrigi-los sem código: exportar até **200 execuções** e **512 MiB** somados; upload até **64 MiB**; descompactado até **256 MiB** no total e **32 MiB** por entrada; até **2 000 entradas**; razão de compressão até **100:1** por entrada. Cada variável com comentário no `.env.example` e `pnpm env:docs` (regra 13 do AGENTS). Valores revistos quando o 34 fechar | ✅ |
| D-08 | Como o Markdown trata o texto do usuário e do agente | — | B-08 | 2026-12-06, no planejamento: segue a **proposta §15.5** ("o texto vira dado, nunca markup"): escapado, link do agente como texto, logs em cerca mais longa que a maior sequência de crases do conteúdo | ✅ |
| D-09 | Como avisar a saída pela retenção, se o `runs.keep` pode ser por quantidade | a proposta §7.5 diz "nos últimos dias", o que só existe com `keep` por dias | B-11, B-22, B-26 | 2026-12-06, no planejamento: com `keep` por dias, `leavesAt`, e o aviso a partir de **7 dias** antes; com `keep` por quantidade, `leavesWithNextRun` na mais antiga de um workflow que já está no teto — "sai na próxima execução deste workflow". Os dois com o atalho para exportar o pacote | ✅ |
| D-10 | Retenção das importadas e das versões avulsas | — | B-11 | 2026-12-06, no planejamento: segue a **proposta §7.5** — mesma retenção, contadas **à parte** das nativas. A importada cuja versão pertence a um workflow usa o `runs.keep` dele; a de versão avulsa, o padrão da instalação (50) por usuário. A versão avulsa sem execução sai junto | ✅ |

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

## F3 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | *(nenhuma decisão em aberto: as escolhas da tela seguem as da F1 e da F2 — D-09, D-11 — e o gesto da exportação da trilha, plano 14, B-32)* | — | — | — | — |

## F4 — Mobile

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-19 | Como o app entrega um arquivo à folha de compartilhamento: (a) o canal próprio do app, no padrão do "salvar como" do [25 · D-14](../25-mobile-file-browser/decisions.md); (b) um pacote (`share_plus`) | se o FileProvider que o canal do plano 25 registra no manifest já serve ao `content://` do `ACTION_SEND`, ou se é preciso outro; e o custo de um pacote novo diante da política de dependências do app ([09-code-quality](../../architecture/shared/09-code-quality.md)) | B-24 | recomendação: **(a)**, pelo mesmo motivo do 25 — sem pacote novo, o padrão de canal que o app já tem, ~50 linhas de Kotlin e Swift. A mudança de manifest se confere à mão com `pnpm dev:mobile` ([R-08](README.md#riscos-e-decisões-em-aberto)) | 🔲 |
| D-20 | O app importa execuções? | — | — | 2026-12-06, no planejamento: segue a **proposta D-38** — **não**; o app exporta (Markdown e pacote, pela folha de compartilhamento), e importar fica no web | ✅ |

## F5 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-21 | De onde vêm os pacotes de teste, os maliciosos inclusive | — | B-28 | 2026-12-06, no planejamento: **de um script determinístico** com `--check` (regra 10 do AGENTS), não de arquivos montados à mão. Um pacote malicioso por regra da B-12 | ✅ |
