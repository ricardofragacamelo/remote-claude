# F4 — Perfis

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-responder.md) e do [plano 34 — Trabalho encadeado](../34-workflow-chained-work/README.md)
**concluído** — os perfis de autonomia, a nota de passagem e `needsDecision` são de lá. Decisões
da [F4](decisions.md#f4--perfis): D-21…D-23 (todas ✅).
**Entrega:** os perfis `balanced` e `autonomous` passam a responder pelo respondedor e pelo
revisor as linhas que o 34 deixou "humano até o 35" (proposta §9.7). "Os perfis são, por baixo,
respondedores pré-configurados" (proposta §13.3) deixa de ser promessa.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-17 — Os respondedores dos perfis 🔲

- Dois respondedores pré-configurados no código do módulo `workflow`
  ([D-23](decisions.md#f4--perfis)): o **arquiteto** (responde perguntas das sessões de lote, com
  base na spec e nas decisões já tomadas na execução) e o **revisor** (aprova ou recusa planos
  contra a spec e o lote). Papéis em inglês técnico, sem nome de motor.
- Rodam com a F3, na pasta da execução, `persistent` por execução, e o custo soma na execução.
- Quem reivindica as perguntas e os planos de uma **sessão de lote** é a própria execução dona da
  sessão (não um gatilho): a `QuestionResponder` da F2 ganha esse caminho — sessão de
  `origin: workflow` com perfil que responde → `WorkflowAnswerer` da execução dona.

### B-18 — Perguntas e planos pelo perfil 🔲

Releia a tabela de perfis do 34 antes de começar (R-07). O alvo, da proposta §9.7:

| O quê | `supervised` | `balanced` | `autonomous` |
|---|---|---|---|
| Pergunta das sessões | humano | arquiteto; humano se ele não souber | arquiteto; humano se ele não souber |
| Plano das sessões | humano | revisor; humano depois de **2** recusas | revisor; humano depois de **3** recusas ([D-21](decisions.md#f4--perfis)) |

- a contagem de recusas é por lote e por sessão, guardada no registro da execução; ao estourar, o
  plano vai ao humano com as recusas anteriores e os motivos como contexto da decisão;
- "não souber" é a devolução da F3 (`unsure`, confiança baixa, saída inválida, tempo).

### B-19 — `needsDecision` no `autonomous` 🔲

Uma `needsDecision` da nota de passagem (34) no perfil `autonomous` vai ao arquiteto, com as
opções e a `recommended` da própria sessão:

- arquiteto escolhe a mesma opção → vale, e entra em `decisionsTaken`;
- escolhe outra, ou `unsure` → vira decisão humana (o objeto do [31](../31-workflow-decisions/README.md)),
  com as duas recomendações lado a lado ([D-22](decisions.md#f4--perfis));
- nos outros perfis nada muda: continua humano, sem parar a execução quando o lote seguinte não
  depende (regra do 34).

### B-20 — Sobrescritas no YAML 🔲

`autonomy: { profile, questions, plans, handoffDecisions }`, cada linha `human` ou `agent`, e
`responders: { architect: { role, minConfidence, model }, reviewer: { … } }` para trocar o papel e
a confiança dos pré-configurados. Validação semântica: `agent` exige `structuredOutput` no motor
(D-20); permissão de ferramenta **não** é uma linha sobrescrevível — tentar é erro, com a
explicação (proposta D-01).

Testes: unit da tabela de perfil (cada célula), da contagem de recusas no teto e um acima, e da
regra de "discordar"; integration com o fake SDK numa execução de dois lotes, com pergunta e plano
em cada um.

---

## Cenários cobertos

S-91…S-101.

---

## Critério de conclusão

```bash
pnpm verify
```
