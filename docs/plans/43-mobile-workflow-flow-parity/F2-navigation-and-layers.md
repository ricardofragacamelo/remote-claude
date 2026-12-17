# F2 — Navegação e camadas

Plano: [43 — O desenho do workflow no app, em paridade com o editor](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** o zoom semântico, a busca de passo, a camada "onde mais falha" e a linha do tempo da
execução.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — O zoom semântico 🔲

- `flow_canvas.dart` ouve a escala do `TransformationController` e passa a forma ao nó pelos
  limiares de D-06: completo, ícone e nome, ou só a faixa com o nome.
- O grupo resumido mostra a contagem de passos.
- O nó resumido mantém o `Semantics` completo.

### B-09 — Buscar passo 🔲

- A busca de D-07 na página do workflow e na da execução.
- `flow_search.dart` (puro) tem as regras de busca, com o mesmo conjunto de testes do web.
- Enquadrar o nó anima o `TransformationController`.

### B-10 — Onde mais falha 🔲

Pela ordem de camadas do app (repositório → provider → widget):

- o datasource e o repositório das estatísticas (`GET /workflows/:id/step-stats`), com o log
  `debug` de entrada e saída;
- o provider;
- a camada no canvas e a folha do nó com os números (D-08) e, quando o passo rodou com mais de um
  agente, a divisão por agente que o plano 42 manda ([D-11](decisions.md#f2--navegação-e-camadas)).

O erro ao buscar mostra a mensagem traduzida e desliga a camada, sem quebrar o desenho.

### B-11 — A linha do tempo da execução 🔲

- A aba **Linha do tempo** na `run_flow_page` (D-09).
- `run_gantt.dart` é o pintor, numa lista preguiçosa, com agrupamento e "expandir".
- A execução em curso cresce ao vivo pelo controller do watch que a página já tem.

---

## Cenários cobertos

S-39…S-66, S-72.

## Critério de conclusão

```bash
pnpm verify
```
