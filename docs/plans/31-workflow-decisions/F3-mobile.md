# F3 — Mobile

Plano: [31 — Caixa de decisões](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-decision-backend.md) (não da F2 — as duas podem correr em qualquer ordem
entre si), e das decisões da [F3](decisions.md#f3--mobile): D-19 e D-20 (✅).
**Entrega:** a caixa de decisões no app, onde o humano está quando o trabalho roda sozinho: a
lista, o card com botões grandes, a chegada pelo push e o contador.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-16 — Dados e controller ✅

Uma feature nova `mobile/lib/features/decision/` (`data`, `domain`, `presentation`), no molde da
`mobile/lib/features/permission/` ([mobile/01](../../architecture/mobile/01-architecture.md),
[mobile/03](../../architecture/mobile/03-state-and-data.md)): repositório REST, a assinatura pelo
socket que já existe, um controller Riverpod com o estado por decisão e o rascunho, a releitura na
reconexão. As projetadas delegam à feature de permissão (D-02). Log estruturado de cada borda.

### B-17 — A caixa no app ✅

A tela da caixa, com a mesma ordem do web (D-15, D-25), e a entrada no menu lateral do
[plano 30](../30-mobile-side-menu/README.md) com o contador também no ☰ (D-19 — o menu já está no
código; a B-17 não espera o E2E do 30). Estado vazio com ajuda. Rota em `mobile/lib/app/router.dart`.

### B-18 — O card no app ✅

`decision_card.dart`: uma pergunta por passo, como o `question_card.dart` do plano 24; opções em
botões grandes; a recomendada de cada pergunta destacada (D-22); o texto pré-preenchido editável; a evidência a um toque
(a sessão abre a tela da sessão); o rascunho sobrevivendo a sair e voltar; o aparelho que não pode
decidir vê o card só para leitura, com o motivo (`DEVICE_NOT_REGISTERED`/`DEVICE_REVOKED`). A
projetada abre a tela da sessão com o card de permissão que já existe (D-20).

Testes de widget para cada tipo e cada desfecho.

### B-19 — A chegada pelo push ✅

O `kind: 'decision'` do payload (B-10) abre a decisão pelo deep link. Antes de desenhar, o app lê
o estado (`GET /decisions/:id`), como faz com permissão
([plano 02 · D-22](../02-mobile-approval/decisions.md)): aberta mostra o card, respondida mostra o
desfecho, retirada mostra "retirada". Sem conexão ao responder, nada sai e o aviso aparece. O
handler de push conhece o `kind` novo sem quebrar os que já existem (`permission`, `question`,
`deviceApproved`, `test`).

---

## Cenários cobertos

S-81…S-88.

---

## Critério de conclusão

```bash
pnpm verify
```
