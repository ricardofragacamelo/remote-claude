# F2 — Web

Plano: [29 — Fontes externas de marketplace](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-backend.md).
**Entrega:** o catálogo mostra de onde cada entrada vem, e o diálogo de instalação diz o repositório,
a pasta e o commit antes do clique.

**Decisões que bloqueiam:** nenhuma — ver [decisions.md](decisions.md#f2--web).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — A origem no catálogo ✅

Cada entrada do `MarketplaceBrowser` diz, numa linha discreta, de onde vem: "neste marketplace" ou
"de `github.com/adobe/skills`" (host e caminho, sem esquema nem `.git`). A não suportada diz o porquê
pelo tipo — "pacote npm", "comando", "endereço bloqueado pela configuração" —, em vez da frase única
de hoje. Textos em `en` e `pt-BR`, pelo `messageKey`
([shared/02-i18n](../../architecture/shared/02-i18n.md)).

### B-09 — A origem no diálogo de instalação ✅

`InstallMarketplacePluginDialog`, para uma entrada externa, mostra o repositório completo, a pasta e a
fixação (o `sha` curto, ou o `ref` quando não há `sha`), e uma linha dizendo que o código vem de fora
do repositório do marketplace — a decisão de confiar é tomada vendo de onde
([D-05](decisions.md#f1--backend)). A ajuda da seção de plugins ganha o mesmo parágrafo.

---

## Cenários cobertos

S-39…S-45.

---

## Critério de conclusão

```bash
pnpm verify
```
