# F3 — O painel no editor

Plano: [38 — Assistente de construção de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-conversation.md).
**Entrega:** a aba "Assistente" do editor — pasta, modelo, conversa, proposta com diff, aplicar e
descartar — e a origem `builder` na lista de sessões do web e do app.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — Service e hook ✅

`workflow-builder.service.ts` (as quatro rotas) e `useBuilderConversation`: abre, manda o turno com
o texto atual, relê por polling enquanto a conversa pensa ou corrige (D-08), encerra ao desmontar.

### B-13 — O painel ✅

`BuilderPanel`, `BuilderSetup`: a aba "Assistente" ao lado de Passo, Ações, Testes e Versões; a
pasta (obrigatória, lembrada por workflow), o modelo (do catálogo do motor, opcional); a conversa em
Markdown; o estado ao vivo ("pensando", "corrigindo (n de 3)"); as recusas traduzidas.

### B-14 — A proposta ✅

`BuilderProposal`: o diff (`TextDiff`) entre o texto atual e o proposto, o estado (válida ou com os
erros), "Aplicar no editor" (uma edição só, desfazível, sem salvar) e "Descartar"; o aviso quando o
texto mudou depois da proposta.

### B-15 — Ajuda, i18n e acessibilidade ✅

A ajuda do editor explica o assistente; `en` e `pt-BR`; axe; o painel atrás do `import()` do editor.

### B-16 — A origem na lista de sessões ✅

O rótulo "Assistente de workflow" para a origem `builder` na lista de sessões do web e do app.

---

## Cenários cobertos

S-61…S-83.

---

## Critério de conclusão

```bash
pnpm verify
```
