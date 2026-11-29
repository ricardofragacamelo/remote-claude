# Plano 18 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — **plano concluído em 2026-11-28.** `pnpm verify:full` com os onze portões verdes no ciclo 15 (237/237 no e2e web); `pnpm test:e2e:mobile` com as três suítes de `diagnostics_test.dart` e o `vertical_slice_test.dart` verdes, e só as duas falhas alheias já catalogadas (`live_history_test.dart` S-128/S-129, [13 · R-12](../13-claude-settings/progress.md)). F0…F5 feitas em 2026-11-28
**Última atualização:** 2026-11-28
**Bloqueios:** nenhum. O [28](../28-agent-neutral-core/README.md) está concluído, e as decisões em aberto foram fechadas pelo usuário em 2026-11-28 ([decisions.md](decisions.md)); a F0 tomou cinco na execução (D-20…D-24), a F1 sete (D-25…D-31), a F2 sete (D-32…D-38), a F3 catorze (D-39…D-52), a F4 dez (D-53…D-62) e a F5 seis (D-63…D-69)

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-contract.md) | B-01…B-07 | 7/7 | ✅ |
| [F1](F1-log-backend.md) | B-08…B-10, B-12…B-15, B-36 | 8/8 | ✅ |
| [F2](F2-logs-screen.md) | B-16…B-23 | 8/8 | ✅ |
| [F3](F3-health-screen.md) | B-24…B-31 | 8/8 | ✅ |
| [F4](F4-mobile-diagnostics.md) | B-37…B-41, B-43…B-45 | 8/8 | ✅ |
| [F5](F5-e2e.md) | B-32…B-35, B-42 | 5/5 | ✅ |
| **Total** | **B-01…B-10, B-12…B-45** | **44/44** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 149 | 0 | 0 | 149 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 69 | 0 | 0 | 69 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-11-28 | F0 | portão de duplicação (`pnpm lint:dup`), nos portões baratos antes do `verify` | quatro clones da F0 (o `text()` do `devices-search` copiado no `logs-search`; o estado do nível e o item de faceta repetidos nos schemas; a sonda repetindo o teste de modelo) e **dois já vermelhos em `HEAD`**, de fora do plano (`showOutput`/`showTerminal` dos e2e `output-tab` e `terminal`; o "ir para o bolso" repetido no `patrol_test/push_delivery_test.dart`) | `searchText` em `web/src/shared/lib/`; `LogLevelState`, `LogFacet` e o `ModelCheckOutcome` reusado como definições ([D-21](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0)); `showPanelTab` em `e2e/fixtures/workbench.ts`; `intoThePocket` local no teste do patrol | verde: format, lint, typecheck, lint:arch, lint:dup, test:unit, docs, contracts, i18n, neutral; falta o `pnpm verify` |
| 2 | 2026-11-28 | F0 | — | — | — | `pnpm verify` verde: portões 1-7 (cobertura 1134 s, 348 arquivos no limiar); F0 ✅ |
| 3 | 2026-11-28 | F1 | portão de duplicação (`pnpm lint:dup`) e lint (`complexity`), nos portões baratos antes do `verify` | seis clones — o `unfollow` e o schema `{ followId }` repetidos entre `transcript.*` e `diag.logs.*`, o teto de assinaturas repetido entre os dois seguidores, o `isPlainObject` igual ao `isRecord`, e a lista de campos do filtro igual à do `logs-search` do web — e um teste de carga com complexidade 17 | `unfollowHandler`/`unfollowPayload` em `adapter/inbound/ws/unfollow.gateway-handler.ts` (o do transcript passou a usá-lo), `EndableStream` e `SubscriptionRelease` extraídos, o teto do seguidor do log reescrito, `isRecord` do domínio, o tipo do payload inferido do schema, as asserções do S-45 em funções; e o `.env.example` com um comentário por variável | verde: format, lint, typecheck, lint:arch, lint:dup, test:unit, docs, contracts, i18n, neutral, env:docs; falta o `pnpm verify` |
| 4 | 2026-11-28 | F1 | 7 — cobertura (web) | `src/shared/components/markdown/Markdown.tsx` com 87,5 % de branches (11308/11552 no total do web), arquivo que a F1 não tocou; todos os 5507 testes do web verdes | não determinístico: só com os specs do Markdown o arquivo fica em 100 %, e a mesma cobertura do web, rodada de novo sem mudança nenhuma, deu 11312/11552 e passou — a junção da cobertura v8 entre workers varia | nenhuma no código; `pnpm verify` reiniciado do portão 1 | — |
| 5 | 2026-11-28 | F1 | — | — | — | `pnpm verify` verde do portão 1 ao 7 (cobertura 1163 s), e a integração inteira do backend verde (148 arquivos, 2077 testes); F1 ✅ |
| 6 | 2026-11-28 | F2 | 7 — cobertura (o `gates.spec.mjs` roda o `scan:secrets` sobre o histórico) | o gitleaks achou no commit da F1 (`3e1b0d5`) os JWTs falsos e a senha `hunter2-planted` que os testes de redação plantam de propósito (S-31…S-34) | fixture de teste com forma de segredo precisa entrar no allowlist antes do commit | os valores, um a um, no `[allowlist]` do `.gitleaks.toml`, com o motivo — nunca por prefixo; `scan:secrets` verde, e o diretório de trabalho limpo também sem o histórico; `pnpm verify` reiniciado do portão 1 | — |
| 7 | 2026-11-28 | F2 | — | — | — | `pnpm verify` verde do portão 1 ao 7 (cobertura 1142 s); F2 ✅ |
| 8 | 2026-11-28 | F3 | — | — | — | `pnpm verify` verde do portão 1 ao 7 na primeira volta (cobertura 1174 s), com as duas suítes de integração novas verdes (`diagnostics-health-api` 17/17, `claude-health-api` 3/3); F3 ✅ |
| 9 | 2026-11-28 | F4 | — | — | — | `pnpm verify` verde do portão 1 ao 7 na primeira volta (cobertura 1146 s; o app com 2751 testes e 402 arquivos no limiar); F4 ✅ |
| 10 | 2026-11-28 | F5 | e2e web (`pnpm test:e2e specs/diagnostics/`), antes do `verify:full` | 5 de 13 vermelhos, todos da spec, nenhum do produto: o S-117 chamava o `sessionInTab`, que entra de novo numa página já logada; o S-124 lia o trace de uma resposta de outra requisição recusada do mesmo clique; o S-120 procurava o seletor de nível pelo rótulo (o `<label>` envolve as opções); o S-123 procurava a busca da folha como `textbox` (é `searchbox`) e a ajuda como `dialog` (no desktop é um painel, `complementary`) | o workbench aberto pelo endereço e o `openFromDraft`; o trace é o que o erro mostra depois do clique, conferido entre as recusas daquele clique; `combobox` pelo nome; `searchbox` e `complementary` | 13/13 verdes, duas vezes seguidas (2,0 min e 1,9 min) |
| 11 | 2026-11-28 | F5 | e2e do app (`pnpm test:e2e:mobile diagnostics`), antes do `verify:full` | a 1ª volta não chegou aos testes: a porta aleatória do web de limites já estava em uso (`Port 44451 is already in use`), do ambiente; na 2ª, 2 de 3 vermelhos, do teste: o `pageBack` achou dois "voltar" (a cadeia sobre os logs sobre a saúde), e o "Enviar ping" ainda não estava construído na lista; na 3ª, o toque em "Exportar" caiu durante a volta da cadeia | o "voltar" de cima (`.last`); a lista rolada até o ping (`scrollUntilVisible`); o toque em "Exportar" só depois de a cadeia sair da árvore | 3/3 verdes, duas vezes seguidas |
| 12 | 2026-11-28 | F5 | portão de duplicação (`pnpm lint:dup`), nos portões baratos antes do `verify:full` | cinco clones das specs novas: abrir a cadeia de um trace (três vezes), o `rmSync` da pasta própria, o tipo das checagens de tela (igual ao do `devices-screen`), a sequência do fim da spec de celular e do laço de axe (igual à do `terminal`), e a ajuda aberta pelo ícone (igual à do `claude-settings-a11y`) | `openChain` e `discard` em `e2e/fixtures/diagnostics.ts`; `ScreenChecks` e `helpByItsIcon` em `e2e/fixtures/page-checks.ts`, que o `claude-settings-a11y.spec.ts` passou a usar; o teste da ajuda antes do laço de axe | todos os portões baratos verdes (format, lint, typecheck, lint:arch, lint:dup, i18n, neutral, docs, contracts, env:docs, scan:secrets, plan progress, unit da raiz); as specs de diagnóstico e a `claude-settings-a11y` verdes duas vezes seguidas (17/17, 2,1 min cada) |
| 13 | 2026-11-28 | F5 | 9 — e2e (web), no `pnpm verify:full` | o `06·S-162` (`workbench-a11y.spec.ts`, plano 06) percorre as telas globais e esperava em `/diagnostics` o título da moldura da F0, "Logs and diagnostics"; desde a F3, a entrada abre a Saúde ([D-08](decisions.md#d-08--logs-e-saúde-uma-entrada-ou-duas)), com o título "Health" — 235 verdes, 2 vermelhos (os dois temas do mesmo teste) | `e2e/scenarios/workbench-axe.json` espera "Health" em `/diagnostics`; a spec sozinha verde (4/4); `pnpm verify:full` reiniciado do portão 1 | — |
| 14 | 2026-11-28 | F5 | `pnpm test:e2e:mobile` (a suíte inteira, depois do `verify:full` verde) | 45 verdes, 3 vermelhos: o `vertical_slice_test.dart` (S-61) procurava na barra das pastas o botão antigo do diagnóstico deste aparelho (`diagnosticsTitle`), que a F4 trocou pela entrada "Logs e diagnóstico" ([D-08](decisions.md#d-08--logs-e-saúde-uma-entrada-ou-duas)); e os dois do `live_history_test.dart` (S-128/S-129), a pendência já catalogada [13 · R-12](../13-claude-settings/progress.md), que este plano não toca. As três suítes do `diagnostics_test.dart` verdes, e o 05·S-79 também | o S-61 vai pelo caminho de uma pessoa: a entrada, a Saúde, espera o relatório, rola até "Este aparelho" e abre o diagnóstico deste aparelho; sozinho, verde duas vezes seguidas; `pnpm verify:full` e `pnpm test:e2e:mobile` reiniciados do portão 1 | — |
| 15 | 2026-11-28 | F5 | — | — | — | `pnpm verify:full` verde do portão 1 ao 11 (cobertura 1198 s, integração 683 s, e2e web 237/237); `pnpm test:e2e:mobile` com 46 verdes e as duas falhas alheias de 13 · R-12 (`live_history_test.dart` S-128/S-129) — o S-61 e as três de `diagnostics_test.dart` verdes; F5 ✅, plano concluído |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-09-26 | O plano parte do código, não do roteiro: o plano 05 · F1 está **concluído**, a tela de diagnóstico dele é a do app (não há tela web a absorver), `diag` e `health` não estão no catálogo de módulos, e linha `debug` do cliente é descartada com o backend em `info` | verificado no planejamento, antes da primeira task | D-01, D-11, B-01, B-11 |
| 2026-09-27 | **O visualizador mostra só as linhas do backend.** As linhas do web e do app saem do plano: D-01 e D-11 descartadas; D-02 fica só com o operador, sem a metade "log de cliente é do dono" — o visualizador inteiro é do operador, e quem não é recebe a explicação; a redação por forma de texto, que o 05 removeu, passa a ser trabalho declarado deste plano, na leitura (B-03, B-13); toda exportação vai para a trilha (D-07); o "ver nos logs" aparece só para o operador | decisão do usuário: o envio de log do cliente ao backend não é necessário e saiu do código e do [plano 05](../05-hardening-operations/progress.md#escopo-reduzido-ou-adiado); o log do cliente fica no cliente, e o `traceId` liga um erro na tela às linhas do backend ([03-logging](../../architecture/shared/03-logging.md#por-quê-o-mesmo-schema-nas-três-pontas)) | [README](README.md), [decisions.md](decisions.md), [matriz](scenarios.md), B-01, B-03, B-04, B-08, B-13, B-14, B-17, B-18, B-20, B-21, B-23, B-30, B-32 |
| 2026-11-28 | **As 14 decisões em aberto fechadas pelo usuário** (D-02…D-10, D-12…D-16), e uma nova ([D-18](decisions.md#d-18--o-app-ganha-a-tela-de-logs)). Onze como recomendado. Três contra a recomendação ou além dela: **D-04** — o seguir ao vivo é stream no WebSocket (`diag.logs.*`, no molde do `transcript.*`), não long-poll; **D-06** — o nível do backend muda sem prazo, com volta no reinício, trilha, indicador na status bar e `warn` na saúde (`HEALTH_LOG_LEVEL_ELEVATED`); **D-15** — os planos 07, 12 e 13 estão concluídos, e o 18 escreve os provedores deles agora. **D-18**: o app ganha a tela de logs inteira, igual à do web — exceção ao "Não entra" do plano 06, só para logs (a saúde segue no web) | perguntas interativas ao usuário sobre os gaps do plano | [README](README.md) (critério com `pnpm test:e2e:mobile`, escopo, fases, rastreio, árvore, R-02, R-05, R-08 novo), [decisions.md](decisions.md), F0 (B-03, B-04, B-06, B-07), F1 (B-13, B-15, B-36 nova), F2 (B-16, B-19, B-21), F3 (B-25, B-26, B-27), **F4 nova** ([tela de logs no app](F4-mobile-diagnostics.md), B-37…B-41), **E2E renumerada para F5** (B-33, B-42 nova); [matriz](scenarios.md): S-43…S-45, S-51…S-57, S-67, S-70, S-74, S-105, S-119, S-120 reescritos, S-125…S-147 novos |
| 2026-11-28 | [D-19](decisions.md#d-19--o-app-ganha-a-tela-de-saúde): **a tela de saúde também vai ao app**, revendo a D-18 no mesmo dia — para todo autenticado, com o filtro por papel da D-09, o ritmo da D-16, a sonda pela extensão do motor no app, "Este aparelho" apontando para a tela do 05 · B-11, e a navegação da D-08 | pedido do usuário | [README](README.md), [decisions.md](decisions.md), F4 renomeada para [Logs e saúde no app](F4-mobile-diagnostics.md) (B-41 ampliada, B-43…B-45 novas), F5 (B-42 ampliada), [matriz](scenarios.md): S-145 reescrito, S-148…S-157 novos |
| 2026-11-28 | **F0 executada.** O catálogo de módulos já tinha o `diag` (o texto da B-01 dizia que não): a F0 o refinou e acrescentou `health` e `diagnostics`. Cinco decisões da execução: [D-20](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0) — os schemas HTTP sem `x-route` até o controller; [D-21](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0) — `elevatedSince` no lugar do `until`, `logLevel`/`buffer` só ao operador, `reset 'restarted'` que segue, e os campos da saúde e da sonda; [D-22](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0) — chaves de i18n com três partes (`diagnostics.reason.*`, `diagnostics.logsHelp.*`, `engines.claude.health.fixInstall`…) e a `fixKey` lida pelo `i18n:check`; [D-23](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0) — no app só o normativo (rotas `/health` e `/logs`), as chaves de ARB na F4; no ambiente só `RC_OPERATOR_SUBS`; a `0036` acrescenta só os dois `diagnostics.*` (o `engine.diagnosticsProbed` já estava no CHECK); [D-24](decisions.md#d-20-a-d-24--decididas-na-execução-da-f0) — o aviso do filtro descartado guardado na validação do router | o texto da F0 não fechava esses pontos, ou uma regra verificada por máquina (portão de rotas, profundidade das chaves, chave órfã) não deixava o texto valer como estava | F0 (B-01…B-07), F1 (B-14, B-36: `x-route` e as variáveis do seguir), F2 (B-16: o store do aviso), F3 (B-26, B-28: `x-route`), F4 (B-37, B-41: rotas `/health` e `/logs`, chaves de ARB), [decisions.md](decisions.md) |
| 2026-11-28 | **F1 executada** — sete decisões da execução ([D-25…D-31](decisions.md#d-25-a-d-31--decididas-na-execução-da-f1)): **D-25**, medido: o filho do `pino` 10 segue o nível do raiz, e o nível em execução só muda o raiz; **D-26**, a porta `LogStore` só guarda e percorre — consulta, facetas, rastreio, exportação e seguir saem pelo `LogReading`, e a busca casa na linha redigida; **D-27**, o seguir é puxado (4 olhadas/s, 500 linhas/frame, 20 000 percorridas por olhada), pula e soma `gap` acima de 1 MB no `bufferedAmount`, nunca recebe o próprio eco, e `RC_LOG_FOLLOW_*` valem 2 e 8 por padrão; **D-28**, linha guardada como texto + cabeça, corte que segue JSON (`fields.cut`), reserva fixa de 4 MB, cursor `<época>.<seq>` e cursor forjado como `INVALID_INPUT`; **D-29**, exportação da mais antiga à mais nova, `limit` do teto que cortou, trilha sem o texto da busca, trilha fora = `503` com `diagnostics.error.trailUnavailable` (chave nova no web), `elevatedSince` desde a saída do configurado; **D-30**, `@ReadsTheLog()` e o `framePayloadForLog` dos frames `diag.logs.*`; **D-31**, as suítes de integração passam a gravar pelo logger do produto (só o destino é trocado) e nascem em `trace` | o texto da F1 deixava esses pontos abertos, ou uma medição (D-25) os respondia | F1 (B-08…B-10, B-12…B-15, B-36), [decisions.md](decisions.md), `.env.example` e [13-environment-variables](../../architecture/shared/13-environment-variables.md) (`RC_LOG_BUFFER_BYTES`, `RC_LOG_FOLLOW_MAX_PER_CONNECTION`, `RC_LOG_FOLLOW_MAX`), [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) (`SERVICE_UNAVAILABLE` nos diagnostics), `scripts/contracts-route-exceptions.json` (a exportação), os `x-route` dos schemas HTTP do log; para a F3: o contador de falhas do buffer (`LogTee.failures`) que a saúde mostra (o lado "aparece na saúde" do S-24) e o `ChangeLogLevelUseCase.state()` que o `HEALTH_LOG_LEVEL_ELEVATED` lê |
| 2026-11-28 | **F2 executada** (falta o `pnpm verify`) — sete decisões da execução ([D-32…D-38](decisions.md#d-32-a-d-38--decididas-na-execução-da-f2)): **D-32**, a linha aberta num painel sob a lista (folha de tela cheia abaixo de `md`) e "quebrar" com três linhas de altura fixa, para a lista virtualizada; **D-33**, os indicadores de nível como itens da status bar **e** marca na entrada "Logs e diagnóstico" da navegação global (a status bar só existe no workbench); **D-34**, o "ver nos logs" do `TraceLink` oferecido pela feature num store de `shared/hooks/`, só ao operador; **D-35**, `engine.` como prefixo de operação, "excluir módulo" como termo `!módulo`, facetas sem módulo e operação, período como instante UTC; **D-36**, seguir desligado ao abrir, recusa nunca retentada sozinha, teto de 20 000 linhas, e o ack `diag.logs.following` entregue aos observadores do cliente WS (faltava); **D-37**, comandos `logs.*` e a forma das cópias; **D-38**, `useSearchDraft` e `usePageVisible` em `shared/hooks/` pelo portão de duplicação | o texto da F2 deixava esses pontos abertos, ou uma regra verificada por máquina (duplicação, `shared` sem `features`) não deixava o texto valer como estava | F2 (B-16…B-23), [decisions.md](decisions.md), [web/02](../../architecture/web/02-folder-structure.md) (a feature e os `shared/` novos), [web/05](../../architecture/web/05-logging.md) (onde mora o nível do navegador), `web/src/shared/api/ws-client.ts` (o ack), `ErrorState` (o `TraceLink`), o estado de erro comum de todo o app |
| 2026-11-28 | **F3 executada** — catorze decisões da execução ([D-39…D-52](decisions.md#d-39-a-d-52--decididas-na-execução-da-f3)): **D-39**, os limiares (event loop 200 ms ou heap 90 %; disco 2 GiB/512 MiB; buffer descartando com menos de 15 min; o tee que falhou é `warn` próprio); **D-40**, a sonda é o `ModelCheck` do plano 13, uma por vez e três a cada dez minutos na instalação, trilha depois da resposta (`503` retém a resposta), falha sem resposta é `failed` com `reason`; **D-41**, o login do plano 13 é a última resposta da instalação (`latest()`), nunca uma sonda — sem resposta, o item fica `ok` com login desconhecido —, a extensão entra por `EngineHealthExtension` e o item próprio é `claude.installation`; **D-42**, camadas `operator` e `owned` filtradas por `viewOfOutcome`, e `traceId?` no relatório (contrato aditivo, TS e Dart); **D-43**, as portas das fontes (allowlist relida com raízes à parte, discovery pedida de novo, `_migrations` contra os arquivos, push só configurado, purga do job deste processo, watchers sem teto da instalação); **D-44**, os fixtures da integração (banco e provedor parados de verdade no fim, `stop()` do provedor fecha as conexões vivas, `ModelCheck` controlado no S-103); **D-45**, o ping desabilitado com socket caído troca o 06 · S-140; **D-46**, o registro `engineHealthExtensions` do web, a sonda só ao operador; **D-47**, só o atalho `R`; **D-48**, recuo de 2 s a 60 s e atualização por `GET`; **D-49**, redação do relatório no web e 50 linhas `warn+` ao operador; **D-50**, `WsClient.stats()`; **D-51**, ordem dos grupos e títulos; **D-52**, o pool do banco ouve o próprio `error` (`db.pool.idleClientError` em `warn`) — sem isso, o banco reiniciado derrubava o backend | o texto da F3 deixava esses pontos abertos | F3 (B-24…B-31), [decisions.md](decisions.md), contrato (`diagnostics-health-report` com `traceId` e `x-route`; `x-route` da sonda), [backend/03](../../architecture/backend/03-modules.md) (portas, fontes, limiares, sonda, login), `.env.example` e [13-environment-variables](../../architecture/shared/13-environment-variables.md) (`RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`), [web/02](../../architecture/web/02-folder-structure.md) e [web/03](../../architecture/web/03-ui-system.md), plano 06 · S-140 (o ping desabilitado) |
| 2026-11-28 | **F4 executada** — dez decisões da execução ([D-53…D-62](decisions.md#d-53-a-d-62--decididas-na-execução-da-f4)): **D-53**, o compartilhamento é um canal do app (`remote_claude/share`, `ACTION_SEND` + `FileProvider` só da pasta `share/` do cache), sem pacote novo, e a exportação é nomeada pelo app (`backend-log-<UTC>.jsonl`); **D-54**, o "ver nos logs" do `ErrorView` vem de um `TraceLinkScope` do `core/` que a feature oferece só ao operador, e "copiar o id do rastreio" é de todos; **D-55**, o registro `EngineHealthExtension` da saúde no app, com a tradução das chaves do motor, e a sonda do Claude em `lib/engines/claude/diagnostics/`; **D-56**, 5 000 linhas na vista do celular; **D-57**, `WsClient.stats` e o ack `diag.logs.following` entregue aos observadores (o app não o entregava); **D-58**, o ritmo da saúde (primeiro plano e no topo, recuo de 2 s a 60 s, `429` pelo `retryAfterSeconds` do envelope); **D-59**, o ping da saúde é o da feature `session`, medido pelo `nonce`; **D-60**, a folha de filtros com período só por atalhos e o endereço que não recusa; **D-61**, nenhum provider da feature repete sozinho; **D-62**, o gerador do app passa a reconstruir `lib/engines/**.g.dart` (apagava e não refazia) | o texto da F4 deixava esses pontos abertos, ou o código do app não entregava o que ela pedia (o ack, as estatísticas do socket, o código gerado das extensões) | F4 (B-37…B-41, B-43…B-45), [decisions.md](decisions.md), [mobile/02](../../architecture/mobile/02-folder-structure.md), [mobile/03](../../architecture/mobile/03-state-and-data.md), [mobile/04](../../architecture/mobile/04-ui.md), `scripts/mobile.mjs` (`GENERATED_OUTPUTS`), `core/widgets/copy_text.dart` (o "copiar e dizer" que a conversa também passou a usar) e `core/network/follow_handle.dart` (exigidos pelo portão de duplicação) |
| 2026-11-28 | **F5 executada** (falta o `pnpm verify:full` e o `pnpm test:e2e:mobile`) — sete decisões da execução ([D-63…D-69](decisions.md#d-63-a-d-69--decididas-na-execução-da-f5)): **D-63**, a porta de teste `/e2e/diagnostics` do backend roteirizado (`backend/test/e2e/diagnostics-door.ts`): as portas dos checks atrás de um interruptor (banco, allowlist, a CLI do motor padrão, push, identidade) e a rajada de log pelo logger do produto — o push sem credencial é `warn`, como a B-25 o julga; **D-64**, `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES=1` no stack de teste, o indicador na navegação e na status bar, a trilha por `GET /audit-events`; **D-65**, o segredo do S-117 no comando do teste de regras e num prompt, provado sobre as linhas que o carregaram; **D-66**, "sem atraso" medido no contrato (o turno antes do último lote, em menos de 1,5 s) e "durante a rajada" na tela; **D-67**, o `approver` é o B do S-118, e o "Tentar de novo" de uma pasta recusada é o clique do S-124; **D-68**, no app, o canal de compartilhar respondido no teste e a ação etiquetada; **D-69**, o `disk` mede o ancestral que existe enquanto o armazém de checkpoints não nasce — antes, toda instalação nova via o item em `fail` por `ENOENT` | o texto da F5 deixava esses pontos abertos | F5 (B-32…B-35, B-42), [decisions.md](decisions.md), `scripts/lib/stack.mjs` (o limiar do stack de teste), [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) (a porta dos diagnósticos), `.gitleaks.toml` (os dois segredos do S-117), `e2e/scenarios/` (`diagnostics.json`, `mobile-diagnostics.json`, `mobile-diagnostics-not-operator.json`) |
| 2026-10-10 | [D-17](decisions.md#d-17--ajuste-às-diretivas-do-plano-28): o plano nasce sobre o núcleo neutro do 28 — um item de saúde por motor pelo `describe()` com `HEALTH_AGENT_*`, os checks e a sonda do Claude registrados pela extensão (`POST /engines/claude/diagnostics/probe`, `claude.diagnosticsProbed`), categoria por motor, `engine.*` nos logs e no rastreio | pedido do usuário: ajustar os planos não executados às diretivas do [plano 28](../28-agent-neutral-core/README.md) (isolamento, regras pelo dialeto, contrato canônico) | [README](README.md), B-02, B-05, B-06, B-07, B-18, B-20, B-23, B-26, B-28, B-29, B-31; D-14, D-15 (texto); S-39, S-100, S-101, S-104, S-110. 2026-10-10 (revisão dos gaps do 28): kind da sonda `engine.diagnosticsProbed` com o motor no payload (28 · D-10); rotas novas com tipo em `packages/contracts/schema/http/` (28 · D-09) — D-14, D-17, F0 (cabeçalho, B-05, B-06), F3 (B-26), S-104 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-09-27 | B-11 (as linhas do cliente no buffer, com o nível delas); S-26…S-30 (linhas do cliente), S-36 e S-37 (isolamento por dono), S-76 (estado do envio do `LogBuffer` do web); a fonte `web`/`app` no filtro, nas facetas e no registro, e o `scope: own` da consulta; o envio opcional em desenvolvimento (`VITE_LOG_SHIP`) da D-12; R-07 encerrado | decisão do usuário: o log do web e do app fica no console de cada um, e não há mais linha de cliente chegando ao backend para ler. IDs ficam vagos, sem reaproveitamento | **a lugar nenhum** — removido junto com o envio de log do cliente no [plano 05](../05-hardening-operations/progress.md#escopo-reduzido-ou-adiado) |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | A tela vira o vazamento: log de backend em `debug` atravessando a rede | 🔲 aberto | redação por forma na leitura (B-13), operador (D-02), S-31…S-34, S-117 |
| R-02 | Laço de amplificação: a consulta logada entra no buffer e é lida de novo | 🔲 aberto | rotas `diagnostics` logam só metadados (B-10, S-25) |
| R-03 | Append lento atrasa toda linha do backend — e a sessão junto | 🔲 aberto | append síncrono e constante, falha contida (S-24, S-46) |
| R-04 | O buffer some no reinício, justo depois de um crash | 🔲 aberto | declarado na tela; persistir vai para o plano 19 (D-03) |
| R-05 | Nível elevado esquecido | 🔲 aberto | sem prazo por decisão do usuário (D-06): mitigado por volta no reinício, trilha, indicador do operador e `warn` na saúde (S-133, S-134); o do navegador tem prazo (D-12) |
| R-06 | A sonda ativa do Claude consome o plano do dono da máquina | 🔲 aberto | só operador, uma por vez, auditada (D-14) |
| R-08 | A rajada de log disputa a connection com os frames de sessão | 🔲 aberto | lotes com teto e `gap` no lugar de fila (B-36, S-129) |
| R-07 | Linha `debug` do cliente descartada com o backend em `info` — medido no código | ✅ encerrado | 2026-09-27: as linhas do cliente não chegam mais ao backend; D-11, B-11 e S-26 saíram |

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
