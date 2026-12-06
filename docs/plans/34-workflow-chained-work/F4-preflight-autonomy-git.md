# F4 — Pré-voo, autonomia e git

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-errors-and-remediation.md), e das decisões da
[F4](decisions.md#f4--pré-voo-autonomia-e-git): D-18…D-23 (todas ✅).
**Entrega:** a execução trabalha num branch próprio, com um commit por lote verificado, e nunca
divide a pasta com outra execução de trabalho; antes de começar, o pré-voo junta numa rodada só as
decisões previsíveis; o perfil de autonomia decide quem decide cada tipo de coisa.

**Por quê:** "a maior inimiga da autonomia é a decisão que aparece às 3h da manhã no lote 7"
([proposta §9.6](../../discovery/02-workflow-de-sessoes.md)). O pré-voo e o perfil existem para que
a execução pare só pelo que não dava para prever, e o commit por lote dá ao humano um desfazer por
lote.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-19 — A porta `GitPort` 🔲

Não existe porta de git no núcleo hoje — o único uso de git no backend é o da extensão do motor
para marketplace (`engines/claude/external-git-checkout.ts`), que não serve aqui. Nasce:

- porta em `application/workflow/ports/git.port.ts`: `status` (limpa/suja, com a lista), branch
  corrente, criar branch, commitar tudo com mensagem, `revert` de um commit, `diff` de um commit e de
  um intervalo, `worktree add`/`remove`. **Sem `push`**, e o lint de arquitetura
  (`dependency-cruiser`) impede o núcleo de chamar `git` fora dela (S-110);
- adapter em `adapter/outbound/git/` sobre o `ProcessRunner`, com argv explícito (não shell), na
  pasta já resolvida pela allowlist; `worktree add` só dentro de uma raiz permitida
  ([proposta §15.4](../../discovery/02-workflow-de-sessoes.md));
- pasta que não é repositório responde "não é git", e não um erro genérico (S-109); `revert` com
  conflito aborta e devolve a árvore como estava (S-107);
- log `debug` de cada chamada, sem conteúdo de diff.

Testes: integration contra repositórios de teste criados em pasta temporária.

### B-20 — A política `git` e a trava de pasta 🔲

- `git.branch` (template, padrão `workflow/<nome>-<id curto>`), `git.commit`
  (`perItem`·`atEnd`·`never`, padrão `perItem`), `git.worktree` (padrão `false`), e **nenhum
  `push`** ([D-18](decisions.md#f4--pré-voo-autonomia-e-git)); o campo entra no schema
  `workflow@1` do 32 e na validação semântica;
- o commit do lote acontece depois da verificação que passou, com o rótulo do lote na mensagem e o
  trailer `Workflow-Run: <id>`, na identidade do git da pasta
  ([D-22](decisions.md#f4--pré-voo-autonomia-e-git)); o sha vai para o lote. Lote sem mudança não
  gera commit vazio. A chave `execução + lote + passo + visita` impede o commit duplicado depois de
  um reinício (S-115);
- "repetir lote" (B-17) ganha a opção de reverter o commit do lote antes de voltá-lo a `pending`;
- **trava de pasta**: duas execuções de trabalho na mesma pasta sem worktree — a segunda é
  recusada com `409 WORKFLOW_WORKSPACE_BUSY` (código novo), dizendo qual execução ocupa
  ([D-19](decisions.md#f4--pré-voo-autonomia-e-git)); com worktree, cada uma na sua. A trava vive
  enquanto a execução não termina — `interrupted` e `waiting` seguram;
- todo commit vai para a trilha de auditoria.

Ativar um workflow com `commit` é o consentimento explícito para ele commitar
([proposta §9.8](../../discovery/02-workflow-de-sessoes.md)); a tela de ativação do 32 já mostra o
`git` como ação sensível.

### B-21 — A ação `preflight` 🔲

`preflight` com `checks[]` e `commands[]`, cada checagem virando uma decisão (ou um aviso) do §9.6,
**todas abertas juntas**, numa rodada só, pelo `OpenDecision` do 31 com `source: preflight`:

| Checagem | Encontra | Vira |
|---|---|---|
| `rulesForCommands` | o comando de verificação e os `commands` declarados sem regra (a mesma avaliação da B-11) | autorizar durante a execução · sempre neste projeto · não |
| `workspaceClean` | árvore suja (`GitPort.status`) | continuar assim · usar worktree · cancelar |
| `branch` | o branch da execução já existe | reusar · criar com sufixo · cancelar |
| `budget` | estimativa (lotes × custo médio por lote das últimas 10 execuções do workflow) acima do orçamento; sem histórico, não estima ([D-23](decisions.md#f4--pré-voo-autonomia-e-git)) | aumentar · seguir · cancelar |
| `sessionsAvailable` | vagas de sessão (`RC_SESSION_MAX_CONCURRENT`) | aviso |
| `review` | uma sessão `readOnly` lê o material e aponta ambiguidades em saída estruturada | uma decisão por ambiguidade, com as opções e a recomendação da sessão |

- "aceitar todas as recomendações" é a resposta em lote do 31, com a lista para confirmar;
- as respostas entram no prompt de todos os lotes (`steps.preflight.output.decisions`) e no
  registro; "cancelar" em qualquer uma para a execução como `stopped`, antes de criar o branch;
- identidade do git ausente vira uma pergunta do pré-voo, não um commit com identidade inventada.

### B-22 — Perfis de autonomia 🔲

- `domain/workflow/value-objects/autonomy-profile.ts`: a tabela do §9.7 como dado, nos três perfis
  (padrão `balanced`, [D-20](decisions.md#f4--pré-voo-autonomia-e-git)), com sobrescrita por linha
  no YAML (`autonomy: { profile, plans: human }`) e linha desconhecida recusada na validação;
- o motor consulta o perfil em cada ponto de decisão desta fase e das anteriores: verificação que
  falhou (`supervised` pergunta na hora; `balanced` 3 correções, diagnóstico, humano; `autonomous`
  ainda aplica **uma** vez a remediação sugerida quando a confiança é `high`), retomada depois de
  reinício (`autonomous` retoma sozinho uma vez), limite de custo (sempre o humano);
- **as linhas que dependem do respondedor** — perguntas e planos das sessões, `needsDecision` em
  `autonomous` — valem "humano" até o [plano 35](../35-workflow-auto-answers/README.md)
  ([D-21](decisions.md#f4--pré-voo-autonomia-e-git)); o perfil guarda a escolha para o 35 ligar;
- as linhas que **nunca saem do humano** — permissão de ferramenta, lista do planejador, orçamento —
  são constantes, não configuráveis;
- toda decisão tomada pelo perfil, sem humano, vai para a trilha e para o registro, separada das
  do humano.

---

## Cenários cobertos

S-105…S-138.

---

## Critério de conclusão

```bash
pnpm verify
```
