# Plano 34 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído (2026-12-11): `pnpm verify:full` com os onze portões verdes no ciclo 32 (e2e web 294/294), `pnpm test:e2e:mobile` 62/62 e `pnpm test:e2e:live` 2/2 (S-225, S-226)
**Última atualização:** 2026-12-16
**Bloqueios:** nenhum — os planos 31 e 32 estão concluídos, e o spike da F0 fechou D-01, D-02 e D-24 (2026-12-10)

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
F6 ████████████████████ 100%   ✅ concluída
F7 ████████████████████ 100%   ✅ concluída
F8 ████████████████████ 100%   ✅ concluída
F9 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-spike-parking.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-handoff-and-batches.md) | B-03…B-09 | 7/7 | ✅ |
| [F2](F2-verify.md) | B-10…B-13 | 4/4 | ✅ |
| [F3](F3-errors-and-remediation.md) | B-14…B-18 | 5/5 | ✅ |
| [F4](F4-preflight-autonomy-git.md) | B-19…B-22 | 4/4 | ✅ |
| [F5](F5-long-wait.md) | B-23…B-26 | 4/4 | ✅ |
| [F6](F6-templates.md) | B-27…B-29 | 3/3 | ✅ |
| [F7](F7-web.md) | B-30…B-33 | 4/4 | ✅ |
| [F8](F8-mobile.md) | B-34…B-36 | 3/3 | ✅ |
| [F9](F9-e2e.md) | B-37…B-40 | 4/4 | ✅ |
| **Total** | **B-01…B-40** | **40/40** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 229 | 0 | 0 | 229 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 99 | 0 | 0 | 99 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | F0 | 1 — formatação | os quatro arquivos novos do spike escritos sem o Prettier | `prettier --write` | ✗ → ciclo 2 |
| 2 | 2026-12-10 | F0 | 3 — tipos | o `answered` do kit do spike tipado com `unknown`, e o `answeredWithFirstOptions` pede um registro (a complexidade do lint, vista no mesmo ciclo antes do portão, também corrigida: `readBack` e `writtenBy` extraídos, `chosenRecordings` por um `named`) | o tipo do kit corrigido | ✗ → ciclo 3 |
| 3 | 2026-12-10 | F0 | — | — | — | ✅ portões 1–7 verdes (cobertura 1502 s) |
| 4 | 2026-12-10 | F1 | 3 — tipos | o teste novo da importação com literais tipados como `string` (`labelOrigin`, `status`): o `tsc` do backend sozinho não lê os testes, o `pnpm typecheck` lê | `as const` nos literais; daqui em diante, `pnpm typecheck` da raiz antes do portão | ✗ → ciclo 5 |
| 5 | 2026-12-10 | F1 | 7 — cobertura | `run-loop-flow.ts` com 88,6 % de ramos: os caminhos defensivos (laço que sumiu, lote já encerrado, início de lote que outro escritor ganhou) sem teste | `loop-flow-edges.spec.ts`, um host falso que exercita cada um — 96,2 % | ✗ → ciclo 6 |
| 6 | 2026-12-10 | F1 | — | — | — | ✅ portões 1–7 verdes (cobertura 1470 s) |
| 7 | 2026-12-10 | F2 | 7 — cobertura (neutralidade, pelos testes dos scripts) | `'claude'` escrito como o motor padrão no `verify-action.ts`: o núcleo não nomeia motor (regra 12) | o núcleo passa `null`, e o adapter das regras usa o motor padrão da instalação | ✗ → ciclo 8 |
| 8 | 2026-12-10 | F2 | 7 — cobertura (integração) | os specs das migrations 0036, 0042, 0043 e 0044 excluem os tipos de trilha que vieram depois, e não conheciam `workflow.verified`; o mapper das decisões devolvia `titleKey: null` em toda decisão | o tipo novo nas quatro exclusões; as chaves só aparecem quando existem | ✗ → ciclo 9 |
| 9 | 2026-12-10 | F2 | 1 — formatação | o spec de migration editado no ciclo 8 fora do Prettier (a checagem prévia rodou em segundo plano, e a saída não foi lida) | `prettier --write`; checagens prévias em primeiro plano | ✗ → ciclo 10 |
| 10 | 2026-12-10 | F2 | 7 — cobertura | `verify-action.ts` com 80,7 % de ramos: `??` e `?.` defensivos de casos que o motor impede, e ramos reais sem teste | os defensivos trocados pelo que o motor garante (a entrada, o alvo, o começo da execução); testes da pasta da última sessão, da parte não coberta concedida, do prazo padrão e do comando que não rodou — 100 % | ✗ → ciclo 11 |
| 11 | 2026-12-10 | F2 | — | — | — | ✅ portões 1–7 verdes (cobertura 1462 s) |
| 12 | 2026-12-10 | F3 | 3 — tipos | os `details` do `workflow.remediated` com as duas versões numa lista (a trilha só leva valores simples), e um teste chamando o controle de lote sem `from`; a checagem prévia (`pnpm -s typecheck \| tail`) não mostrou a falha | `fromVersion` e `toVersion`; `from: null` no teste; a checagem prévia lê o código de saída | ✗ → ciclo 13 |
| 13 | 2026-12-10 | F3 | — | — | — | ✅ portões 1–7 verdes (cobertura 1480 s) |
| 14 | 2026-12-11 | F4 | — | — | — | ✅ portões 1–7 verdes no primeiro ciclo (cobertura 1491 s) |
| 15 | 2026-12-11 | F5 | — | — | — | ✅ portões 1–7 verdes no primeiro ciclo (cobertura 1473 s) |
| 16 | 2026-12-11 | F6 | 1 — formatação | o campo `default` do contrato do input de um modelo é palavra reservada do Dart: o `protocol.g.dart` gerado não se formata | `defaultValue`; a formatação do app entra nas checagens prévias depois de `contracts:generate` | ✗ → ciclo 17 |
| 17 | 2026-12-11 | F6 | 6 — unidade | as chaves dos modelos com quatro segmentos (`workflow.template.batches.title`); o teste de i18n do web aceita três, e o `i18n:check` não olha isso | as chaves com três segmentos (`workflow.template.batchesTitle`…), e as opções do pré-voo também | ✗ → ciclo 18 |
| 18 | 2026-12-11 | F6 | — | — | — | ✅ portões 1–7 verdes (cobertura 1493 s) |
| 19 | 2026-12-11 | F7 | — | — | — | ✅ portões 1–7 verdes de primeira (cobertura 1514 s) |
| 20 | 2026-12-11 | F8 | 2 — lint | o lint do app mede a complexidade ciclomática por função (≤ 10), que o `flutter analyze` sozinho não mede: `controlsOfBatch`, `_item` da página da execução e `answersOf` passavam | as regras dos controles numa tabela, o `_item` dividido em confirmar, perguntar a reversão e abrir o chat, a lista aprovada numa função própria; `node scripts/mobile.mjs analyze` entra nas checagens prévias | ✗ → ciclo 21 |
| 21 | 2026-12-11 | F8 | 7 — cobertura | `session-changes.spec` S-118 (403 numa leitura durante 40 regravações) — o teste que a memória já registra como não determinístico, arquivo intocado desde o plano 28; sozinho, falhou 1 de 4 vezes | nenhuma — rodado de novo desde o portão 1 | ✗ → ciclo 22 |
| 22 | 2026-12-11 | F8 | 7 — cobertura | o teste da F7 que confere a chave do título na decisão de `run@1` lia a execução logo que a decisão aparecia na caixa, antes de a execução gravar o vínculo — corrida do teste, não do produto | o teste espera o vínculo (`w.until`) antes de ler; 3/3 sozinho | ✗ → ciclo 23 |
| 23 | 2026-12-11 | F8 | 7 — cobertura | o mesmo spec, um passo antes: a decisão escalada ainda não estava na caixa quando o teste a leu (corrida da F3, que a carga da cobertura passou a expor) | a caixa lida até ter a decisão (`waitFor`), o que protege também o S-102; 3/3 sozinho | ✗ → ciclo 24 |
| 24 | 2026-12-11 | F8 | — | — | — | ✅ portões 1–7 verdes (cobertura 1498 s) |
| 25 | 2026-12-11 | F9 | 6 — unit | o teste do classificador que exige um destino para toda ferramenta anunciada nas gravações achou `StructuredOutput`, que as gravações com saída estruturada da B-37 anunciam | `StructuredOutput` entra na tabela do Claude como linha genérica, como as outras anunciadas que o produto não desenha (o CLI a libera sozinho) | ✗ → ciclo 26 |
| 26 | 2026-12-11 | F9 | 7 — cobertura | `test/integration/scripts/cli.spec.mjs` roda `pnpm plan progress`, que sai com 1 quando todas as tarefas de um plano estão feitas e a "Fase corrente" e o histórico geral não dizem que ele terminou | a "Fase corrente" diz que o plano terminou nas tarefas, com o fechamento pendente, e o histórico geral ganha o marco do plano 34 | ✗ → ciclo 27 |
| 27 | 2026-12-11 | F9 | 7 — cobertura | `recorded-fixtures.spec` exige que toda gravação seja captura do SDK real, salvo as listadas como feitas à mão; a `invalid-handoff-turn` da B-37 é feita à mão (o SDK valida a saída e o agente real nunca termina com uma nota que não cabe no esquema) e não estava na lista | a gravação entra na lista das feitas à mão, com um caso próprio que confere a marcação e a nota sem `summary` | ✗ → ciclo 28 |
| 28 | 2026-12-11 | F9 | 7 — cobertura | `session-changes.spec` S-118 — o mesmo teste não determinístico do ciclo 21, arquivo intocado por este plano; o resto do portão passou (11 073 testes, só esse vermelho) | nenhuma — rodado de novo desde o portão 1 | ✗ → ciclo 29 |
| 29 | 2026-12-11 | F9 | — | — | — | ✅ portões 1–7 verdes (cobertura 1592 s) |
| 30 | 2026-12-11 | fechamento | 8 — integração | `pnpm verify:full`: portões 1–7 verdes; o 8 parado no teto de 15 min, com a última parte (widgets do app) imprimindo "All tests passed" — lentidão de um portão que cresceu, não defeito | o portão 8 ganha 30 min, como o 7 ([D-97](decisions.md#f9--e2e)); o teste dos portões confere | ✗ → ciclo 31 |
| 31 | 2026-12-11 | fechamento | 9 — e2e | `pnpm verify:full`: portões 1–8 verdes (o 8 em 954 s, acima do teto antigo); no 9, 289 verdes e 2 vermelhos: o 32·S-225, que lia a aba de erros como antes da F7 (a mensagem sem o passo, o botão "Try again") e achou `skipItem` oferecido num passo fora de lote; e o 21·S-74 (busca do leitor de PDF), deste plano nada tocou e verde sozinho | o e2e do 32 lê o formato da F7; `skipItem` só num lote ([D-98](decisions.md#f9--e2e)); as duas specs verdes sozinhas | ✗ → ciclo 32 |
| 32 | 2026-12-11 | fechamento | — | — | — | ✅ `pnpm verify:full` com os onze portões verdes (cobertura 1579 s, integração 926 s, e2e 294/294 em 1046 s) |
| 33 | 2026-12-16 | F7 (mudança depois do fechamento) | — (achado pelo usuário: não se entende para que serve "Executar um modelo" ao lado de "Workflows") | a D-84 deu aos modelos um lugar próprio na navegação | D-99: os modelos dentro de "Novo workflow", com quando usar cada um; S-227 a S-229 verdes | ✅ verde no `pnpm verify:full` do fechamento do [plano 40](../40-workflow-canvas-editing/progress.md) (ciclo 28) |
| — | 2026-12-11 | fechamento | e2e do app | — | — | ✅ `pnpm test:e2e:mobile` completo, 62/62 em 22 min (os intermitentes conhecidos 05·S-79, 17·S-116 e 28·S-125 passaram) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-11 | D-89…D-96 (a worktree dentro da pasta, a regra do pré-voo revogada no fim, a recomendação sem porquê, a marcação compartilhada do agente roteirizado, os exemplos próprios do e2e, o formulário do app relendo as pastas, a falha repetida diagnosticada antes de escalar, a verificação muda consertada) | o e2e da F9 e o S-79 acharam cinco defeitos de produto (regras fora do alcance da worktree, regra do pré-voo viva depois do fim, formulário do app sem a pasta aberta no web, falha repetida escalada sem diagnóstico, conserto quebrado por verificação sem saída) e um de texto ("Por quê:" vazio) | F3, F4, F6, F8, F9 |
| 2026-12-11 | D-85…D-88 (a spec pelo painel de arquivos, o push de lote abrindo a execução, as remediações que ficam no web, as pastas compostas pelo roteador do app) | o que o app permite sem cruzar as regras dele | F8 |
| 2026-12-11 | D-79…D-84 (as rotas de log e de diff da execução, por que um lote foi pulado sem coluna nova, a consequência como chave, a chave do título na decisão de `run@1`, quem aplicou no `409` de remediação, "Executar" como lugar próprio da navegação) | o painel e a caixa pediam o que o backend não servia | F7 |
| 2026-12-11 | D-75…D-78 (o workflow que carrega as execuções de um modelo, "Personalizar" com os textos do cliente, as chaves numa decisão de modelo, o texto gerado a cada disparo) | o que os cenários da F6 pediram ao rodar | F6 |
| 2026-12-11 | D-67…D-74 (`dependsOn` e o lote resolvido, o prazo do pedido pela origem da sessão, como estacionar, as perguntas da nota estacionando o lote, o lote estacionado enquanto outro roda, parar uma execução estacionada, a conversa que não reabre, o diagnóstico) | o que os cenários da F5 pediram ao rodar | F5 |
| 2026-12-11 | D-59…D-66 (o `git` pelo `execFileText` com a regra de arquitetura, a trava da pasta por índice único parcial, a worktree ao lado da pasta, o git preparado depois do pré-voo, a chave do commit, o que o perfil faz sozinho, a forma do pré-voo, a pasta do pré-voo sem `git`) | o que os cenários da F4 pediram ao rodar | F4 |
| 2026-12-10 | D-47…D-58 (para onde vai `retryWithGuidance`, a visita a mais de quem retoma à mão, `remediation` como raiz de template e `next_guidance`, a escalada pulando o `onError`, o `diagnose` que relevanta o erro, `failed → paused`, o lote em curso e o primeiro pendente, a regra de `grantRuleAndRetry` na pasta da recusa, `editAndResume` com versão mais nova e válida, `default("")` que rende, o lote `failed` que volta a `running`, recusa de ferramenta como `permissionDenied`) | o que os cenários da F3 pediram ao rodar contra o 32 | F3 |
| 2026-12-10 | D-41…D-46 (chaves nas decisões do backend, a origem `approval`, o prazo de 30 min, o comando fora da vez com a espera `command`, o grupo de processos, a verificação que falha o passo) | o contrato do 31, a regra 2, um `sh -c` que deixava netos vivos, os dois exemplos da proposta | F2 |
| 2026-12-10 | D-32…D-40 (lote lido do estado gravado, `escalate` até a B-18, visitas por lote, pushes de lote juntados, forma da pergunta `list`, escopo dentro do laço e as duas correções da validação do 32, `items` inválido como `invalidOutput`, campos ligados por fase, lista vazia num template) | o que o 32 entregou e o que os cenários pediram ao rodar | F1 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-12-11 | numa execução parada no ponto seguro entre dois lotes, o lote seguinte aparece `running` sem sessão aberta (o laço marca o lote antes de o ponto seguro segurar); "Continuar" o roda normalmente e nenhum lote feito roda de novo (S-218 verde) | é inconsistência de exibição, não de execução, e mexer no laço do executor no fim do plano arrisca o que os cenários já provam | próximo plano que tocar o executor de workflows |
| 2026-12-10 | a decisão do `escalate` (S-25 cobre skip e stop; o `escalate` deixa o lote `blocked` e o erro aberto) | é a decisão com as remediações da B-18, o mesmo mecanismo para todo erro escalado ([D-33](decisions.md#f1--nota-de-passagem-e-lotes)) | F3 · B-18 (S-101…S-104) |
| 2026-12-11 | traduzir no web e no app as chaves das conversas estacionadas (`workflow.decision.parkedTitle`, `workflow.parked.*`) e mostrar no painel o lote estacionado e desde quando | são telas | F7 · B-31, B-32; F8 · B-35 |
| 2026-12-11 | escolher o perfil de autonomia no disparo; traduzir no web e no app as chaves do pré-voo (`workflow.decision.preflightTitle`, `workflow.preflight.*`) e mostrar o branch e o commit de cada lote | são telas | F7 · B-30, B-32; F8 · B-34, B-36 |
| 2026-12-10 | os dependentes de um lote pulado (S-84) e o diagnóstico automático dos modelos do produto (S-79) — a parte da F3 de cada um passa (`chained-remediation.spec`) | `dependsOn` chega na F5 (feito, 2026-12-11); os modelos, na F6 | F5 · B-25 (S-84 ✅); F9 (S-79 ✅, 2026-12-11, com a D-95) |
| 2026-12-10 | a mensagem própria da regra `maxItems` no formulário (o web mostra a do tipo) e o desenho da pergunta `list` | são telas | F7 · B-30, B-32; F8 · B-34, B-36 |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | O spike reprova o estacionamento | ✅ fechado | o spike aprovou (discovery 01 §16); D-01, D-02, D-24 ✅ |
| R-02 | O modelo não coopera com a saída estruturada | ✅ fechado | B-40, 2026-12-11, CLI 2.1.309 e Agent SDK 0.3.277: a nota de passagem e o diagnóstico vieram válidos de primeira (diagnóstico com confiança `high` e `retryWithGuidance` sugerido); US$ 0,87 nos dois casos |
| R-03 | O comando de verificação é shell no projeto do usuário | ✅ fechado | só roda com regra concedida por humano, pela mesma avaliação de uma chamada do agente (S-49, S-50), e um `deny` vence (S-54); o log de I/O traz comando e código, nunca a saída (S-48); a regra "durante a execução" é revogada no fim (D-90) |
| R-04 | O log de verificação traz segredo | aceito | o log fica só no registro do usuário, com teto e começo e fim preservados (S-46, D-11, `RC_WORKFLOW_RUN_LOG_MAX_BYTES`); filtrar segredo segue fora, como no R-04 do [plano 33](../33-workflow-run-exchange/README.md), que avisa antes de exportar |
| R-05 | Execução longa esgota as vagas de sessão | ✅ fechado | o spike aprovou o estacionamento, que libera a vaga (S-145, S-147, S-150); sem `resume`, a sessão é encerrada depois do `holdFor` (S-151, D-24); parar descarta a espera (S-161); sem vaga, o pré-voo só avisa (S-125) |
| R-06 | Git briga com o usuário na mesma pasta | ✅ fechado | o git passa pela porta, sem `push` (S-105…S-111); com worktree, ela mora em `.remote-claude/worktrees/` da pasta, fora do `git status` dela (D-89) |
| R-07 | As fronteiras com o 31 e o 32 se movem | ✅ fechado | os dois estavam fechados durante todo o plano; a caixa do 31 foi estendida, não alterada (D-31), e um registro `run@1` exportado pelo 32 continua válido (S-06) |
| R-08 | A estimativa de custo do pré-voo erra | aceito | só avisa |
| R-09 | O plano 15 está ⛔ | ✅ fechado | o plano usou só o que o 15 já entregou (avaliar e conceder regra); a validade cabe no teto (D-12 ✅); os lembretes vêm do [plano 31](../31-workflow-decisions/README.md) (D-25), e nada do plano ficou travado pelo 15 |
| R-10 | O e2e é longo | aceito | o web da F9 roda em 1,3 min (o caso de pausar e parar leva 49 s pelas esperas de 15 s); o do app, em 55 s |
| R-11 | Outra sessão na mesma árvore roda `verify` | aceito | é do ambiente, não do produto: os processos foram conferidos antes de cada `pnpm verify`, e nenhum dos 32 ciclos caiu por isso |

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
