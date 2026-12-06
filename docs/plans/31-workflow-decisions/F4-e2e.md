# F4 — E2E

Plano: [31 — Caixa de decisões](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-web.md) e [F3](F3-mobile.md), e da decisão da [F4](decisions.md#f4--e2e):
D-21 (✅).
**Entrega:** a caixa provada pela porta do usuário, no web e no app — decisões semeadas, perguntas e
planos de sessões vivas do SDK falso, duas telas respondendo a mesma coisa, o prazo vencendo com a
tela aberta. É a última fase: ao fim dela, o portão completo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-20 — E2E do web ✅

`e2e/specs/decision-inbox.spec.ts`, com uma fixture `e2e/fixtures/decisions.ts` que abre as
decisões pela porta `/e2e/decisions` do entry point roteirizado — a `OpenDecisionUseCase` (D-35) — e
esvazia a caixa da pessoa no Postgres antes de cada teste:

- a decisão semeada respondida pela recomendada, saindo da caixa e aparecendo na trilha (S-89);
- a pergunta (`question-turn`) e o plano (`plan-turn`) de sessões do SDK falso aparecendo na caixa
  sem a sessão aberta, e respondidos por ela (S-90, S-91) — é o ao vivo de ponta a ponta;
- dois contextos de navegador na mesma decisão (S-92);
- o lote com confirmação (S-93);
- o axe e o teclado (S-94);
- o prazo vencendo com a tela aberta (S-97).

### B-21 — E2E do app ✅

No `mobile/integration_test/`, um `decision_inbox_test.dart` sobre a mesma fixture de banco: a
decisão semeada respondida no app e tirada da caixa do web (S-95); a pergunta de uma sessão na caixa
do app, abrindo o card da sessão (S-96). Roda pelo `pnpm test:e2e:mobile`, que sobe e derruba o
emulador sozinho.

### B-22 — Regressão das telas de permissão ✅

Os specs que já tocam o fluxo de permissão (`claude-panel-changes`, `fluid-permissions`,
`mobile-approval`, `structured-questions`) continuam verdes — a projeção lê o registro de
pedidos, e não pode mudar o que a sessão mostra nem quem responde (S-98). Nenhum ajuste nos specs
existentes além do que uma mudança de navegação (a entrada nova) exigir.

---

## Cenários cobertos

S-89…S-98.

---

## Critério de conclusão

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```
