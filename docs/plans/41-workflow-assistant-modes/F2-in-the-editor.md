# F2 — No editor

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** a proposta vista no desenho, os pedidos prontos, perguntar sobre um passo e anexar
arquivos com `@`.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — A proposta no desenho 🔲

- `lib/proposal-diff.ts` compara o texto atual com a proposta por nome de passo, pelo corpo
  normalizado e pelas ligações (D-07). É puro e testável.
- O cartão da proposta ganha **"Ver no desenho"**, que põe o canvas no modo prévia.
- `FlowNode` e `FlowEdge` ganham a marca de adicionado, removido e mudado.
- A legenda da prévia diz o que cada marca é e conta os de cada tipo.
- Aplicar e Descartar ficam na barra do canvas e no cartão. Aplicar entra no histórico do plano 40
  com o rótulo "Aplicou a proposta do assistente".
- A prévia fecha sozinha quando a proposta fica velha (o texto mudou depois que ela chegou), com o
  aviso.

### B-09 — Os pedidos prontos 🔲

- `BuilderQuickAsks` mostra os quatro botões de D-08 com a conversa parada. Cada um envia o turno
  com a intenção e o pedido traduzido.
- Os botões somem enquanto a conversa trabalha e voltam ao fim.
- Sem conversa aberta, o clique abre a conversa (pasta e modelo) e envia o pedido logo depois.

### B-10 — Perguntar sobre um passo 🔲

- O inspetor de passo e o menu do nó (pelo ponto de extensão do plano 40) ganham **"Perguntar ao
  assistente"**.
- O item abre a coluna do assistente com o chip do passo no composer, que vira o `focus` do turno.
- O chip se tira com um clique.
- Um passo renomeado antes do envio atualiza o chip, e um passo apagado tira o chip, com o aviso.

### B-11 — O `@` de arquivos 🔲

- O `BuilderComposer` ganha o menu de `@` das pastas só com o provedor de arquivos da pasta da
  conversa (D-09).
- Cada menção vira um chip e vai para `attachments`.
- O teto de 5 desliga o menu, com a explicação.
- A recusa do backend (arquivo grande, binário, ausente ou fora da pasta) aparece acima da caixa, com a
  mensagem traduzida e o nome do arquivo.

---

## Cenários cobertos

S-43…S-66.

## Critério de conclusão

```bash
pnpm verify
```
