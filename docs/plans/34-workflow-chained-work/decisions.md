# Plano 34 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Os IDs são deste plano. Quando a decisão vem da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md) (§22), o **Resultado** cita
"proposta D-xx". As decididas no planejamento (2026-12-06) seguem a recomendação da proposta,
conferida contra o código; ficam abertas só as que dependem do spike da F0 ou de uma medida.

---

## F0 — Spike do estacionamento

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | **Como uma resposta volta a uma conversa estacionada**, para cada tipo de chamada pendente: pergunta, plano e permissão de ferramenta. A hipótese da proposta §10.5: a resposta entra como prompt ("Resposta à sua pergunta «…»: «…». Continue."); para a permissão de ferramenta, o prompt diz que foi aprovada e uma **licença de uso único** deixa passar a chamada repetida sem perguntar de novo | o que o CLI grava quando a sessão é interrompida com o `canUseTool` pendente (um `tool_use` sem `tool_result`? um resultado sintético?); se a conversa retomada fica legível pelo histórico (plano 22); se o agente refaz a chamada aprovada; o custo da retomada (cache) | F5 (B-23…B-26) | 2026-12-10, medido no spike (B-01, [discovery 01 §16](../../discovery/01-descoberta-claude-agent-sdk.md#16--estacionar-e-retomar-com-uma-chamada-pendente-2026-12-10)): **a resposta entra como prompt** nos três tipos, e o agente a usa — a pergunta respondida moldou o que ele escreveu; o plano aprovado, retomado **fora do modo `plan`**, foi executado. Ao estacionar, o `signal` do `canUseTool` é abortado e o CLI grava sozinho um `tool_result` de recusa e a linha `[Request interrupted…]`; ao retomar, acrescenta "No response requested."; o histórico do plano 22 lê tudo, com a chamada interrompida como `failed`. A retomada custa o mesmo que um turno (o prefixo volta do cache). **Para a permissão de ferramenta, uma regra de sessão** — o agente refaz a chamada com o input idêntico, e o CLI pergunta de novo (não a licença de uso único): ao reabrir, o motor concede pela `GrantPermissionRuleUseCase`, em nome de quem respondeu e com a origem gravada (a espera), uma regra `session` na sessão reaberta para o assunto da chamada aprovada; o prompt diz que foi aprovada, a chamada repetida passa, e as iguais seguintes no mesmo lote também, até a regra morrer com a sessão (teto `RC_PERMISSION_RULE_LIFETIME_MS`). | ✅ |
| D-02 | **Estacionar exige capacidade nova**, ou `resume` basta? | se o comportamento medido na D-01 é do motor Claude ou do protocolo de retomada em geral; o motor neutro de teste precisa declarar o mesmo | B-24 | 2026-12-10, depois do spike: **`resume` basta.** O que o estacionamento exige do motor é o que `resume` já promete — continuar uma conversa fechada no meio de um turno, legível depois —, e o Claude o cumpre sem nada do nosso lado. Nenhuma linha nova na tabela de capacidades; o motor neutro de teste que declara `resume` estaciona, o que não declara recua pela D-24 | ✅ |
| D-03 | Onde vive o roteiro do spike | — | B-01 | 2026-12-06, no planejamento: **como um cenário do gravador** `scripts/record-agent-sdk-fixtures.mjs` (regra 10 do AGENTS.md: o que se repete vira script), gravando as fixtures `park-*.json`; o resultado escrito na [discovery 01](../../discovery/01-descoberta-claude-agent-sdk.md), numa seção nova, e no [04a-claude](../../architecture/backend/04a-claude.md), seção da retomada. Nenhum código em `backend/src` | ✅ |

## F1 — Nota de passagem e lotes

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-04 | Unidade de sessão | — | B-06, B-07 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-20) — **uma sessão nova por lote**; o tamanho do lote é escolha do usuário | ✅ |
| D-05 | Como o motor sabe os lotes | — | B-06…B-08 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-19) — **lista, `repeat` e planejador**, sem parser de formato nenhum | ✅ |
| D-06 | Forma da nota de passagem | — | B-04 | 2026-12-06, no planejamento: os campos do §9.3 — `status` (`done`·`partial`·`blocked`), `summary`, `filesChanged`, `decisionsTaken`, `remaining` (lista de texto, no vocabulário da spec), `openIssues`, `needsDecision` (1…4, na forma das perguntas da caixa). Fixa, igual para todo formato de trabalho | ✅ |
| D-07 | Rótulo de lote no push | — | B-09 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-03) — **só o rótulo escrito pelo usuário** (no workflow ou no formulário) vai no push; o que vem do planejador ou de `remaining` é texto do agente e não vai. O lote guarda a origem do rótulo | ✅ |
| D-08 | A lista do planejador passa sempre pelo humano | — | B-08 | 2026-12-06, no planejamento: **sim, em todo perfil** (§9.7: é uma das linhas que nunca saem do humano) | ✅ |
| D-32 | Onde o motor guarda o laço e o lote em curso | — | B-05, B-06 | 2026-12-10, na execução: **em lugar nenhum à parte** — são lidos do estado gravado: a entrada do laço em `running`/`waiting` e o último lote dela que começou. Uma pilha de laços na posição se perderia nas remediações e nos controles do 32, que refazem a posição | ✅ |
| D-33 | `onItemFailure: escalate` antes da B-18 | — | B-06 | 2026-12-10, na execução: até a F3, `escalate` deixa o lote `blocked` e a execução `failed` com o erro aberto (remediável pelo painel). A decisão com as remediações é a da B-18 — o mesmo mecanismo para todo erro escalado, feito uma vez | ✅ |
| D-34 | `maxVisits` de um passo dentro de um laço | — | B-06 | 2026-12-10, na execução: **por lote** — cada lote tem as suas visitas (`visitOf` conta as entradas do passo para aquele lote, desde a entrada do laço). Por execução, o segundo lote já estouraria o padrão de 1 | ✅ |
| D-35 | O agrupamento dos pushes de lote (S-40) | o 31 não tem agrupamento genérico de push — o que ele chama de agrupar é a tag, que o sistema substitui | B-09 | 2026-12-10, na execução: **um por lote na central**; no telefone, a mesma tag por execução e aviso (`workflow:<run>:itemDone`), e o push que chega em menos de 60 s do anterior o substitui dizendo quantos lotes junta (`push.workflow.itemDoneMany`) | ✅ |
| D-36 | A forma da pergunta `list` | — | B-08 | 2026-12-10, na execução: a pergunta leva `items`, `itemsMax` e `itemsNotice` (`empty`·`tooMany`, com os 50 primeiros); a resposta é `approve` + `items` (1…50, sem branco) ou `reject` sem lista. Rejeitar devolve ao executor um resultado `stop` — a execução fica `stopped`, sem lote. A saída do passo ganha `lists.<id>`, o que o `foreach` lê | ✅ |
| D-37 | O que um template lê dentro de um laço | — | B-05, B-06 | 2026-12-10, na execução: `item` = `{ index, number, label, value }` (`index` desde 0, `number` desde 1); o `as` = o valor do lote; `iteration` do `repeat`, desde 1. A validação do 32 corrigida em dois pontos que só apareceram com os laços rodando: o `until` lê os passos da própria iteração, e um laço dentro de laço lê o `as` do de fora | ✅ |
| D-38 | `items` que não é lista | — | B-06 | 2026-12-10, na execução: `invalidOutput` com `{ field: <caminho>, expected: list }` — é a saída de um passo anterior (do YAML e dos `inputs` o schema já garante a lista); acima do teto, `expected: atMost50`. Sem tipo de erro novo | ✅ |
| D-39 | Ligar os campos do plano por fase | o 32 liga um plano inteiro (`plans`) | B-04, B-07 | 2026-12-10, na execução: `WorkflowAvailability.fields` liga um campo `x-plan` antes do plano inteiro. A F1 liga `output:handoff` e `limits.maxIterations`; `verify`, `git` e `autonomy` entram com as fases deles | ✅ |
| D-40 | Lista vazia num template | — | B-04 | 2026-12-10, na execução: uma lista **presente** rende, mesmo vazia — `run.handoffs` do primeiro lote é nenhum, não faltando (S-13); o resto que falta continua erro do passo (32 · S-21) | ✅ |

## F2 — Verificação

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Quem verifica | — | B-11, B-12 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-21) — **o motor**, sob as regras, pelo código de saída; relato da sessão nunca | ✅ |
| D-10 | Como o comando roda | — | B-10, B-11 | 2026-12-06, no planejamento: **a string exata, por `/bin/sh -c`, na pasta da execução**, autorizada pela mesma avaliação de uma chamada `shell` do agente (`EvaluatePermissionUseCase`, a gramática canônica e a análise de comando composto que já existem). Quebrar em argv recusaria `npm test -- --run` e `make check && npm run lint`, que os projetos usam; avaliar como o agente avalia é o que impede o motor de rodar o que o agente não poderia | ✅ |
| D-11 | **Teto do log** de verificação e diagnóstico (proposta D-36) | quanto um `npm test` grande de verdade produz, medido no projeto de teste e no próprio repositório; quanto compacta | B-12 | 2026-12-10: **configurável por variável de ambiente, a que já existe**: `RC_WORKFLOW_RUN_LOG_MAX_BYTES` (padrão 2 MiB, de 1 KiB a 1 GiB), criada pelo plano [33](../33-workflow-run-exchange/README.md) com a mesma regra de começo e fim quando trunca. Nenhuma variável nova. Medido na B-12 (2026-12-10): a saída do portão de unidade do repositório inteiro tem ~413 KB, a de cobertura ~670 KB, o `pnpm verify` todo ~1,1 MB — **o padrão de 2 MiB fica** | ✅ |
| D-12 | "Autorizar durante a execução" | o teto de validade de regra do [plano 15](../15-rules-management/README.md) (`expiry-ceiling.ts`) cobre o `timeout` máximo de uma execução (48 h)? | B-11 | 2026-12-10: **escopo `project` com validade igual ao `timeout` da execução**, revogada antes disso quando a execução termina, para ou falha, com a origem gravada. Conferido no código: o teto de uma regra `project` é `RC_PERMISSION_RULE_MAX_LIFETIME_MS` (90 dias), bem acima do `RC_WORKFLOW_MAX_TIMEOUT` (48 h); o escopo `session` (8 h, `RC_PERMISSION_RULE_LIFETIME_MS`) não cobriria e não tem sessão de agente a que se prender. Sem renovação automática, sem mudança no plano 15 | ✅ |
| D-13 | Quais saídas de teste o resumo reconhece | — | B-12 | 2026-12-06, no planejamento: **vitest/jest, pytest e `go test`** (as linhas de falha e o placar); qualquer outra, as últimas 40 linhas. Lista curta de propósito: reconhecer errado é pior que não reconhecer | ✅ |
| D-41 | O texto das decisões que o backend abre | o contrato do 31 só tem texto pronto (`title`, `prompt`, `label`), e a regra 2 do AGENTS proíbe frase do backend | B-11, B-18, B-21 | 2026-12-10, na execução: **chave + parâmetros**, de forma aditiva no contrato — `titleKey`/`titleParams` na decisão (colunas `title_key`, `title_params`, migration 0050), `promptKey`/`promptParams` na pergunta e `labelKey` na opção (no `jsonb` das perguntas). `title`, `prompt` e `label` repetem a chave, para um cliente que não a conheça. O web e o app traduzem na F7 e na F8 | ✅ |
| D-42 | A origem da regra concedida pela decisão de autorizar | o 15 só conhece `approval`, `request`, `import`, `restore` (uma `CHECK` no banco) | B-11 | 2026-12-10, na execução: **`approval`** — uma pessoa aprovou numa decisão; a execução fica na trilha (`workflow.verified` com a regra, e o `permission.ruleGranted` do 15). Sem origem nova nem migration do 15 | ✅ |
| D-43 | O prazo do comando quando o passo não diz `timeout` | — | B-10 | 2026-12-10, na execução: **30 minutos** — uma suíte de testes grande cabe, e um comando preso não segura o lote para sempre; o `timeout` do passo sobrescreve | ✅ |
| D-44 | Como o comando corre sem travar a execução | rodar dentro da vez da execução travaria os controles durante um `npm test` de minutos | B-10, B-12 | 2026-12-10, na execução: **fora da vez**, com a espera nova `command` (migration 0050): o `verify` começa o comando e espera; o fim o acorda com o resultado. Abortar a execução mata o comando (S-45). Depois de um reinício, a espera `command` não é durável: a execução fica `interrupted`, e a nova tentativa grava um log próprio (`check-<lote>-<visita>-<tentativa>`, S-64) | ✅ |
| D-45 | O que mata um comando | o `ProcessRunner` da busca mata só o processo, e o `sh -c` deixava o `sleep` neto vivo segurando a saída | B-10 | 2026-12-10, na execução: um adapter próprio sobre o `spawn`, **num grupo de processos** (`detached`), e o sinal vai ao grupo inteiro (`kill(-pid)`) — `SIGTERM`, e `SIGKILL` depois da carência do ADR-016. A saída (stdout e stderr juntos, `exec 2>&1` antes da linha) é guardada em começo e fim, sem matar o comando no teto | ✅ |
| D-46 | O que verificar quer dizer para o fluxo | o §9.8 da proposta lê `passed` no `next`; o §9.9 usa `onError` | B-12 | 2026-12-10, na execução: **verificação que não passa falha o passo** (`verificationFailed`, o tipo que a F3 traria, trazido aqui), guardando a saída — o `onError: { goto: fix }` leva à correção, e `steps.check.output.summary` está lá para o prompt dela. Os modelos da F6 usam `onError` | ✅ |

## F3 — Erros e remediação

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-14 | Diagnóstico automático em todo erro escalado | — | B-15 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-32) — **sim nos modelos do produto**; nos workflows do usuário, só com o passo `diagnose` explícito | ✅ |
| D-15 | O que é "a mesma falha" para `noProgress` | — | B-14 | 2026-12-06, no planejamento: o **resumo da falha** (B-12) igual depois de normalizar números de duração, horários e caminhos temporários; e `remaining` cuja lista não encolhe em duas iterações seguidas | ✅ |
| D-16 | `editAndResume` antes do editor do [plano 36](../36-workflow-visual-editor/README.md) | — | B-16 | 2026-12-06, no planejamento: **exportar o workflow, editar fora, importar como versão nova do mesmo workflow, ativar e retomar** a partir do passo escolhido; o registro guarda as duas versões e o ponto da troca. O 36 troca o caminho pelo editor, sem mudar a remediação | ✅ |
| D-17 | O que acontece com a execução enquanto o humano assume (`takeOver`) | — | B-16 | 2026-12-06, no planejamento: a execução fica **`paused`**, a sessão do lote passa a ser conduzida pelo humano no painel que já existe, e **devolver** roda a verificação do lote antes de seguir | ✅ |
| D-47 | Para onde `retryWithGuidance` manda, e quantas visitas | o §11.3 diz "uma correção a mais", sem dizer onde | B-16 | 2026-12-10, na execução: ao **alvo do `onError`** do passo que falhou (a correção de uma verificação) — ou ao próprio passo, sem `onError` —, com **uma visita a mais para ele e para o passo que falhou**: uma correção a mais é uma verificação a mais. O texto vai em `remediation.guidance` | ✅ |
| D-48 | Retomar à mão um passo de visitas esgotadas | `resumeFrom`, `handback` e `editAndResume` voltavam ao passo e batiam no `maxVisits` | B-16, B-17 | 2026-12-10, na execução: retomar à mão **garante uma visita a mais** ao passo retomado, no lote (`limits.visits`) — uma pessoa voltando o laço não é o laço girando. Só sobe quando falta | ✅ |
| D-49 | Onde mora a orientação | a orientação para o próximo lote precisa sobreviver até ele começar; `remediation.guidance` não era raiz de template | B-16, B-17 | 2026-12-10, na execução: `remediation` é **raiz de template** (validada); `remediation.guidance` lê a orientação da entrada em curso — ou, dentro de um lote, a última que uma pessoa deu a ele. A do próximo lote fica em `workflow_runs.next_guidance` (migration 0051) e vai para a primeira entrada do lote que começa, uma vez | ✅ |
| D-50 | Como um erro chega à pessoa | — | B-14, B-15, B-18 | 2026-12-10, na execução: `noProgress` e o erro que o `diagnose` relevanta saem com `escalate` e **pulam o `onError`**; o executor abre a decisão de escalada (`RunEscalations`): até 4 opções, `stop` sempre, a recomendação do diagnóstico com o texto pré-preenchido, `blocks: item`, idempotente por execução e `seq`. A resposta aplica a remediação pelo listener da caixa; a remediação aplicada pelo painel retira a decisão (`supersede`, `remedied`) | ✅ |
| D-51 | O que o `diagnose` devolve | — | B-15 | 2026-12-10, na execução: **relevanta o erro alvo** (o último do lote, ou o passo que `error:` nomeia) com o diagnóstico e `params.step`; sem diagnóstico — a sessão não abriu, o motor sem saída estruturada, a resposta fora do schema, nenhuma pasta para olhar — segue sem ele, com `params.undiagnosed` dizendo por quê | ✅ |
| D-52 | A execução falhada que uma pessoa assume | o `run-state` do 32 não ia de `failed` a `paused` | B-16 | 2026-12-10, na execução: **`failed → paused`** entra na tabela; o `takeOver` e o controle `takeover` deixam a execução parada com o lote `blocked`, até o `handback` | ✅ |
| D-53 | Qual é o lote em curso, e qual vem depois | com lotes pulados por controle, o último que começou não era o em curso | B-17 | 2026-12-10, na execução: o lote em curso é o último **em andamento** (`running`, `verifying`, `fixing`, `blocked`), e só sem nenhum, o último que começou; o `foreach` pega o **primeiro pendente** pela ordem | ✅ |
| D-54 | A regra concedida por `grantRuleAndRetry` | — | B-16 | 2026-12-10, na execução: `grantRule` do 15, como a pessoa a escreveu (`project` ou `always`, `acknowledgeBroad`: ela confirmou o padrão no cartão), origem `approval` (D-42), na **pasta da recusa** — a da verificação, que passa a ir em `params.folder` — ou na da última sessão. Depois, o passo roda de novo no mesmo lote | ✅ |
| D-55 | Quando `editAndResume` vale | — | B-16 | 2026-12-10, na execução: só com uma versão **mais nova e válida** do mesmo workflow; oferecida em `verificationFailed` e `noProgress`; a trilha (`workflow.remediated`) guarda as duas versões (`fromVersion`, `toVersion`), o ponto da troca é a entrada da remediação | ✅ |
| D-56 | `default("")` num template | o filtro trocava ausente por `""`, que ainda contava como ausente | B-16 | 2026-12-10, na execução: um `default` escrito pelo autor **rende**, mesmo vazio — é o que `{{ remediation.guidance \| default("") }}` quer dizer | ✅ |
| D-57 | O lote `failed` cujo passo é refeito | a tabela de estados não ia de `failed` a `verifying` | B-16 | 2026-12-10, na execução: o lote volta **primeiro a `running`**, e daí ao estado do passo | ✅ |
| D-58 | Ferramenta recusada numa sessão de lote | — | B-14 | 2026-12-10, na execução: as recusas do turno chegam com ele (listener `tool.completed`); recusa **com nota que não é `done`** falha o passo com `permissionDenied` (`params.kind`, `params.status`); recusa com o lote feito não é erro | ✅ |

## F4 — Pré-voo, autonomia e git

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-18 | Git padrão | — | B-20 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-22) — **branch próprio + commit por lote, sem push**; worktree opcional, desligada | ✅ |
| D-19 | Duas execuções de trabalho na mesma pasta | — | B-20 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-14) — **recusar a segunda** sem worktree própria, com o erro dizendo qual execução ocupa a pasta | ✅ |
| D-20 | Perfil de autonomia padrão | — | B-22 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-25) — **`balanced`** | ✅ |
| D-21 | As linhas do perfil que dependem do respondedor, antes do [plano 35](../35-workflow-auto-answers/README.md) | — | B-22 | 2026-12-06, no planejamento: **valem "humano"** (perguntas e planos das sessões, `needsDecision` no `autonomous`); o perfil já guarda a escolha, e o 35 só liga o respondedor. A tela diz "respondido por você até o respondedor existir", sem prometer o que não faz | ✅ |
| D-22 | Identidade do commit | — | B-20 | 2026-12-06, no planejamento: **a do git da pasta** (`user.name`/`user.email`), com um trailer `Workflow-Run: <id>` na mensagem. Sem identidade configurada, o pré-voo pergunta, em vez de inventar uma | ✅ |
| D-23 | Estimativa de custo sem histórico | — | B-21 | 2026-12-06, no planejamento: **não estima**; a checagem `budget` diz "sem histórico para estimar" e segue. Com histórico, média de custo por lote das últimas 10 execuções do mesmo workflow; só avisa | ✅ |
| D-59 | Por onde a execução chama o `git` | o `ProcessRunner` da busca lê linhas e pede binário resolvido no boot (uma variável nova) | B-19 | 2026-12-11, na execução: um adapter da `GitPort` sobre o `execFileText` com que o motor já chama o `git` — lista de argumentos, nunca shell, o ambiente da máquina sem o do backend, sem prompt de terminal; **sem `push`**. Uma regra do lint de arquitetura (`git-runs-by-its-port`) só deixa o adapter e a extensão do motor usarem o helper (S-110). Sem variável de ambiente nova | ✅ |
| D-60 | Qual execução trava qual pasta | — | B-20 | 2026-12-11, na execução: execução **de trabalho** é a de um workflow que escreve `git`; a pasta é a `workspace` do primeiro passo que nomeia uma, lida com os `inputs` na admissão (`work_folder`). Um índice único parcial (`work_folder` com `finished_at` nulo, migration 0052) recusa a segunda, inclusive na corrida: `409 WORKFLOW_WORKSPACE_BUSY` com a execução que ocupa. Terminar, parar ou falhar libera; `interrupted` e `waiting` seguram. Retomar por remediação uma falhada cuja pasta outra pegou responde o mesmo `409`. Com `worktree`, nada trava | ✅ |
| D-61 | Onde fica a worktree | — | B-20 | 2026-12-11, na execução: ao lado da pasta, `<pasta>-<id curto>`, e só dentro de uma raiz permitida — fora, recusada antes de chamar o `git` (S-111). As sessões e as verificações de uma execução com worktree trabalham nela: a `workspace` do passo é reescrita para dentro dela | ✅ |
| D-62 | Quando o git da execução é preparado, e o que acontece quando não dá | — | B-20 | 2026-12-11, na execução: antes do primeiro passo de trabalho — **depois do `preflight`**, de modo que cancelar não cria branch (S-130). Pasta que não é repositório: a execução trabalha sem commitar (aviso no pré-voo). Git que falha ao preparar: a execução falha ali, `sessionFailed` com `cause: gitUnavailable`, aberta para remediar. O estado vai em `workflow_runs.git` | ✅ |
| D-63 | O commit de um lote | — | B-20 | 2026-12-11, na execução: o rótulo do lote como assunto, os trailers `Workflow-Run: <id>` e `Workflow-Item: <entrada do laço>.<lote>.<visitas>` — o segundo é a chave que acha o commit de antes de um reinício (S-115). Um commit que falha deixa o lote `done` sem commit, dito no log; o lote não falha por isso. `atEnd` usa o nome do workflow como assunto e `end` como chave | ✅ |
| D-64 | O que o perfil faz sem a pessoa | — | B-22 | 2026-12-11, na execução: `supervised` escala a verificação que falha na hora, sem correção; `autonomous` aplica `retryWithGuidance` com a orientação de um diagnóstico de confiança `high` **uma vez por lote**, e retoma sozinho **uma vez por execução** depois de um reinício (`resumeConversation` quando o motor retoma, senão `retry`). O que o perfil aplica vai ao registro e à trilha com `from: profile`, separado do que a pessoa aplicou. A escolha do perfil no disparo fica para a tela de disparo (F7) | ✅ |
| D-65 | A forma do pré-voo | — | B-21 | 2026-12-11, na execução: **uma decisão com uma pergunta por achado**, cada uma com a recomendação (o "aceitar todas" é a resposta em lote do 31); as perguntas e opções são chaves (D-41). Sem `checks`, todas menos `review`. `review` abre uma sessão `read-only` com saída estruturada (`REVIEW_DIALECT`, até 8 ambiguidades), fecha e pergunta. "Cancelar" em qualquer pergunta, ou a decisão retirada ou vencida, para a execução (`stopped`). "Aumentar" o orçamento põe `maxCostUsd` na estimativa. Sem identidade do git, pergunta (D-22). O resto é aviso na saída: comando negado, pasta sem git, nenhuma vaga, sem histórico para estimar | ✅ |
| D-66 | A pasta do pré-voo num workflow sem `git` | — | B-21 | 2026-12-11, na execução: a mesma regra da pasta de trabalho, sem exigir `git` (`firstFolderOf`) — o `review` e as regras de um workflow que não commita ainda têm onde olhar | ✅ |

## F5 — Espera longa

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-24 | Espera longa (proposta D-23) | o resultado do spike (D-01, D-02) | F5 | 2026-12-10: o spike aprovou o estacionamento (D-01, D-02) — **segurar `holdFor` (10 min), depois estacionar**. **O recuo**, para o motor sem `resume`, depois do `holdFor` a sessão é **encerrada e a vaga liberada**; quando a resposta chega, o lote **roda de novo numa sessão nova**, a partir da nota de passagem do lote anterior e com a resposta no prompt. Custa refazer o trabalho do lote (a pasta guarda o que a sessão encerrada já escreveu, e o prompt diz isso), e não segura vaga. | ✅ |
| D-25 | Prazo padrão de decisão de workflow | — | B-23 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-24) — **nenhum**, com os lembretes do [plano 31](../31-workflow-decisions/README.md); `deadline` + `onDeadline` só quando o workflow pede | ✅ |
| D-26 | Seguir com lotes independentes | — | B-25 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-27) — **sim**, com a regra conservadora: sem `dependsOn`, o lote seguinte depende do anterior | ✅ |
| D-27 | Onde se configura o `holdFor` | — | B-23 | 2026-12-06, no planejamento: **`RC_WORKFLOW_HOLD_FOR_MS`** (padrão 600000), sobrescrito por `holdFor` no passo de sessão, limitado ao valor da instalação × 6. Variável nova: `.env.example` com comentário e `pnpm env:docs` | ✅ |
| D-67 | Como um lote diz do que depende, e quando pode começar | — | B-25 | 2026-12-11, na execução: `dependsOn` é uma lista de rótulos ou de números (contados de 1) num lote em forma de objeto; sem ela, o lote depende do anterior (D-26). Referência inexistente ou ciclo é recusada na validação, quando a lista está no YAML, e como `invalidOutput` quando vem dos inputs ou do planejador. Um lote começa quando os de que depende estão **resolvidos** — feitos, pulados ou falhados: a dependência ordena a espera, não exige sucesso, e a política `skip` da F1 segue igual. Pular um lote pula os que **declararam** depender dele, não o seguinte por padrão (S-84) | ✅ |
| D-68 | O prazo de um pedido de sessão de workflow | — | B-23 | 2026-12-11, na execução: o pedido de uma sessão aberta por workflow espera o teto de uma execução (`RC_WORKFLOW_MAX_TIMEOUT`), escolhido pela origem da sessão (`startedBy`), nunca pelo nome da ferramenta; a sessão de uma pessoa segue com os prazos de hoje. Quem para de esperar é o `holdFor` do workflow | ✅ |
| D-69 | Como estacionar | — | B-24 | 2026-12-11, na execução: o pedido é segurado em memória (`RunParking`) pelo `holdFor` do passo; vencido, o executor estaciona **na vez da execução**, só se a execução ainda espera o turno daquela sessão e ninguém respondeu no meio — uma resposta e o vencimento no mesmo instante: um dos dois ganha na vez (S-146). A ação interrompe e fecha a sessão, e abre uma decisão da execução com a pergunta, o plano (aprovar · rejeitar com motivo) ou a chamada (aprovar · recusar), em chaves (D-41). A espera vira `decision` (durável, S-150) sem prazo próprio, e o lote fica `blocked`. Plano rejeitado é dito à conversa como «Your plan was rejected: «motivo». Revise it and present it again.»; uma permissão negada, «… was refused. Continue without it.» | ✅ |
| D-70 | As perguntas de uma nota de passagem (`needsDecision`) | a F1 só as valida; nada as perguntava | B-25 | 2026-12-11, na execução: elas estacionam o lote como uma pergunta da conversa dele (sem interromper: o turno acabou), com a recomendação da própria nota; em `balanced` (`humanNonBlocking`, que não depende do respondedor do 35 e por isso não vale "humano") os lotes que não dependem dele seguem; em `supervised`, a execução espera. A resposta reabre a conversa do lote | ✅ |
| D-71 | O lote estacionado enquanto outro roda | — | B-25 | 2026-12-11, na execução: com `blocks: item`, o laço começa o próximo lote pronto; a resposta que chega com outro lote em curso fica guardada no passo estacionado e ele volta **depois** do lote em curso, antes dos que ainda não começaram (S-153). Sem lote pronto, a execução espera a decisão do estacionado (S-154, S-158). Um erro escalado (F3) continua falhando a execução: os lotes independentes seguem só durante a espera de uma pessoa, não durante um erro aberto | ✅ |
| D-72 | Parar uma execução estacionada | o `stop` do 32 espera o fim do passo | B-26 | 2026-12-11, na execução: com a conversa estacionada não há passo em curso a esperar — o passo é cancelado, a espera descartada e a pasta liberada na hora (S-161) | ✅ |
| D-73 | Quando a reabertura não dá | — | B-24, B-26 | 2026-12-11, na execução: a conversa que não existe mais falha o passo com `sessionFailed`, `cause: conversationGone`, com `retry` (o lote do zero) e `stop` (S-159); a decisão retirada ou vencida sem resposta, `cause: parkedUnanswered`. Motor sem `resume`: o passo abre uma sessão nova com o prompt dele e a resposta no fim (D-24, S-151) | ✅ |
| D-74 | As conversas estacionadas no diagnóstico | — | B-26 | 2026-12-11, na execução: o check `workflows` conta as estacionadas, e cada dono vê as suas — execução, lote, desde quando, o que esperam (S-160) | ✅ |

## F6 — Modelos

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-28 | Texto dos modelos do produto (nome, descrição, rótulos dos `inputs`) | — | B-27, B-28 | 2026-12-06, no planejamento: o catálogo devolve **`titleKey`, `descriptionKey` e `labelKey`** por input, traduzidos pelo cliente (regra 2 do AGENTS.md); o YAML do modelo guarda as chaves. "Personalizar" materializa o texto no idioma de quem personaliza — dali em diante é texto do usuário | ✅ |
| D-29 | Orçamento no disparo dos modelos | — | B-28 | 2026-12-06, no planejamento: **obrigatório quando o motor da execução informa custo** (`cost: 'usd'`); sem custo, o formulário esconde o campo e os tetos de sessões e de tempo continuam obrigatórios (proposta 03 §10.13, §6.9) | ✅ |

## F7 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-30 | Onde se escolhe o ponto de `resumeFrom` sem o desenho do fluxo | — | B-32 | 2026-12-06, no planejamento: **na aba Linha do tempo**, por um seletor de passo e lote; o [plano 36](../36-workflow-visual-editor/README.md) acrescenta o "Retomar daqui" no nó | ✅ |
| D-31 | Quem desenha na caixa as decisões de lista (lotes do planejador) e de remediação, e as evidências de log e diff | — | B-32, B-36 | 2026-12-06, no planejamento: **este plano estende a caixa do [31](../31-workflow-decisions/README.md)** com o tipo de pergunta `list` e as evidências `verification` e `diff`; são os primeiros consumidores. A remediação **não** é um tipo: é `single` com `needsText`/`prefill`, como o 31 decidiu (31 · D-04) — o que este plano acrescenta a ela é a consequência e a recomendação vindas do diagnóstico. Revista no mesmo dia, na reconciliação dos planos 31…37: a primeira redação criava um tipo `remediation` | ✅ |

## F8 — App

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: o que o app faz é a proposta D-05 e D-38, já decididas; a D-31 vale aqui também | — | — | — | — |

## F9 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: os prazos curtos do e2e são variáveis de ambiente que já existem ou que a D-27 cria | — | — | — | — |

---

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.
