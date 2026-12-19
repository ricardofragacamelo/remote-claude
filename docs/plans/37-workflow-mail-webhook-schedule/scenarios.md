# Plano 37 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as linhas de email, webhook, agendamento e `deliveryFailed` da
[proposta §20](../../discovery/02-workflow-de-sessoes.md) (SMTP fora do ar; `email.send` e commit não
duplicam pela chave `execução + lote + passo + visita`; agendamento com o backend desligado),
completadas com o endurecimento do webhook, o horário de verão e o endereço verificado, e atribuídas
a tasks. As seis dimensões têm cenário em cada fase de backend; nas fases de cliente, `conc` e
`idem` vêm do backend (o cliente não decide entrega nem disparo) e estão cobertas lá.

---

## Normas e contrato — B-01…B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas (03-modules, 04-errors-and-http, 05-websocket-protocol, 08-authentication) e a ADR nova existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | o bloco `schedule`, o `deliveryFailed`, a remediação `ignoreAndContinue`, `mail-status` e `webhook-allowlist` saem iguais em TypeScript e Dart (`pnpm contracts:check`) | eq | unit | — | B-02 | ✅ |
| S-03 | o guard gerado recusa `webhook-allowlist` com os cabeçalhos levando valor (um mapa nome → valor, no lugar da lista de nomes — [D-25](decisions.md#f0--normas-e-contrato)), `missed[]` acima do teto de 20 e `cron` acima do `maxLength` | fron | unit | `INVALID_INPUT` | B-02 | ✅ |
| S-04 | cada variável nova (`RC_MAIL_*`, `RC_WEBHOOK_*`, `RC_WORKFLOW_SCHEDULE_TICK_MS`) tem comentário no `.env.example` e entrada no catálogo gerado (o teste de unidade da raiz), e aparece na seção "Variáveis de ambiente" no grupo "Email e webhooks" (o intervalo do agendamento, no grupo Workflows — [D-27](decisions.md#f0--normas-e-contrato)), com a classe e os três textos em `en` e `pt-BR` (os testes do catálogo do backend e o i18n do web — regra 14, [D-22](decisions.md#f0--normas-e-contrato)) | eq | unit | — | B-03 | ✅ |

## O endereço verificado — B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-05 | a primeira requisição autenticada de um usuário grava o endereço do token com `verified_by: identity-provider` | eq | integration | — | B-04 | ✅ |
| S-06 | cem requisições com o mesmo endereço fazem uma escrita só no banco | idem | integration | — | B-04 | ✅ |
| S-07 | o token passa a trazer outro endereço: `current` devolve o novo, e o antigo deixa de ser destinatário válido | est | unit | — | B-04 | ✅ |
| S-08 | duas requisições simultâneas do mesmo usuário com endereços diferentes terminam com o do token de `iat` mais recente | conc | integration | — | B-04 | ✅ |
| S-09 | o log `debug` do registro traz o `userId` e um hash curto, e nunca o endereço | eq | unit | — | B-04 | ✅ |
| S-10 | usuário que nunca se autenticou desde a migration: `current` é nenhum, e `GET /mail/status` diz "sem endereço" | err | integration | — | B-04 | ✅ |

## `MailSender` e SMTP — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-11 | sem `RC_MAIL_SMTP_HOST`, o backend sobe, e enviar responde `SERVICE_UNAVAILABLE` | err | integration | `SERVICE_UNAVAILABLE` | B-05 | ✅ |
| S-12 | `RC_MAIL_SMTP_SECURITY=none` com host que não é `localhost` recusa o boot com o motivo | err | unit | — | B-05 | ✅ |
| S-13 | arquivo de senha ausente ou ilegível: o boot segue, a saúde mostra `mail` reprovado com o motivo, e enviar responde `SERVICE_UNAVAILABLE` | err | integration | `SERVICE_UNAVAILABLE` | B-05 | ✅ |
| S-14 | assunto com `\r\n Bcc: x@y` sai numa linha só, sem cabeçalho novo | err | unit | — | B-05 | ✅ |
| S-15 | assunto, corpo e anexo no teto passam; um byte acima é recusado antes de abrir conexão | fron | unit | — | B-05 | ✅ |
| S-16 | `5xx` do servidor vira `refused` e não repete; `4xx`, conexão recusada e tempo esgotado viram transitórios e repetem pela política | eq | unit | — | B-05 | ✅ |
| S-17 | a política extraída para `retry-policy.ts` dá os mesmos atrasos de antes ao push (os testes do push passam sem mudar expectativa) | eq | unit | — | B-05 | ✅ |
| S-18 | a entrega a um servidor SMTP de teste em processo chega com de, para, assunto, corpo e anexo; o log `debug` não traz assunto nem corpo | eq | integration | — | B-05 | ✅ |

## `email.send` — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-19 | `to` omitido e `to: me` mandam ao endereço atual do dono do workflow | eq | integration | — | B-06 | ✅ |
| S-20 | `to` com o endereço atual escrito por extenso é aceito; com qualquer outro, o workflow é salvo inválido com `recipientNotVerified` | err | unit | `INVALID_INPUT` | B-06 | ✅ |
| S-21 | workflow importado de outra instalação com `to` de outra pessoa é salvo inválido e marcado no campo | err | integration | — | B-06 | ✅ |
| S-22 | o usuário troca de endereço no provedor entre a ativação e a execução: o passo manda ao novo | est | integration | — | B-06 | ✅ |
| S-23 | email desligado: workflow com `email.send` é inválido (`mailNotConfigured`); ligar o SMTP e revalidar o torna válido | est | integration | — | B-06 | ✅ |
| S-24 | `body` que interpola `steps.x.output.summary` sem `includeContent` é `contentWithoutOptIn`; com `includeContent: true` é válido | err | unit | `INVALID_INPUT` | B-06 | ✅ |
| S-25 | cada campo de conteúdo (`text`, `lastMessage`, `summary`, `details`, nota de passagem) é pego pela regra; `workflow.name`, `run.id` e o rótulo de lote do usuário não são | eq | unit | — | B-06 | ✅ |
| S-26 | com `includeContent: true`, a mensagem é `multipart/alternative` com o Markdown da execução no HTML e no texto, e também anexado como `.md` ([D-08](decisions.md#f1--email)) | eq | integration | — | B-06 | ✅ |
| S-27 | o rodapé gerado sai no idioma gravado no disparo; numa execução agendada, no da ativação; sem nenhum, em `en` | eq | unit | — | B-06 | ✅ |
| S-28 | o mesmo passo reexecutado depois de um reinício encontra a entrega `sent` pela chave `(run, item, step, visit, channel)` e não manda de novo | idem | integration | — | B-06 | ✅ |
| S-29 | o mesmo passo numa visita nova (`maxVisits` 2) manda de novo, com outra chave | eq | integration | — | B-06 | ✅ |
| S-30 | entrega achada em `sending` no boot é reenviada uma vez com o mesmo `Message-ID` e `resend_count` 1; o reenvio aceito conclui o passo ([D-16](decisions.md#f1--email)) | est | integration | — | B-06 | ✅ |
| S-31 | duas transições concorrentes do mesmo passo (reentrega do evento) gravam uma entrega só, pela chave única | conc | integration | — | B-06 | ✅ |
| S-32 | servidor fora do ar nas 3 tentativas → `deliveryFailed` (`channel: mail`, `outcome: unreachable`) com `retry` e `ignoreAndContinue` | err | integration | — | B-06 | ✅ |
| S-33 | `retry` depois de o servidor voltar entrega e a execução segue; `ignoreAndContinue` marca o passo `skipped` com o motivo e segue pelo `next` | est | integration | — | B-06 | ✅ |
| S-34 | `refused` (`550`) não repete e falha na primeira tentativa | eq | unit | — | B-06 | ✅ |
| S-35 | todo envio vira linha na trilha com workflow, execução, destino em hash, tamanho e resultado — sem o corpo | eq | integration | — | B-06 | ✅ |
| S-118 | `body` com `<script>`, `<img src=…>`, `style`, `onclick`, `<iframe>` e link `javascript:` sai sem nenhum deles no HTML; título, lista, tabela, código e link `https` sobrevivem ([D-08](decisions.md#f1--email), [D-23](decisions.md#f1--email)) | err | unit | — | B-06 | ✅ |
| S-119 | toda mensagem é `multipart/alternative` com a parte `text/plain` igual ao Markdown renderizado; o assunto com HTML sai como texto literal | eq | unit | — | B-06 | ✅ |
| S-126 | a entrega reenviada no boot fica incerta de novo (segunda queda), ou o reenvio falha: `deliveryFailed` com `outcome: unknown`, `retry` à vista, e nenhum terceiro envio ([D-16](decisions.md#f1--email)) | idem | integration | — | B-06 | ✅ |
| S-127 | duas instâncias do boot achando a mesma entrega em `sending` reenviam uma vez só, pela troca condicional de `resend_count` 0 → 1 | conc | integration | — | B-06 | ✅ |

## Email de teste, estado e saúde — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-36 | `GET /mail/status` devolve configurado e o endereço do próprio usuário; o de outro usuário nunca aparece | eq | integration | — | B-07 | ✅ |
| S-37 | `POST /mail/test` manda ao próprio usuário, traduzido pelo `Accept-Language` | eq | integration | — | B-07 | ✅ |
| S-38 | o segundo teste em menos de 30 s responde `429` com `scope: 'testMail'` e `Retry-After`; aos 30 s passa | fron | integration | `RATE_LIMITED` | B-07 | ✅ |
| S-39 | teste sem configuração responde `503`; sem endereço registrado, `409` | err | integration | `SERVICE_UNAVAILABLE` · `MAIL_NO_ADDRESS` | B-07 | ✅ |
| S-40 | o check `mail` da saúde: desligado (neutro), configurado e legível (verde), senha ilegível (vermelho com o motivo) | eq | unit | — | B-07 | ✅ |

## A allowlist de webhooks — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-41 | uma entrada completa (`label`, `origin`, `pathPrefix`, `users`, `headers` literal e de arquivo) é lida; uma entrada com `private` é recusada como campo desconhecido ([D-10](decisions.md#f2--webhook)) | eq | unit | — | B-08 | ✅ |
| S-42 | `origin` em `http` fora de loopback, `origin` com caminho, `users` ausente (`users: []` é ninguém — [D-37](decisions.md#f2--webhook)) e cabeçalho `{ file }` sem caminho: o arquivo inteiro é recusado com o motivo | err | unit | — | B-08 | ✅ |
| S-43 | a seção ausente é "nenhum webhook", e o resto do arquivo continua valendo | fron | unit | — | B-08 | ✅ |
| S-44 | o recarregamento explícito troca a lista; editar o arquivo sem pedir recarga não muda nada | est | integration | — | B-08 | ✅ |
| S-45 | `GET /webhooks/allowlist` devolve só as entradas cujo `users` contém o usuário, com os nomes dos cabeçalhos e sem nenhum valor | eq | integration | — | B-08 | ✅ |
| S-46 | o valor de um cabeçalho de arquivo não aparece em log, em erro, na trilha nem na exportação do workflow | err | integration | — | B-08 | ✅ |
| S-47 | o arquivo do segredo trocado no disco vale na chamada seguinte, sem recarregar a allowlist | est | integration | — | B-08 | ✅ |

## `WebhookCaller` — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-48 | URL que casa origem e prefixo é chamada com os cabeçalhos da entrada e o `Idempotency-Key` | eq | unit | — | B-09 | ✅ |
| S-49 | URL com `/hooks/../admin`, `%2e%2e` ou outra porta não casa com o prefixo `/hooks/` e é recusada sem abrir conexão | err | unit | — | B-09 | ✅ |
| S-50 | nome que resolve para `0.0.0.0`, `::`, multicast ou broadcast é recusado (`refusedByPolicy`) sem abrir conexão, mesmo listado | err | unit | — | B-09 | ✅ |
| S-51 | nome listado que resolve para `127.0.0.1`, `10.x`, `192.168.x`, `169.254.x`, `::1` ou `fc00::/7` é chamado, porque a entrada o lista ([D-10](decisions.md#f2--webhook)) | eq | unit | — | B-09 | ✅ |
| S-52 | *rebinding*: o resolvedor devolve um IP público na primeira consulta e um privado na segunda — a conexão vai ao primeiro, e não há segunda consulta | conc | unit | — | B-09 | ✅ |
| S-53 | `302` para um destino fora da allowlist não é seguido: o passo recebe `status: 302`, `ok: false` e o `Location`, sem conexão ao destino ([D-11](decisions.md#f2--webhook)) | err | unit | — | B-09 | ✅ |
| S-54 | resposta que passa de `RC_WEBHOOK_TIMEOUT_MS` vira `timeout`; uma que chega a 1 ms do teto passa | fron | unit | — | B-09 | ✅ |
| S-55 | resposta com corpo exatamente no teto `RC_WEBHOOK_MAX_RESPONSE_BYTES` volta inteira; um byte acima para a leitura e dá `responseTooLarge`, sem estourar memória ([D-12](decisions.md#f2--webhook)) | fron | unit | — | B-09 | ✅ |
| S-56 | conexão recusada e DNS que não resolve viram `unreachable` | err | unit | — | B-09 | ✅ |
| S-57 | o log `debug` traz rótulo, status, duração e bytes, e nunca valor de cabeçalho nem corpo | eq | unit | — | B-09 | ✅ |
| S-58 | chamada real a um servidor HTTP local listado na allowlist recebe método, caminho, cabeçalhos e corpo | eq | integration | — | B-09 | ✅ |
| S-120 | `307` para um caminho da mesma origem listado é seguido com método, corpo, cabeçalhos da entrada e o mesmo `Idempotency-Key`; `303` vira `GET` sem corpo ([D-11](decisions.md#f2--webhook)) | eq | unit | — | B-09 | ✅ |
| S-121 | redirecionamento para outra origem listada é seguido sem os cabeçalhos da entrada de origem (só `Content-Type` e `Idempotency-Key`), e o novo nome é resolvido uma vez e conectado no IP resolvido | err | unit | — | B-09 | ✅ |
| S-122 | três saltos dentro da allowlist são seguidos; o quarto volta como resposta `ok: false` com o `Location`, sem conexão | fron | unit | — | B-09 | ✅ |

## `webhook.call` — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-59 | `url` fora da allowlist, ou numa entrada sem o usuário em `users`, deixa o workflow inválido (`webhookNotAllowed`) ao salvar e ao importar | err | integration | `INVALID_INPUT` | B-10 | ✅ |
| S-60 | `method` `GET` ou `DELETE`, e `body` que não gera JSON válido, são inválidos | err | unit | `INVALID_INPUT` | B-10 | ✅ |
| S-61 | `body` com campo de conteúdo sem `includeContent` é `contentWithoutOptIn` | err | unit | `INVALID_INPUT` | B-10 | ✅ |
| S-62 | a entrada sai da allowlist entre a ativação e a execução: o passo falha com `deliveryFailed` (`refusedByPolicy`) sem chamar nada | est | integration | — | B-10 | ✅ |
| S-63 | `200` → saída `{ status: 200, ok: true, body }`; `404` → `deliveryFailed` (`outcome: status`, `status: 404`) sem retry ([D-36](decisions.md#f2--webhook)); `500` três vezes → `deliveryFailed` (`outcome: status`) | eq | integration | — | B-10 | ✅ |
| S-64 | o passo reexecutado depois de um reinício não chama de novo (entrega `sent`); a entrega em `sending` é chamada de novo uma vez, com o mesmo `Idempotency-Key` ([D-16](decisions.md#f1--email)) | idem | integration | — | B-10 | ✅ |
| S-65 | duas execuções diferentes do mesmo workflow chamando ao mesmo tempo mandam `Idempotency-Key` diferentes e gravam duas entregas | conc | integration | — | B-10 | ✅ |
| S-66 | `retry` depois de um `500` chama de novo com o **mesmo** `Idempotency-Key` | idem | integration | — | B-10 | ✅ |
| S-67 | toda chamada vira linha na trilha com o rótulo da entrada, status e resultado | eq | integration | — | B-10 | ✅ |
| S-123 | `steps.hook.output.body` interpolado em `email.send`, `session.start` ou `session.prompt` sem `includeContent: true` é `contentWithoutOptIn`; com a opção é válido ([D-12](decisions.md#f2--webhook)) | err | unit | `INVALID_INPUT` | B-10 | ✅ |
| S-124 | o `body` levado a um prompt de sessão chega cercado e rotulado como dado externo, e um `body` que tenta fechar a cerca não escapa dela | err | unit | — | B-10 | ✅ |
| S-125 | resposta acima do teto → `deliveryFailed` (`outcome: responseTooLarge`) sem retry automático; o `retry` manual chama de novo com o mesmo `Idempotency-Key` | est | integration | — | B-10 | ✅ |

## O horário — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-68 | `0 9 * * 1-5` em `America/Sao_Paulo`, numa sexta às 10h, dá segunda às 9h locais em UTC | eq | unit | — | B-11 | ✅ |
| S-69 | cron de 6 campos, campo fora de faixa, `timezone` escrito que não é IANA → `scheduleInvalid` com o campo | err | unit | `INVALID_INPUT` | B-11 | ✅ |
| S-70 | `nextFireAfter` exatamente no instante de um horário devolve o seguinte, não o mesmo | fron | unit | — | B-11 | ✅ |
| S-71 | horário de verão que adianta: `30 2 * * *` num fuso em que 2h30 não existe naquele dia dispara no primeiro instante válido depois, uma vez | fron | unit | — | B-11 | ✅ |
| S-72 | horário que se repete: `30 1 * * *` no dia em que 1h30 acontece duas vezes dispara uma vez, na primeira | fron | unit | — | B-11 | ✅ |
| S-73 | `*/6 * * * *` (10 por hora) com `maxRunsPerHour: 10` é válido; `*/5` (12) é `scheduleTooFrequent` | fron | unit | `INVALID_INPUT` | B-11 | ✅ |
| S-74 | `maxRunsPerHour` pedido acima do teto da instalação vale pelo teto no cálculo da frequência | fron | unit | — | B-11 | ✅ |
| S-75 | `where` sobre `firedAt` é aceito; `where` sobre `session.*` num gatilho `schedule` é inválido | err | unit | `INVALID_INPUT` | B-11 | ✅ |
| S-115 | `timezone` ausente: o horário é calculado no fuso do servidor, e a ativação grava esse fuso na linha de `workflow_schedules` — trocar o fuso do servidor depois não muda o horário até a próxima ativação ([D-13](decisions.md#f3--agendamento), revista pela [D-22](decisions.md#f0--normas-e-contrato)) | fron | unit | — | B-11, B-12 | ✅ |

## Horários gravados e a ativação — B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-76 | ativar às 9h05 um workflow de `0 9 * * *` grava o próximo para amanhã às 9h — a das 9h de hoje não dispara | est | integration | — | B-12 | ✅ |
| S-77 | desativar e apagar removem a linha; reativar a refaz a partir de agora | est | integration | — | B-12 | ✅ |
| S-78 | ativar uma versão nova com outro cron troca a linha; uma versão sem `schedule` a remove | est | integration | — | B-12 | ✅ |
| S-79 | ativar a mesma versão duas vezes não duplica a linha | idem | integration | — | B-12 | ✅ |
| S-80 | pausar tudo mantém as linhas; o job pula e registra o horário como perdido por `paused` | est | integration | — | B-12 | ✅ |

## O job — B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-81 | horário vencido → uma execução com `trigger.on: schedule` e `firedAt`; `next_fire_at` avança na mesma transação | eq | integration | — | B-13 | ✅ |
| S-82 | o backend cai depois de gravar a chave e antes de avançar `next_fire_at`: na volta, o mesmo horário não dispara de novo (`(workflowId, eventId)`) | idem | integration | — | B-13 | ✅ |
| S-83 | dois passos do job sobrepostos (um lento) disparam o horário uma vez só | conc | integration | — | B-13 | ✅ |
| S-84 | backend desligado das 8h às 12h com `0 9,10,11 * * *`: ao subir, nenhuma execução, um perdido (o das 11h, `backendDown`, "e mais 2"), e o próximo é amanhã às 9h | est | integration | — | B-13 | ✅ |
| S-85 | todo perdido gera entrada na central (`workflow.scheduleMissed`, sem push) e linha na trilha | eq | integration | — | B-13 | ✅ |
| S-86 | `concurrency: skip` com a execução anterior ainda rodando: não dispara, registra perdido por `concurrency` | eq | integration | — | B-13 | ✅ |
| S-87 | `concurrency: queue` com a anterior rodando: a nova entra na fila | eq | integration | — | B-13 | ✅ |
| S-88 | o `maxRunsPerHour` estourado por disparo manual somado ao agendado faz o agendado ser pulado com o motivo | fron | integration | — | B-13 | ✅ |
| S-89 | a execução agendada carrega o idioma da ativação | eq | unit | — | B-13 | ✅ |
| S-90 | uma falha do banco num passo é logada, e o passo seguinte roda normalmente | err | unit | — | B-13 | ✅ |

## O horário nos clientes — B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-91 | `GET /workflows/:id` traz `schedule` com `nextFireAt`, `lastFiredAt` e `missed[]`; disparar e perder emitem `workflow.definitionChanged` | eq | integration | — | B-14 | ✅ |
| S-92 | o 21º perdido tira o mais antigo da lista | fron | integration | — | B-14 | ✅ |

## Web — B-15, B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-93 | Configurações → Email mostra o endereço em uso, ou "desligado" com o que falta, em `en` e `pt-BR` | eq | integration | — | B-15 | ✅ |
| S-94 | "Enviar email de teste" mostra sucesso; o `429` mostra "de novo em {seconds} s" com o botão desabilitado até lá | fron | integration | `RATE_LIMITED` | B-15 | ✅ |
| S-95 | Configurações → Webhooks lista rótulo, origem e prefixo, e nenhum valor de cabeçalho; a seção passa no axe | eq | integration | — | B-15 | ✅ |
| S-96 | a lista de workflows mostra "próxima execução" no fuso de quem olha, com o fuso do workflow ao lado quando difere | eq | integration | — | B-16 | ✅ |
| S-97 | os perdidos aparecem com o motivo traduzido e a contagem ("e mais 2") | eq | integration | — | B-16 | ✅ |
| S-98 | `deliveryFailed` no painel mostra o canal, o resultado e os botões `retry` e `ignoreAndContinue`; o clique chama a remediação | est | integration | — | B-16 | ✅ |
| S-99 | cada `details[]` novo da validação aparece no campo certo, traduzido | err | integration | — | B-16 | ✅ |
| S-116 | o formulário do passo `webhook.call` sugere na `url` as entradas que o usuário pode usar e mostra `webhookNotAllowed` no campo; o de `email.send` desenha `subject` e `body` como texto longo com "Inserir um valor" e `to` com o padrão visível; nenhum controle de agenda novo — o gatilho `schedule` usa o construtor e o fuso do editor, com o próximo horário do backend ao lado ([D-22](decisions.md#f0--normas-e-contrato)) | eq | integration | — | B-16 | ✅ |

## App — B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-100 | a lista de workflows do app mostra o próximo horário e o último perdido | eq | integration | — | B-17 | ✅ |
| S-101 | o painel vertical mostra `deliveryFailed` com as duas remediações como botões | est | integration | — | B-17 | ✅ |
| S-102 | Configurações do app mostra o endereço em uso e manda o email de teste; o `429` desabilita o botão com a espera | fron | integration | `RATE_LIMITED` | B-17 | ✅ |
| S-103 | as chaves novas existem em `en` e `pt` e estão no mapa compartilhado (`pnpm i18n:check`) | eq | unit | — | B-17 | ✅ |

## E2E — B-18…B-20

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-104 | web: o email de teste chega ao dublê de SMTP com o endereço do usuário do realm; o segundo clique em menos de 30 s mostra a espera | eq | e2e | — | B-19 | ⬜ |
| S-105 | web: workflow `manual` com `email.send` e `includeContent` → o dublê recebe o HTML sanitizado, a parte em texto e o anexo `.md` | eq | e2e | — | B-19 | ⬜ |
| S-106 | web: importar um workflow com `summary` interpolado sem `includeContent` mostra o workflow inválido com o motivo | err | e2e | — | B-19 | ⬜ |
| S-107 | web: dublê recusando → `deliveryFailed`; dublê de volta, `retry` entrega; noutra execução, `ignoreAndContinue` segue para o próximo passo | est | e2e | — | B-19 | ⬜ |
| S-108 | web: `webhook.call` → o receptor recebe corpo, cabeçalho secreto e `Idempotency-Key`; o `302` do receptor para um caminho listado é seguido, e o para fora da lista volta como resposta | eq | e2e | — | B-19 | ⬜ |
| S-109 | web: workflow com URL fora da lista importa como inválido; Configurações → Webhooks lista a entrada sem valor de cabeçalho | err | e2e | — | B-19 | ⬜ |
| S-110 | web: horário semeado no passado → uma execução, só uma, com `trigger: schedule`, mesmo com o job passando duas vezes | idem | e2e | — | B-19 | ⬜ |
| S-111 | web: `last_evaluated_at` antigo semeado → um perdido com o motivo na tela do workflow e uma entrada na central | est | e2e | — | B-19 | ⬜ |
| S-112 | app: o próximo horário e o perdido aparecem na lista de workflows | eq | e2e | — | B-20 | ⬜ |
| S-113 | app: execução com `deliveryFailed` mostra as remediações, e `retry` com o dublê de volta conclui | est | e2e | — | B-20 | ⬜ |
| S-114 | app: Configurações mostra o endereço em uso e manda o email de teste, que chega ao dublê | eq | e2e | — | B-20 | ⬜ |
| S-117 | web: Configurações → Email e Webhooks entram em `e2e/scenarios/page-never-scrolls.json`, e a página não rola com elas abertas, no desktop e no celular (regra 15 do AGENTS) | eq | e2e | — | B-19 | ⬜ |
