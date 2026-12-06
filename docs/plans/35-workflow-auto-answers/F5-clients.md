# F5 — Clientes

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-profiles.md) — e, para a B-21/B-23, só da [F1](F1-answer-port.md): os
campos do contrato já chegam desde lá. Decisão da [F5](decisions.md#f5--clientes): D-24 (✅).
**Entrega:** no web e no app, quem olha uma pergunta ou um plano vê que um workflow está
respondendo e pode responder antes; vê a recomendação quando ele devolve; vê quem respondeu na
linha da ferramenta; e acompanha os passos de resposta no painel da execução.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-21 — Web: o card e a linha respondida 🔲

Em `web/src/features/permission/` (Component → Hook → Service → api — [web/01](../../architecture/web/01-architecture.md)):

- tipos e serviço lêem `handledBy`, `answeredBy`, `via: 'workflow'` e o evento
  `permission.handedOver`; o hook de pedidos aplica a devolução sem reler (o mesmo `requestId`);
- `HandledByWorkflowBanner` no [QuestionCard](../../../web/src/features/permission/components/QuestionCard.tsx)
  e no [PlanApprovalCard](../../../web/src/features/permission/components/PlanApprovalCard.tsx):
  "sendo respondida pelo workflow «nome»", com o card **ativo** — o humano pode responder antes;
- `WorkflowRecommendation` acima das opções na devolução ([D-24](decisions.md#f5--clientes)):
  rótulo, porquê (texto do agente, como texto), confiança, a opção pré-selecionada e o motivo da
  devolução traduzido;
- [PermissionOutcomeLine](../../../web/src/features/permission/components/PermissionOutcomeLine.tsx):
  "respondida pelo workflow «nome»", com link para a execução, como hoje faz para regra e
  Permitir tudo.

### B-22 — Web: a caixa, o painel da execução e o conflito 🔲

- caixa de decisões do [31](../31-workflow-decisions/README.md): o pedido reivindicado no fim, com a
  marca; o devolvido com a recomendação ([D-06](decisions.md#f1--a-porta-de-resposta));
- painel da execução do [32](../32-workflow-engine/README.md): os passos `question.answer` e
  `plan.decide` na linha do tempo, com a resposta, quem respondeu (fixa, arquiteto, revisor,
  humano antes) e o motivo da devolução;
- tela de workflows: o selo "em conflito com «outro»", com a explicação
  ([D-11](decisions.md#f2--resposta-fixa)).

### B-23 — App: o card e a linha respondida 🔲

Em `mobile/lib/features/permission/`: os mesmos campos no mapper
([permission_mapper.dart](../../../mobile/lib/features/permission/data/mappers/permission_mapper.dart))
e na entidade; `handled_by_workflow_banner.dart` no
[question_card.dart](../../../mobile/lib/features/permission/presentation/widgets/question_card.dart)
e no [plan_approval_card.dart](../../../mobile/lib/features/permission/presentation/widgets/plan_approval_card.dart);
`workflow_recommendation.dart` na devolução, com a recomendada pré-selecionada em botão grande;
[permission_outcome_line.dart](../../../mobile/lib/features/permission/presentation/widgets/permission_outcome_line.dart)
com "respondida pelo workflow". O push de devolução abre o card certo (deep link do plano 24).

### B-24 — App: a caixa e o painel da execução 🔲

A caixa do 31 e o painel vertical do 32 no app, com as mesmas marcas da B-22. O conflito aparece na
lista de workflows do app (só leitura).

Testes: unit e componente (web: Vitest + Testing Library; app: widget) de cada estado — sem
reivindicação, reivindicado, devolvido com e sem recomendação, respondido pelo workflow, respondido
pelo humano antes —, e `i18n:check` com as chaves nos dois idiomas.

---

## Cenários cobertos

S-102…S-112.

---

## Critério de conclusão

```bash
pnpm verify
```
