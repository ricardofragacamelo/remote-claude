# F3 — Fora do editor

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** criar um workflow descrevendo, a revisão na ativação, explicar uma falha a partir da
execução e explicar o workflow como a descrição dele.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — Criar descrevendo ✅

- O menu "Novo workflow" da lista ([32 · D-85](../32-workflow-engine/decisions.md)) ganha a opção **"Descrever o que quero"**, com o pedido, a pasta e o modelo.
- A conversa `create` (D-06) mostra o trabalho ao vivo no próprio diálogo, que cresce para uma
  coluna, e mostra a proposta com o desenho dela.
- **Criar workflow** cria e abre o editor com a conversa transferida. Fechar o diálogo encerra a
  conversa, com confirmação se ela estiver trabalhando.
- O plano 44 põe a galeria de modelos ao lado desta opção.

### B-13 — A revisão na ativação ✅

- O `ActivationDialog` ganha **"Pedir revisão ao assistente"** (D-10), com os achados ao vivo,
  agrupados por gravidade.
- Cada achado com passo tem "Ver no editor", que fecha a revisão e escolhe o passo.
- Na lista de workflows, o diálogo abre uma conversa `review` própria: pede a pasta, já preenchida com
  a última daquele workflow, e encerra a conversa ao fechar. "Ver no editor" navega ao passo (D-16).
- Ativar continua no mesmo lugar.
- Abrir a revisão de novo na mesma versão mostra os achados que já vieram, sem pedir outra vez. O web
  os guarda por versão, porque a conversa da lista já terminou. A
  pessoa pede de novo por "Revisar de novo".

### B-14 — Explicar uma falha ✅

- O `RunPanel` de uma execução falha ganha **"Corrigir com o assistente"** (D-11).
- O botão navega ao editor com a coluna do assistente aberta e a conversa `diagnose` criada com o
  primeiro turno.
- A conversa começa na pasta de D-18; sem uma que sirva, mostra a escolha de pasta e modelo.
- O botão não aparece em execução importada (D-19).
- Depois de aplicar e salvar, o editor oferece voltar e retomar a execução, pelo caminho de "Editar e
  retomar", quando o erro oferece `editAndResume` (D-17).
- O editor avisa quando a versão em edição não é a da execução.
- No app, `workflow_run_page` ganha **"Abrir no web"** na execução falha, que abre o painel da
  mesma execução no web pelo navegador do sistema (D-20). É o único toque do plano no app, com a chave ARB nos dois idiomas e o
  teste de widget.

### B-15 — Explicar o workflow ✅

- O pedido pronto "Explicar este workflow" e o item no menu ⋯ da barra mandam só `explain`
  (D-12). Abaixo da resposta, **"Usar como descrição"** manda o `describe` (D-15).
- O cartão da proposta diz "Troca a descrição do workflow" e mostra o diff de uma linha.
- A descrição aplicada aparece no modo Configuração do plano 40 e na lista de workflows (plano 44).

---

## Cenários cobertos

S-67…S-88, S-95…S-102.

## Critério de conclusão

```bash
pnpm verify
```
