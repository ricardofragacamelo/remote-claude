# F3 — App

Plano: [44 — Criar e organizar workflows](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** no app, a lista com busca, filtro, favoritos e etiquetas, e a galeria de modelos com o
desenho.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-11 — A lista organizada no app 🔲

`workflows_page`:

- a `SearchBar` e os chips de filtro (estado e etiquetas, pelo `GET /workflow-tags`);
- a estrela de favorito com um toque;
- as etiquetas como chips só de leitura (D-07).

Pela ordem de camadas do app (datasource → repositório → provider), com o log `debug` de cada
chamada. O filtro fica enquanto o app está aberto, e o estado vazio filtrado oferece "Limpar".

### B-12 — A galeria no app 🔲

- `templates_page` ganha a miniatura do desenho de cada modelo, pelo canvas do plano 43 sem
  interação.
- Um modelo sem `graph` mostra o cartão sem miniatura.

---

## Cenários cobertos

S-67…S-82.

## Critério de conclusão

```bash
pnpm verify
```
