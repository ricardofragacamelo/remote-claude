# F3 — Fora do editor

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** criar um workflow descrevendo, a revisão na ativação, explicar uma falha a partir da
execução e explicar o workflow como a descrição dele.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — Criar descrevendo 🔲

- O menu "Novo workflow" da lista ([32 · D-85](../32-workflow-engine/decisions.md)) ganha a opção **"Descrever o que quero"**, com o pedido, a pasta e o modelo.
- A conversa `create` (D-06) mostra o trabalho ao vivo no próprio diálogo, que cresce para uma
  coluna, e mostra a proposta com o desenho dela.
- **Criar workflow** cria e abre o editor com a conversa transferida. Fechar o diálogo encerra a
  conversa, com confirmação se ela estiver trabalhando.
- O plano 44 põe a galeria de modelos ao lado desta opção.

### B-13 — A revisão na ativação 🔲

- O `ActivationDialog` ganha **"Pedir revisão ao assistente"** (D-10), com os achados ao vivo,
  agrupados por gravidade.
- Cada achado com passo tem "Ver no editor", que fecha a revisão e escolhe o passo.
- Ativar continua no mesmo lugar.
- Abrir a revisão de novo na mesma versão mostra os achados que já vieram, sem pedir outra vez. A
  pessoa pede de novo por "Revisar de novo".

### B-14 — Explicar uma falha 🔲

- O `RunPanel` de uma execução falha ganha **"Corrigir com o assistente"** (D-11).
- O botão navega ao editor com a coluna do assistente aberta e a conversa `diagnose` criada com o
  primeiro turno.
- O editor avisa quando a versão em edição não é a da execução.
- No app, `workflow_run_page` ganha **"Abrir no editor"** na execução falha, que abre a URL do web
  pelo navegador do sistema. É o único toque do plano no app, com a chave ARB nos dois idiomas e o
  teste de widget.

### B-15 — Explicar o workflow 🔲

- O pedido pronto "Explicar este workflow" e o item no menu ⋯ da barra mandam `explain` e, na
  sequência, `describe` (D-12).
- O cartão da proposta diz "Troca a descrição do workflow" e mostra o diff de uma linha.
- A descrição aplicada aparece no modo Configuração do plano 40 e na lista de workflows (plano 44).

---

## Cenários cobertos

S-67…S-88.

## Critério de conclusão

```bash
pnpm verify
```
