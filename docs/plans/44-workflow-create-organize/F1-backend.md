# F1 — Backend

Plano: [44 — Criar e organizar workflows](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o desenho de cada modelo, as etiquetas e os favoritos guardados, duplicar, e a busca
e o filtro na lista.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — O desenho e o agente dos modelos 🔲

- `application/workflow/templates/` calcula o grafo de cada modelo pelo mesmo `WorkflowGraphs`, uma
  vez por processo, e guarda em memória (R-04).
- `GET /workflow-templates` leva o grafo.
- Um modelo cujo desenho falha vai sem `graph`, com log de aviso. A galeria mostra o cartão sem
  miniatura.
- Executar e personalizar um modelo aceitam `model` e `effort` ao lado do `engine` ([D-09](decisions.md#f0--normas-e-contrato)),
  conferidos como na abertura de sessão (`MODEL_NOT_AVAILABLE`; o esforço que o modelo não aceita é
  recusado). Personalizar escreve no topo do texto só o que foi escolhido; vazio fica vazio, e a
  sessão cai no padrão configurado do agente ([ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)).

### B-04 — Etiquetas e favoritos 🔲

- A migration de `workflow_tags` e da coluna `favorite` (D-03).
- A normalização da etiqueta num value object do domínio.
- O repositório.
- `PUT /workflows/:id/tags`, `PUT /workflows/:id/favorite` e `GET /workflow-tags`, só do dono:
  - mais de 10 etiquetas dá 422 (`WORKFLOW_TAGS_LIMIT`);
  - uma etiqueta vazia ou acima de 32 caracteres dá 422 (`WORKFLOW_TAG_INVALID`);
  - o workflow de outro usuário dá 404.
- Apagar o workflow apaga as etiquetas.

### B-05 — Duplicar 🔲

- `POST /workflows/:id/duplicate` (D-05), na mesma transação do workflow novo e da v1.
- O nome que colide ganha número.
- Um nome pedido que já existe dá 409 (`WORKFLOW_NAME_TAKEN`), como no criar.
- A trilha de auditoria registra a duplicação, com origem e destino.

### B-06 — Busca e filtro na lista 🔲

`GET /workflows` com `q`, `state`, `tag` e `favorite` (D-04), numa consulta só:

- a busca sem acento usa `unaccent` (extensão já disponível) ou a normalização na coluna gerada, o
  que a migration medir mais simples;
- `failing` lê a última execução terminada.

Parâmetros fora do formato dão 400. O log `debug` leva os filtros (sem o texto de `q` além de 100
caracteres) e a contagem.

---

## Cenários cobertos

S-09…S-40, S-88.

## Critério de conclusão

```bash
pnpm verify
```
