# Plano 30 — Menu lateral no app

**Objetivo:** tirar da `AppBar` do app as ações de uso raro das telas de pastas, da pasta, da sessão
e do rascunho, e levá-las a um menu lateral à esquerda, aberto por um botão ☰ no começo da barra —
na barra fica só o botão dos arquivos.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full && pnpm test:e2e:mobile     # saem com código 0
```

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

**Depende de:** [10 — Layout do chat no app](../10-mobile-chat-layout/README.md) (o painel de sessões da
pasta, D-26) e [25 — Navegador de arquivos no app](../25-mobile-file-browser/README.md) (o painel de
arquivos à direita, D-01…D-03).

---

## Por quê

Pedido do usuário em 2026-11-30, com capturas do aparelho: a barra das Pastas tinha cinco ícones
(ajuda, regras, servidor, diagnóstico, sair), a da sessão quatro ao lado do título e dos chips
(sessões da pasta, arquivos, `⋯`), e a da pasta dois. "Os botões do topo ocupam muito espaço; quero
que virem um menu lateral à esquerda, só mantendo o botão de abrir arquivos no topo."

O menu lateral é o `drawer` do `Scaffold`, o mesmo que a tela da sessão já usava para as sessões da
pasta ([10 · D-26](../10-mobile-chat-layout/decisions.md#f7f9--pastas-e-sessões-no-app)): o painel de
sessões **vira** o menu da sessão, somando as ações do `⋯`. Um botão só abre o menu em toda tela, e
o que ele sinaliza (outra sessão esperando, o nível do backend elevado) passa a acender o ☰.

---

## Escopo

### Entra

| | |
|---|---|
| O menu lateral, o botão ☰ e a regra da barra no `AppScreen` | F0 |
| Pastas: ajuda, regras, servidor, diagnóstico e sair no menu | F0 |
| Pasta: a ajuda no menu, os arquivos na barra | F0 |
| Sessão: as sessões da pasta e as ações do `⋯` no menu, os arquivos na barra; rascunho: regras e ajuda | F0 |
| Os e2e do app que abriam essas ações pela barra abrem pelo menu | F1 |

### Não entra

Deliberadamente fora:

- **as telas secundárias** (servidor, diagnóstico, logs, trilha, regras, leitor de arquivo): têm uma ou
  duas ações cada, e o pedido nomeou as três telas das capturas ([D-04](decisions.md#f0--menu));
- **os chips do título da sessão** (MCP e estado): não são botões de ação, dizem como a sessão está
  ([D-03](decisions.md#f0--menu));
- **o web**: o pedido é do app.

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Menu](F0-menu.md) | o menu lateral nas quatro telas, com os testes de widget | B-01…B-05 | ✅ |
| F1 | [E2e](F1-e2e.md) | os e2e do app pelo menu; `pnpm verify:full` e `pnpm test:e2e:mobile` | B-06…B-07 | 🔲 |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| Um botão ☰ no começo da barra abre o menu à esquerda, sem tirar o "voltar" | B-01 | [mobile/04 — UI](../../architecture/mobile/04-ui.md) | S-01…S-07 |
| As ações das Pastas no menu | B-02 | [mobile/04 — UI](../../architecture/mobile/04-ui.md) | S-08…S-10 |
| A ajuda da pasta no menu, os arquivos na barra | B-03 | [mobile/04 — UI](../../architecture/mobile/04-ui.md) | S-11…S-12 |
| A sessão e o rascunho com o menu no lugar do painel de sessões e do `⋯` | B-04, B-05 | [mobile/04 — UI](../../architecture/mobile/04-ui.md) · [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-13…S-18 |
| O fluxo pelo app real | B-06, B-07 | [shared/06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-19…S-21 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
mobile/lib/core/widgets/side_menu.dart                                   (SideMenu, SideMenuButton, SideMenuItem)
mobile/lib/core/widgets/app_screen.dart                                  (☰ no leading, depois do voltar)
mobile/lib/core/widgets/help_button.dart                                 (showHelpSheet)
mobile/lib/features/workspace/presentation/pages/folders_page.dart       (menu das Pastas)
mobile/lib/features/workspace/presentation/pages/folder_page.dart        (menu da pasta)
mobile/lib/features/session/presentation/widgets/folder_sessions_panel.dart (o menu da sessão)
mobile/lib/features/session/presentation/widgets/session_menu.dart       (os itens, sem a folha)
mobile/test/widget/core/side_menu_test.dart
mobile/integration_test/support/side_menu_robot.dart
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | Um toque duplo num item do menu fechava o menu e, no segundo `pop`, a própria tela | **mitigado** — o item fecha pelo `Scaffold`, uma vez por abertura ([D-05](decisions.md#f0--menu), S-07) |
| R-02 | Os e2e que abriam ações pela barra quebram em silêncio no emulador | **aberto** — B-06 troca todos pelo robô do menu |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.
