# F8 — App

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F5](F5-long-wait.md) e [F6](F6-templates.md) (não da F7: as duas pontas correm em
qualquer ordem). Nenhuma decisão em aberto ([F8](decisions.md#f8--app)).
**Entrega:** o app opera o trabalho de ponta a ponta, onde o humano está quando ele roda sozinho
([proposta §11.4](../../discovery/02-workflow-de-sessoes.md)): dispara um modelo, acompanha o
painel vertical, responde as decisões de lista e de remediação, aplica remediações e controla os
lotes.

**Antes de começar:** ler [mobile/01](../../architecture/mobile/01-architecture.md),
[mobile/03](../../architecture/mobile/03-state-and-data.md), [mobile/04](../../architecture/mobile/04-ui.md)
e [shared/02-i18n](../../architecture/shared/02-i18n.md). As telas estendem
`mobile/lib/features/workflow/` e `mobile/lib/features/decisions/` dos planos
[32](../32-workflow-engine/README.md) e [31](../31-workflow-decisions/README.md). O que não está no
app: editar o workflow, ativar versão e importar.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-34 — Executar no app 🔲

- dados e controller sobre o catálogo e o disparo (B-28), com a chave de idempotência;
- a lista dos modelos e o formulário, que cabe numa tela de 360 dp: pasta, spec pelo navegador de
  arquivos do [plano 25](../25-mobile-file-browser/README.md), lotes, verificação, autonomia com a
  explicação, orçamento, tempo, git;
- erro de validação marca o campo; o envio repetido não cria duas execuções.

### B-35 — O painel vertical e as remediações 🔲

- o painel do 32 ganha os lotes: cabeçalho com o progresso, uma linha por lote expansível, as abas
  Notas e Erros, ao vivo por `workflow.itemUpdated` e relido ao reconectar;
- os erros com as remediações como **botões grandes**, a orientação pré-preenchida editável, e o
  rascunho que sobrevive à reconexão;
- os controles por lote (pular, repetir, assumir), com confirmação nos destrutivos; "assumir" abre
  o chat do app que já existe na sessão do lote;
- log e diff com visualização para tela pequena (quebra ligável e rolagem horizontal, como o
  navegador de arquivos);
- `editAndResume` e `resumeFrom` aparecem como "abrir no web".

### B-36 — A caixa com lista, remediação e evidências 🔲

- na caixa do 31 no app ([D-31](decisions.md#f7--web)): a decisão de lista editável (tirar,
  reordenar, renomear), a de remediação com a recomendada destacada, e as evidências `verification`
  e `diff`;
- o push de `itemFailed` e o de decisão abrem a decisão do lote pelo deep link.

Testes de todas as tasks: widget/integration no padrão do app
([mobile/06-testing](../../architecture/mobile/06-testing.md)); o e2e é da F9.

---

## Cenários cobertos

S-199…S-210.

---

## Critério de conclusão

```bash
pnpm verify
```
