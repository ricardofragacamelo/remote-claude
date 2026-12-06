# Plano 31 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Os IDs são deste plano. Quando a decisão vem da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md), a coluna **Resultado** cita
"proposta D-xx". As decididas no planejamento (2026-12-06) seguem a recomendação da proposta,
conferida contra o código; onde o código obrigou a divergir dela (D-02, D-03, D-07), a divergência
está dita na linha.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Onde mora a decisão: no módulo `workflow` ou num módulo do núcleo? | — | B-01, B-04 | 2026-12-06, no planejamento: **módulo `decision` do núcleo**, com a tabela `decisions`. A caixa é útil sem workflow nenhum (as perguntas, os planos e as permissões das sessões), e o `workflow` (planos 32 e 34) abre decisões por um caso de uso da `application`, sem que o `decision` o conheça — a seta vai do `workflow` para o `decision`, nunca o contrário ([backend/03](../../architecture/backend/03-modules.md)) | ✅ |
| D-02 | Pedidos de permissão pendentes (pergunta, plano, ferramenta) na caixa: cópia numa tabela ou projeção? | — | B-07, B-14, B-18 | 2026-12-06, no planejamento: **projeção**, lida do `PermissionRegistry` na hora, e **respondida pelo fluxo de permissão que já existe**: o cliente se anexa à sessão (`session.attach`) e responde com `permission.resolve`. O código obriga: o `ResolvePermissionUseCase` só aceita quem observa a sessão (`watchesSession`), e uma rota nova de resposta seria um segundo portão na cerca do produto. Uma cópia teria dois estados para o mesmo pedido — a proposta (§10.1) diz "o mesmo objeto"; aqui é a mesma **forma**, com duas origens | ✅ |
| D-03 | Como as decisões chegam às telas: evento para todas as connections do usuário, ou assinatura? | — | B-02, B-09 | 2026-12-06, no planejamento: **assinatura** — `decision.follow` / `decision.unfollow`, com `seq` próprio, no molde do `audit.follow` (plano 14). A proposta (§18) dizia "para **todas** as connections"; o protocolo não tem fan-out por usuário, só por sessão e por assinatura, e quem não está com a caixa ou o contador na tela não precisa do evento — relê pelo REST no foco e na reconexão, como a central de notificações | ✅ |
| D-04 | Que tipos de pergunta este plano entrega | — | B-02, B-04, B-14, B-18 | 2026-12-06, no planejamento: **`single`, `multi`, `confirm` e `text`**. `plan` é a projeção do pedido de plano (D-02), desenhada pelo card que já existe. `remediation` da proposta (§10.2) **não** é um tipo: é `single` com opções que pedem texto (`needsText`, `prefill`) — a mesma tela. `list` (a lista de lotes do planejador) entra no [plano 34](../34-workflow-chained-work/README.md), que é quem a produz; o contrato cresce lá | ✅ |
| D-05 | Conteúdo de decisão no push | — | B-03, B-10 | 2026-12-06, no planejamento: segue a proposta D-03 — **só metadado**. Chaves `push.decision.title` e `push.decision.body`, com a contagem de decisões abertas; o título e o contexto da decisão aparecem depois de abrir, na tela autenticada. O título de uma decisão pode ser texto do agente (uma pergunta, um diagnóstico) | ✅ |
| D-06 | Quem pode responder | — | B-06, B-08 | 2026-12-06, no planejamento: segue a proposta D-28 — **só o dono**, e só de um aparelho que pode decidir (`ResolveDeviceUseCase.ensureCanDecide`, a mesma cerca do `permission.resolve`). O navegador responde; aparelho só registrado, não | ✅ |
| D-07 | O que acontece quando alguém responde **pela rota** uma decisão projetada de permissão | — | B-02, B-08 | 2026-12-06, no planejamento: **`409 DECISION_NOT_ANSWERABLE_HERE`**, com `details[0].route = 'permission.resolve'` — o pedido é válido, o caminho é que é outro. A B-01 confere o status contra o [04-errors-and-http](../../architecture/shared/04-errors-and-http.md); se a norma disser outro, a linha muda com o efeito | ✅ |
| D-08 | Os códigos de erro novos | — | B-02 | 2026-12-06, no planejamento: `DECISION_NOT_FOUND` (404), `DECISION_NOT_OWNED` (403), `DECISION_ANSWER_INVALID` (422, o mesmo status do `PERMISSION_ANSWERS_INVALID`), `DECISION_ALREADY_ANSWERED` (409, com quem, de onde e quando em `details`), `DECISION_GONE` (410, retirada, cancelada ou vencida, com o motivo), `DECISION_NOT_ANSWERABLE_HERE` (409, D-07). O `409` confere com o [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): o `TRANSCRIPT_FOLLOW_LIVE_HERE` é o precedente de "o pedido é válido, o caminho é outro" | ✅ |
| D-22 | A recomendação de uma decisão com mais de uma pergunta | a §10.2 da proposta tem **uma** recomendação (`recommendation.option`) para até 4 perguntas: o lote e o `onDeadline: recommended` não sabem o que responder às outras | B-02, B-04, B-06, B-14, B-15, B-18 | 2026-12-06, nas perguntas dos gaps: **uma recomendação por pergunta** — `questions[].recommendation`, com `why` e `confidence`; a `single` e a `confirm` recomendam uma opção (ou sim/não), a `multi` um subconjunto, a `text` um texto. Não existe recomendação no nível da decisão. Uma decisão é **totalmente recomendada** quando todas as perguntas têm recomendação; só ela é respondida no lote (D-14; a outra volta com o desfecho `notRecommended`, intocada) e só ela pode abrir com `onDeadline: recommended` (D-09) — a parcialmente recomendada com `recommended` é recusada ao abrir | ✅ |
| D-23 | O limite da resposta de texto (`text` e o texto de uma opção com `needsText`) | a B-04 dizia "acima do teto" sem dar o valor | B-02, B-04 | 2026-12-06, nas perguntas dos gaps: **20 000 caracteres**, numa constante própria do domínio `decision` — não o `QUESTION_LIMITS.other` (2 000) do plano 24. Uma remediação traz um diagnóstico pré-preenchido para editar, e 2 000 o cortaria; 20 000 é o mesmo teto do `preview`. Medido depois do `trim`, como o vazio | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Prazo padrão de uma decisão | — | B-04, B-11 | 2026-12-06, no planejamento: segue a proposta D-24 — **nenhum**. Prazo explícito existe (`deadline` + `onDeadline: recommended \| stop`); `recommended` sem recomendação é recusado ao abrir. Vencido o prazo, `recommended` responde com a recomendação (autor `deadline`) e `stop` deixa a decisão `expired` — quem a abriu decide o que fazer | ✅ |
| D-10 | Lembretes | — | B-11 | 2026-12-06, no planejamento: segue a proposta §10.4 — **30 min, 2 h e 8 h**, configuráveis por `RC_DECISION_REMINDERS` (lista de durações), só para decisão que **bloqueia** algo (`blocks` presente) e ainda **não vista**. Um degrau nunca dispara duas vezes, mesmo com o job reiniciado: o degrau enviado é gravado | ✅ |
| D-11 | O que é "vista" | — | B-06, B-11 | 2026-12-06, no planejamento: `seenAt`, gravado quando um cliente abre a decisão (`POST /decisions/:id/seen`, idempotente). Abrir a caixa não marca todas: só a decisão aberta na tela ou focada pelo deep link | ✅ |
| D-12 | Retenção das decisões respondidas | — | B-05, B-11 | 2026-12-06, no planejamento: **30 dias** depois de respondida, retirada ou vencida, como a central de notificações — **exceto** a que pertence a uma execução de workflow (`sourceRef.runId` presente), que sai junto com a execução, pela retenção das execuções — o job é do [plano 33](../33-workflow-run-exchange/README.md); o [32](../32-workflow-engine/README.md) só valida o `runs.keep`. Aberta nunca sai | ✅ |
| D-13 | Push e decisão: quando sai, quando é cancelado | — | B-10 | 2026-12-06, no planejamento: **um push por decisão aberta**, para todos os aparelhos aprovados, tag `decision:<id>`; cancelado pela tag quando ela é respondida, retirada ou vence. A regra "não notifica se alguém observa a sessão" não se aplica: decisão não é de uma sessão. A decisão **projetada** não gera push: o push de permissão que já existe continua o único (D-02) | ✅ |
| D-14 | Lote de respostas (`answer-batch`) | — | B-06, B-08, B-15 | 2026-12-06, no planejamento: **cada item é independente** — a resposta é `200` com o desfecho de cada id (respondida, já respondida, inválida, retirada). Tudo-ou-nada travaria uma rodada de pré-voo inteira por uma decisão que outra tela respondeu um segundo antes. Teto de 50 itens; projetadas não entram em lote | ✅ |
| D-15 | Ordem da caixa | — | B-08, B-13, B-17 | 2026-12-06, no planejamento: segue a proposta §10.3 — primeiro o que bloqueia uma execução (`blocks: run`), depois um item (`blocks: item`), depois o resto; dentro de cada grupo, a mais antiga primeiro. As projetadas de permissão entram no grupo do meio (seguram uma sessão), ordenadas pelo prazo mais curto — **antes** das `blocks: item` ([D-25](#f1--backend)) | ✅ |
| D-16 | Repetição da mesma resposta (reenvio depois de reconexão) | — | B-06, B-08 | 2026-12-06, no planejamento: **`409 DECISION_ALREADY_ANSWERED`** com quem venceu — nunca um segundo evento. O cliente que lê no `details` o próprio aparelho trata como sucesso. É a regra "a primeira resposta vence" do `PermissionRequest`, sem um terceiro estado | ✅ |
| D-24 | `POST /decisions/:id/seen` numa decisão projetada (`permission:<requestId>`) | a projetada não tem linha no banco e nunca gera lembrete; a D-11 não dizia o que a rota faz com ela | B-06, B-08 | 2026-12-06, nas perguntas dos gaps: **`204` sem efeito e sem consulta** — não grava nada e não lê o registro de pedidos, então não revela se o pedido existe nem de quem é. O cliente marca vista sem saber que a decisão é projetada, como a B-12 manda: o componente nunca sabe que o caminho é outro | ✅ |
| D-25 | A ordem dentro do grupo do meio, onde as projetadas (por prazo) e as `blocks: item` (por idade) se encontram | a D-15 dava um critério para cada uma e nenhum para as duas juntas | B-08, B-13, B-17 | 2026-12-06, nas perguntas dos gaps: **as projetadas primeiro**, pelo prazo mais curto; depois as `blocks: item`, a mais antiga primeiro. Um pedido de permissão vence sozinho e nega por padrão — é o mais urgente do grupo | ✅ |

## F2 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-17 | Onde fica a caixa no web | — | B-13, B-15 | 2026-12-06, no planejamento: rota **`/decisions`** e `/decisions/:id` (deep link), com uma entrada na navegação global e o contador de abertas nela. O cartão da sessão continua mostrando o pedido da sessão como hoje; a caixa é a visão de todas | ✅ |
| D-18 | Atalhos de teclado | — | B-14 | 2026-12-06, no planejamento: números escolhem a opção e `Enter` responde **só com o foco dentro do card** — atalho global numa lista de decisões responderia a decisão errada | ✅ |
| D-26 | Quando a caixa do web anexa a sessão de uma projetada | responder pelo `permission.resolve` exige a sessão anexada (D-02), e o `NotifyPermissionUseCase` **não manda push** quando alguém observa a sessão (`audience.isWatching`): uma caixa anexada a todas as sessões com pedido calaria o celular para os pedidos novos delas | B-12, B-14 | 2026-12-06, nas perguntas dos gaps: **anexa só ao responder** — o clique em responder anexa a sessão, envia o `permission.resolve` e desanexa em seguida, inclusive quando a resposta falha. Listar e mostrar o card não anexam nada, e o `decision.follow` não conta como observar a sessão. O pedido que vence entre o anexo e o envio volta `410 PERMISSION_REQUEST_EXPIRED`, e o card mostra "vencido" | ✅ |

## F3 — Mobile

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-19 | Onde fica a caixa no app | — | B-17 | 2026-12-06, nas perguntas dos gaps: **entrada no menu lateral do [plano 30](../30-mobile-side-menu/README.md), sem esperar o plano fechar**, com o contador também no ☰ da barra; o toque no push de decisão abre a decisão direto. O menu já está no código (a F0 do 30 está ✅); o que falta ao 30 é só o E2E (F1), parado pelo portão 7 instável. Se o E2E do 30 mudar o menu, a B-17 acompanha | ✅ |
| D-20 | O toque no push de **permissão** abre a caixa ou a sessão? | — | B-18 | 2026-12-06, no planejamento: **a sessão, como hoje**. A caixa é para ver tudo; o push é de um pedido, e o card certo é o da sessão | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-21 | Como o e2e cria uma decisão `explicit`, sem workflow nenhum que a abra | — | B-20, B-21 | 2026-12-06, no planejamento: **semeada no banco pela fixture**, como a trilha do plano 14 (`e2e/fixtures/retention.ts` grava direto no Postgres). Nenhuma rota de teste no produto. O evento `decision.opened` de uma decisão semeada não existe — a tela a vê pela releitura; o ao vivo é provado pelas projetadas (pergunta e plano das fixtures do SDK falso) e pela resposta de outro cliente | ✅ |
