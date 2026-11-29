# F0 — Contrato

Plano: [29 — Fontes externas de marketplace](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** nada. É a primeira fase.
**Entrega:** o schema do catálogo diz, para cada entrada, de onde ela vem — o próprio marketplace,
outro repositório git (com a pasta e a fixação) ou um tipo não suportado (com o nome dele) — e os
tipos gerados nas três pontas; o documento de contrato diz o mesmo.

**Decisões que bloqueiam:** [D-01](decisions.md#f0--contrato), [D-02](decisions.md#f0--contrato).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — A origem de cada entrada no schema do catálogo ✅

`plugin-marketplace-catalog.schema.json` ganha, em cada item, os campos de [D-02](decisions.md#f0--contrato):
`sourceType` (`marketplace` · `git` · `unsupported`), `repository`, `path`, `pin` e `unsupportedKind`
— todos obrigatórios, os quatro últimos anuláveis. `supported` fica, igual a `sourceType !== 'unsupported'`,
para não quebrar quem já lê. Campos planos e não `oneOf`: o gerador de contrato só cobre o
subconjunto plano ([16 · D-24](../16-usage-and-cost/decisions.md)). `pnpm contracts:generate`
regenera os tipos do web e do app.

### B-02 — Documento de contrato ✅

A seção de plugins de [backend/03](../../architecture/backend/03-modules.md) diz que um marketplace
pode apontar para outro repositório, o que a resposta do catálogo diz de cada entrada e quais tipos
seguem fora ([D-01](decisions.md#f0--contrato)).

---

## Cenários cobertos

S-01, S-02.

---

## Critério de conclusão

```bash
pnpm verify
```
