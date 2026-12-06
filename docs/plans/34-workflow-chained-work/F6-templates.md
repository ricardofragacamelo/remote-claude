# F6 — Modelos

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-preflight-autonomy-git.md) (não da F5: os modelos usam a espera longa quando
ela existir, sem depender dela), e das decisões da [F6](decisions.md#f6--modelos): D-28 e D-29 (✅).
**Entrega:** os três modelos do produto — "Implementar em lotes", "Implementar até concluir" e
"Executar work item" —, o catálogo com o schema dos `inputs`, o disparo por formulário e
"Personalizar", que copia um modelo para um workflow do usuário.

**Por quê:** para o caso central, o usuário não escreve nem abre o YAML
([proposta §9.10](../../discovery/02-workflow-de-sessoes.md)). Os modelos são o caminho de quem
quer executar; o editor é o de quem quer mudar o fluxo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-27 — Os três modelos 🔲

Em `application/workflow/templates/`, como texto `workflow@1` no código — confiáveis por
construção, sem ativação, fora da lista de workflows do usuário:

| Modelo | Forma | Inputs |
|---|---|---|
| Implementar em lotes (UC-01) | `preflight` → `foreach` (implement → check → fix ×3 → diagnose → decisão) | pasta, spec, lotes, verificação, autonomia, orçamento, tempo, git |
| Implementar até concluir (UC-02) | `preflight` → `repeat` com `until: remaining isEmpty` | pasta, spec, tamanho do lote, verificação, autonomia, orçamento, tempo, git |
| Executar work item (UC-03) | `preflight` → planejador → decisão de lista → `foreach` | pasta, o item (texto ou arquivo), verificação, autonomia, orçamento, tempo, git |

Os três são os exemplos do §9.8 e do §9.9, com diagnóstico automático
([D-14](decisions.md#f3--erros-e-remediação)), `timeout` padrão 12 h e
`notifyOn: [itemDone, itemFailed, decision, budget80, runFinished]`. Título, descrição e rótulos
são chaves i18n ([D-28](decisions.md#f6--modelos)), nos dois idiomas, sem nome de motor. Um teste
passa os três pelo schema e pela validação semântica do 32 a cada build (S-162). Motor padrão sem
`structuredOutput` deixa os modelos indisponíveis, com `ENGINE_CAPABILITY_UNAVAILABLE` (S-166).

### B-28 — O catálogo e o disparo 🔲

- `GET /workflow-templates`: os modelos com `titleKey`, `descriptionKey`, o schema dos `inputs`
  (com `labelKey`, tipo, padrão, exemplo) e a disponibilidade pelo motor;
- `POST /workflow-templates/:id/runs` `{ inputs, autonomy, limits, workspace, engine? }` → `202`
  com o id da execução; modelo desconhecido é `404 WORKFLOW_TEMPLATE_UNKNOWN` (código novo);
- validação: pasta pela allowlist, spec dentro da pasta, orçamento obrigatório quando o motor
  informa custo e escondido quando não ([D-29](decisions.md#f6--modelos)), tetos da instalação
  (orçamento, tempo de 48 h, lotes);
- chave de idempotência no disparo: o mesmo pedido repetido não cria segunda execução (S-173);
- o contrato REST no [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md),
  na seção do workflow aberta pelo 32.

### B-29 — Personalizar 🔲

"Personalizar" cria um workflow do usuário pelo caso de uso de criação do 32 — **inativo**, com o
texto do modelo e as chaves materializadas no idioma de quem pediu, origem `template` na versão
([proposta §17.2](../../discovery/02-workflow-de-sessoes.md)). Dali em diante é texto do usuário:
editável (por importação, até o [plano 36](../36-workflow-visual-editor/README.md)) e ativado como
qualquer outro. Nomes não colidem (sufixo).

---

## Cenários cobertos

S-162…S-176.

---

## Critério de conclusão

```bash
pnpm verify
```
