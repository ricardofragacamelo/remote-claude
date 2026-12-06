# F8 — Mobile

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F6](F6-exchange.md). Das decisões da [F8](decisions.md#f8--mobile): D-34 (✅).
Pode correr em qualquer ordem com a [F7](F7-web.md).
**Entrega:** no app, a lista de workflows (desligar, religar a versão já revisada, interruptor
global), o disparo manual, a lista de execuções e o painel em versão vertical, com controles e
remediações, o selo da sessão aberta por workflow e o deep link dos avisos de execução.

O que o app **não** faz neste plano: importar, exportar, ativar versão nunca ativada (proposta
§11.4, D-34) e o desenho do fluxo (36). Exportar execução pela folha de compartilhamento é do 33.

A feature nova é `mobile/lib/features/workflow/` (data · domain · presentation), no molde das
outras ([mobile/01-architecture](../../architecture/mobile/01-architecture.md)). Ler
[mobile/04-ui](../../architecture/mobile/04-ui.md) e [shared/02-i18n](../../architecture/shared/02-i18n.md)
antes de começar. A entrada fica no menu lateral do plano 30.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-40 — Dados e controllers 🔲

Datasource REST e WS com os tipos Dart gerados do contrato, repositório, e controllers Riverpod que
aplicam os eventos da assinatura sem reler tudo (S-208) e releem ao voltar do segundo plano (S-209).
Log estruturado (`logging` + JSON) em `debug`, sem conteúdo.

### B-41 — Workflows no app 🔲

A lista com nome e estado; desligar com confirmação (S-210); religar **só** a versão que já esteve
ativa, e "revise no web" para uma versão nunca ativada ([D-34](decisions.md#f8--mobile), S-211); o
interruptor global, que reflete o que o web mudou (S-212).

### B-42 — Execuções, painel vertical e disparo 🔲

- A lista de execuções e o painel vertical: estado, duração, custo, linha do tempo, decisões e
  erros (S-213).
- Os controles e as remediações como botões grandes, com confirmação nos destrutivos (S-214); o `409`
  de uma remediação já aplicada traduzido e a tela atualizada (S-216).
- O disparo manual pelo formulário gerado dos `inputs`, que cabe numa tela de celular (S-215).
- Textos pelo ARB, nos dois idiomas (S-217).

### B-43 — Selo e deep link 🔲

O selo "aberta pelo workflow X" no chat do app, com o link para a execução (S-218); tocar no push de
`runFinished`, `runFailed`, `runPaused` ou `budget80` abre a execução certa (S-219), pelo mesmo
caminho de deep link dos outros pushes.

Testes: unit dos controllers e do repositório; widget de cada tela; o e2e é da [F9](F9-e2e.md)
(S-208…S-219).

---

## Cenários cobertos

S-208…S-219.

---

## Critério de conclusão

```bash
pnpm verify
```
