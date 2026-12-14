# Plano 36 — Editor e fluxo visual

**Objetivo:** editar um workflow num canvas sincronizado com o YAML, sem perder comentário nem
formatação, e acompanhar uma execução no desenho do fluxo — cada nó com o seu estado, ao vivo, no
web e, em somente leitura, no app.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```

**Depende de:** [plano 32 — Motor e persistência](../32-workflow-engine/README.md) (o formato
`workflow@1`, as versões, a ativação, `POST /workflows/validate`, o painel da execução e os eventos
`workflow.*`), [plano 33 — Exportar e importar execuções](../33-workflow-run-exchange/README.md) (a
versão avulsa que desenha uma execução importada) e, **só para a [F4](F4-run-flow.md) e a
[F6](F6-e2e.md)**, [plano 34 — Trabalho encadeado](../34-workflow-chained-work/README.md) (os grupos
`foreach`/`repeat` com lote, as remediações `resumeFrom` e `editAndResume`). A
[F1](F1-canvas.md)…[F3](F3-editor-tools.md) começam com o 32 fechado.

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §16 (o
editor visual e o acompanhamento visual), §6 (o formato), §6.10 (esquema e validação), §11.1 e
§11.4 (o painel e o app), §21 (o plano E) e a decisão D-07 da proposta. A proposta é o **porquê**;
este plano é o contrato. Onde os dois divergem, vale o plano, e a divergência está em
[decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

Até aqui, um workflow próprio se escreve num editor qualquer e entra por importação (plano 32), e
uma execução se acompanha pela lista de lotes e pela linha do tempo. Funciona, mas pede ler YAML
para entender um fluxo com laços de correção, grupos e decisões, e pede cruzar de cabeça o que o
workflow diz com o que a execução fez. A proposta (§16) resolve as duas coisas com o mesmo desenho:
o editor mostra o fluxo, e o painel mostra o mesmo fluxo colorido pelo registro.

Quatro escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **O texto é a fonte da verdade** ([D-01](decisions.md#f0--normas-adr-e-contrato)) | o canvas não tem modelo próprio: cada gesto nele é uma edição do `Document` da lib `yaml` sobre o texto do Monaco. É o que preserva comentários, ordem e formatação (princípio 3 da proposta), e o que dá um desfazer só para os dois lados |
| **O backend projeta o grafo e calcula o layout** ([D-03](decisions.md#f0--normas-adr-e-contrato)) | uma implementação só para o editor, o painel e o app. O app não roda a biblioteca de layout sem um WebView, e duas projeções (TypeScript no web, Dart no app) divergiriam — e o portão de duplicação reprovaria a segunda |
| **Os formulários vêm de um catálogo de ações servido pelo backend** ([D-06](decisions.md#f0--normas-adr-e-contrato)) | o mesmo JSON Schema que valida o `workflow@1` (plano 32) gera o formulário do nó, a paleta e a ajuda de cada campo. Ação nova no backend aparece no editor sem tela nova |
| **O estado do nó é cor, ícone e texto** ([D-15](decisions.md#f4--fluxo-com-o-estado-da-execução)) | a regra de acessibilidade do [web/03](../../architecture/web/03-ui-system.md) vale para o desenho: quem não distingue cor lê o estado, e o leitor de tela o anuncia |

---

## Escopo

### Entra

| | |
|---|---|
| A ADR do editor visual, as normas emendadas (web/03, mobile/04, backend/03, 05, 04), o contrato do grafo, do catálogo de ações e do dry-run, e a extensão do `editor-bundle` | F0 |
| A projeção do grafo e o layout no backend; a tela do editor; o canvas com os nós por tipo, arestas rotuladas, laços de volta, grupos, legenda, teclado e a lista acessível | F1 |
| O texto como fonte da verdade: o `Document` YAML sob o Monaco, as operações do canvas como edições de texto, desfazer único, seleção e erros sincronizados nos dois lados, texto ilegível sem perder o desenho | F2 |
| O formulário do nó, a paleta, ligar e condicionar arestas, posição manual e reorganizar, salvar (versão nova), conflito de gravação, histórico de versões (lista, diff, restaurar, ativar uma anterior) e o dry-run | F3 |
| A aba **Fluxo** do painel da execução: estado por nó, arestas percorridas, seletor de lote, o nó clicado com as execuções e as remediações, "retomar daqui", "editar e retomar" pelo editor, "ver no fluxo" a partir da caixa de decisões; execução importada desenhada | F4 |
| O fluxo no app, somente leitura: desenho nativo com as posições do backend, zoom, toque no nó com as execuções e as remediações, ao vivo | F5 |
| E2E: editar, sincronizar, salvar, conflitar, testar e acompanhar pelo desenho, no web e no app | F6 |

### Não entra

- **Editar o workflow no app** — a proposta (§11.4, D-05 dela) deixa o app operar, decidir e
  remediar, nunca editar. O app ganha só o desenho somente leitura.
- **O formato `workflow@1`, a validação semântica, as versões e a ativação** — são do
  [plano 32](../32-workflow-engine/README.md). Este plano consome `POST /workflows/validate`,
  `PUT /workflows/:id` e as rotas de versões, e estende só as respostas com o grafo.
- **A revisão da ativação** (o diff contra a versão ativa, as ações sensíveis em destaque) — é do
  [plano 32](../32-workflow-engine/README.md). O "Salvar e ativar" do editor abre a mesma revisão.
- **As remediações em si** (`resumeFrom`, `editAndResume`, `retryWithGuidance`…) — o backend delas é
  do [plano 32](../32-workflow-engine/README.md) e do [plano 34](../34-workflow-chained-work/README.md).
  Este plano oferece os botões onde o desenho está, e só os que o servidor lista para o erro.
- **Paralelismo no desenho** (dois ramos ao mesmo tempo) — a v1 do motor é sequencial (proposta
  D-10).
- **Edição colaborativa ao vivo** (dois cursores no mesmo workflow) — duas abas salvando ao mesmo
  tempo resolvem pelo `If-Match` e pelo diff ([D-11](decisions.md#f3--ferramentas-do-editor)).

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: a **F5** depende só da F4 do lado do backend (B-22) e pode correr em
paralelo ao resto da F4 web.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas, ADR e contrato](F0-norms.md) | ADR do editor visual; web/03, mobile/04, backend/03, 05 e 04 emendados; contrato do grafo, do catálogo e do dry-run; `editor-bundle` com as bibliotecas do canvas | B-01…B-04 | ✅ |
| F1 | [Canvas](F1-canvas.md) | projeção do grafo e layout no backend; catálogo de ações; a tela do editor e o canvas | B-05…B-09 | ✅ |
| F2 | [YAML sincronizado](F2-yaml-sync.md) | o `Document` sob o Monaco, operações do canvas como edições de texto, seleção e erros nos dois lados, texto ilegível | B-10…B-14 | ✅ |
| F3 | [Ferramentas do editor](F3-editor-tools.md) | formulário do nó, paleta, arestas, layout manual, salvar e conflito, histórico de versões, dry-run | B-15…B-21 | ✅ |
| F4 | [Fluxo com o estado da execução](F4-run-flow.md) | sobreposição do registro no grafo; aba Fluxo; nó clicado com remediações; retomar daqui; editar e retomar; importada | B-22…B-26 | ✅ |
| F5 | [Fluxo no app](F5-mobile-flow.md) | dados ao vivo, desenho nativo, folha do nó com remediações, fluxo sem estado na lista de workflows | B-27…B-30 | ✅ |
| F6 | [E2E](F6-e2e.md) | tudo acima pela porta do usuário, no web e no app, e os portões completos | B-31…B-33 | ✅ |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| A escolha das bibliotecas e de onde o layout roda está numa ADR | B-01 | [shared/00-decisions](../../architecture/shared/00-decisions.md) | S-01 |
| As normas dizem como o editor e o fluxo se desenham, no web e no app, e de onde vem o grafo | B-02 | [web/03-ui-system](../../architecture/web/03-ui-system.md) · [mobile/04-ui](../../architecture/mobile/04-ui.md) · [backend/03-modules](../../architecture/backend/03-modules.md) | S-01, S-02 |
| O contrato do grafo, do catálogo, dos erros com linha e do dry-run, igual em TypeScript e Dart | B-03 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-03…S-05 |
| As bibliotecas do canvas nunca chegam ao primeiro chunk | B-04 | [web/03 §editor](../../architecture/web/03-ui-system.md) | S-06, S-07 |
| O workflow vira um grafo: nós por tipo, arestas por `next`, `when`, `onError`, `onExhausted` e laço, grupos | B-05 | [backend/01-clean-architecture](../../architecture/backend/01-clean-architecture.md) | S-08…S-19 |
| O layout respeita o bloco `layout`, é determinístico e tem teto | B-06 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-20…S-26 |
| O catálogo de ações gera formulário, paleta e ajuda, sem nome de motor | B-07 | [shared/12-engines](../../architecture/shared/12-engines.md) | S-27…S-30 |
| A tela do editor abre, guarda a disposição e não perde mudança por descuido | B-08 | [web/01-architecture](../../architecture/web/01-architecture.md) | S-31…S-34 |
| O canvas desenha cada tipo de nó e aresta, com teclado, lista acessível e legenda | B-09 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-35…S-41 |
| O texto é a fonte: o canvas edita o `Document`, e um desfazer serve aos dois lados | B-10 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-42…S-46 |
| As operações do canvas preservam comentário, ordem e o texto não tocado | B-11 | [proposta §6.2](../../discovery/02-workflow-de-sessoes.md) | S-47…S-57 |
| Seleção e erros sincronizados entre o nó, a linha e a lista | B-12 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-58…S-61 |
| Editar o texto redesenha o canvas; texto ilegível não apaga o desenho | B-13 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-62…S-67 |
| O Monaco completa e explica os campos do formato | B-14 | [web/03 §editor](../../architecture/web/03-ui-system.md) | S-68, S-69 |
| O formulário do nó, gerado do catálogo, com ajuda em cada campo | B-15 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-70…S-75 |
| Paleta, ligar, condicionar e desligar arestas | B-16 | [proposta §6.7](../../discovery/02-workflow-de-sessoes.md) | S-76…S-80 |
| Posição manual no bloco `layout`, reorganizar, recolher grupos | B-17 | [proposta §6.2](../../discovery/02-workflow-de-sessoes.md) | S-81…S-83 |
| Salvar cria versão; conflito mostra o diff; aviso de versão salva noutra tela | B-18 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-84…S-90 |
| Histórico de versões: lista, diff, restaurar, ativar uma anterior | B-19 | [proposta §16.2](../../discovery/02-workflow-de-sessoes.md) | S-91…S-95 |
| O dry-run mostra o caminho, os lotes e os prompts, sem efeito nenhum | B-20, B-21 | [proposta §16.2](../../discovery/02-workflow-de-sessoes.md) | S-96…S-106 |
| O registro da execução vira estado por nó, aresta e lote | B-22 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-107…S-114 |
| A aba Fluxo mostra o estado ao vivo, o seletor de lote e o "está aqui" | B-23 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-115…S-120 |
| O nó clicado mostra as execuções e as remediações oferecidas, com retomar daqui | B-24 | [proposta §16.4](../../discovery/02-workflow-de-sessoes.md) | S-121…S-126 |
| Editar e retomar pelo editor | B-25 | [proposta §11.3](../../discovery/02-workflow-de-sessoes.md) | S-127…S-129 |
| A execução importada se desenha sem controles; "ver no fluxo" leva ao nó | B-26 | [proposta §17.4](../../discovery/02-workflow-de-sessoes.md) | S-130…S-132 |
| O app lê o grafo com o estado, ao vivo | B-27 | [mobile/03-state-and-data](../../architecture/mobile/03-state-and-data.md) | S-133…S-136 |
| O app desenha o fluxo nativo, com zoom, legenda e semântica | B-28 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-137…S-141 |
| O app mostra o nó tocado com as execuções e as remediações | B-29 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-142…S-145 |
| O app desenha o workflow sem estado, a partir da lista | B-30 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-146 |
| Tudo pela porta do usuário, nas duas pontas | B-31…B-33 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-147…S-160 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
docs/architecture/shared/00-decisions.md         + ADR do editor visual
packages/contracts/schema/
├── http/workflow-graph.schema.json              nós, arestas, grupos, posições
├── http/workflow-action-catalog.schema.json     ações, campos, ajuda
├── http/workflow-dry-run.schema.json            pedido e resposta do teste
└── http/workflow-run-graph.schema.json          o grafo com o estado da execução
backend/src/
├── domain/workflow/services/workflow-graph.ts   projeção pura: workflow → grafo
├── domain/workflow/services/run-overlay.ts      projeção pura: registro + grafo → estado por nó
├── domain/workflow/services/dry-run.ts          simulação com as portas nulas
├── application/workflow/ports/graph-layout.port.ts
├── application/workflow/action-catalog.ts       do JSON Schema do workflow@1
└── adapter/outbound/workflow/elk-graph-layout.ts   (ou dagre — D-02)
web/src/features/
├── workflow-flow/                               o desenho (com e sem estado), pelo barril
│   ├── components/{WorkflowGraphView,FlowNode,FlowEdge,FlowLegend,FlowStepList}.tsx
│   └── hooks/useRunGraph.ts
└── workflow-editor/
    ├── components/{WorkflowEditor,NodeForm,ActionPalette,EdgeConditionEditor,
    │               VersionHistory,SaveConflictDialog,DryRunPanel}.tsx
    ├── hooks/{useWorkflowDocument,useWorkflowValidation,useActionCatalog,useDryRun}.ts
    ├── lib/workflow-document.ts                 operações do canvas sobre o Document YAML
    └── services/workflow-editor.service.ts
mobile/lib/features/workflow_flow/
├── data/run_graph_repository.dart
├── presentation/run_graph_controller.dart
└── presentation/widgets/{flow_canvas,flow_painter,flow_node_sheet,flow_legend}.dart
e2e/specs/{workflow-editor,workflow-flow}.spec.ts
mobile/integration_test/workflow_flow_test.dart
```

Os nomes de feature do web e do app seguem os do [plano 32](../32-workflow-engine/README.md) se ele
fixar outros na F0 dele; a separação entre o **desenho** (reusado pelo editor e pelo painel) e o
**editor** não muda.

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **A licença do elkjs é EPL-2.0**, não MIT. Fechado em 2026-12-13 pela [D-02](decisions.md#f0--normas-adr-e-contrato): o layout usa o dagre (MIT), com os grupos desenhados como moldura em volta dos filhos | **fechado** |
| R-02 | **A ida e volta pela lib `yaml` reformata o que ninguém tocou** (aspas, indentação, quebra de string longa). Mitigação: as operações editam nós do `Document` e o teste prova que o texto fora do trecho editado sai byte a byte igual (S-47…S-57); se a lib não segurar, a operação aplica a edição mínima por intervalo de texto | **fechado** — as operações editam nós do `Document`, e os cenários de ida e volta provam o texto fora do trecho igual byte a byte |
| R-03 | **O chunk do editor engorda** com React Flow, `yaml` e o que vier do Monaco para YAML. Mitigação: tudo atrás de `import()`, o `editor-bundle` estendido reprova o primeiro chunk com elas (B-04); [D-04](decisions.md#f0--normas-adr-e-contrato) mede antes de trazer o `monaco-yaml` | **fechado** — tudo atrás de `import()`; `editor-bundle` verde com o `monaco-yaml` (D-04, D-28) |
| R-04 | **Validar a cada tecla** pesa e reordena respostas. Mitigação: debounce, cancelamento do pedido anterior e descarte da resposta velha pelo número do pedido (S-64, S-65) | **fechado** — debounce, cancelamento e descarte pela ordem do pedido (S-64, S-65) |
| R-05 | **Grafo grande** — um workflow com centenas de passos fica lento para o layout e ilegível. Mitigação: teto medido ([D-07](decisions.md#f1--canvas)), grupos recolhíveis e a lista acessível como alternativa | **fechado** — teto medido, grupos recolhidos e a lista como vista principal acima dele (D-07) |
| R-06 | **O plano 34 não fecha a tempo**, e a F4 fica sem grupos com lote, sem `resumeFrom` e sem `editAndResume`. Mitigação: a projeção trata grupo de forma genérica (ação com `steps` dentro, pelo catálogo), e a F4 só começa com o 34 fechado; F1…F3 não dependem dele | **fechado** — o plano 34 fechou antes da F4 começar |
| R-07 | **O desenho diverge entre web e app.** Mitigação: posições e estado vêm do mesmo endpoint (D-03); o e2e das duas pontas confere os mesmos nós e estados no mesmo cenário (S-157) | **fechado** — posições e estado do mesmo endpoint; S-157 confere os mesmos nós e estados nas duas pontas |
| R-08 | **Canvas que só se usa com mouse.** Mitigação: navegação por teclado entre nós, a lista de passos como alternativa equivalente, ações da paleta por menu, e o axe no e2e (S-40, S-151) | **fechado** — teclado entre nós, lista equivalente, paleta por menu; axe no e2e (S-40, S-151) |
| R-09 | **O contrato do 32 muda** (`validate`, versões) depois que este plano começar. Mitigação: este plano só **acrescenta** campos (`graph`, `errors[].line`) às respostas do 32, na F0, com o teste de contrato da raiz | **fechado** — o plano só acrescentou campos às respostas do 32, com o teste de contrato da raiz |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.
