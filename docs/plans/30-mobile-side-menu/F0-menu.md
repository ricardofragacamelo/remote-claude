# F0 — Menu

Plano: [30 — Menu lateral no app](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** nada. É a primeira fase.
**Entrega:** as Pastas, a pasta, a sessão e o rascunho com o menu lateral à esquerda, aberto pelo ☰ do
começo da barra; na barra, além dele e do "voltar", só os arquivos. Testes de widget de cada tela.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — O menu lateral e a regra da barra ✅

`core/widgets/side_menu.dart`: o `SideMenu` (o `Drawer`, com um título opcional), o `SideMenuButton` (o
☰, com o selo e o tooltip de quando está aceso) e o `SideMenuItem` (fecha o menu pelo `Scaffold` e faz
a ação — [D-05](decisions.md#f0--menu)). O `AppScreen` com `drawer` põe no `leading` o "voltar", quando
a tela volta, e o ☰ depois dele ([D-01](decisions.md#f0--menu)); o `drawerButton` troca o ☰ por um que
acende. A chave `appMenuOpen` entra nos dois ARB. A borda continua sem arrasto
([10 · D-26](../10-mobile-chat-layout/decisions.md#f7f9--pastas-e-sessões-no-app)).

### B-02 — As Pastas ✅

Os cinco ícones da barra viram itens do menu, com os mesmos rótulos que eram os tooltips; o ☰ acende
com o nível do backend elevado, como o ícone do diagnóstico acendia ([18](../18-logs-and-diagnostics/README.md)).
A ajuda sai de `HelpButton` para `showHelpSheet`, a mesma folha.

### B-03 — A pasta ✅

A ajuda vai ao menu; os arquivos ficam na barra ([25 · D-03](../25-mobile-file-browser/decisions.md)).

### B-04 — A sessão ✅

O `FolderSessionsPanel` vira o menu da sessão ([D-02](decisions.md#f0--menu)): as sessões da pasta, quando
a pasta é conhecida, e os itens do `SessionMenu` embaixo. O `SessionMenuButton` e a folha do `⋯` saem; o
selo de "outra sessão esperando" acende o ☰. Os chips do título ficam ([D-03](decisions.md#f0--menu)).
Atualiza [mobile/04 — UI](../../architecture/mobile/04-ui.md) nas linhas da `AppBar`, do painel e do `⋯`.

### B-05 — O rascunho ✅

O `⋯` do rascunho vira o mesmo menu, com regras e ajuda ([D-04](decisions.md#f0--menu)).

---

## Cenários cobertos

S-01…S-18.

---

## Critério de conclusão

```bash
pnpm verify
```
