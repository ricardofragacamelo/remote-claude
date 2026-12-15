# F3 — O assistente ao vivo

Plano: [39 — Editor de workflow redesenhado e o assistente ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** a coluna do assistente com a conversa da sessão ao vivo, o estado pelo *watch*, a
proposta, parar e encerrar, e a ajuda do editor reescrita.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-16 — A conversa da sessão, reutilizável ✅

`features/session` exporta a conversa (`Conversation`, a moldura que rola) e ganha dois pontos
genéricos: trocar como um prompt da pessoa é desenhado (pela ordem dele na sessão) e esconder
`kind`s. A conversa das pastas desenha o `answer` como a linha compacta (D-12).

### B-17 — O estado pelo *watch* ✅

`useBuilderConversation` sobre o *watch* (D-10): abre ao ter a conversa, aplica o `changed` no
cache, reabre e relê pelo `GET` ao reconectar, fecha ao sair; nenhum `refetchInterval`.

### B-18 — A coluna do assistente ✅

`BuilderPanel` como coluna em três faixas (web/03): o cabeçalho (pasta, modelo, estado, Encerrar
com confirmação); a conversa ao vivo da sessão — o pedido da pessoa no lugar do prompt, a linha da
correção, o `answer` escondido —; a proposta como cartão com o diff, Aplicar e Descartar, acima da
caixa; a caixa com Enviar e, enquanto pensa, Parar (D-13). O pedido pronto do painel de problemas
(D-19) chega na caixa.

### B-19 — A ajuda e os textos ✅

A ajuda do editor (as quatro partes) reescrita para a tela nova: os modos, a paleta, o esboço, os
problemas e as correções, o assistente ao vivo, os atalhos (`N`, desfazer, refazer, `Ctrl+.`). Os
textos novos em `en` e `pt-BR`.

---

## Critério de conclusão da fase

```bash
pnpm verify
```
