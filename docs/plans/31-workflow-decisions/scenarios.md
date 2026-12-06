# Plano 31 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: a linha de decisões do [§20 da proposta](../../discovery/02-workflow-de-sessoes.md) — cada
tipo de pergunta, resposta pelo web e pelo app, a mesma decisão respondida nas duas telas no mesmo
instante, a mesma resposta repetida —, completada com o que o código mostrou: a projeção dos pedidos
de permissão (D-02), a cerca do aparelho que decide (D-06) e a assinatura por connection (D-03).

As seis dimensões têm cenário. Concorrência e idempotência são o centro do plano: a caixa é
justamente o lugar onde duas telas respondem a mesma coisa.

---

## Normas e contrato — B-01…B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas (backend/03, backend/05, 05-websocket-protocol, 04-errors-and-http, 02-i18n, web/03, mobile/04) existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | o guard gerado aceita uma decisão com 4 perguntas de 4 opções e recusa 5 perguntas, uma pergunta com 5 opções e um título acima do `maxLength`; o `kind` fora de `single`·`multi`·`confirm`·`text` é recusado pelo domínio (S-08) — o guard não confere enum, para um valor novo não quebrar um cliente antigo | fron | unit | — | B-02 | ✅ |
| S-03 | a decisão, as rotas e os frames `decision.*` saem iguais em TypeScript e Dart (`pnpm contracts:check`); os seis códigos novos estão no catálogo de erros das três pontas | eq | unit | — | B-02 | ✅ |
| S-04 | os frame types novos (`decision.follow`, `decision.unfollow`, `decision.opened`, `decision.answered`, `decision.superseded`) estão na lista do `test/unit/contracts-guards.spec.mjs` da raiz | eq | unit | — | B-02 | ✅ |
| S-05 | as chaves novas existem em `en` e `pt-BR` no backend (push), no web e no app, nenhuma órfã, nenhuma com nome de motor (`pnpm i18n:check`, `pnpm neutral:check`) | eq | unit | — | B-03 | ✅ |

## O domínio — B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-06 | uma decisão `single` de 3 opções, com a recomendação da pergunta apontando a 2ª, abre `open`, com as opções na ordem dada | eq | unit | — | B-04 | ✅ |
| S-07 | uma recomendação que aponta uma opção inexistente é recusada ao abrir | err | unit | `DecisionInvalidError` | B-04 | ✅ |
| S-08 | 1 e 4 perguntas abrem; 0 e 5 são recusadas. 2 e 4 opções abrem; 1 e 5 são recusadas (`confirm` e `text` não têm opções) | fron | unit | `DecisionInvalidError` | B-04 | ✅ |
| S-09 | resposta de escolha única com duas escolhas é recusada, e a decisão continua aberta | err | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-10 | `multi` com 0 escolhas é recusada; com todas as opções, aceita | fron | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-11 | `confirm` aceita só sim ou não; qualquer outro valor é recusado | eq | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-12 | `text` vazio depois de `trim` é recusado; com 20 000 caracteres é aceito; com 20 001, recusado — e o mesmo no texto de uma opção com `needsText` (D-23) | fron | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-13 | opção com `needsText` sem texto é recusada; com o `prefill` mantido sem edição, aceita, com o texto do `prefill` na resposta | eq | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-14 | "Outro" com texto é aceito numa pergunta com `allowOther`; numa sem, recusado | eq | unit | `DECISION_ANSWER_INVALID` | B-04 | ✅ |
| S-15 | a segunda resposta a uma decisão respondida devolve quem venceu, de onde e quando, e não muda nada | conc | unit | `DECISION_ALREADY_ANSWERED` | B-04 | ✅ |
| S-16 | `open → answered`, `open → superseded`, `open → cancelled` e `open → expired` são aceitas; qualquer seta saindo de um estado final é recusada | est | unit | `DECISION_GONE` | B-04 | ✅ |
| S-17 | prazo vencido com `onDeadline: recommended` → `answered` com a resposta recomendada e autor `deadline`; abrir `recommended` sem recomendação é recusado | est | unit | `DecisionInvalidError` | B-04 | ✅ |
| S-18 | prazo vencido com `onDeadline: stop` → `expired`, sem resposta | est | unit | — | B-04 | ✅ |
| S-19 | prazo no passado ao abrir é recusado; prazo a 1 min é aceito | fron | unit | `DecisionInvalidError` | B-04 | ✅ |
| S-99 | recomendação por pergunta (D-22): a da `single` aponta uma opção, a da `multi` um subconjunto, a da `confirm` sim ou não, a da `text` um texto; uma que não cabe no `kind` é recusada. `onDeadline: recommended` com 2 perguntas e só uma recomendada é recusado ao abrir; com as duas, o prazo responde as duas | fron | unit | `DecisionInvalidError` | B-04 | ✅ |

## Persistência — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-20 | abrir grava, e ler devolve igual: perguntas, recomendação, evidência, `sourceRef`, `blocks`, prazo | eq | integration | — | B-05 | ✅ |
| S-21 | responder grava `answer`, quem, de onde e quando numa transação; uma leitura concorrente vê a decisão antes ou depois, nunca pela metade | conc | integration | — | B-05 | ✅ |
| S-22 | duas respostas chegando ao banco ao mesmo tempo: uma grava (`UPDATE … WHERE status = 'open'`), a outra lê o vencedor | conc | integration | `DECISION_ALREADY_ANSWERED` | B-05 | ✅ |
| S-23 | retenção: respondida há 31 dias sem `runId` sai; há 29 fica; aberta nunca sai; com `runId` nunca sai por este job (D-12) | fron | integration | — | B-05, B-11 | ✅ |
| S-24 | a migration aplica num banco vazio e num banco com todas as anteriores | eq | integration | — | B-05 | ✅ |

## Abrir, retirar e responder — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-25 | `OpenDecision` com a mesma chave duas vezes devolve a mesma decisão e publica um `decision.opened` só | idem | integration | — | B-06 | ✅ |
| S-26 | `OpenDecision` grava e publica `decision.opened` no barramento, com a decisão | eq | integration | — | B-06 | ✅ |
| S-27 | uma resposta válida publica `decision.answered` com as respostas, o autor e a origem; quem abriu a recebe pela porta `DecisionEvents` | eq | integration | — | B-06 | ✅ |
| S-28 | responder decisão de outro usuário → 403; id inexistente → 404 | err | integration | `DECISION_NOT_OWNED`, `DECISION_NOT_FOUND` | B-06 | ✅ |
| S-29 | responder de um aparelho só registrado, não aprovado → 403, e a decisão continua aberta | err | integration | `DEVICE_NOT_REGISTERED` (o da cerca existente; `DEVICE_REVOKED` para aparelho revogado) | B-06 | ✅ |
| S-30 | retirar uma aberta → `superseded`, com evento; retirar uma respondida → nada muda, sem evento | est | integration | — | B-06 | ✅ |
| S-31 | responder uma retirada → 410 com o motivo | err | integration | `DECISION_GONE` | B-06 | ✅ |
| S-32 | o mesmo cliente reenviando a mesma resposta depois de reconectar → 409 com o próprio aparelho como vencedor, sem segundo evento | idem | integration | `DECISION_ALREADY_ANSWERED` | B-06 | ✅ |
| S-33 | lote com 3 válidas, 1 já respondida e 1 inválida → `200` com 3 respondidas e os 2 desfechos de erro por id | eq | integration | — | B-06 | ✅ |
| S-34 | lote vazio → 400; lote com 50 itens é aceito; com 51, 400; uma projetada no lote → desfecho `notAnswerableHere` daquele id | fron | integration | `INVALID_INPUT` | B-06 | ✅ |
| S-35 | marcar vista duas vezes mantém o primeiro `seenAt` | idem | integration | — | B-06 | ✅ |
| S-36 | a resposta vai para a trilha (`decision.answered`): quem, de que aparelho, de que endereço, a opção — sem o texto livre | eq | integration | — | B-06 | ✅ |
| S-100 | lote com uma decisão totalmente recomendada e uma com uma pergunta sem recomendação → a primeira respondida pela recomendação de cada pergunta, a segunda com o desfecho `notRecommended`, aberta e intocada (D-22) | eq | integration | — | B-06 | ✅ |

## A projeção dos pedidos de permissão — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-37 | uma pergunta pendente numa sessão do usuário aparece na lista como `source: question`, com a sessão, o prazo e o título do pedido | eq | integration | — | B-07 | ✅ |
| S-38 | um plano pendente aparece como `source: plan` | eq | integration | — | B-07 | ✅ |
| S-39 | uma permissão de ferramenta pendente aparece como `source: permission`, com o `kind` e o rótulo canônicos — nunca o nome da ferramenta nem o input cru | eq | integration | — | B-07 | ✅ |
| S-40 | o pedido pendente de outro usuário não aparece | err | integration | — | B-07 | ✅ |
| S-41 | o pedido resolvido sai da lista com `decision.answered`; o que venceu o prazo ou cuja sessão encerrou, com `decision.superseded` | est | integration | — | B-07 | ✅ |
| S-42 | responder pela rota uma decisão projetada → 409 com `params.route = 'permission.resolve'` | err | integration | `DECISION_NOT_ANSWERABLE_HERE` | B-07 | ✅ |
| S-43 | o pedido respondido pelo `permission.resolve` de uma connection anexada some da caixa de outra connection que só segue as decisões | conc | integration | — | B-07 | ✅ |
| S-44 | depois de um reinício do backend, a caixa não mostra pedido que morreu com o processo | est | integration | — | B-07 | ✅ |

## REST — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-45 | `GET /decisions?status=open` devolve na ordem da D-15 e da D-25 — `blocks: run`; depois as projetadas, pelo prazo mais curto, e as `blocks: item`, a mais antiga primeiro; depois o resto, a mais antiga primeiro | eq | integration | — | B-08 | ✅ |
| S-46 | paginação: 0 itens, 1 item, uma página cheia e uma página cheia + 1 (o `nextCursor` aparece e some) | fron | integration | — | B-08 | ✅ |
| S-47 | sem token → 401; `status` desconhecido → 400 | err | integration | `UNAUTHENTICATED`, `INVALID_INPUT` | B-08 | ✅ |
| S-48 | `GET /decisions/:id` de uma respondida devolve a resposta, quem, de onde e quando | eq | integration | — | B-08 | ✅ |
| S-49 | o log de I/O das rotas não leva título, contexto, texto livre nem respostas (`@OmitFromLog`); leva ids, estados e contagens | eq | integration | — | B-08 | ✅ |
| S-50 | `POST /decisions/:id/answer` com corpo fora do schema → 400 sem tocar a decisão | err | integration | `INVALID_INPUT` | B-08 | ✅ |
| S-101 | `POST /decisions/permission:<id>/seen` → `204` duas vezes, sem gravar nada e sem ler o registro de pedidos; o mesmo `204` para um pedido que não existe ou é de outro usuário (D-24) | idem | integration | — | B-08 | ✅ |

## A assinatura WebSocket — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-51 | `decision.follow` → a connection recebe `decision.opened`, `decision.answered` e `decision.superseded`, com `seq` próprio | eq | integration | — | B-09 | ✅ |
| S-52 | duas connections do mesmo usuário seguindo recebem o mesmo evento; a de outro usuário, nada | conc | integration | — | B-09 | ✅ |
| S-53 | a 5ª assinatura na mesma connection é recusada (o teto é 4, como o do `audit.follow`) | fron | integration | `RATE_LIMITED` | B-09 | ✅ |
| S-54 | `decision.unfollow` repetido → ack silencioso, sem erro | idem | integration | — | B-09 | ✅ |
| S-55 | a connection cai e a assinatura é liberada; nenhum evento é enviado depois | est | integration | — | B-09 | ✅ |
| S-56 | `decision.follow` antes de autenticar é recusado | err | integration | `UNAUTHENTICATED` | B-09 | ✅ |
| S-102 | uma connection que só segue as decisões não conta como observar a sessão: um pedido novo numa sessão que ninguém anexou gera o push de permissão, com a caixa aberta (D-26) | conc | integration | — | B-09 | ✅ |

## Push — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-57 | decisão aberta → um push por aparelho aprovado, com título e corpo genéricos no idioma do aparelho, `decisionId` no deep link e tag `decision:<id>` — sem título nem contexto da decisão | eq | integration | — | B-10 | ✅ |
| S-58 | decisão respondida, retirada ou vencida → o push é cancelado pela tag | est | integration | — | B-10 | ✅ |
| S-59 | decisão respondida antes de o push sair → nenhum push | conc | integration | — | B-10 | ✅ |
| S-60 | a mesma decisão aberta de novo pela mesma chave → nenhum segundo push | idem | integration | — | B-10 | ✅ |
| S-61 | uma pergunta de sessão gera só o push de pergunta que já existe; a projeção não manda outro | idem | integration | — | B-10 | ✅ |
| S-62 | usuário sem aparelho aprovado → nenhum push, e a decisão abre normalmente | eq | integration | — | B-10 | ✅ |

## Lembretes, prazos e retenção — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-63 | uma decisão que bloqueia e não foi vista recebe lembrete aos 30 min, 2 h e 8 h; vista, nenhum; sem `blocks`, nenhum | eq | integration | — | B-11 | ✅ |
| S-64 | aos 29 min 59 s não há lembrete, aos 30 min há; o job rodando duas vezes no mesmo degrau manda um só | fron | integration | — | B-11 | ✅ |
| S-65 | `RC_DECISION_REMINDERS` com duração ilegível recusa o boot com a mensagem do campo; ausente, vale o padrão | err | unit | erro de configuração | B-11 | ✅ |
| S-66 | prazo vencido com o backend desligado: ao subir, o job aplica o `onDeadline` uma vez | est | integration | — | B-11 | ✅ |
| S-67 | o job de prazo e uma resposta humana no mesmo instante → uma vence, e a outra lê o desfecho | conc | integration | `DECISION_ALREADY_ANSWERED` | B-11 | ✅ |

## Web — B-12…B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-68 | o serviço lê a lista, segue a assinatura e aplica `opened`/`answered`/`superseded` sem reler | eq | unit | — | B-12 | ✅ |
| S-69 | reconexão e foco relêem a lista pelo REST e refazem a assinatura; um evento com `seq` fora de ordem força a releitura | est | unit | — | B-12 | ✅ |
| S-70 | o componente não chama service nem api direto (lint de arquitetura do web) | eq | unit | — | B-12 | ✅ |
| S-71 | a caixa lista as decisões e as projetadas na ordem da D-15, e o contador da navegação mostra o total de abertas | eq | integration | — | B-13 | ✅ |
| S-72 | caixa vazia mostra o estado vazio, com a ajuda do que aparece ali | eq | integration | — | B-13 | ✅ |
| S-73 | o card `single` destaca a recomendada, com o porquê e a confiança; um clique nela e "Responder" envia | eq | integration | — | B-14 | ✅ |
| S-74 | a opção com `needsText` mostra o texto pré-preenchido, editável; com o texto apagado, "Responder" fica desabilitado | fron | integration | — | B-14 | ✅ |
| S-75 | com o foco no card, `2` escolhe a 2ª opção e `Enter` responde; com o foco fora, as teclas não fazem nada | eq | integration | — | B-14 | ✅ |
| S-76 | 409 ao responder → o card mostra "respondida por você, no celular, há 10 s" (ou por quem foi) | conc | integration | `DECISION_ALREADY_ANSWERED` | B-14 | ✅ |
| S-77 | 410 → o card mostra "retirada", com o motivo; erro de rede → o rascunho fica e o aviso aparece | err | integration | `DECISION_GONE` | B-14 | ✅ |
| S-78 | uma projetada de pergunta abre o card de pergunta que já existe; responder anexa a sessão e envia `permission.resolve` | eq | integration | — | B-14 | ✅ |
| S-103 | listar e mostrar a projetada não anexam sessão nenhuma; responder anexa, envia `permission.resolve` e desanexa — também quando a resposta falha (D-26) | est | integration | — | B-14 | ✅ |
| S-104 | o pedido vence entre o anexo e o envio → `410`, o card mostra "vencido" e a sessão é desanexada (D-26) | err | integration | `PERMISSION_REQUEST_EXPIRED` | B-14 | ✅ |
| S-79 | "Aceitar todas as recomendações" aparece só com duas ou mais abertas totalmente recomendadas (D-22), mostra a lista e pede confirmação; cancelar não envia nada | eq | integration | — | B-15 | ✅ |
| S-80 | `/decisions/:id` de uma aberta foca o card e marca vista; de uma respondida mostra o desfecho; de uma inexistente, a tela de não encontrada | eq | integration | `DECISION_NOT_FOUND` | B-15 | ✅ |

## Mobile — B-16…B-19

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-81 | o repositório lê a lista e a assinatura no app, com a mesma ordem do web | eq | unit | — | B-16 | ✅ |
| S-82 | a caixa no app mostra as decisões e o contador no menu | eq | integration | — | B-17 | ✅ |
| S-83 | o card do app: botões grandes, recomendada destacada, texto pré-preenchido editável, uma pergunta por passo | eq | integration | — | B-18 | ✅ |
| S-84 | o rascunho de uma decisão sobrevive a sair da tela e voltar | est | integration | — | B-18 | ✅ |
| S-85 | aparelho que não pode decidir vê o card só para leitura, com o motivo | err | integration | — | B-18 | ✅ |
| S-86 | uma projetada de permissão abre a tela da sessão com o card de permissão que já existe | eq | integration | — | B-18 | ✅ |
| S-87 | o toque no push abre a decisão; o app lê o estado antes de desenhar: aberta mostra o card, 409 mostra o desfecho, 410 mostra "retirada" | est | integration | — | B-19 | ✅ |
| S-88 | sem conexão ao responder → nada sai e o aviso aparece; ao reconectar, a caixa relê | err | integration | — | B-19 | ✅ |

## E2E — B-20…B-22

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-89 | web: uma decisão semeada aparece na caixa; respondida com a recomendada, sai da caixa e aparece na trilha | eq | e2e | — | B-20 | ⬜ |
| S-90 | web: a pergunta de uma sessão (fixture `question-turn`) aparece na caixa sem a sessão aberta; respondida pela caixa, o agente recebe as respostas | eq | e2e | — | B-20 | ⬜ |
| S-91 | web: o plano de uma sessão (fixture `plan-turn`) aparece na caixa e é aprovado por ela | eq | e2e | — | B-20 | ⬜ |
| S-92 | web, dois navegadores: a mesma decisão respondida num deles; o outro mostra "respondida por você" sem recarregar | conc | e2e | — | B-20 | ⬜ |
| S-93 | web: "aceitar todas as recomendações" responde as três decisões semeadas depois da confirmação | eq | e2e | — | B-20 | ⬜ |
| S-94 | web: a caixa passa no axe, com teclado só | eq | e2e | — | B-20 | ⬜ |
| S-95 | app: uma decisão semeada aparece e é respondida; a caixa do web a tira | conc | e2e | — | B-21 | ⬜ |
| S-96 | app: uma pergunta de sessão aparece na caixa do app e abre o card da sessão | eq | e2e | — | B-21 | ⬜ |
| S-97 | web: uma decisão com prazo de 1 min e `onDeadline: recommended` vence com a tela aberta, e o card passa para "respondida pelo prazo" | est | e2e | — | B-20 | ⬜ |
| S-98 | o `claude-panel-changes` e os specs de permissão e de perguntas existentes continuam verdes (a projeção não muda o fluxo da sessão) | eq | e2e | — | B-22 | ⬜ |
