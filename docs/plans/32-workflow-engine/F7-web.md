# F7 — Web

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F6](F6-exchange.md). Das decisões da [F7](decisions.md#f7--web): D-32, D-33 (✅).
Pode correr em qualquer ordem com a [F8](F8-mobile.md).
**Entrega:** no web, a tela **Workflows** (lista, ativação revisada, importar, exportar, interruptor
global), o disparo manual pelo formulário gerado dos `inputs`, a tela **Execuções** (lista e painel,
sem o desenho do fluxo, que é do 36), os controles, as remediações, o selo da sessão aberta por
workflow e o indicador na barra de status.

A feature nova é `web/src/features/workflow/`, na regra de sempre — Component → Hook → Service →
api ([web/01-architecture](../../architecture/web/01-architecture.md)). Ler
[web/03-ui-system](../../architecture/web/03-ui-system.md) e
[shared/02-i18n](../../architecture/shared/02-i18n.md) antes de começar.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-35 — Serviços e hooks 🔲

`services/` sobre o `api` com os tipos gerados do contrato; `hooks/` `useWorkflows`,
`useWorkflowVersions`, `useWorkflowImport`, `useWorkflowRuns`, `useWorkflowRun`, `useRunControls`
e `useWorkflowWatch` (a assinatura `workflow.watch`, no molde de `features/audit/hooks/useAuditFollow.ts`):
os eventos se aplicam no estado sem reler tudo, e a reconexão relê pelo REST (S-185…S-187).
Logs estruturados (`pino`) em `debug` em cada chamada, sem conteúdo.

### B-36 — A tela Workflows 🔲

Rota nova no `web/src/app/router.tsx`, entrada no `ActivityBar`:

- a lista: nome, estado (ativo · inativo · inválido · "versão nova esperando revisão"), última
  execução, e o interruptor global com confirmação que diz quantas execuções vai pausar (S-188,
  S-193);
- **ativar**: sem versão ativa, o texto inteiro; com versão ativa, o diff contra ela, no editor de
  diff do Monaco em somente leitura ([D-32](decisions.md#f7--web)), com as ações sensíveis em
  destaque (`session.start` com `rules-only`/`ask-human`, `notify`, as pastas, o motor) (S-189);
  versão inválida não oferece ativar e mostra os erros (S-190);
- **importar** (também o "Novo", com texto colado — [D-33](decisions.md#f7--web)): upload, colar ou
  escolher num seletor de arquivo de pasta permitida (o do plano 07); a pré-visualização, o destino
  sugerido e os avisos; grava só no "Importar"; a recusa mostra a mensagem do `messageKey` sem perder
  as escolhas (S-191, S-192);
- **exportar**: um, vários (seleção), ou para uma pasta, com o "substituir" do `409 FILE_EXISTS`;
- toda string pelo catálogo, nos dois idiomas, e a tela passa no axe (S-194).

### B-37 — Disparo manual e lista de execuções 🔲

- O formulário de disparo gerado dos `inputs` (texto, número, lista, caminho com o seletor de pasta
  que já existe, padrão e exemplo), com os erros do `details[]` nos campos (S-195, S-196).
- A tela **Execuções**: filtros por workflow, estado e período, as ativas no topo, e as novas
  aparecendo ao vivo (S-197, S-198).

### B-38 — O painel da execução 🔲

O §11.1 da proposta, sem a aba Fluxo (36), sem as abas Notas e Commits e sem as linhas por lote
(34):

- cabeçalho: estado, duração, custo contra o orçamento, decisões abertas (do 31, pelo vínculo), ao
  vivo (S-199);
- abas **Linha do tempo** (cada passo, expandir para prompt, saída e erro — S-200), **Decisões**
  (abertas e respondidas, com quem e de onde), **Erros** (com as remediações como botões, que se
  desabilitam até o resultado — S-201), **Custo** e **Texto** (o `run@1` em somente leitura — S-202);
- controles conforme o estado, com confirmação no abortar (S-203); a remediação aplicada em outra
  tela atualiza os botões com "aplicada por você, no celular" (S-204);
- "Assistir" abre a sessão corrente no painel do agente que já existe (S-205).

### B-39 — Selo da sessão e indicador 🔲

- Na lista de sessões e no painel do agente, "aberta pelo workflow X" com o link para a execução
  (S-206) — pelo `origin`/`workflowRunId` do `session.started`, nunca pelo título.
- Na `StatusBar` (`web/src/features/workbench/components/StatusBar.tsx`), o indicador de
  "workflow rodando" com o progresso, enquanto houver execução ativa (S-207).

Testes: unit dos hooks e serviços; integration (Testing Library) de cada tela com o servidor
falso de sempre, nos dois idiomas; o e2e é da [F9](F9-e2e.md) (S-185…S-207).

---

## Cenários cobertos

S-185…S-207.

---

## Critério de conclusão

```bash
pnpm verify
```
