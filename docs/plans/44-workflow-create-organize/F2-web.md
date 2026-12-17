# F2 — Web

Plano: [44 — Criar e organizar workflows](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** a galeria no "Novo workflow" e a lista organizada: barra de filtros, favoritos,
etiquetas e duplicar.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-07 — A galeria 🔲

- O menu "Novo workflow" já existe desde 2026-12-16 ([32 · D-85](../32-workflow-engine/decisions.md),
  [34 · D-99](../34-workflow-chained-work/decisions.md)): em branco, a partir de um modelo e importar. A
  galeria toma o lugar dele e mantém o "quando usar" de cada modelo.
- O `NewWorkflowDialog` vira a galeria de D-01: Em branco, Descrever o que quero (plano 41), os
  modelos e **Importar**, que o menu de hoje tem e a galeria não perde ([D-09](decisions.md#f0--normas-e-contrato)).
- **Descrever o que quero** abre o diálogo que já existe — o agente, a fila "Aguardando envio", a
  linha do que o agente está fazendo, a conversa perdida tratada (ADR-032 e a emenda de 2026-12-17) —,
  sem refazê-lo.
- `TemplateCard` usa o desenho só de leitura do `workflow-flow`, sem controles, enquadrado.
- Escolher um modelo pede o nome e o agente — motor, modelo e esforço, com o padrão configurado à
  vista, o `AgentPicker` do assistente — e chama o customize, e o editor abre. O formulário de executar
  da tela de modelos ganha o mesmo seletor ([D-09](decisions.md#f0--normas-e-contrato), [ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)).
- A tela de modelos do plano 34 usa o mesmo cartão.
- A galeria passa no axe e é navegável pelo teclado (as setas entre os cartões).

### B-08 — A barra da lista 🔲

- A barra de D-06 entra no `WorkflowsToolbar` que já existe (o menu "Novo workflow", pausar, os
  retidos), com o filtro na URL ([D-09](decisions.md#f0--normas-e-contrato)).
- `useWorkflows` passa a receber os filtros e monta a consulta pelo service.
- A tabela (`WorkflowsTable`, refeita pela [32 · D-85](../32-workflow-engine/decisions.md)) ganha a
  estrela e os chips, sem mudar o botão único da linha nem o `⋯`.
- O estado vazio filtrado tem "Limpar filtros".

### B-09 — Etiquetas e favoritos 🔲

- A estrela favorita com um clique, com atualização otimista e volta atrás no erro, com o aviso.
- **Etiquetas** no menu de ações da linha e no modo Configuração do editor (plano 40): o campo de
  chips, com o completar pelas etiquetas existentes. No editor, **fora do `FieldEditor`** — que desenha
  o texto pelo catálogo (ADR-035) —, num bloco próprio "Organização" abaixo das seções, dizendo que
  as etiquetas não vão no texto nem na exportação, sem "Ver no texto" ([D-09](decisions.md#f0--normas-e-contrato)).
- Os limites (10 por workflow, 32 caracteres) aparecem no campo.

### B-10 — Duplicar 🔲

- **Duplicar** no menu de ações da linha (`workflowRowActions`) e no menu ⋯ do editor, com o nome sugerido editável.
- O workflow novo abre no editor, e a lista se atualiza.
- O comando "Duplicar workflow" entra na paleta do app (plano 40).

---

## Cenários cobertos

S-41…S-66, S-89, S-90.

## Critério de conclusão

```bash
pnpm verify
```
