# F0 — Normas, ADR e contrato

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [plano 32](../32-workflow-engine/README.md) concluído (o formato, o `validate`, as
versões e o painel que este plano estende), e das decisões da [F0](decisions.md#f0--normas-adr-e-contrato):
D-02 e D-04 (🔲) — a D-02 bloqueia a B-01, a D-04 só a B-14 (F2).
**Entrega:** a escolha das bibliotecas registrada numa ADR, as normas que dizem como o editor e o
fluxo se desenham, o contrato do grafo, do catálogo de ações e do dry-run nas três pontas, e o
portão que mantém o canvas fora do primeiro chunk.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — ADR do editor visual 🔲

A **ADR-029** em [00-decisions](../../architecture/shared/00-decisions.md) (reservada em 2026-12-06 na reconciliação dos planos 31…37, pela ordem de execução: 32 → ADR-027, 33 → ADR-028, 36 → ADR-029, 35 → ADR-030, 37 → ADR-031),
registrando de uma vez:

- **o texto é a fonte da verdade** ([D-01](decisions.md#f0--normas-adr-e-contrato)): o canvas edita o
  `Document` da lib `yaml`, nunca um modelo próprio;
- **React Flow (`@xyflow/react`, MIT) no web** ([D-05](decisions.md#f0--normas-adr-e-contrato)), atrás
  de `import()`;
- **a biblioteca de layout** escolhida na [D-02](decisions.md#f0--normas-adr-e-contrato) (`elkjs`,
  EPL-2.0, ou `dagre`, MIT), **rodando no backend** ([D-03](decisions.md#f0--normas-adr-e-contrato)),
  com o aviso de licença que a distribuição precisa levar;
- **o app desenha nativo** com as posições do backend ([D-16](decisions.md#f5--fluxo-no-app)), e por
  que aqui não se repete o WebView da ADR-024;
- **o suporte a YAML no Monaco** conforme a [D-04](decisions.md#f0--normas-adr-e-contrato).

Alternativas descartadas, com o motivo: modelo de grafo próprio serializado para YAML (perde
comentário), layout em cada cliente (duas implementações), WebView no app.

### B-02 — As normas 🔲

- [web/03-ui-system](../../architecture/web/03-ui-system.md): uma seção "Editor de workflow e fluxo" —
  a disposição do §16.1 da proposta; os tipos de nó com forma, ícone e cor; o estado como cor, ícone
  e texto ([D-15](decisions.md#f4--fluxo-com-o-estado-da-execução)); a lista de passos como
  alternativa acessível do canvas; teclado; o "Testar"; o editor carregado sob demanda.
- [mobile/04-ui](../../architecture/mobile/04-ui.md): o fluxo somente leitura — desenho nativo,
  zoom, toque no nó, folha com as execuções, "abrir no web" para o que o app não faz.
- [backend/03-modules](../../architecture/backend/03-modules.md): no módulo `workflow`, a projeção do
  grafo, o `run-overlay`, o dry-run e a porta `GraphLayout`, com a seta de dependência.
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): nada de evento novo; o
  documento diz que o desenho se atualiza pelos eventos `workflow.*` do plano 32 e relê pelo REST.
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): `WORKFLOW_DRY_RUN_STEP_LIMIT`
  (`422`), e o corpo que o diff precisa no `412 WORKFLOW_CHANGED` de conflito de versão que o 32
  define (o texto salvo, além do `params.currentVersion` que ele já leva).
- [12-engines](../../architecture/shared/12-engines.md): o nó de sessão mostra o motor pelo
  diretório de motores e as capacidades por `hasCapability`, nunca pelo nome.

### B-03 — O contrato 🔲

Em `packages/contracts/schema/http/`, gerados por `pnpm contracts:generate` para TypeScript e Dart:

- `workflow-graph`: nós (`id` = nome do passo ou id reservado da [D-08](decisions.md#f1--canvas),
  `kind`, `action`, `group`, rótulo como `messageKey` + `params`, `position` com `source:
  layout|auto`, `errors[]`, o intervalo de linhas do passo no texto), arestas (`from`, `to`, `kind`:
  `next`·`branch`·`else`·`loopBack`·`error`·`exhausted`, o resumo da condição, `maxVisits`, os
  pontos de dobra), grupos e o aviso `layoutDegraded`;
- o campo `graph` **acrescentado** às respostas de `GET /workflows/:id`, de
  `GET /workflows/:id/versions/:n` e de `POST /workflows/validate` do plano 32, e `line`/`column`
  nos itens de `errors[]` (R-09: acréscimo, nunca troca — S-05);
- `workflow-action-catalog` (`GET /workflow-actions`): ação, campos (nome, tipo, obrigatório, enum,
  teto), se é contêiner, a capacidade de motor que exige, as chaves de rótulo e de ajuda;
- `workflow-dry-run`: pedido (`yaml` **ou** `version`, `inputs`, as escolhas de ramo já feitas) e
  resposta (caminho por lote, passos com o prompt interpolado, a condição pendente quando para,
  erros por passo);
- `workflow-run-graph` (`GET /workflow-runs/:id/graph`): o grafo da versão que rodou, com o estado
  por nó e por lote, as visitas, as arestas percorridas, o nó corrente e as remediações oferecidas
  por erro.

O teste de contrato da raiz (`test/unit/contracts-guards.spec.mjs`) ganha as respostas novas, e
`pnpm contracts:check` confere TS e Dart iguais.

### B-04 — O canvas fora do primeiro chunk 🔲

O [editor-bundle](../../../scripts/lib/editor-bundle.mjs) ganha a lista das bibliotecas do editor
de workflow (`@xyflow/react`, `yaml`, e o que a D-04 trouxer), com a mesma regra das de prévia:
nunca no primeiro chunk, sempre num chunk que um `import()` alcança. O teste de integração do
[editor-bundle.spec.ts](../../../web/test/integration/features/editor/editor-bundle.spec.ts) cobre a
lista nova. As dependências entram no `web/package.json` com versão fixa, e a do layout no
`backend/package.json`.

As chaves de i18n desta fase **não** entram agora: entram com o código que as usa, fase a fase — a
lição do plano 24 (D-33 de lá), porque chave declarada e não usada é órfã para o `i18n:check`.

---

## Cenários cobertos

S-01…S-07.

---

## Critério de conclusão

```bash
pnpm verify
```
