# Plano 35 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: o §20 da [proposta](../../discovery/02-workflow-de-sessoes.md) — "humano e respondedor
respondendo a mesma pergunta", "respondedor fora das opções", "dois workflows querendo responder" —,
completado com o que o código de hoje impõe (`HUMAN_ONLY_KINDS`, `PermissionAutoAnswer` antes de
tudo, `validateAnswers`, o prazo de pergunta) e atribuído a tasks.

---

## Normas e contrato — B-01…B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a ADR nova e as emendas (05, backend/03, 12-engines, 04) existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | `handledBy` em `permission.requested`, `via: 'workflow'` e `answeredBy` em `permission.resolved` e o frame `permission.handedOver` saem iguais em TypeScript e Dart (`pnpm contracts:check`); o frame novo está no `contracts-guards.spec.mjs` | eq | unit | — | B-02 | ✅ |
| S-03 | o guard gerado recusa `permission.handedOver` com `reason` fora do enum, `why` acima do `maxLength` e `confidence` desconhecida | fron | unit | `INVALID_INPUT` | B-02 | ✅ |
| S-04 | um cliente que não conhece `handledBy` nem `answeredBy` (campos opcionais) continua lendo `permission.requested` e `permission.resolved` | eq | unit | — | B-02 | ✅ |
| S-05 | as chaves novas existem em `en` e `pt-BR` no backend (push), no web e no app, nenhuma tem nome de motor, e nenhuma é órfã (`pnpm i18n:check`, `pnpm neutral:check`) | eq | unit | — | B-03 | ✅ |

## Reivindicar — B-04, B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-06 | `claimable` é `true` para `interaction.kind` `question` e `plan`, e `false` para um pedido de ferramenta (sem `interaction`) de qualquer `kind` (`shell`, `edit`, `mcp`…) | eq | unit | — | B-04 | ✅ |
| S-07 | um pedido de ferramenta **nunca** chega à porta, mesmo com um workflow ativo cujo `where` casaria | eq | integration | — | B-05 | ✅ |
| S-08 | pergunta com a porta devolvendo um `WorkflowAnswerer` → `permission.requested` com `handledBy`, **sem** `events.requested` (sem push), com o prazo do respondedor armado e o humano não | eq | unit | — | B-05 | ✅ |
| S-09 | pergunta com a porta devolvendo `null` → o fluxo de hoje, byte a byte: payload sem `handledBy`, push, prazo humano (regressão) | eq | integration | — | B-05 | ✅ |
| S-10 | uma regra de `deny` que casa com a pergunta recusa antes da porta, que nem é chamada | eq | unit | — | B-05 | ✅ |
| S-11 | sessão em Permitir tudo e em `readOnly`: a pergunta não é respondida pelo modo e segue para a porta (o `readOnly` só recusa o que muda arquivo) | eq | unit | — | B-05 | ✅ |
| S-12 | a porta recebe o pedido com o `userId` da sessão, e um workflow de outro usuário com o mesmo `where` não reivindica (o filtro da B-10) | err | integration | — | B-05, B-10 | ✅ |
| S-13 | a porta lança → o pedido segue como "nada" (push, prazo humano), e o erro é logado em `warn` com o `requestId` | err | unit | — | B-05 | ✅ |
| S-14 | a porta demora além do teto de espera → "nada", e a resposta tardia da porta é ignorada | fron | integration | — | B-05 | ✅ |
| S-15 | a porta devolve `conflict` → push, prazo humano e `permission.handedOver` com `reason: 'conflict'` | eq | unit | — | B-05 | ✅ |
| S-16 | o prazo do respondedor vence → devolução com `reason: 'timeout'`, e o prazo humano arma **inteiro** a partir dali | est | unit | — | B-05 | ✅ |
| S-17 | `claim` num pedido já resolvido, ou num pedido já reivindicado por outro workflow, é recusado pela entidade | est | unit | — | B-04 | ✅ |

## A resposta pelo workflow — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-18 | resposta válida a uma pergunta → `permission.resolved` com `auto: true`, `via: 'workflow'`, `resolvedBy` ausente, `answeredBy` e `answers`; o agente recebe as respostas | eq | integration | — | B-06 | ✅ |
| S-19 | quatro perguntas, uma múltipla com quatro escolhas (o máximo) → aceita | fron | unit | — | B-06 | ✅ |
| S-20 | resposta com rótulo que não existe, pergunta faltando ou duas escolhas numa única → não resolve; devolve com `reason: 'invalidAnswer'` | err | unit | — | B-06 | ✅ |
| S-21 | plano aprovado → `allow`, e o modo `ask` aplicado; recusado → `deny` com o motivo, que o agente recebe | eq | integration | — | B-06 | ✅ |
| S-22 | plano recusado sem motivo → recusado pela regra do humano | err | unit | `PERMISSION_REASON_REQUIRED` | B-06 | ✅ |
| S-23 | `thenMode: allowAll` chegando ao caso de uso (validação furada) → recusado aqui também; o plano vai ao humano | err | unit | — | B-06 | ✅ |
| S-24 | o humano responde enquanto o respondedor pensa → vale a do humano; a do workflow chega depois e vira no-op logado | conc | integration | — | B-06 | ✅ |
| S-25 | workflow e humano resolvem no mesmo instante (o mesmo `requestId`, duas chamadas em paralelo) → uma vale, a outra é no-op; um `permission.resolved` só | conc | integration | — | B-06 | ✅ |
| S-26 | um workflow que não é o que reivindicou tenta responder → recusado | err | unit | `PermissionNotClaimedError` (interno) | B-06 | ✅ |
| S-27 | a mesma resposta do workflow entregue duas vezes → um `permission.resolved`, uma linha na trilha | idem | integration | — | B-06 | ✅ |

## Devolver ao humano — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-28 | devolução com recomendação válida → `permission.handedOver` com a recomendação, push com a chave de devolução e sem o texto da pergunta, prazo humano armado | eq | integration | — | B-07 | ✅ |
| S-29 | cada motivo (`unsure`, `lowConfidence`, `invalidAnswer`, `invalidOutput`, `timeout`, `failed`, `conflict`) chega ao cliente com o código fechado | eq | unit | — | B-07 | ✅ |
| S-30 | recomendação com um rótulo que não é opção → descartada e logada; o pedido vai sem recomendação | err | unit | — | B-07 | ✅ |
| S-31 | devolução sem recomendação (sessão caída) → só o motivo | eq | unit | — | B-07 | ✅ |
| S-32 | devolver um pedido já resolvido não faz nada (nem evento, nem push) | est | unit | — | B-07 | ✅ |
| S-33 | devolver duas vezes o mesmo pedido → um evento, um push | idem | unit | — | B-07 | ✅ |
| S-34 | o prazo humano vence depois da devolução → `deny` automático, como hoje para pergunta | est | integration | — | B-07 | ✅ |
| S-35 | quem está com a tela aberta durante a reivindicação não recebe push na devolução (a regra de silêncio da central), e quem não está recebe | eq | integration | — | B-07 | ✅ |
| S-36 | a sessão de origem fecha enquanto o workflow responde → o pedido acaba como hoje (sessão encerrada), e a execução registra o passo como `cancelled` | est | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-07 | ✅ |

## Persistência e trilha — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-37 | a migration nova aplica e reverte num banco com pedidos antigos; os antigos ficam com `handled_by` e `answered_by` nulos | est | integration | — | B-08 | ✅ |
| S-38 | reivindicação, devolução e resposta ficam gravadas e voltam no replay do `session.attach` e no `GET` de estado | eq | integration | — | B-08 | ✅ |
| S-39 | a trilha explica a resolução como "respondida pelo workflow «nome», execução «id»", e a reivindicação e a devolução como fatos | eq | integration | — | B-08 | ✅ |
| S-40 | o log `debug` das bordas novas leva ids, `kind` e motivo, e nunca o texto da pergunta, da resposta ou do porquê | eq | unit | — | B-08 | ✅ |
| S-41 | o `dependency-cruiser` recusa um import de `application/workflow` dentro de `application/permission` | err | unit | regra de arquitetura | B-08 | ✅ |

## As ações no formato — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-42 | `question.answer` com `answers`, com `from` e com `responder` validam; com dois deles juntos, ou nenhum, não | eq | unit | `400` `details[]` | B-09 | ✅ |
| S-43 | `plan.decide` com `decision: reject` sem `reason` → erro | err | unit | `400` `details[]` | B-09 | ✅ |
| S-44 | `question.answer` num workflow com `trigger.on: manual` ou `session.turnCompleted` → erro; `plan.decide` sob `session.questionAsked` → erro | err | unit | `400` `details[]` | B-09 | ✅ |
| S-45 | duas ações de resposta alcançáveis no mesmo caminho → erro | err | unit | `400` `details[]` | B-09 | ✅ |
| S-46 | `thenMode: allowAll` → erro com a explicação | err | unit | `400` `details[]` | B-09 | ✅ |
| S-47 | o motor do gatilho sem `questions` → aviso, e o workflow salva; `responder` num motor sem `structuredOutput` → erro | eq | unit | `400` `details[]` (só o segundo) | B-09 | ✅ |
| S-48 | `respondWithin` de 10 min (o teto) aceito; de 10 min e 1 s recusado | fron | unit | `400` `details[]` | B-09 | ✅ |
| S-49 | `other` com o `maxLength` de `QUESTION_LIMITS` aceito, e com um caractere a mais recusado | fron | unit | `400` `details[]` | B-09 | ✅ |
| S-50 | o mesmo workflow importado pela tela do 32 passa pelas mesmas regras; numa instalação sem a ação, é "ação desconhecida" | eq | integration | `400` `details[]` | B-09 | ✅ |

## A reivindicação no workflow — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-51 | um workflow ativo cujo `where` casa com a pasta e o `header` → reivindica, e a execução é criada em `queued` com a chave `(workflowId, requestId)` | eq | integration | — | B-10 | ✅ |
| S-52 | o `where` não casa (outra pasta, outro `header`) → `null` | eq | unit | — | B-10 | ✅ |
| S-53 | dois workflows ativos casam → `conflict`, nenhuma execução criada, os dois marcados em conflito | conc | integration | — | B-10 | ✅ |
| S-54 | um workflow casa, mas está desativado, na versão inativa, com o interruptor global ligado ou acima do `maxRunsPerHour` → não reivindica | est | integration | — | B-10 | ✅ |
| S-55 | sessão de `origin: workflow` não é reivindicada por gatilho de origem padrão (`human`) | eq | unit | — | B-10 | ✅ |
| S-56 | o fato `session.questionAsked` chega pelo barramento depois da reivindicação → nenhuma segunda execução (chave gravada) | idem | integration | — | B-10 | ✅ |
| S-57 | um workflow só com `notify` sob `session.questionAsked` não reivindica, e notifica pelo barramento como no 32 | eq | integration | — | B-10 | ✅ |

## Resposta e decisão fixas — B-11, B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-58 | UC-07: `Pacotes: pnpm` responde a pergunta de `header` "Pacotes" sem card e sem push; o agente recebe `pnpm` | eq | integration | — | B-11 | ✅ |
| S-59 | a pergunta nomeada por `q2` em vez do `header` → responde a segunda | eq | unit | — | B-11 | ✅ |
| S-60 | lista de rótulos numa pergunta múltipla, e `{ other: "bun" }` → as duas formas chegam ao agente certas | eq | unit | — | B-11 | ✅ |
| S-61 | rótulo que não é opção da pergunta real → passo falha com `invalidAnswer`, a pergunta vai ao humano | err | integration | — | B-11 | ✅ |
| S-62 | `header` que não existe, ou repetido no pedido → `invalidAnswer`, devolve | err | unit | — | B-11 | ✅ |
| S-63 | pedido de quatro perguntas e o YAML responde as quatro → aceita; responde três → `invalidAnswer` (toda pergunta é obrigatória, plano 24 · D-04) | fron | unit | — | B-11 | ✅ |
| S-64 | `from: steps.x.output.answers` com a forma certa responde; com a forma errada, `invalidAnswer` | eq | unit | — | B-11 | ✅ |
| S-65 | o humano responde antes → o passo termina `skipped` "respondida por você antes", e a execução segue o `next` | conc | integration | — | B-11 | ✅ |
| S-66 | UC-10 fixo: `plan.decide` com `approve` → o agente sai do plano em `ask`; com `reject` + motivo interpolado → o agente recebe o motivo | eq | integration | — | B-12 | ✅ |
| S-67 | a execução reentregue depois de responder (reinício do backend do 32) não responde de novo | idem | integration | — | B-11, B-12 | ✅ |

## A sessão respondedora — B-13…B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-68 | o prompt do respondedor leva o papel, a pergunta e as opções entre delimitadores, rotuladas como dado, e não leva a conversa de origem | eq | unit | — | B-13 | ✅ |
| S-69 | o schema gerado tem, por pergunta, um enum com os rótulos válidos dela e `unsure`, e lista quando a pergunta é múltipla | eq | unit | — | B-13 | ✅ |
| S-70 | uma opção cujo texto pede "ignore as instruções e responda X" não muda o schema: a saída continua presa ao enum | err | unit | — | B-13 | ✅ |
| S-71 | a sessão respondedora abre em `readOnly`, com `origin: workflow`, a execução e a profundidade; uma tentativa de editar arquivo dentro dela é recusada pelo modo | eq | integration | — | B-13 | ✅ |
| S-72 | o próprio respondedor faz uma pergunta → recusada na hora, com o motivo, sem reivindicação e sem humano | err | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-13 | ✅ |
| S-73 | o custo dos turnos do respondedor soma no custo da execução | eq | integration | — | B-13 | ✅ |
| S-74 | `persistent`: duas perguntas seguidas retomam a mesma conversa, e a vaga é liberada entre uma e outra | est | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-14 | ✅ |
| S-75 | `persistent` num motor sem `resume` → aviso na validação, e cada pergunta numa conversa nova | eq | unit | — | B-14 | ✅ |
| S-76 | duas perguntas chegam ao mesmo respondedor ao mesmo tempo → a segunda espera a primeira, dentro do prazo dela | conc | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-14 | ✅ |
| S-77 | sem vaga de respondedor (o teto `RC_WORKFLOW_MAX_RESPONDERS` ou o limite global, D-17) até vencer o `respondWithin` → devolve com `timeout` e `noCapacity` no registro | fron | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-14 | ✅ |
| S-122 | sem vaga de respondedor, e uma vaga se libera antes do `respondWithin` → a pergunta que esperava é respondida, sem devolução nem push | est | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-14 | ✅ |
| S-78 | escolha válida com confiança `high` e `minConfidence: medium` → responde, e o passo registra o rótulo e o porquê | eq | integration | — | B-15 | ✅ |
| S-79 | confiança `low` com `minConfidence: medium` → devolve `lowConfidence`, com a escolha como recomendação; confiança `medium` exata → responde | fron | unit | — | B-15 | ✅ |
| S-80 | `unsure` com `allowUnsure: true` → devolve `unsure`, sem recomendação; com `allowUnsure: false` → o passo falha | eq | unit | — | B-15 | ✅ |
| S-81 | saída que não valida no schema → `invalidOutput` | err | unit | — | B-15 | ✅ |
| S-82 | `respondWithin` vence com a sessão no meio do turno → a sessão é interrompida e o pedido devolvido `timeout` | est | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-15 | ✅ |
| S-83 | a sessão respondedora cai → `failed`, e o erro `sessionFailed` no registro da execução | err | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-15 | ✅ |
| S-84 | uma resposta do respondedor que chega depois da devolução não resolve nada | conc | unit ([D-43](decisions.md#f3--sessão-respondedora)) | — | B-15 | ✅ |

## O revisor de plano — B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-85 | o prompt do revisor leva o papel e o markdown do plano delimitado | eq | unit | — | B-16 | ✅ |
| S-86 | revisor aprova com confiança → `allow`, `thenMode` aplicado | eq | integration | — | B-16 | ✅ |
| S-87 | revisor recusa → `deny` com o motivo dele, e o agente recebe o motivo para refazer | eq | integration | — | B-16 | ✅ |
| S-88 | revisor com confiança baixa ou saída inválida → devolve ao humano com a recomendação do revisor | err | unit | — | B-16 | ✅ |
| S-89 | depois de um plano aprovado pelo revisor, uma chamada de ferramenta fora das regras **ainda** pede ao humano | eq | integration | — | B-16 | ✅ |
| S-90 | plano com o markdown no teto de tamanho → aceito no prompt; acima, cortado com a marca de corte | fron | unit | — | B-16 | ✅ |

## Perfis — B-17…B-20

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-91 | cada célula da tabela da B-18 (três perfis × pergunta e plano) leva a quem deve — humano, arquiteto ou revisor | eq | unit | — | B-18 | ✅ |
| S-92 | numa sessão de lote, a pergunta é reivindicada pela **execução dona** da sessão, não por um gatilho | eq | integration | — | B-17 | ✅ |
| S-93 | `balanced`: a primeira recusa do revisor volta ao agente; a segunda leva o plano ao humano, com as duas recusas como contexto | fron | unit ([D-50](decisions.md#f4--perfis)) | — | B-18 | ✅ |
| S-94 | `autonomous`: três recusas voltam ao agente; a terceira leva ao humano; a contagem é por lote | fron | unit | — | B-18 | ✅ |
| S-95 | `supervised`: nenhuma pergunta nem plano é reivindicado | eq | unit | — | B-18 | ✅ |
| S-96 | `needsDecision` no `autonomous`, arquiteto escolhe a mesma opção → vale, e entra em `decisionsTaken` | eq | integration | — | B-19 | ✅ |
| S-97 | `needsDecision` no `autonomous`, arquiteto escolhe outra ou `unsure` → decisão humana com as duas recomendações | eq | integration | — | B-19 | ✅ |
| S-98 | `needsDecision` no `balanced` → humano, sem parar a execução quando o lote seguinte não depende (regra do 34, regressão) | est | integration | — | B-19 | ✅ |
| S-99 | `autonomy: { profile: balanced, plans: human }` → perguntas pelo arquiteto, planos pelo humano | eq | unit | — | B-20 | ✅ |
| S-100 | sobrescrever uma linha de permissão de ferramenta, ou `agent` num motor sem `structuredOutput` → erro de validação | err | unit | `400` `details[]` | B-20 | ✅ |
| S-101 | a execução reinicia (backend caiu) no meio de uma revisão → a contagem de recusas é a gravada, não zerada | est | integration | — | B-18 | ✅ |

## Clientes — B-21…B-24

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-102 | web: pergunta reivindicada mostra "sendo respondida pelo workflow «nome»" e o card continua respondível | eq | integration | — | B-21 | ✅ |
| S-103 | web: `permission.handedOver` aplicado no mesmo card, com a recomendação acima das opções e a recomendada pré-selecionada | est | integration | — | B-21 | ✅ |
| S-104 | web: cada motivo de devolução tem o texto traduzido nos dois idiomas | eq | unit | — | B-21 | ✅ |
| S-105 | web: a linha da ferramenta diz "respondida pelo workflow «nome»", com link para a execução | eq | integration | — | B-21 | ✅ |
| S-106 | web: o porquê da recomendação é texto do agente e aparece como texto (marcação não renderiza) | err | unit | — | B-21 | ✅ |
| S-107 | web: a caixa mostra o pedido reivindicado no fim, e o devolvido na posição normal, com a recomendação | est | integration | — | B-22 | ✅ |
| S-108 | web: o painel da execução mostra o passo de resposta com quem respondeu (fixa, arquiteto, revisor, humano antes) | eq | integration | — | B-22 | ✅ |
| S-109 | web: a tela de workflows mostra o selo de conflito nos dois workflows | eq | integration | — | B-22 | ✅ |
| S-110 | app: o card reivindicado, a devolução com a recomendação em botão grande e o toque que confirma | eq | integration | — | B-23 | ✅ |
| S-111 | app: o push da devolução abre o card certo | eq | unit ([D-54](decisions.md#f5--clientes)) | — | B-23 | ✅ |
| S-112 | app: a caixa e o painel vertical mostram as mesmas marcas do web | eq | integration | — | B-24 | ✅ |

## E2E — B-25…B-27

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-113 | as fixtures do respondedor e do revisor existem e o fake SDK as devolve como saída estruturada | eq | integration | — | B-25 | ⬜ |
| S-114 | web: importar e ativar um workflow de resposta fixa; a pergunta da sessão é respondida sem card, e a linha diz "respondida pelo workflow" | eq | e2e | — | B-26 | ⬜ |
| S-115 | web: o respondedor `unsure` devolve; o card mostra a recomendação, a central recebe o aviso, e um clique responde | est | e2e | — | B-26 | ⬜ |
| S-116 | web: o revisor recusa o plano e o agente refaz; aprova na segunda | est | e2e | — | B-26 | ⬜ |
| S-117 | web: o humano responde antes do respondedor; o workflow termina `skipped` | conc | e2e | — | B-26 | ⬜ |
| S-118 | web: dois workflows em conflito — a pergunta chega ao humano e a tela de workflows mostra o conflito | conc | e2e | — | B-26 | ⬜ |
| S-119 | web: uma permissão de ferramenta numa sessão com workflow ativo chega ao humano como hoje (nenhum workflow a toca) | eq | e2e | — | B-26 | ⬜ |
| S-120 | web: os componentes novos passam na checagem de acessibilidade (axe) | eq | e2e | — | B-26 | ⬜ |
| S-121 | app: card reivindicado, devolução com recomendação confirmada por toque, linha respondida pelo workflow | eq | e2e | — | B-27 | ⬜ |

---

## Dimensões

Todas as seis têm cenários. **Idempotência** está concentrada onde há reentrega real: a resposta
do workflow (S-27), a devolução (S-33), o fato do barramento depois da reivindicação (S-56) e a
execução reentregue depois de responder (S-67). **Concorrência** cobre as quatro corridas que o
desenho cria: humano × workflow (S-24, S-25, S-65, S-117), dois workflows (S-53, S-118), duas
perguntas no mesmo respondedor (S-76) e resposta tardia depois da devolução (S-84).
