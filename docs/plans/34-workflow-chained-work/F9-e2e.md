# F9 — E2E

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F7](F7-web.md) e [F8](F8-mobile.md). Nenhuma decisão em aberto
([F9](decisions.md#f9--e2e)).
**Entrega:** o trabalho encadeado pela porta do usuário — UC-01 a UC-04 —, no web e no app, com o
fake roteirizado, e um lote contra o agente real. Ao fim, o portão completo.

**Antes de começar:** ler a [estratégia de teste](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário)
e o [mobile/06-testing](../../architecture/mobile/06-testing.md). O e2e do app não roda no
`verify:full` (o portão 9 é só o web): `pnpm test:e2e:mobile` é parte do critério.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-37 — Fixtures e projeto de teste 🔲

- fixtures do fake em `backend/test/fakes/agent-sdk/fixtures/`: `handoff-turn` (nota válida, com
  `remaining`), `invalid-handoff-turn`, `fix-turn` (a correção que escreve o arquivo certo),
  `diagnosis-turn`, `planner-turn` e `review-turn`, gravadas pelo
  `scripts/record-agent-sdk-fixtures.mjs` quando o agente real coopera, e conferidas pela forma;
  mais as `park-*.json` da F0;
- o cenário e2e (`e2e/scenarios/workflow-chained.json`) e o projeto de teste montado na pasta de
  e2e por um helper em `e2e/fixtures/`: um repositório git com uma verificação (`node check.mjs`)
  que falha até um arquivo ter o conteúdo certo e responde em menos de um segundo;
- `holdFor` e prazos curtos por variável de ambiente no e2e (`RC_WORKFLOW_HOLD_FOR_MS`).

### B-38 — E2E no web 🔲

Specs em `e2e/specs/` (um por caso, para rodarem isolados):

- UC-01 com 3 lotes até o relatório, commits conferidos pelo git do projeto de teste;
- UC-01 com o lote 2 falhando 3×: diagnóstico, decisão na caixa, `retryWithGuidance`, o lote passa;
- UC-02 com `remaining` diminuindo até vazio;
- UC-03: a lista do planejador editada na caixa;
- pré-voo com `npm test` sem regra e árvore suja, "aceitar todas as recomendações", e a regra
  revogada ao fim;
- pausar, parar e continuar sem refazer os lotes `done`;
- estacionar e reabrir pela resposta na caixa;
- assumir, escrever à mão, devolver.

### B-39 — E2E no app 🔲

No harness do app (`pnpm test:e2e:mobile`, que sobe e derruba o emulador sozinho): disparar e
acompanhar até o fim; aplicar a remediação pelo app e ver "aplicada pelo celular" no web; pular um
lote com confirmação; parar a execução, com o feito preservado.

### B-40 — O lote contra o agente real 🔲

Um cenário no `e2e/smoke-live/` (`pnpm test:e2e:live`): um lote pequeno num projeto de teste,
com nota de passagem e verificação reais, e um diagnóstico de uma falha plantada. Mede o que o fake
não mede — o modelo cooperando com a saída estruturada (R-02) —, e o resultado vai para o
[progresso](progress.md) com a versão do CLI.

---

## Cenários cobertos

S-211…S-226.

---

## Critério de conclusão

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app
pnpm test:e2e:live       # o lote contra o agente real
```
