# F5 — Fluxo no app

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-run-flow.md) do lado do backend (a B-22 — o grafo com o estado); pode correr em
paralelo às tasks web da F4. Nenhuma decisão em aberto: [D-16](decisions.md#f5--fluxo-no-app) ✅.
**Entrega:** o app mostra o fluxo de uma execução, somente leitura, ao vivo, desenhado nativamente
com as mesmas posições do web, e deixa tocar num nó para ver as execuções dele e aplicar as
remediações — o que a proposta (§11.4) pede para quem opera o trabalho do celular.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-27 — Os dados 🔲

Feature `mobile/lib/features/workflow_flow/` (o nome segue o do plano 32 se ele fixar outro), no
padrão do [mobile/03](../../architecture/mobile/03-state-and-data.md):

- `RunGraphRepository` lê `GET /workflow-runs/:id/graph` e `GET /workflows/:id` (o grafo sem
  estado), pelos tipos Dart gerados na B-03;
- `RunGraphController` expõe nós, arestas, posições e estados; os eventos `workflow.*` da execução
  aberta (a assinatura do plano 32) disparam um pedido por janela de debounce, com descarte da
  resposta velha (S-134); sem rede, mantém o último grafo e o estado de conexão (S-135); trocar de
  execução cancela a assinatura anterior (S-136).
- Log JSON `debug` de cada pedido e evento, sem conteúdo.

Unit: S-133…S-136.

### B-28 — O desenho nativo 🔲

[D-16](decisions.md#f5--fluxo-no-app): `FlowCanvas` dentro de um `InteractiveViewer` — `FlowPainter`
(`CustomPainter`) desenha as arestas pelos pontos de dobra do layout, e cada nó é um widget
posicionado, tocável, com `Semantics` (nome do passo e estado traduzido — S-139). Forma e ícone por
tipo de nó; estado em cor, ícone e texto, nos dois temas (S-140); zoom e deslocamento com limites e
"enquadrar" (S-138); legenda por botão; seletor de lote no grupo (S-141).

Widget: S-137…S-141.

### B-29 — O nó tocado 🔲

Tocar num nó abre `FlowNodeSheet` com as execuções dele (o mesmo conteúdo do web — S-142) e, num nó
que falhou, as remediações que o servidor lista, como botões grandes; as destrutivas (parar, pular
lote) pedem confirmação (S-143). `editAndResume` aparece como "abrir no web" (S-144). O `409` de
remediação já aplicada mostra quem e de onde (S-145). O painel da execução do app ganha a entrada
"Fluxo"; o push e a caixa de decisões que levam a um nó abrem o fluxo com ele em destaque.

Widget: S-142…S-145.

### B-30 — O fluxo sem estado 🔲

"Ver o fluxo" na lista de workflows do app (plano 32) desenha a versão ativa, ou a mais recente, sem
estado e sem edição — o app não edita (proposta §11.4).

Widget: S-146.

---

## Cenários cobertos

S-133…S-146.

---

## Critério de conclusão

```bash
pnpm verify
```
