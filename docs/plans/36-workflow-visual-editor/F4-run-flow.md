# F4 — Fluxo com o estado da execução

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-editor-tools.md); do [plano 34](../34-workflow-chained-work/README.md)
concluído (grupos com lote, `resumeFrom`, `editAndResume` — R-06); e do
[plano 33](../33-workflow-run-exchange/README.md) para a B-26 (a versão avulsa da execução
importada). Nenhuma decisão em aberto: [D-14](decisions.md#f4--fluxo-com-o-estado-da-execução) e
[D-15](decisions.md#f4--fluxo-com-o-estado-da-execução) estão ✅.
**Entrega:** o painel da execução ganha a aba **Fluxo** — o desenho da versão que rodou, colorido
pelo registro, ao vivo —, com o nó clicado mostrando as execuções e as remediações, e o caminho
"editar e retomar" pelo editor.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-22 — O estado da execução no grafo 🔲

`domain/workflow/services/run-overlay.ts`, função pura ([D-14](decisions.md#f4--fluxo-com-o-estado-da-execução)):
recebe o grafo da versão que rodou e o registro (as linhas de passo, as decisões, os erros e as
remediações do plano 32) e devolve, por nó e **por lote**, o estado (os seis da proposta §16.4), as
visitas, as arestas percorridas com a contagem, o nó corrente e as remediações oferecidas por
erro.

- Uma execução que seguiu numa versão nova por `editAndResume` desenha a versão nova a partir do
  ponto da troca, e a resposta diz qual versão está desenhada (S-112).
- `GET /workflow-runs/:id/graph` serve o resultado; execução de outro usuário ou inexistente é `404`
  (S-113); o tempo do endpoint tem orçamento, com o caso de centenas de passos (S-114).
- Log `debug` com ids, estado e tamanhos.

Unit e integration: S-107…S-114.

### B-23 — A aba Fluxo 🔲

No painel da execução do plano 32, a aba **Fluxo** usa o `WorkflowGraphView` da F1 com o estado:

- cada nó com cor, ícone e texto do estado ([D-15](decisions.md#f4--fluxo-com-o-estado-da-execução));
  "em andamento" pulsa só sem `prefers-reduced-motion` (S-119); o marcador "está aqui" no nó
  corrente; arestas percorridas em destaque com a contagem; a legenda;
- hook `useRunGraph` (no `workflow-flow`, pelo barril): lê `GET /workflow-runs/:id/graph`, e cada
  evento `workflow.*` da execução (a assinatura `workflow.watch` do plano 32) dispara um novo pedido
  com debounce, com descarte da resposta velha (S-116, S-117); reconectar relê pelo REST (S-120);
- o seletor de lote no grupo troca o caminho desenhado (S-118).

Integration: S-115…S-120.

### B-24 — O nó clicado 🔲

Clicar num nó abre, ao lado do desenho, as execuções dele como estão no registro: horário, duração,
custo, prompt enviado, nota de passagem, verificação, erro com diagnóstico (S-121).

- Num nó que falhou, **só** as remediações que o servidor lista para aquele erro viram botões, e
  cada uma chama o endpoint de remediação do plano 32 (S-122); o botão desliga enquanto o pedido
  voa (S-125); o `409` de remediação já aplicada mostra quem aplicou, de onde (S-124).
- "Retomar daqui" aparece num nó quando `resumeFrom` é oferecido, e leva o nó e o lote (S-123).
- O endereço do painel guarda `?tab=flow&node=…&item=…`, e abrir por ele seleciona o nó e o lote
  (S-126).

Integration: S-121…S-123, S-125, S-126; o S-124 é e2e (F6).

### B-25 — Editar e retomar pelo editor 🔲

A remediação `editAndResume` (do [plano 34](../34-workflow-chained-work/README.md), que até aqui a
oferece como exportar, editar e importar) passa a abrir **o editor deste plano** na versão que rodou.
Salvar e ativar volta ao painel pedindo o passo de onde retomar, e a retomada chama a remediação com
a versão nova (S-127). Desistir volta ao painel com o erro intacto (S-128); versão nova inválida não
oferece retomar, e diz por quê (S-129).

Integration: S-127…S-129.

### B-26 — Execução importada e "ver no fluxo" 🔲

- Uma execução importada (plano 33) desenha o fluxo pela versão avulsa que veio no pacote, com os
  estados congelados e **sem** botão de remediação nem "retomar daqui" (S-130).
- "Ver no fluxo" na caixa de decisões (plano 31) e na lista de erros do painel abre a aba Fluxo com
  o nó em destaque (S-131); execução já apagada pela retenção mostra que não existe mais (S-132).

Integration: S-130…S-132.

---

## Cenários cobertos

S-107…S-132 (o S-124 fecha na [F6](F6-e2e.md)).

---

## Critério de conclusão

```bash
pnpm verify
```
