# Plano 17 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F2 — tela de dispositivos, a começar; a F1 fechou em 2026-11-27 com o `pnpm verify`, a integração e o scan de segurança verdes (ciclo 6); a F0 fechou no mesmo dia (ciclo 3); a F3 foi feita antes, em 2026-10-04, por pedido do usuário ([D-13](decisions.md#f3--o-celular-fica-sabendo-que-foi-aprovado))
**Última atualização:** 2026-11-27
**Bloqueios:** nenhum — as decisões D-01…D-12 foram fechadas em 2026-11-27, e os planos 06 e 12, de que a F2 e a B-33 dependem, estão concluídos

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ████████████████████ 100%   ✅ concluída
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-contract.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-devices-backend.md) | B-05…B-15, B-33 | 12/12 | ✅ |
| [F2](F2-devices-screen.md) | B-16…B-23 | 0/8 | 🔲 |
| [F3](F3-approval-push.md) | B-29…B-31 | 3/3 | ✅ |
| [F4](F4-e2e.md) | B-24…B-28, B-32 | 0/6 | 🔲 |
| **Total** | **B-01…B-33** | **19/33** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 141 | 45 | 0 | 96 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 16 | 0 | 0 | 16 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-11-27 | F0 | 7 (cobertura — `gates.spec.mjs` › scan:secrets) | o gitleaks varre o histórico, e o commit `b092edd` (plano 12) trouxe o marcador de teste `pw-marker-7f3c91d2` (S-105 do 12), lido como `generic-api-key`; o verify do 12 rodou antes do commit e não o viu. Antes disso, o `render-check` (portão 6) reprovava por `ToolOutputView` extraído de `ToolRow.tsx` pela outra sessão sem atualizar `render-parity.json` | marcador na allowlist do `.gitleaks.toml`, com comentário, como a fixture do 13; a entrada de paridade aponta para o arquivo novo | reiniciado do portão 1 |
| 2 | 2026-11-27 | F0 | 7 (cobertura — web, `RulesRoute.spec.tsx` do plano 15, "saiba mais" do padrão) | passa isolado 3/3; sob a carga do portão, o foco ia para um alerta "Something went wrong". Causa real: os três mocks de `api.get` do arquivo devolviam `{ rules }` para **qualquer** rota, e o workbench em volta pede `/engines` e `/workspaces/open-folders` — formato errado vira erro, e o alerta chega depois do clique quando a máquina está ocupada | `workbenchShell()` no spec responde as duas rotas no formato delas (`listedEngines`, `{ folders: [] }`) antes do pega-tudo | reiniciado do portão 1 |
| 3 | 2026-11-27 | F0 | — | — | — | **verde** — os sete portões do `pnpm verify`, código 0; F0 fechada |
| 4 | 2026-11-27 | F1 | 8 (`pnpm test:integration` — `drizzle-audit-retention.store.spec.ts`, "logs each of its statements at debug") | os sete portões do `pnpm verify` verdes; na integração, uma linha `db.query` saiu em `warn`. Causa: `runLogged` loga em `warn` a consulta acima de `SLOW_QUERY_MS` (200 ms) — comportamento desenhado —, e sob a carga da suíte a purga passou disso; o teste exigia `debug` sempre. Passa 3/3 isolado | a asserção aceita `debug` ou o `warn` de consulta lenta com `durationMs > SLOW_QUERY_MS`, e nada mais; nenhum outro teste tem a mesma asserção | reiniciado do portão 1 |
| 5 | 2026-11-27 | F1 | 7 (cobertura — raiz, `i18n.spec.mjs` › S-04) | passou no portão 6 e reprovou no 7 na mesma rodada. Corrida dentro da própria suíte: o S-04 da F0 lia os locales **reais**, e o `gates.spec.mjs`, que no portão 7 roda no mesmo processo, edita esses arquivos por um instante para provar que o `i18n:check` reprova | o S-04 da raiz monta catálogos em memória a partir das fontes do backend; a conferência dos locales reais (as quatro chaves `devices.error.*`) foi para `web/test/unit/shared/i18n/i18n.spec.ts`, que roda depois da raiz | reiniciado do portão 1 |
| 6 | 2026-11-27 | F1 | — | — | — | **verde** — os sete portões do `pnpm verify`, `pnpm test:integration` e `pnpm scan:security`, código 0; F1 fechada |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-10-04 | **O plano ganhou a F4 — o celular fica sabendo que foi aprovado**, antes da F0 (D-13): o push `deviceApproved` e o app que se atualiza ao ser aprovado. Quatro tarefas (B-29…B-32), 14 cenários (S-119…S-132), quatro decisões (D-13…D-16) | pedido do usuário: aprovou o celular no navegador e o celular não ficou sabendo | F4 nova, README (fases e rastreio), decisions, scenarios |
| 2026-11-27 | **As 12 decisões em aberto (D-01…D-12) fechadas pelo usuário.** Dez seguem a recomendação. **Duas mudam o plano:** a tela fica em `/devices`, a entrada da navegação global que o plano 06 já entregou (D-01 — a recomendação `/settings/devices` era anterior ao 06 fechar); e aprovar exige reautenticação recente (D-12, contra a recomendação), reaproveitando o mecanismo do plano 12 — só aprovar, janela própria `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS` | respostas do usuário às perguntas de cada decisão; o conflito da D-01 com a B-29 do 06 foi levado a ele antes de registrar | B-16, S-77, S-80 (D-01); B-33 nova na F1, B-19, B-24, B-02, B-04, B-01, S-133…S-141 (D-12); README (dependências, escopo, fases, rastreio, R-07) |
| 2026-11-27 | **F0 · B-02 — o lote responde `207` quando algum item falha**, não `200` sempre: `200` quando todo item é `revoked`/`unchanged`; `207` quando algum é `notFound`/`failed`, com o envelope de erro naquele item | o normativo manda: [04-errors-and-http § Sucesso](../../architecture/shared/04-errors-and-http.md#sucesso) define o `207` para lote com resultado por item e ao menos uma falha (o precedente é o upload do plano 07); a tabela da B-02 contradizia o catálogo. `unchanged` não é falha — é a revogação idempotente | B-02 (tabela), [backend/03 § rotas de `devices`](../../architecture/backend/03-modules.md#as-rotas-http-de-devices), B-11 e S-41/S-47 na F1, B-20 na F2 |
| 2026-11-27 | **F0 · B-03 — os limites:** `model` ≤ 100 e `osVersion` ≤ 50 caracteres (`maxLength` no schema, que o gerador leva aos guards TS e Dart e ao `DEVICE_REGISTER_PAYLOAD_LIMITS` que o DTO lê); vazio recusado na borda (`min(1)`, como `name`), porque o gerador não tem `minLength` | o S-02 fixa 100 para o modelo; "Android 15"/"iOS 18.1" cabem com folga em 50, o mesmo teto do `appVersion` | `device-register.schema.json`, `devices.dto.ts` |
| 2026-11-27 | **F0 · B-03 — os três campos novos são validados e aceitos em `POST /devices`, e ainda não gravados**: o DTO os valida (S-01, S-02), o use case não os recebe | as colunas entram com a B-06 (F1); passar ao use case um valor que ele não tem onde pôr seria um campo morto no comando | B-06 (F1) passa os três ao `RegisterDeviceCommand` e à entidade |
| 2026-11-27 | **F0 · B-02/B-03 — o `verificationCode` no `201` e o formato enriquecido do aparelho ficam no normativo, não no schema HTTP, até a F1**: `http/device.schema.json` e `device-list.schema.json` crescem na mesma entrega que implementa cada campo | campo obrigatório no schema sem implementação quebraria a resposta de hoje; opcional seria um contrato que mente sobre o que vem. O contrato HTTP completo está em [backend/03](../../architecture/backend/03-modules.md#as-rotas-http-de-devices) | B-06 (código no `201`), B-08, B-09, B-11…B-13 (os schemas HTTP) |
| 2026-11-27 | **F0 · B-04 — os erros entram como classes de domínio, e só as chaves que algo emite entram no catálogo**: `DeviceNotReachableError` e `PushProviderFailedError` em `domain/notification/errors/` (o `SendTestPushUseCase` da B-12 é do `notification`), com `devices.error.notReachable` e `devices.error.pushProviderFailed` en/pt-BR no web. `devices.error.pushNotConfigured` entra com a B-12 e `devices.error.stepUpRequired` com a B-33; as `push.test.*` do backend, com a B-12 | o `pnpm i18n:check` reprova chave órfã — a chave que nenhum código emite nem usa —, e a regra é que a chave entra com a fase que a usa. As duas classes tornam as duas chaves do web usadas (o backend é emissor) e dão ao S-04/S-05 um código real para testar | B-12 (`push.test.*`, `devices.error.pushNotConfigured`), B-33 (`devices.error.stepUpRequired`) |
| 2026-11-27 | **F1 · B-09 — `name` e `pushEnabled` continuam na resposta do aparelho**, repetindo `reportedName` e `push.tokenPresent`, ao lado do formato enriquecido | o app já publicado lê os dois como obrigatórios no `201` do registro (`Device.fromJson` gerado faz `json['name']!` e `json['pushEnabled']!`); tirá-los quebraria o registro dele. Campo a mais é ignorado pelo app antigo, campo a menos o derruba | `definitions/device.schema.json`, `devices.dto.ts`, [backend/03 § rotas de `devices`](../../architecture/backend/03-modules.md#as-rotas-http-de-devices) |
| 2026-11-27 | **F1 · B-06 — o `verificationCode` vai com o hífen (`K7M-2QX`)**: os 6 caracteres do alfabeto sem ambíguos, em dois grupos de 3, já agrupados pelo backend; e, se uma rodada do hash cair dentro do `installId`, a próxima rodada é usada (determinístico), o que garante por construção que o código nunca é trecho dele (S-14) | web e app mostram a mesma coisa sem cada um reimplementar o agrupamento — o app não reimplementa nada do código (D-04) | `verification-code.service.ts`, schema do aparelho, [backend/03](../../architecture/backend/03-modules.md#as-rotas-http-de-devices) |
| 2026-11-27 | **F1 · B-05 — `DeviceRepository.save()` deixou de existir**: o registro novo é `insert` (`ON CONFLICT DO NOTHING`; perdeu a corrida → junta-se ao vencedor, refrescando-o, sem trilha), aprovar e revogar são `approve`/`revoke` com `UPDATE … WHERE` o estado de partida e `RETURNING`, e o resto (`refresh`, `forgetPushToken` compare-and-clear, `touch`, `recordPushDelivery`, `relabel`) nomeia só as suas colunas. Quando a guarda não casa, o use case relê e a entidade julga de novo: revogado no meio → `DEVICE_REVOKED`; aprovado por outra aba → no-op sem trilha; linha varrida → `NOT_FOUND`. A porta `PushTokenRegistry.forget` passou a receber `{ userId, deviceId, token }` — o token **como foi enviado** —, e o `notification` não relê o aparelho para esquecê-lo | um `save()` de linha inteira é a própria janela que a B-05 fecha; e esquecer pelo token relido apagaria o token novo de uma rotação (S-07) | `drizzle-device.repository.ts`, use cases de `auth`, `push-token-registry.port.ts`, [backend/05](../../architecture/backend/05-persistence.md#o-device-do-celular) |
| 2026-11-27 | **F1 · B-08 — o desfecho de toda tentativa volta ao aparelho**, inclusive as novas tentativas e o push `deviceApproved` da F3: a porta `PushOutcomes` (`application/notification/ports/push-outcome.port.ts`) é chamada pelo `PushDispatcher` a cada envio e pelo `NotifyDeviceApprovedUseCase`, implementada por `RepositoryPushOutcomes` sobre o `RecordPushDeliveryUseCase` do `auth`; nunca lança (falha vira `warn`). Desfecho mais velho que o gravado não o substitui | a tela responde "por que não chegou" com a última tentativa de verdade; uma nova tentativa que chega fora de ordem não pode reescrever um `delivered` mais recente. `pushConfigured` vem de `CredentialFilePushReadiness`, que lê o arquivo de credencial a cada pergunta, como o envio já faz | `push-dispatcher.ts`, `notification.module.ts`, `file-push-readiness.adapter.ts` |
| 2026-11-27 | **F1 · B-09 — `inactive` já vem no formato, com o limiar fixo de 30 dias** (`INACTIVE_DEVICE_AFTER_MS` do domínio); a configuração do limiar e a revogação automática ficam com a B-14 | o schema da B-02 exige o campo, e o domínio já sabia a regra (D-09); a B-14 troca a constante pela configuração sem mudar o contrato | `device.entity.ts`, `device-views.ts`, B-14 |
| 2026-11-27 | **F1 · B-10 — o aparelho renomeando responde `403 FORBIDDEN` com `common.error.forbidden`**, e o rótulo inválido `400 INVALID_INPUT` com `common.error.invalidInput` e `details[{ field: 'label', rule }]`; nenhuma chave nova de i18n. Renomear vale para qualquer estado, revogado inclusive | a frase genérica diz tudo o que quem segura o celular pode fazer; uma chave nova exigiria editar os locales do web, que estão com trabalho de outra sessão. O rótulo ajuda a distinguir o histórico de um aparelho revogado | `device-rename-forbidden.error.ts`, `invalid-device-label.error.ts` |
| 2026-11-27 | **F1 · B-07 — o toque do último acesso acontece no handshake, antes do `connection.ready`**, e a falha dele é um `warn` que não derruba o socket; o `refresh` do `POST /devices` move o último acesso sem janela (`greatest`) — a janela de 5 min é do handshake | o teste que lê o último acesso logo depois do `ready` fica determinístico; e o registro já é uma escrita, a janela existe para não transformar cada reconexão em uma | `app.gateway.ts`, `touch-device.use-case.ts` |
| 2026-10-04 | **O E2E voltou a ser a última fase**: a fase do aviso de aprovação virou a F3, e o E2E, a F4, com a B-32 (o e2e do aviso) dentro dele | regra do usuário: o e2e é sempre a última fase; fase nova entra antes dele | F3-approval-push.md, F4-e2e.md, README, decisions, F1 (a referência ao caminho real) |
| 2026-11-27 | **F1 · B-15 — a versão mínima do app que reconhece o kind `test` é `0.0.2`.** O `mobile/pubspec.yaml` sobe de `0.0.1+1` para `0.0.2+2` nesta entrega — o primeiro aumento de versão do app; todo app construído antes informa `0.0.1+1` no `appVersion` (é o `pubspec` que os scripts passam em `RC_APP_VERSION`). O backend compara o **núcleo semver** do `appVersion` (`major.minor.patch`, antes de `+`/`-`), numericamente, contra a constante `0.0.2`; `appVersion` sem núcleo legível conta como antigo → `409 DEVICE_NOT_REACHABLE` (`appTooOld`) | R-06 conferido no Android do app anterior (`PushPayload.of` e `MainActivity.opened`): em **primeiro plano** o `test` é lido como pedido, sem `sessionId`/`requestId`/`expiresAt`, e descartado — nada aparece, nada chega ao Dart; em **segundo plano** a biblioteca do fornecedor mostra sozinha o bloco `notification` (a frase traduzida) e o toque só abre o app, sem deep link. O app antigo mostraria o teste só quando ninguém olha para ele — o oposto do que o teste serve para provar. Sem subir a versão, nenhum valor separaria o app novo do antigo | B-12 (a constante e a comparação), S-76, [backend/03 § notification](../../architecture/backend/03-modules.md#notification) |
| 2026-11-27 | **F1 · B-15 — o push `test` é `{ kind: 'test', deviceId }`, tag `test:<deviceId>`, canal Android `device_status`.** O app aceita o kind com `deviceId` (Kotlin e Dart), mostra-o em primeiro plano no canal do aparelho com essa tag, só registra no log a chegada, e o toque abre o app sem deep link (o Dart nunca o lê como pedido) | a tag própria é o que impede a retirada de uma permissão de apagar o teste e o teste de substituir um pedido (D-06); o backend da B-12 precisa usar a mesma tag que o app usa em primeiro plano, ou a bandeja teria dois | B-12, [backend/03 § notification](../../architecture/backend/03-modules.md#notification), [mobile/03](../../architecture/mobile/03-state-and-data.md#push-notification--o-canal-que-torna-o-app-útil) |
| 2026-11-27 | **F1 · B-15 — modelo e versão do SO por um canal do produto, sem pacote novo:** `remote_claude/device` (`describe`) responde `Build.MODEL` e `"Android " + Build.VERSION.RELEASE`, cortados nos limites do schema; plataforma sem o canal (iOS, host de teste) registra sem os dois campos. A permissão é lida do SO **a cada registro** (o repositório pergunta ao `PushGateway`), e o app re-registra quando ela muda: a resposta ao pedido do SO, o `recheck` que a encontra diferente, e a volta ao primeiro plano (`recheckIfChanged`). Fora de `granted`, o re-registro vai sem token, como toda abertura já faz | nenhum `device_info*` no `pubspec`; dois campos do `Build` não justificam um plugin nas duas plataformas, e o app já tem canais próprios (`push`, `save`). Ler a permissão no registro, e não guardá-la, é o que impede o backend de receber uma permissão velha numa renovação de token | B-15; [mobile/07](../../architecture/mobile/07-auth.md#registro-e-aprovação-de-device) |
| 2026-11-27 | **F1 · B-15 — o `verificationCode` é lido do corpo do `201`, fora do tipo gerado, e tolerado ausente**: sem ele (backend anterior à B-06) o estado pendente mostra só o motivo; uma releitura do estado (`GET /devices`) sem o código mantém o que o registro trouxe — o código é derivado da instalação e não muda | o campo entra no schema HTTP com a B-06 (decisão da F0 acima); ler o tipo gerado agora quebraria contra o backend de hoje | B-06 (quando o schema crescer, o mapper pode ler o tipo gerado) |

| 2026-11-27 | **F1 · B-33 — o login recente é a última pergunta antes da escrita**: chamador que é aparelho (`403`), aparelho inexistente ou vencido (`404`), revogado (`403 DEVICE_REVOKED`) e já aprovado (no-op `200`) respondem antes; só uma aprovação de verdade pede `auth_time` dentro da janela. A recusa não grava nem audita nada (vai ao log da borda pelo filtro de erros, sem o token). O `StepUpRequiredError` mudou para `domain/auth` com a `messageKey` no construtor, e `assertRecentlyAuthenticated(caller, now, windowMs, messageKey)` é a regra única que o terminal (`TERMINAL_STEP_UP_MESSAGE_KEY`) e a aprovação (`DEVICE_APPROVAL_STEP_UP_MESSAGE_KEY`) chamam; `isRecentlyAuthenticated` passou a ler só `{ authTime }` | a mesma ordem do terminal (o step-up por último, para ninguém ser mandado ao provedor e descobrir que não havia o que fazer); um erro com a chave fixa obrigaria a duplicar a classe por porta | `approve-device.use-case.ts`, `step-up.service.ts`, `terminal-policy.ts`, [08-authentication](../../architecture/shared/08-authentication.md#device-e-o-canal-mobile) |
| 2026-11-27 | **F1 · B-14/B-33 — as três variáveis dos aparelhos podem faltar**: `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS` ausente ou vazia vale 300000, `RC_DEVICE_INACTIVE_AFTER_DAYS` (nova, 1 a 365) vale 30, `RC_DEVICE_INACTIVE_REVOKE_DAYS` ausente ou vazia é "nunca"; valor inválido continua derrubando o boot. A regra geral do [07-repository-layout](../../architecture/shared/07-repository-layout.md#configuração-e-segredo) ("ausente impede o boot") ganhou a exceção declarada, e a tabela de configuração de segurança as duas linhas. A stack de e2e fixa a janela de aprovar no teto (900000) | o plano decidiu o que a ausência quer dizer (S-137: "ausente vale 300000"; D-09: "ausente = nunca"), e um `.env` de antes do plano continua subindo com o decidido; o limiar do "inativo" estava fixo no domínio e a B-14 pede "configurável". No e2e, aprovar é passo de preparação de várias specs logadas uma vez no início — a recusa é provada na integração, e o e2e dela é da B-24 | `environment.ts`, `.env.example`, `13-environment-variables.md`, `scripts/lib/stack.mjs` |
| 2026-11-27 | **F1 · B-33 — as suítes de integração que aprovam pedem um token com `auth_time` de agora**: o provedor falso não põe o claim por padrão, então o `approve` de `devices-api`, `devices-recognition-api`, `files-device-api`, `device.gateway`, `workspace-watch.gateway` e `push.flow` cunha o token na hora da aprovação | um token cunhado no `beforeAll` envelheceria dentro de uma suíte lenta; mudar o padrão do provedor falso esconderia o "sem claim" que o terminal prova | as seis specs |
| 2026-11-27 | **F1 · B-12 — o limite do teste é um `TestPushThrottle` em memória, em `application/notification`**: o `keyed-rate-limiter.ts` do `client-log` que a B-12 citava não existe na árvore. Confere e toma a vaga num passo síncrono (dois pedidos juntos mandam um, S-56), por processo, e só depois das recusas de `409` — que não gastam vaga; `429` com `TestPushRateLimitedError` (`RATE_LIMITED`, `common.error.rateLimited`, `params.scope: 'testPush'`, `retryAfterSeconds` arredondado para cima) | o domínio de cada limite carrega o próprio erro (o `application/` não importa `shared/`, como o `SearchRateLimitedError`); um segundo backend deixaria passar um teste a mais, o que não é risco | `test-push-throttle.ts`, `test-push-rate-limited.error.ts` |
| 2026-11-27 | **F1 · B-12 — a rota do teste é do `notification`, e a ordem é `503` → `404` → `409` → `429` → envio**: `DeviceTestPushController` (`POST /devices/:id/test-push`) no `NotificationModule`, que pergunta ao `auth` pelo `GetDeviceUseCase` e pela `PUSH_READINESS` (o `AuthModule` passou a exportá-los). A tentativa — qualquer desfecho — grava a última entrega, esquece o token recusado (compare-and-clear) e entra na trilha como `device.pushTested` com `details: { outcome }`; trilha indisponível depois do envio falha o pedido (`500`). O `at` da resposta é o instante do envio; o `push.lastDelivery` é carimbado ao gravar | o `auth` não pode importar o `notification` (a seta já aponta ao contrário); fato de conta que não se registra não se dá por feito. O `push.test.*` do backend: "Test notification" / "Notificação de teste" (en/pt-BR), sem nome de motor | `send-test-push.use-case.ts`, `notification.module.ts`, [backend/03](../../architecture/backend/03-modules.md#as-rotas-http-de-devices) |
| 2026-11-27 | **F1 · B-11 — o lote é `RevokeDevicesUseCase` sobre `RevokeDeviceUseCase.revocation`**, o método novo que diz se **esta** chamada revogou (`revoked`) ou se já estava (`unchanged`). A falha de um item volta como resultado, com o erro, e o controller a loga em `error` antes de responder; o envelope do item sai de `toErrorEnvelope` — `NOT_FOUND` sem `params` (não ecoa o id), `INTERNAL_ERROR` com `common.error.unexpected`, nunca o texto do banco. O corpo é estrito (`deviceIds`, 1 a 50 textos não vazios) | resultado por item exige não lançar no meio; logar na borda é o que impede o erro de ser engolido | `revoke-devices.use-case.ts`, `devices.controller.ts`, `devices.dto.ts` |
| 2026-11-27 | **F1 · B-13 — quem respondeu é `resolved_by_device_id`, parte do veredito** (migration `0035`, sem chave estrangeira — o pendente vencido é apagado e a trilha continua dizendo quem respondeu), preenchida pelo `permission` com o aparelho que o `ensureCanDecide` já resolve, levada na resposta da permissão até a trilha e **não** guardada em `permission_requests`. O `GET /audit-entries` não a expõe. **Conflito registrado:** o plano 14 (B-09, não iniciado) previa preencher o `device_id` da `0003`, que diz a mesma coisa; segui o **Resultado** da D-08 deste plano e anotei o conflito na B-09 do 14, que decide se lê daqui | a D-08 decidiu a coluna nova pelo nome; duas colunas com o mesmo sentido é o que a D-08 rejeitou, por isso o aviso ao 14 em vez de preencher as duas | `0035_device_answers.sql`, `permission.module.ts`, `permission-resolved.listeners.ts`, [backend/05](../../architecture/backend/05-persistence.md#a-trilha-de-auditoria), [14 · F1](../14-audit-explained/F1-trail-backend.md) |
| 2026-11-27 | **F1 · B-13 — o histórico é do `AuditQueryModule`**, com o `auth` entrando por uma função (`FindOwnDevice`) que a composição monta sobre o `GetDeviceUseCase`; os fatos são os `device.*` com o aparelho como sujeito, do mais antigo ao mais novo, até os **mil mais novos**; as respostas, `{ id, sessionId, toolName, kind, decision, at }`, paginadas pela trilha com o filtro `resolvedByDeviceId` | o `application/audit` importar o `application/auth` faria um ciclo (o `auth` já escreve no `audit`); "completos, porque são poucos" não vale para um aparelho testado a cada 30 s por meses — o teto só limita a resposta | `query-device-history.use-case.ts`, `device-history.controller.ts`, `device-history.schema.json` |
| 2026-11-27 | **F1 · B-14 — a revogação do inativo roda no `DeviceExpiryJob`, depois da expiração dos pendentes**, sobre os aprovados de **todos** os usuários com `last_seen_at` antes do corte (`findApprovedUnseenSince`, sem índice — a tabela é pequena e a pergunta é de hora em hora), pelo mesmo `RevokeDeviceUseCase`, com `details: { by: 'job', reason: 'inactive' }`. Um aparelho que abre o app entre a leitura e a revogação é revogado assim mesmo | a mesma varredura que a D-09 pediu; a corrida é de milissegundos contra um corte de dias, e o `UPDATE` guardado já impede trilha dobrada | `revoke-inactive-devices.use-case.ts`, `device-expiry.job.ts` |
| 2026-11-27 | **F1 · `push.flow` S-50 — causa real e correção**: os dois objetos da suíte — o provedor falso e o `PushDispatcher` — são compartilhados entre os testes, e nada esperava o que um teste disparou terminar antes do próximo. Medido com sonda (4 execuções): a retirada (`permissionResolved`) de uma sessão fechada no `afterEach` chegava no `provider.sent` do teste **seguinte**. O `pending = 1` do S-50 é o mesmo vazamento pelo outro contador: o S-23 faz o provedor falhar tudo, inclusive a retirada — que nunca é parada, é a última palavra —, e a nova tentativa dela fica armada por segundos quando o `afterEach` demora mais que o primeiro recuo (a gravação do desfecho por tentativa, da B-08, alongou cada tentativa); o `PushDispatcher.pending` conta todo pedido, e a lia como do S-50 (a sonda não reproduziu essa falha em 4 execuções; a explicação é a que bate com o número). O `afterEach` agora espera a retirada de toda pergunta anunciada no teste, volta o provedor a entregar e espera o `pending` zerar antes de limpar o `sent` | isolamento do fake por teste, sem afrouxar a asserção: o S-50 continua exigindo nada armado | `push.flow.spec.ts` (9 execuções verdes, 3 delas em paralelo) |
---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | A revogação pode ser desfeita por corrida (`save()` reescreve `status`) | ✅ fechado | B-05 (2026-11-27): o `save()` saiu; aprovar e revogar são `UPDATE` condicional e o resto nunca toca `status` — provado com transações intercaladas no PostgreSQL (S-06…S-10) |
| R-02 | Último acesso é dado de rastreamento | ✅ mitigado | B-07 (2026-11-27): só o instante, uma escrita por janela de 5 min; a tabela não tem coluna de endereço, agente nem local (S-20) |
| R-03 | Push de teste como spam ou custo no provedor | ✅ mitigado | B-12 (2026-11-27): 1 a cada 30 s por aparelho (`429` com `Retry-After`; dois pedidos juntos mandam um — S-55, S-56), auditado como `device.pushTested`, só para aprovado com token em app que reconhece o kind (S-50, S-51, S-76) |
| R-04 | Código de verificação lido como senha ou prova | 🔲 aberto | [D-04](decisions.md#d-04--código-de-verificação) decidida: a ajuda e o diálogo dizem que serve para reconhecer — mitiga com B-19 e B-23 |
| R-05 | Revogar em lote o aparelho errado | 🔲 aberto | mitigado por B-20 (confirmação nominal, foco na saída) |
| R-06 | App antigo recebendo o kind `test` | ✅ mitigado | B-15 conferiu o Android do app anterior e fixou a versão mínima `0.0.2`; a B-12 (2026-11-27) recusa com `409 appTooOld` todo `appVersion` anterior, ou sem núcleo semver legível, sem mandar nada (S-76) |
| R-07 | Plano 06 atrasar a navegação, o screen frame ou o centro de notificações | ✅ fechado | o 06 está concluído, com a tela em `/devices` |
| R-08 | Respostas antigas sem aparelho no histórico | ✅ aceito | ficam como "aparelho não registrado nesta versão" (S-63) |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).
