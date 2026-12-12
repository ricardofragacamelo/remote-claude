# Plano 35 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

As decididas no planejamento (2026-12-06) seguem a recomendação da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md), conferida contra o código
(`RequestPermissionUseCase`, `PermissionAutoAnswer`, `validateAnswers`, `HUMAN_ONLY_KINDS`,
`PermissionVia`). Onde o plano diverge da proposta, a linha diz. Ficam abertas só as que dependem
de medida ou de fixture gravada.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Como a resolução diz que foi um workflow | — | B-02, B-06 | 2026-12-06, no planejamento — **diverge da proposta §13.1**, que escrevia `resolvedBy: { kind: 'workflow', workflowId, runId }`. No código, `resolvedBy` é `UserId \| null` e é lido como "quem respondeu" pela trilha e pelo plano 14. Fica: `auto: true`, `via: 'workflow'` (novo valor de `PermissionVia`), `resolvedBy: null` e um campo novo `answeredBy: { workflowId, workflowName, runId, step }`. É o mesmo desenho do `via: 'rule'` + `ruleId`: o "por quê ninguém foi perguntado" e o "o que respondeu". **Emendada em 2026-12-12 pela [D-28](#f1--a-porta-de-resposta)**: `resolvedBy` é o dono que ativou o workflow, não `null` | ✅ |
| D-02 | Como o cliente sabe que o workflow devolveu a pergunta | — | B-02, B-07 | 2026-12-06, no planejamento: evento novo **`permission.handedOver`** `{ requestId, recommendation?, reason }`, para todas as connections da sessão. Republicar `permission.requested` quebraria a idempotência dos clientes (o mesmo `requestId` chegaria duas vezes com conteúdo diferente). `reason` é um código fechado (`unsure`·`lowConfidence`·`invalidAnswer`·`invalidOutput`·`timeout`·`failed`·`conflict`), traduzido pelo cliente | ✅ |
| D-03 | A exceção a `HUMAN_ONLY_KINDS` vai numa ADR nova ou numa emenda | — | B-01 | 2026-12-06, no planejamento: **ADR nova** ("Um workflow ativado responde pergunta e plano; nunca ferramenta"). Muda uma fronteira de segurança decidida pelo plano 24 (D-25) e pelo 28; emenda escondida numa ADR de outro assunto (ADR-022 é do Permitir tudo) é o tipo de decisão que se perde. O número é o próximo livre na hora da F0 | ✅ |
| D-26 | A forma da recomendação e o prazo na devolução | descoberto na B-02 | B-02 | 2026-12-12, na execução: **uma definição só**, `PermissionRecommendation` `{ answers?, decision?, why?, confidence }`, para pergunta e plano — o porquê do revisor também é `why` (o plano escrevia `reason`), para o cliente desenhar um bloco só. O `permission.handedOver` ganha `expiresAt` **obrigatório** (o prazo humano, contado da devolução — D-04): sem ele o card mostraria o prazo do respondedor, já quase vencido. E `conflict[]` com os workflows em conflito, para a mensagem nomeá-los. `handledBy` e `answeredBy` são a mesma definição, `WorkflowAnswerer`, com `runId` e `step` opcionais | ✅ |
| D-27 | O guard gerado recusa `reason` fora do enum (S-03)? | o gerador de contratos deixa os enums **abertos em tempo de execução** — um cliente velho aceita um valor novo (o teste "accepts a locale this build has never seen") | B-02 | 2026-12-12, na execução: **não**, segue a convenção do contrato. O S-03 prova o que o guard fecha: `reason` e `expiresAt` obrigatórios, `conflict` acima de 10, `why` acima de 2000, `confidence` ausente. Um `reason` desconhecido cai, no cliente, no texto genérico da devolução | ✅ |

## F1 — A porta de resposta

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-04 | O prazo da pergunta enquanto o workflow responde | — | B-05, B-07 | 2026-12-06, no planejamento: **o prazo humano não corre enquanto o workflow responde**. Na reivindicação arma o prazo do respondedor (`respondWithin` do passo; padrão 3 min, teto 10 min — o `RC_QUESTION_TIMEOUT_MS` de hoje); vencido, o pedido é devolvido (`timeout`). Na devolução arma o prazo humano inteiro (`questionTimeoutMs`), contado dali. Sem isso, o humano receberia uma pergunta com o relógio quase vencido (R-08) | ✅ |
| D-05 | Push enquanto o workflow responde | — | B-05, B-07 | 2026-12-06, no planejamento: **nenhum** — é o "sem incomodar ninguém" do pedido. O `PermissionEvents.requested` (que leva ao push) só sai na devolução. O card aparece em quem está olhando, marcado "sendo respondida pelo workflow", e quem olha pode responder antes | ✅ |
| D-06 | A caixa do plano 31 mostra o pedido reivindicado? | — | B-07, B-21 | 2026-12-06, no planejamento: **sim, no fim da lista**, com a marca "sendo respondida pelo workflow X" e sem lembrete; na devolução sobe para a posição normal, com a recomendação. A projeção é do 31; aqui só os campos novos | ✅ |
| D-07 | Onde a reivindicação entra na ordem do `RequestPermissionUseCase` | — | B-05 | 2026-12-06, no planejamento: **depois** do `PermissionAutoAnswer` e antes de publicar. As regras continuam primeiro: um `deny` que casa recusa, como hoje. Uma regra de `allow` e o Permitir tudo continuam sem responder pergunta e plano (`HUMAN_ONLY_KINDS`). Só um pedido com `interaction` de `kind` `question` ou `plan` chega à porta; um de ferramenta nunca (proposta D-01) | ✅ |
| D-08 | De quem são as sessões que um workflow pode responder | — | B-05, B-10 | 2026-12-06, no planejamento: **só as do dono do workflow** (`request.userId` igual ao dono), como a proposta D-28 para decisões. Uma instalação com vários usuários não deixa o workflow de um responder pelo outro | ✅ |

| D-28 | Quem é o `resolvedBy` de uma resposta de workflow | descoberto na B-06: a `CHECK` `permission_requests_auto_allow_needs_author` recusa um `allow` automático sem autor | B-06, B-08 | 2026-12-12, na execução — **diverge da D-01**, que pedia `resolvedBy: null`: fica **o dono que ativou o workflow** (o dono da sessão, pela D-08), como já é numa regra (`resolvedBy` = o dono da regra) e na lista da sessão de um workflow (32 · B-27). Quem respondeu está em `via: 'workflow'` + `answeredBy`; o cliente desenha "respondida pelo workflow «nome»" por `via`, nunca por `resolvedBy`. O invariante do banco ("silêncio nunca autoriza") fica intacto | ✅ |
| D-29 | O S-10 ("uma regra de `deny` recusa antes da porta") | nenhuma regra nomeia uma pergunta: `question` não é `kind` de regra (`RULE_KINDS`), e a concessão de regra para ela é recusada (`PermissionRuleToolInteractiveError`) | B-05 | 2026-12-12, na execução: o S-10 prova a mesma ordem (D-07) com o que de fato responde antes da porta — a política `rulesOnly` da sessão: recusa, e a porta nem é chamada | ✅ |
| D-30 | O teto de espera da porta | "teto configurável" (B-05) | B-05 | 2026-12-12, na execução: `RC_WORKFLOW_CLAIM_TIMEOUT_MS` (padrão 2 s, entre 100 ms e 60 s), em `.env.example` e no catálogo. Passado o teto, a pergunta vai à pessoa como se o workflow não existisse, e o atraso é dito em `warn` | ✅ |
| D-31 | Como um cliente que perdeu o `permission.handedOver` sabe da devolução | a reconexão relê o pedido pelo registro, e o push abre o card pelo `GET` de estado | B-07, B-08 | 2026-12-12, na execução: o payload de `permission.requested` ganha `handedOver { reason, recommendation? }` quando o pedido voltou — o replay do `session.attach` e o `GET` de estado o carregam; o `GET` de estado ganha `via: 'workflow'` e `answeredBy`. Um pedido reivindicado não estende o prazo (a pessoa ainda não tem prazo seu) | ✅ |
| D-32 | Os fatos da trilha | a explicação do plano 14 é por linha de decisão, sem campo para o workflow | B-08 | 2026-12-12, na execução: três fatos novos em `audit_events` — `permission.workflowClaimed`, `permission.workflowAnswered` e `permission.handedOver` —, com o pedido, o nome do workflow, a execução, o passo e o motivo (nunca a pergunta nem a resposta); a tela da trilha os explica ("o workflow «nome» respondeu por você…"). A linha de decisão em `audit_entries` continua a de toda resolução | ✅ |

## F2 — Resposta fixa

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | `question.answer` e `plan.decide` sobem o formato para `workflow@2`? | — | B-09 | 2026-12-06, no planejamento: **não**. São ações novas no catálogo de `workflow@1`, aditivas: um workflow que não as usa continua igual, e um que as usa, importado numa instalação sem este plano, é recusado como "ação desconhecida" pela validação — o comportamento certo (proposta §17.5). O schema gerado ganha as duas. **Emendada em 2026-12-06** pela [32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow) (revista pelo usuário): o schema do 32 já nasce com as duas, e numa instalação sem este plano elas são `actionUnavailable` ("ação ainda indisponível", com o plano), não "desconhecida"; este plano registra o executor delas e emenda o schema só se a forma mudar | ✅ |
| D-10 | Por qual chave a resposta fixa nomeia a pergunta | — | B-11 | 2026-12-06, no planejamento: **pelo `header`** — o que o humano vê no card e escreve no YAML (proposta §13.2, `Pacotes: pnpm`); `q1`…`q4` aceito como alternativa. `header` repetido no mesmo pedido, ou que não existe, falha o passo (`invalidAnswer`) e devolve ao humano | ✅ |
| D-11 | Dois workflows querendo responder o mesmo pedido | — | B-10 | 2026-12-06, no planejamento: **nenhum responde** (proposta D-17). O pedido segue para o humano como se ninguém tivesse reivindicado, com `handedOver.reason: 'conflict'`, e a tela de workflows marca os dois em conflito | ✅ |
| D-12 | Quem cria a execução de um workflow de resposta: o barramento ou a reivindicação | — | B-10 | 2026-12-06, no planejamento: **a reivindicação**, síncrona, com a chave de idempotência `(workflowId, requestId)` do [32](../32-workflow-engine/README.md). O fato `session.questionAsked` que chega depois pelo barramento acha a chave gravada e não cria segunda execução. Workflows sob esse gatilho **sem** ação de resposta (só `notify`, por exemplo) continuam pelo barramento | ✅ |
| D-13 | A resposta fixa pode dar o "Outro" (texto livre)? | — | B-11 | 2026-12-06, no planejamento: **sim, explícito** — `Pacotes: { other: "bun" }`. Um texto solto que não é rótulo é erro, nunca "Outro" implícito: um rótulo digitado errado viraria uma resposta livre que o humano não quis | ✅ |
| D-14 | Em que modo a sessão segue depois de um plano aprovado pelo workflow | — | B-12, B-16 | 2026-12-06, no planejamento: campo `thenMode` do `plan.decide`, `ask` (padrão) ou `acceptEdits`; **nunca `allowAll`**. Hoje é o cliente que manda o modo seguinte depois de aprovar (plano 28, B-20); aqui é o motor, pela mesma porta `setPermissionMode`. `allowAll` aprovaria ferramenta em nome do workflow, o que a D-01 da proposta proíbe | ✅ |

## F3 — Sessão respondedora

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-15 | A pergunta que o **próprio respondedor** faz | — | B-13 | 2026-12-06, no planejamento: **recusada na hora**, com o motivo "answer with unsure instead of asking", e nunca reivindicada nem levada ao humano. É o que fecha o laço respondedor → pergunta → respondedor (R-05) | ✅ |
| D-16 | `persistent` ou `perQuestion` por padrão | — | B-14 | 2026-12-06, no planejamento: **`persistent`** (proposta D-15): uma conversa por workflow e pasta, retomada a cada pergunta quando o motor tem `resume`; sem `resume`, cai para `perQuestion` com aviso de validação. As perguntas do mesmo respondedor entram em fila: uma conversa não responde duas ao mesmo tempo | ✅ |
| D-17 | Quantos respondedores podem estar vivos ao mesmo tempo | quanto uma sessão respondedora ocupa de vaga e de memória na instalação, medido com o motor real; e se o teto de sessões (plano 05) deve contá-los | B-14 | 2026-12-12, decidida pelo usuário. O gap já estava medido: um respondedor é uma sessão comum em `readOnly`, ~222 MB de RSS e um processo ([01 · D-05](../01-live-session/decisions.md)), e toda sessão — as de workflow também — ocupa vaga no mesmo `SessionRegistry` (`RC_SESSION_MAX_CONCURRENT`, limite pela RAM do [05 · D-01](../05-hardening-operations/decisions.md#f0--limites)). Fica: **conta no limite global e tem teto próprio**, `RC_WORKFLOW_MAX_RESPONDERS` (padrão **2**), para que respondedores nunca tomem todas as vagas das sessões humanas — variável nova documentada no `.env.example` e no catálogo (`pnpm env:docs`, regra 13). **Sem vaga** (teto próprio ou limite global), a pergunta **espera na fila** por uma vaga dentro do `respondWithin` do passo; vaga liberada, responde; vencido o prazo, é devolvida com `reason: 'timeout'` e `noCapacity` no registro da execução (nunca `failed`: não houve erro, houve espera) | ✅ |
| D-18 | Confiança mínima para a resposta valer | — | B-15 | 2026-12-06, no planejamento: campo `minConfidence` (`low`·`medium`·`high`), **padrão `medium`**. Abaixo dele, a resposta vira recomendação e o pedido vai ao humano (`lowConfidence`) | ✅ |
| D-19 | O que o respondedor recebe | — | B-13 | 2026-12-06, no planejamento: o papel, a pergunta e as opções **delimitadas e rotuladas como dado**, e o contexto mínimo (título da sessão de origem, pasta, lote quando há) — **nunca a conversa** da sessão de origem (proposta §13.3) | ✅ |
| D-20 | Respondedor num motor sem saída estruturada | — | B-09, B-13 | 2026-12-06, no planejamento: **erro de validação** do workflow, não aviso (discovery 03, §10.13: "o respondedor só com saída estruturada nativa"). Responder por texto livre lido com expressão regular é exatamente a porta de injeção que o enum fecha | ✅ |

## F4 — Perfis

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-21 | Quantas recusas de plano pelo revisor antes do humano | — | B-18 | 2026-12-06, no planejamento: **`balanced` 2** (proposta §9.7) e **`autonomous` 3** — **diverge da proposta**, que deixava o `autonomous` só com o revisor. Sem teto, um agente e um revisor que discordam rodam para sempre; o princípio 10 da proposta exige teto | ✅ |
| D-22 | O que é "o respondedor discordar" de uma `needsDecision` no `autonomous` | — | B-19 | 2026-12-06, no planejamento: o respondedor escolhe uma opção **diferente** da `recommended` da nota de passagem, ou responde `unsure`. Concordando, a escolha vale e entra em `decisionsTaken`; discordando, vira decisão com as duas recomendações lado a lado | ✅ |
| D-23 | Onde moram os papéis dos respondedores dos perfis | — | B-17 | 2026-12-06, no planejamento: **no código do módulo `workflow`**, em inglês técnico — são prompt para o agente, não texto para humano, como o `DENIED_BY_RULE` do `PermissionAutoAnswer`. Sem nome de motor (`neutral:check`) | ✅ |

## F5 — Clientes

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-24 | Como a recomendação do respondedor aparece no card | — | B-21, B-23 | 2026-12-06, no planejamento: **acima das opções**, com o rótulo escolhido, o porquê e a confiança, e a opção recomendada pré-selecionada — o humano confirma com um toque ou muda (proposta §10.3, "um toque responde com a recomendada"). O porquê é texto do agente: mostrado como texto, nunca no push | ✅ |

## F6 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-25 | As fixtures do respondedor e do revisor: gravadas ou escritas à mão | se o gravador de fixtures (plano 24, F2) já grava um turno com saída estruturada, o que depende de como o [32](../32-workflow-engine/README.md) levar `structuredOutput` ao fake SDK | B-25 | 2026-12-12, decidida pelo usuário. O gap fechou no plano 34 (B-37): o gravador passa o `outputFormat` que o backend manda (`scripts/lib/workflow-recordings.mjs`), e `handoff-turn`, `review-turn` e `planner-turn` são gravações reais com `structured_output`. Fica: **gravadas** — entradas novas em `WORKFLOW_SCENARIOS`, com o schema do respondedor e do revisor, para a resposta válida e confiante, o `unsure`, a confiança baixa, e o revisor que aprova e que recusa. **Só a saída inválida é escrita à mão** (`handWritten: true`), como a `invalid-handoff-turn` do 34: o agente real não erra o schema de propósito | ✅ |
