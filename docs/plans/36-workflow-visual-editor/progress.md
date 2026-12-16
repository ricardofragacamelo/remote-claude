# Plano 36 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** — (plano concluído em 2026-12-14)
**Última atualização:** 2026-12-16
**Bloqueios:** nenhum — os planos [32](../32-workflow-engine/README.md), [33](../33-workflow-run-exchange/README.md) e [34](../34-workflow-chained-work/README.md) estão concluídos, e as quatro decisões abertas (D-02, D-04, D-07, D-12) foram decididas em 2026-12-13

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
F6 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-canvas.md) | B-05…B-09 | 5/5 | ✅ |
| [F2](F2-yaml-sync.md) | B-10…B-14 | 5/5 | ✅ |
| [F3](F3-editor-tools.md) | B-15…B-21 | 7/7 | ✅ |
| [F4](F4-run-flow.md) | B-22…B-26 | 5/5 | ✅ |
| [F5](F5-mobile-flow.md) | B-27…B-30 | 4/4 | ✅ |
| [F6](F6-e2e.md) | B-31…B-33 | 3/3 | ✅ |
| **Total** | **B-01…B-33** | **33/33** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 166 | 0 | 0 | 166 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 52 | 0 | 0 | 52 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-13 | F0 | 2 · lint | `no-unused-vars` num `_id` desestruturado do teste de contrato da raiz (S-03) | o nó sem `id` montado com `id: undefined`; `eslint` da raiz entra nas verificações prévias | 🔄 reiniciado do portão 1 |
| 2 | 2026-12-13 | F0 | — | — | — | ✅ `pnpm verify` verde (portão 7 em 1607 s, perto do teto de 30 min — sobe na F1, D-27) |
| 3 | 2026-12-13 | F1 | 6 · unit | `workflow-exchange.spec.ts` (S-173 do plano 32) compara três pré-visualizações por `toEqual`, e o resultado da validação passou a levar o `span` — uma função por leitura | a comparação lê a forma serializada; as suítes unitárias inteiras de backend e web entram nas verificações prévias | 🔄 reiniciado do portão 1 |
| 4 | 2026-12-13 | F1 | 7 · cobertura | `useEditorLayout`, `WorkflowEditor`, `workflow-models` e `WorkflowGraphView` abaixo de 90 %: as mudanças de layout só vêm de um arrastar, que o jsdom não faz, e o arrastar e o ligar de nós entraram antes da F3, que os usa | os ajustes de painel viram funções do hook, testadas; testes do cache de modelos, do editor de texto que não carrega e do clique no fundo do canvas; arrastar e ligar saem da F1 (voltam com teste na F3); a cobertura prévia passa a ler o `json-summary`, não a tabela | 🔄 reiniciado do portão 1 |
| 5 | 2026-12-13 | F1 | 7 · cobertura | erro não tratado `Maximum update depth exceeded` no S-38 do canvas, só sob a carga da cobertura: o `fitView` animado das setas deixava transições do d3 rodando no jsdom, e o stub de medidas reportava de novo a cada `observe` | as setas enquadram sem animação; o stub do React Flow reporta cada elemento uma vez; três execuções seguidas limpas | 🔄 reiniciado do portão 1 |
| 6 | 2026-12-14 | F1 | — | — | — | ✅ `pnpm verify` verde (portão 7 em 1676 s, sob o teto de 45 min da D-27) |
| 7 | 2026-12-14 | F2 | 7 · cobertura | o `vite build` que os testes dos scripts da raiz fazem (`run-e2e-local`) não empacota o worker do `monaco-yaml`: o `monaco-worker-manager` importa `monaco-editor/esm/vs/editor/editor.worker.js`, caminho que os `exports` do Monaco 0.57 não servem | `resolve.alias` no `vite.config.ts` para o mesmo arquivo pelo caminho exportado; `pnpm build` e `node scripts/editor-bundle.mjs` entram nas verificações prévias quando muda dependência do editor | 🔄 reiniciado do portão 1 |
| 8 | 2026-12-14 | F2 | 7 · cobertura | `AuditViews` S-103 (plano 17) contou três `api.post` em vez de dois: sob a carga de suítes rodadas na cópia de rascunho durante o portão 7, um POST do próprio shell entrou na janela do teste | o teste conta só os POSTs de `/audit/views`; nenhuma suíte roda na cópia enquanto os portões 6 e 7 rodam | 🔄 reiniciado do portão 1 |
| 9 | 2026-12-14 | F2 | — | — | — | ✅ `pnpm verify` verde (portão 7 em 1526 s) |
| 10 | 2026-12-14 | F3 | — | — | — | ✅ `pnpm verify` verde de primeira (portão 7 em 1591 s) |
| 11 | 2026-12-14 | F4 | — | — | — | ✅ `pnpm verify` verde de primeira (portão 7 em 1565 s) |
| 12 | 2026-12-14 | F5 | — | — | — | ✅ `pnpm verify` verde de primeira (portão 7 em 1581 s) |
| 13 | 2026-12-14 | F6 | 9 · e2e (`verify:full`; 1 a 8 verdes) | dois: o S-159 importava o mesmo pacote que o S-145 do plano 33 importa primeiro (D-49); e o S-149 escolheu `tell` ao clicar em `start` — o Monaco montou durante o clique, e a seleção de um nó punha o cursor no passo de baixo (D-46). O trace mostrou ainda o worker do `monaco-yaml` sem nascer (D-47) e, com ele de pé, a explicação e as sugestões desligadas (D-48) | pacote `flow-run.zip` do S-159 e contagem no S-145; seleção até o fim da última linha do nó, com teste de integração que falha no código antigo; `pnpm patch` do `monaco-worker-manager`; vista `assisted` no texto do workflow; e2e novo da explicação e do completar no navegador (S-68). Os três specs juntos: 21/21 | 🔄 reiniciado do portão 1 |
| 14 | 2026-12-14 | F6 | — | — | — | ✅ `pnpm verify:full` verde, os onze portões (7 em 1572 s, 8 em 968 s, 9 em 1122 s) |
| 15 | 2026-12-14 | F6 | `pnpm test:e2e:mobile` (65/66) | um vermelho por rodada, ambos do `limits_test.dart` (plano 05), que o plano 36 não toca — no app ele só acrescentou rotas, telas do fluxo, operações de log, o protocolo gerado e as traduções, nada do caminho de autenticação nem de sessão. Na suíte completa, 05·S-41/S-78 não viu a recusa do teto a tempo; o arquivo sozinho, duas vezes, passou nele e falhou no 05·S-79 (o `HttpException` de `AuthController._renew`, a pendência aberta desde o plano 24, D-39) — que passou na suíte completa. Os dois do plano 36 (36·S-157, S-158) passaram | nenhuma: os dois são instabilidades conhecidas fora do escopo, registradas como no fechamento do plano 35 (ciclo 20); cada um passou pelo menos uma vez nesta rodada | ✅ fechado com a pendência S-79 registrada |
| 16 | 2026-12-14 | F6 (correção depois do fechamento) | — (achado pelo usuário: não havia como chegar ao editor com a lista vazia) | o "Novo workflow" ainda abria a importação do plano 32 (D-33), e o S-147 criava o workflow pela API — o e2e nunca passou pela porta de entrada | D-50: "Novo workflow" cria com um nome e abre o editor; S-161 em unit, integração e e2e (o spec do editor, 9/9) | ✅ `pnpm verify:full` exit 0 (11 portões) |
| 17 | 2026-12-16 | F3 (correção depois do fechamento) | — (achado pelo usuário: a tela de erro ao usar o assistente do editor no `pnpm dev:public`) | o Vite descobria o worker do editor com a página aberta e servia o `path-browserify` em CommonJS; o e2e roda sobre o build e não vê | D-51: as duas dependências em `optimizeDeps.include`; S-162 em integração, vermelho sem a correção e verde com ela | ✅ verde no `pnpm verify:full` do fechamento do [plano 40](../40-workflow-canvas-editing/progress.md) (ciclo 28) |
| 18 | 2026-12-16 | F3, F4 (correção depois do fechamento) | — (achado pelo usuário: a ativação era uma lista de mais de 80 linhas cruas, com os botões por cima) | a S-189 listava cada linha sensível, sem agrupar; o corpo do `DialogFrame` não rolava | D-52: cada liberação uma vez e um passo por linha; S-163 a S-166 verdes | ✅ verde no `pnpm verify:full` do fechamento do [plano 40](../40-workflow-canvas-editing/progress.md) (ciclo 28) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| — | — | — | — |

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
| R-01 | licença EPL-2.0 do `elkjs` (D-02) | ✅ fechado | 2026-12-13: D-02 escolheu o `dagre` (MIT); os grupos viram moldura |
| R-02 | a ida e volta pela lib `yaml` reformata o texto não tocado | ✅ fechado | mitigação entregue: edição de nós do `Document`, texto fora do trecho igual byte a byte nos cenários |
| R-03 | o chunk do editor engorda | ✅ fechado | 2026-12-14: `editor-bundle` verde com o `monaco-yaml`; o primeiro chunk sem ele |
| R-04 | validar a cada tecla pesa e reordena respostas | ✅ fechado | debounce, cancelamento e descarte pela ordem do pedido (S-64, S-65) |
| R-05 | grafo grande lento e ilegível (D-07) | ✅ fechado | teto medido e grupos recolhidos com a lista como vista principal (D-07) |
| R-06 | o plano 34 não fecha a tempo para a F4 | ✅ fechado | o plano 34 fechou antes da F4 |
| R-07 | o desenho diverge entre web e app | ✅ fechado | S-157 confere nós e estados iguais no web e no app |
| R-08 | canvas que só se usa com mouse | ✅ fechado | teclado, lista equivalente, paleta por menu, axe no e2e (S-40, S-151) |
| R-09 | o contrato do plano 32 muda depois que este começar | ✅ fechado | só campos acrescentados, com o teste de contrato da raiz |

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
