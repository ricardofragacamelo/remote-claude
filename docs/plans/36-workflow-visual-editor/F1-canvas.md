# F1 — Canvas

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e da decisão [D-07](decisions.md#f1--canvas) (🔲) só para os números
do teto e do prazo da B-06.
**Entrega:** o backend devolve o grafo posicionado de qualquer workflow, e o catálogo das ações; o
web abre o editor de um workflow e desenha o fluxo — ainda sem editar por ele.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-05 — A projeção do grafo 🔲

Em `domain/workflow/services/workflow-graph.ts`, função pura, sem framework: recebe o workflow já
parseado (a forma do plano 32) e devolve nós, arestas e grupos.

- Um nó por passo, identificado pelo nome ([D-08](decisions.md#f1--canvas)); `$trigger` para o
  gatilho; `$end` e `$fail` para os terminais.
- Arestas pelo que o formato diz (proposta §6.2 e §6.5): `next` omitido liga ao seguinte da lista;
  lista de ramos vira `branch` com a condição resumida e `else` no último; `goto` para trás vira
  `loopBack` com o `maxVisits`; `onError` e `onExhausted` viram `error` e `exhausted`.
- **Grupo é genérico**: toda ação que o catálogo marca como contêiner (`steps` dentro) vira grupo
  com os filhos. O desenho não conhece `foreach` nem `repeat` pelo nome — é o que deixa as fases
  F1…F3 independentes do [plano 34](../34-workflow-chained-work/README.md) (R-06).
- O tipo do nó vem da ação (`session`, `human`, `notify`, `wait`, `group`…); um nó de sessão leva as
  capacidades do motor que usará, nunca o nome dele.
- O que não se resolve vira marca, não sumiço: `goto` para passo inexistente aponta para um
  nó-fantasma com o erro; passo inalcançável é desenhado e marcado (S-16).
- O intervalo de linhas de cada passo no texto vai junto — é o que a seleção da F2 usa.

Unit: S-08…S-19.

### B-06 — O layout 🔲

Porta `GraphLayout` em `application/workflow/ports/`, adapter em `adapter/outbound/workflow/` com a
biblioteca da [D-02](decisions.md#f0--normas-adr-e-contrato).

- Posições do bloco `layout` do workflow são **fixas** (`source: layout`); as outras são calculadas
  (`source: auto`), com os pontos de dobra das arestas. Nome no `layout` que não existe mais é
  ignorado (S-22).
- Determinístico: mesma entrada, mesmas posições (S-23) — sem semente aleatória, ordem estável.
- Teto de passos e prazo do layout pela [D-07](decisions.md#f1--canvas), medidos aqui e fixados
  como constantes com teste. Passou do prazo: posições de reserva em grade, aviso `layoutDegraded`,
  log `warn` — nunca `500` (S-24).
- O caso de uso de `GET /workflows/:id`, `GET …/versions/:n` e `POST /workflows/validate` (do
  plano 32) passa a montar o `graph`. Log `debug` com tamanho do grafo e tempo do layout, sem
  conteúdo.

Integration: S-20…S-26.

### B-07 — O catálogo de ações 🔲

`application/workflow/action-catalog.ts` deriva, do JSON Schema do `workflow@1` (o do plano 32,
fonte única), a lista das ações com os campos, tipos, obrigatórios, enums, tetos, se é contêiner e a
capacidade de motor exigida ([D-06](decisions.md#f0--normas-adr-e-contrato)). `GET /workflow-actions`
serve o catálogo, e cada ação leva `available` — o schema do 32 conhece todas desde o começo
([32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow)), e a paleta mostra a que
esta instalação ainda não executa desabilitada, com o plano que a traz; o rótulo e a ajuda de cada ação e campo são chaves
(`workflow.action.<ação>.label`, `….help`, `workflow.field.<campo>.label`, `….help`), que entram
agora em `en` e `pt-BR` no web e no app, com o mapa compartilhado.

Unit e integration: S-27…S-30.

### B-08 — A tela do editor 🔲

Feature `web/src/features/workflow-editor/` (Component → Hook → Service → api, como o
[web/01](../../architecture/web/01-architecture.md) pede), rota `/workflows/:id/edit`, aberta pelo
"Editar" da lista de workflows do plano 32 e pelo "Personalizar" de um modelo.

- A disposição do §16.1 da proposta: canvas à esquerda; texto em cima e formulário do nó embaixo, à
  direita; painéis redimensionáveis, com os tamanhos guardados como as outras preferências de
  disposição do web.
- Barra do topo: nome, versão, estado de ativação, "Testar", "Salvar" e "Salvar e ativar" (os botões
  ganham comportamento na F3).
- Sair com mudança não salva pergunta (salvar · descartar · ficar) (S-33).
- Workflow inexistente ou de outro usuário: tela de erro pelo código (S-34).

Integration: S-31…S-34.

### B-09 — O canvas 🔲

Feature `web/src/features/workflow-flow/` com o **desenho**, exportado pelo barril — o editor (esta
fase) e a aba Fluxo do painel (F4) usam o mesmo componente, com e sem estado.

- `WorkflowGraphView` sobre o React Flow, desenhando o `graph` do backend nas posições dadas; nós
  por tipo (`FlowNode`), arestas por tipo (`FlowEdge`), legenda (`FlowLegend`), zoom, enquadrar e
  minimapa; temas claro e escuro pelo sistema de UI do web.
- **Teclado**: Tab entra, setas andam entre vizinhos, Enter abre o nó, Esc sai (S-38).
- **Lista de passos** (`FlowStepList`), a alternativa acessível: um item por nó na ordem do texto,
  com tipo e erros, seleção sincronizada com o canvas (S-39).
- Grupo recolhível, com a contagem de passos dentro (S-41).
- Hook `useWorkflowGraph` no editor, que lê o grafo da versão aberta (a validação ao vivo vem na F2).

Integration (com o axe): S-35…S-41.

---

## Cenários cobertos

S-08…S-41.

---

## Critério de conclusão

```bash
pnpm verify
```
