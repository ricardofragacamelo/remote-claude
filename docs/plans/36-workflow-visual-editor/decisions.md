# Plano 36 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

As decididas no planejamento (2026-12-06) seguem a recomendação da
[proposta](../../discovery/02-workflow-de-sessoes.md) quando ela tem uma; as que a proposta não fez
foram decididas pelo que o código e as normas de hoje já pedem, com o motivo escrito. Ficam
abertas as que dependem de medida, de licença ou de um comportamento que o usuário vê e a proposta
não fixou.

---

## F0 — Normas, ADR e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Quem é a fonte da verdade no editor: o texto ou um modelo do canvas? | — | B-10, B-11 | 2026-12-06, no planejamento: **o texto**. O canvas edita o `Document` da lib `yaml` sobre o texto do Monaco; não existe modelo do canvas que se serialize. Segue o princípio 3 e o §16.2 da proposta ("sincronizado nos dois sentidos sobre o `Document` da lib `yaml`, o que preserva comentários e ordem") | ✅ |
| D-02 | Biblioteca de layout: `elkjs` ou `@dagrejs/dagre`? | a licença do `elkjs` é **EPL-2.0**: falta o aceite para a distribuição ([plano 19](../19-distribution/README.md)) e o aviso de licença no pacote. O `dagre` é MIT, mas trata grupos (nó composto) com menos cuidado: falta medir os grupos `foreach`/`repeat` com laço de correção dentro | B-01, B-06 | 2026-12-13, pelo usuário: **`@dagrejs/dagre` (MIT)** — sem aceite de licença nem aviso no pacote da distribuição. Os grupos `foreach`/`repeat` são desenhados como **moldura em volta dos filhos** (o layout trata cada grupo e o grafo de fora em separado). A ADR da B-01 registra a troca contra a proposta D-07 e o motivo; o R-01 deixa de existir | ✅ |
| D-03 | Onde o layout é calculado: no backend, uma vez, ou em cada cliente? | — | B-05, B-06, B-27 | 2026-12-06, no planejamento: **no backend**, junto da projeção do grafo, e servido com as posições. Uma implementação só para o editor, o painel e o app: o app não roda a biblioteca sem um WebView, e a mesma projeção em TypeScript e em Dart seria duplicação que diverge. O custo é a latência de um pedido por validação, que o debounce absorve (R-04) | ✅ |
| D-04 | Monaco: trazer o `monaco-yaml` (completar e explicar pelo JSON Schema) ou só os marcadores de erro vindos do backend, com o completar pelo catálogo? | o tamanho que o `monaco-yaml` e o worker dele somam ao chunk do Monaco, e se o worker cabe no carregador de hoje ([engine-loader.ts](../../../web/src/features/editor/lib/engine-loader.ts)). Medir com o `editor-bundle` | B-14 | 2026-12-13, pelo usuário: **o `monaco-yaml` entra sempre** para completar e explicar pelo JSON Schema; os **marcadores de erro continuam vindo só do backend** (uma validação só — os diagnósticos do worker ficam desligados). O worker entra pelo [engine-loader.ts](../../../web/src/features/editor/lib/engine-loader.ts), atrás de `import()`. Se o `editor-bundle` reprovar, o orçamento do chunk do editor **sobe** para caber, com o número medido na B-14 registrado na ADR da B-01 — nunca o primeiro chunk | ✅ |
| D-05 | Biblioteca do canvas no web | — | B-01, B-09 | 2026-12-06, no planejamento: **React Flow (`@xyflow/react`, MIT)**, como a proposta D-07 recomenda, atrás de `import()` | ✅ |
| D-06 | De onde vêm o formulário do nó, a paleta e a ajuda de cada campo | — | B-07, B-15, B-16 | 2026-12-06, no planejamento: de um **catálogo de ações servido pelo backend** (`GET /workflow-actions`), derivado do mesmo JSON Schema que valida o `workflow@1` (plano 32). O web não conhece ação nenhuma pelo nome; ação nova aparece no editor sem tela nova. Rótulo e ajuda são `messageKey` (regra 2 do AGENTS.md) | ✅ |
| D-17 | As chaves do catálogo de ações vão também para o app? | — | B-07, B-28 | 2026-12-13, na execução: **não**. O app não edita (proposta §11.4) e não desenha formulário nem paleta; o que ele mostra de um nó vem do **tipo** do nó (`kind`, um conjunto fechado), com chaves próprias no ARB. As chaves `workflowAction.*` e `workflowField.*` ficam no web, onde são usadas — chave sem uso é órfã para o `i18n:check`. O S-29 passa a dizer "no web" | ✅ |
| D-18 | O diff do `412 WORKFLOW_CHANGED` precisa do texto salvo no corpo? | — | B-02, B-18 | 2026-12-13, na execução: **não**. O `412` do plano 32 já leva `params.currentVersion` e o diff de linhas; o editor lê o texto salvo por `GET /workflows/:id/versions/:currentVersion` para o `DiffPane` lado a lado. O texto não viaja no envelope de erro, que é logado | ✅ |
| D-19 | Como o resumo da condição de uma aresta é escrito | — | B-03, B-05 | 2026-12-13, na execução: **com símbolos**, igual em todo idioma — `steps.review.output.verdict = approved`, `≠`, `>`, `≥`, `<`, `≤`, `∈`, `∋` (contém), `~` (casa), `∃` (existe), e `∧`, `∨`, `¬` para `all`, `any`, `not`. O caminho e o valor são do texto; nenhuma palavra a traduzir | ✅ |
| D-20 | Um texto que parseia mas não passa no schema tem grafo? | — | B-05, B-13 | 2026-12-13, na execução: **não** — `graph: null`, e o cliente mantém o último grafo, como no texto que não parseia (S-63). Sem passar no schema não há definição de onde projetar; o que passa no schema e falha na validação **semântica** é projetado (S-17) | ✅ |
| D-21 | A integridade do grafo (aresta para nó que não existe) é do guard gerado? | os guards gerados são rasos: conferem os campos obrigatórios e os limites, não as referências nem os `enum` | B-03 | 2026-12-13, na execução: **não**. O guard confere a forma (nó sem `id`, posição que não é número, S-03); a integridade das referências é conferida na leitura do grafo pelo web (`wholeGraph`, em `workflow-flow`), com o teste dela — uma aresta solta é descartada e logada, nunca desenhada para o vazio | ✅ |
| D-22 | O S-07 (o chunk do canvas carregado uma vez, "tentar de novo") fecha na F0? | — | B-04 | 2026-12-13, na execução: **na F1**, com a B-08: o carregador do canvas é da tela do editor, que nasce lá. A F0 fecha o S-06 (nada no primeiro chunk) | ✅ |

## F1 — Canvas

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | Teto do grafo desenhável e prazo do layout | quanto o layout escolhido na D-02 leva para 50, 200 e 500 passos com grupos e laços, na máquina de referência do projeto | B-06 (só os números) | 2026-12-13, pelo usuário: **acima do teto, o desenho recolhe os grupos** `foreach`/`repeat` (um nó cada) **e a lista acessível de passos vira a vista principal**. O teto em passos e o prazo do layout são medidos na B-06 (50, 200 e 500 passos com grupos e laços) e fixados como constantes com teste de fronteira | ✅ |
| D-08 | Identidade de um nó | — | B-05 | 2026-12-06, no planejamento: **o nome do passo**, único no workflow inteiro (a validação semântica do plano 32 garante); gatilho e terminais têm ids reservados (`$trigger`, `$end`, `$fail`), que o formato não aceita como nome de passo | ✅ |
| D-23 | Em que coordenadas ficam as posições do grafo e do bloco `layout` | — | B-06, B-17 | 2026-12-13, na execução: o **contrato** leva posições **absolutas** do canvas (o app desenha sem somar nada); o **bloco `layout`** guarda a posição de um passo **relativa ao grupo** em que ele está (no topo, relativa à origem) — é o que o React Flow devolve ao arrastar um filho, e o que o layout aplica antes de medir o grupo. Cada nível é deslocado para começar em 0,0 depois de aplicar as posições fixas | ✅ |
| D-24 | O S-33 (sair com mudança não salva) fecha na F1? | — | B-08 | 2026-12-13, na execução: **na F3**. Na F1 o texto é só lido — não há mudança a perder; a pergunta precisa do texto editável (B-10, F2) **e** de salvar (B-18, F3) para oferecer "salvar · descartar · ficar", e o S-33 é testado na F3 com o `LeaveGuard` | ✅ |
| D-25 | "Personalizar" um modelo abre o editor? | — | B-08 | 2026-12-13, na execução: **não** — continua levando à lista com o workflow marcado (plano 34, D-76), e a linha dele tem **Editar**. Trocar o destino do "Personalizar" mudaria o contrato de uma tela fechada e o e2e dela, sem ganho para quem já vê o botão ao lado | ✅ |
| D-26 | O teto e o prazo do layout (D-07), em números | a medida da B-06 | B-06 | 2026-12-13, na execução: medidos com o adaptador do dagre na máquina de referência (o spec de desempenho imprime e confere): **50 passos em 37 ms, 200 em 53 ms, 500 em 120 ms** (grupos de dez com laço de volta; `dagre-graph-layout.performance.spec.ts`). O teto é de legibilidade, não de tempo. Fixados em `DEFAULT_GRAPH_SETTINGS` — **teto de 200 passos** desenhados abertos e **prazo de 2 s** —, com folga sobre a medida dos 200 passos; o teste de fronteira usa os dois | ✅ |
| D-27 | O teto do portão 7 (cobertura) aguenta o plano? | o portão 7 levou 1607 s dos 1800 da F0 deste plano, numa máquina parada | — | 2026-12-13, na execução: **sobe para 45 min** (`COVERAGE_GATE_TIMEOUT_MS`), antes de ser alcançado — um portão parado no teto não diz nada do código (plano 25, D-28; plano 34, D-97). O motivo está no comentário da constante | ✅ |

## F2 — YAML sincronizado

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Um desfazer para os dois lados, ou um por lado? | — | B-10 | 2026-12-06, no planejamento: **um só**, o do Monaco. Cada operação do canvas é aplicada como **uma** edição do modelo de texto, e Ctrl+Z desfaz o gesto inteiro, de qualquer lado. Dois históricos divergiriam no primeiro gesto misto | ✅ |
| D-10 | Renomear um passo atualiza as referências a ele? Remover um passo referenciado faz o quê? | — | B-11 | 2026-12-06, no planejamento: **renomear atualiza** todo `next`, `goto`, `onError`, `onExhausted` e caminho de template `steps.<nome>.…`, na mesma edição. **Remover pede confirmação listando as referências**, remove o passo e deixa as referências como erro de validação marcado — nunca religa sozinho, porque o lugar certo para ir é decisão de quem escreve | ✅ |
| D-28 | Como o worker do `monaco-yaml` (D-04) acha o worker do editor, que o Monaco 0.57 serve por outro caminho? | alias no Vite · fixar `monaco-worker-manager` numa versão nova · escrever um worker nosso | B-14 | 2026-12-14, na execução: **alias** em `web/vite.config.ts` de `monaco-editor/esm/vs/editor/editor.worker.js` para `monaco-editor/editor/editor.worker.js` — o mesmo arquivo, pelo caminho que os `exports` servem. Não há versão do `monaco-worker-manager` que use o caminho novo, e um worker nosso duplicaria o do pacote. O `yaml.worker` sai em chunk próprio, só carregado pelo editor | ✅ |

## F3 — Ferramentas do editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | O que oferecer no conflito de gravação (`412 WORKFLOW_CHANGED` do `If-Match`, [32 · D-03](../32-workflow-engine/decisions.md)) | — | B-18 | 2026-12-06, no planejamento: o **diff** entre o texto local e a versão salva depois, com três saídas: **salvar o meu por cima** (vira a versão seguinte, depois de ver o diff), **descartar o meu e abrir a salva**, **copiar o meu para um workflow novo**. Nunca mescla sozinho | ✅ |
| D-12 | No dry-run, o que fazer numa condição que depende da saída de um passo que não rodou (a saída de uma sessão, o resultado de uma verificação) | a proposta (§16.2) diz "mostra o caminho que o fluxo faria", sem dizer de onde vem a saída que ninguém produziu | B-20, B-21 | 2026-12-13, pelo usuário: o `workflow@1` ganha **`example` opcional no esquema de saída** de um passo (hoje só os inputs o aceitam), e o dry-run o usa quando existe. Sem ele, o dry-run **para na condição** e pergunta, no painel, qual ramo seguir, com "seguir sempre o primeiro" para quem só quer ver os prompts. O campo novo é só acréscimo ao formato (R-09): JSON Schema, validação, contrato e a nota no [web/03](../../architecture/web/03-ui-system.md) na mesma entrega da B-20 | ✅ |
| D-13 | O dry-run roda o texto ainda não salvo? | — | B-20 | 2026-12-06, no planejamento: **sim** — o pedido leva o texto (`yaml`) ou uma versão (`version`). "Testar" serve para antes de salvar, que é quando se testa | ✅ |
| D-29 | A aba do resultado do teste e o botão "Testar" do topo têm o mesmo nome? | — | B-21 | 2026-12-14, na execução: **não**. O botão do topo ("Test"/"Testar") dispara o teste; a aba se chama "Test results"/"Resultado do teste". Dois controles com o mesmo nome acessível confundem o leitor de tela | ✅ |
| D-30 | Como testar o arrastar e o ligar de nós do React Flow no jsdom | — | B-16, B-17 | 2026-12-14, na execução: os gestos ficam em `gestures()` (puro, testado com o nó que o React Flow entrega) e o soltar da paleta é um listener do elemento, testado com `dragover`/`drop` sintéticos. No jsdom toda caixa mede 0×0 e o clique cai na alça dos painéis: os testes de formulário digitam com `skipClick` depois de focar. O arrastar real fica para o e2e (B-31) | ✅ |
| D-31 | Quantas execuções usaram cada versão (S-91), e onde isso vai | — | B-19 | 2026-12-14, na execução: `runs` opcional na cabeça da versão, só na lista de versões; contado por junção com `workflow_runs.version_id` no repositório | ✅ |
| D-32 | O teto de passos do dry-run (um laço sem saída não roda para sempre) | — | B-20 | 2026-12-14, na execução: **2000 passos** (`DRY_RUN_STEP_LIMIT`), além disso `422 WORKFLOW_DRY_RUN_STEP_LIMIT`; o `maxVisits` de cada passo continua valendo antes disso | ✅ |

## F4 — Fluxo com o estado da execução

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-14 | Quem cruza o registro da execução com o grafo, e como o desenho se atualiza ao vivo | — | B-22, B-23, B-27 | 2026-12-06, no planejamento: **o backend** (`run-overlay`, função pura do domínio), servido em `GET /workflow-runs/:id/graph`. Os eventos `workflow.*` do plano 32 disparam um novo pedido, com debounce e descarte de resposta velha. Uma regra só para web e app, e nenhum estado de execução calculado no cliente | ✅ |
| D-15 | Como o estado de um nó se mostra | — | B-23, B-28 | 2026-12-06, no planejamento: **cor, ícone e texto**, sempre os três (a regra de estado vivo do [web/03](../../architecture/web/03-ui-system.md)); "em andamento" pulsa só sem `prefers-reduced-motion`. Os seis estados da proposta §16.4: concluído, em andamento, esperando humano, falhou, pulado, não executado | ✅ |
| D-33 | Como a aba Fluxo relê o grafo sem uma assinatura a mais | — | B-23 | 2026-12-14, na execução: pela **revisão do registro** (estado, passos, lotes, remediações) que o painel já recebe ao vivo pelo `workflow.watch` do plano 32; mudou, relê depois de 400 ms sem mudança (`RUN_GRAPH_SETTLE_MS`), e a resposta de uma revisão passada nunca é desenhada (outra chave). A chave fica sob `['workflows']`, e a reconexão (`reloadAll`) relê o desenho (S-120) | ✅ |
| D-34 | `versions` de uma execução que seguiu por `editAndResume` | — | B-22 | 2026-12-14, na execução: o registro guarda só a versão em que a execução está; `versions = [version]` e a resposta diz qual versão está desenhada (S-112). A lista de trocas fica para quando o registro a guardar | ✅ |
| D-35 | O orçamento do `GET /workflow-runs/:id/graph` (S-114) | — | B-22 | 2026-12-14, na execução: **2× o prazo do layout** (4 s). Medido: 200 passos com 500 e 2000 execuções em 170–265 ms | ✅ |
| D-36 | "Editar e retomar": em que versão o editor abre, e o que é preciso para voltar | — | B-25 | 2026-12-14, na execução: o editor abre a versão mais recente (a que ele edita), com uma faixa que diz a versão e o passo da execução. Voltar exige só uma versão **mais nova e válida, salva** — a regra do backend do plano 34; ativar fica a critério da pessoa. Uma versão salva com erros diz por que não retoma (S-129); desistir volta à aba de erros, o erro intacto (S-128) | ✅ |
| D-37 | Onde o endereço do editor aberto para retomar é lido | — | B-25 | 2026-12-14, na execução: em `web/src/app/editor-search.ts`, não no barril do editor — ele é um chunk próprio, e o router o puxaria para a primeira página (S-06) | ✅ |
| D-38 | "Ver no fluxo" a partir da caixa de decisões | — | B-26 | 2026-12-14, na execução: um `Link` do router para `/workflows/runs/$runId?tab=flow&node=<passo>`, pelo `sourceRef` da decisão (o plano 31 já guarda `runId` e `step`). Execução apagada pela retenção: a aba diz `WORKFLOW_RUN_NOT_FOUND` (S-132) | ✅ |

## F5 — Fluxo no app

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-16 | Como o app desenha: nativo, com as posições do backend, ou o React Flow num WebView (como o Mermaid da [ADR-024](../../architecture/shared/00-decisions.md#adr-024--o-app-desenha-mermaid-num-webview-fora-da-tela-sem-rede-e-sem-navegação))? | — | B-28 | 2026-12-06, no planejamento: **nativo** — `CustomPainter` para as arestas (com os pontos de dobra do layout) e widgets posicionados para os nós, dentro de um `InteractiveViewer`. Com as posições prontas (D-03), não há o que um WebView resolva, e nó nativo é tocável e tem `Semantics` sem ponte | ✅ |
| D-39 | As rotas do fluxo no app | — | B-27, B-29, B-30 | 2026-12-14, na execução: `/workflows/runs/:runId/flow` (debaixo da execução, para "voltar" cair nela) com `?node=` para o nó em destaque, e `/workflows/:workflowId/flow` para o fluxo sem estado (S-146) | ✅ |
| D-40 | A janela de releitura do grafo no app | — | B-27 | 2026-12-14, na execução: **400 ms**, como no web (D-33), com um número de pedido — a resposta de um pedido mais velho que o último é descartada (S-134); a volta do segundo plano relê | ✅ |
| D-41 | O estado do nó no app: cor, pulsar e zoom | — | B-28 | 2026-12-14, na execução: as cores e os ícones do tema Material nos dois temas, mais o texto do estado (S-140); "em andamento" **não pulsa** no app (o desenho é um `CustomPainter`, e o texto basta); zoom de 0,1 a 2,5 com "enquadrar" (S-138) | ✅ |
| D-42 | O que um push de execução e a caixa de decisões abrem no app | — | B-29 | 2026-12-14, na execução: o push abre o **fluxo** da execução, por cima do painel — o push não carrega o passo, e o fluxo sem `node` destaca o primeiro erro aberto, senão o nó onde a execução está (`RunFlow.relief`); a decisão abre o fluxo com o passo do seu `sourceRef` em destaque. O `editAndResume` aparece como "abrir no web" (S-144) — o app não edita | ✅ |

## F6 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: os cenários de execução usam o SDK falso e os cenários de `e2e/scenarios/` que os planos 32 e 34 criarem | — | — | — | — |

---

## Ao decidir

1. A linha **não é apagada**: vira ✅, com a data, a escolha e o efeito em **Resultado**.
2. Decidir atualiza o documento normativo — a ADR da B-01 para D-02 e D-04, o
   [web/03](../../architecture/web/03-ui-system.md) para D-12 — na mesma entrega.
3. Decisão que muda o que outra fase faz vai também para o [progress.md](progress.md).
