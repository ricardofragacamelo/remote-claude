# F5 — E2E

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md)…[F4](F4-mobile.md). Sem decisão em aberto
([decisions.md](decisions.md#f5--e2e)).
**Entrega:** o plano inteiro provado pela porta do usuário, no web e no app, com os pacotes de
fixture — os válidos e os maliciosos — gerados por um script.

É a última fase do plano: ao fim dela rodam o portão completo e o e2e do app
([ADR-023](../../architecture/shared/00-decisions.md#adr-023--portão-rápido-por-fase-portão-completo-no-fim-do-plano)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-28 — Os pacotes de teste, por script ✅

`scripts/workflow-run-fixtures.mjs` (regra 10 do AGENTS: tarefa repetitiva vira script) gera, de
forma determinística, os pacotes que os testes usam, em `e2e/fixtures/workflow-runs/` — a pasta
única dos dois e2e; o app recebe o `.run.yaml` compilado pelo `scripts/mobile.mjs`
([D-43](decisions.md#f5--e2e)):

- um pacote válido "de outra instalação" (ids que não existem aqui), terminado com sucesso;
- um exportado em andamento, com uma decisão aberta;
- um `.run.yaml` sozinho;
- um zip com dois pacotes;
- os maliciosos, um por regra da B-12: caminho com `..`, caminho absoluto, link simbólico, entrada
  fora do layout, razão de compressão acima do teto, formato futuro.

`--check` confere que os arquivos commitados são os que o script gera — o mesmo padrão dos outros
geradores. O gitleaks do portão 7 não pode ver segredo nas fixtures: nenhum texto com forma de token.

### B-29 — E2E do web ✅

`e2e/specs/workflow-run-exchange.spec.ts`, sobre uma execução produzida pelo motor falso do 32:

- exportar o texto, o pacote e o Markdown pelo painel, e conferir o conteúdo baixado (o `run.yaml`
  parseia, o pacote tem o layout, o Markdown tem o resumo);
- exportar duas selecionadas; com o teto baixado por variável de ambiente no stack de teste
  ([D-07](decisions.md#f1--exportar)), a seleção acima do teto mostra a sugestão e nada baixa;
- importar o pacote válido da B-28: pré-visualização, confirmação, o painel com o selo e sem
  controles; a outra aba vê a importada pelo evento;
- importar o mesmo pacote de novo: "já está aqui", com o link;
- importar cada pacote malicioso: a recusa com a regra, e nada entra na lista;
- a trilha mostra `workflow.run.exported` e `workflow.run.imported`.

### B-30 — E2E do app ✅

`mobile/integration_test/workflow_run_exchange_test.dart`, com um robô em
`integration_test/support/`, e o `FileSharer` fake (como o `KeepingSaver` do plano 25) sobre o HTTP
real:

- compartilhar o relatório e o pacote de uma execução, e o fake recebe os bytes certos;
- uma execução importada pelo web (helper da API) aparece no app com o selo e sem controles;
- a trilha registra `workflow.run.exported` da exportação feita pelo app.

---

## Cenários cobertos

S-142…S-154.

---

## Critério de conclusão

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o portão 9 não roda
```
