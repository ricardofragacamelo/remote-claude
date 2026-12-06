# F2 — Web

Plano: [31 — Caixa de decisões](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-decision-backend.md), e das decisões da [F2](decisions.md#f2--web): D-17,
D-18 e D-26 (✅); as da execução, D-30 a D-32.
**Entrega:** a caixa de decisões no web — a lista de tudo o que espera o usuário, de todas as
sessões, com o card de cada tipo, o contador na navegação, o deep link e o lote de recomendações.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — Serviço, estado e hook ✅

Uma feature nova `web/src/features/decisions/`, na regra Component → Hook → Service → api
([web/01](../../architecture/web/01-architecture.md), [web/04](../../architecture/web/04-state-and-data.md)):

- `api` e `services`: as rotas da B-08 e a assinatura da B-09, pelo cliente de socket que já existe;
- um store por decisão, aplicando `opened`/`answered`/`superseded` sem reler; `seq` fora de ordem,
  reconexão e foco da janela relêem pelo REST (D-03) — o mesmo caminho de convergência da central de
  notificações (`web/src/features/notifications/hooks/useNotificationCenter.ts`);
- `useDecisionInbox` e `useDecision(id)`, com o rascunho por decisão em memória;
- para as projetadas, o hook **delega** ao fluxo de permissão que já existe
  (`web/src/features/permission/`): anexar a sessão e responder com `permission.resolve` (D-02). O
  componente da caixa nunca sabe que o caminho é outro. O anexo é **só no momento de responder**, e
  a sessão é desanexada logo depois, com sucesso ou falha (D-26): uma caixa anexada calaria o push
  dos pedidos novos daquela sessão.

Unit dos serviços, do store e dos hooks; o lint de arquitetura prova que nenhum componente chama
service ou api (S-70).

### B-13 — A caixa ✅

A rota `/decisions` no `web/src/app/router.tsx`, com uma `DecisionsRoute.tsx` e uma entrada na
navegação global (`web/src/app/global-navigation.ts`) com o contador de abertas (D-17):

- a lista na ordem da D-15, agrupada pelo que bloqueia, com a origem de cada uma (a sessão, ou o
  `sourceRef` que o workflow preencher depois);
- o estado vazio com a ajuda: o que aparece ali e de onde vem (UI completeness — cada tela com
  ajuda);
- as respondidas recentes, recolhidas, com quem respondeu e de onde.

### B-14 — O card de decisão ✅

`DecisionCard` em `web/src/features/decisions/components/`, com os tipos da D-04:

- `single`, `multi`, `confirm`, `text`; opção com descrição e consequência; a recomendada de cada
  pergunta destacada, com o porquê e a confiança (D-22); o texto pré-preenchido (`prefill`) editável, e "Responder" desabilitado
  com o texto obrigatório vazio;
- a evidência como links: a sessão abre o painel da sessão; o que o `decision` não sabe abrir
  (refs que o workflow traz depois) aparece como texto;
- atalhos só com o foco no card (D-18);
- os desfechos: "respondida por você, no celular, há 10 s" (409 com o vencedor — o próprio aparelho
  é sucesso, D-16), "retirada" com o motivo (410), "respondida pelo prazo", e o rascunho mantido num
  erro de rede;
- a projetada de pergunta e a de plano **reusam** `QuestionCard` e `PlanApprovalCard`
  (`web/src/features/permission/components/`), e a de ferramenta o `PermissionRequestCard` — a
  mesma aparência que a sessão mostra, sem copiar componente.

Testes de componente para cada tipo e cada desfecho (S-73…S-78).

### B-15 — Deep link e lote ✅

- `/decisions/:id`: foca o card e marca vista (D-11); respondida mostra o desfecho; inexistente, a
  tela de não encontrada;
- "Aceitar todas as recomendações": aparece com duas ou mais abertas totalmente recomendadas (D-22); mostra a lista
  do que será respondido e pede confirmação; o resultado por item volta para cada card (D-14). As
  projetadas não entram.

---

## Cenários cobertos

S-68…S-80, S-103, S-104.

---

## Critério de conclusão

```bash
pnpm verify
```
