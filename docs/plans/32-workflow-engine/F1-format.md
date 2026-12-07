# F1 — O formato do workflow

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md). Das decisões da [F1](decisions.md#f1--o-formato-do-workflow):
D-05…D-10 (todas ✅).
**Entrega:** um texto YAML vira uma definição de workflow — ou uma lista de erros com linha e
coluna —, sem perder um byte do texto; templates e condições numa linguagem pequena e fechada; a
validação semântica que pega o que o schema não pega; os limites com padrão e os tetos da
instalação.

Tudo desta fase é **domínio puro** em `backend/src/domain/workflow/`, sem framework e sem I/O,
exceto a leitura do YAML, que é um adapter atrás de uma porta (o domínio não sabe que YAML existe —
proposta §8.1) e a checagem de pasta, que pergunta ao `workspace` por porta.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-05 — Ler o texto sem perder o texto ✅

- Porta `WorkflowSourceReader` em `application/workflow/ports/`, com adapter em
  `adapter/outbound/workflow/` sobre a lib `yaml` (já dependência do backend), lendo como
  `Document`: guarda posições (linha e coluna de cada nó) para os erros, e devolve uma estrutura
  crua para o domínio.
- No domínio, `WorkflowDefinition` (value object) montada da estrutura crua: gatilho, `inputs`,
  `limits`, `notifyOn`, `runs.keep`, `engine?`, passos **na ordem do texto** (mapa ordenado), o
  primeiro como entrada; `next` omitido, `end` e `{ fail }` resolvidos (S-09).
- Durações legíveis e `~` expandido, com o erro apontando o campo (S-10, S-11).
- **O texto guardado é o recebido**: a definição é derivada, nunca reserializada para gravar
  (S-08). É o que preserva comentários, ordem e `layout` (proposta §6.2).

### B-06 — O schema e os erros com posição ✅

Validar a estrutura crua contra o `workflow.schema.json` da [B-02](F0-norms.md#b-02--os-schemas-dos-formatos-)
(o validador JSON Schema que o backend já usa no contrato), traduzindo cada falha em
`{ path, line, column, messageKey, params }`:

- YAML ilegível (S-12), `format` desconhecido ou futuro (S-13) — reconhecidos **antes** do schema,
  para nunca ler "do jeito que der";
- ação e gatilho que a proposta não conhece: `workflow.error.unknownAction`/`unknownTrigger` com o
  nome (S-14, S-15); campo a mais (S-16);
- ação e gatilho que o schema conhece mas esta instalação ainda não executa
  ([D-07](decisions.md#f1--o-formato-do-workflow)): `workflow.error.actionUnavailable`/
  `triggerUnavailable` com `params.action` (ou `trigger`) e `params.plan`, o plano que os traz
  (S-237). A disponibilidade vem do registro de ações e do índice de gatilhos — não do schema —, e a
  ativação revalida: a versão salva inválida só por indisponibilidade ativa quando o executor chega
  (S-238);
- todos os erros de uma vez, na ordem do texto (S-17).

As chaves `workflow.error.*` entram no catálogo do backend que os clientes traduzem (o backend
devolve `messageKey` + `params`).

### B-07 — Templates ✅

`domain/workflow/services/template.ts`: `{{ expressão }}` com os caminhos e os filtros do §6.6 da
proposta que este plano usa (`summaries` e `run.handoffs` são do 34), avaliação pura contra um
contexto, e uma função de **análise estática** que lista os caminhos que um template lê — é ela que
a validação semântica usa (S-21, S-32). Filtro fora da lista e qualquer lógica são erro (S-20).

Texto vindo de outra sessão entra delimitado e rotulado como dado (§15.2 da proposta), com o
delimitador escapado (S-22).

### B-08 — Condições ✅

`domain/workflow/services/condition.ts`: mapa *caminho → operador* com `all`, `any`, `not`,
os operadores do §6.7 **com** `matches` ([D-06](decisions.md#f1--o-formato-do-workflow)). O
`matches` roda num motor de semântica RE2 — tempo linear, sem backtracking — atrás da porta
`PatternMatcher` (o domínio não conhece a lib), com um adapter puro em JS (`re2js`), sem dependência
nativa, para não pesar na distribuição do [plano 19](../19-distribution/README.md). A validação
compila o padrão: o que o RE2 não aceita (retrovisor, lookaround) é
`workflow.error.patternInvalid`, e o padrão tem teto de 512 caracteres (S-27, S-235); um padrão
catastrófico para regex com backtracking roda em tempo linear (S-236). Tipos
incompatíveis e caminho ausente são falsos e logados, nunca exceção (S-28). A ordem de `next` é a do
texto, e o "senão" só pode ser o último (S-26).

### B-09 — Validação semântica ✅

`domain/workflow/services/semantic-validation.ts`, recebendo a definição e um retrato da instalação
(motores e capacidades, tetos, e a resposta do `workspace` para cada pasta, por porta):

- `goto` inexistente, passo inalcançável, ciclo sem `maxVisits`, template que lê passo que não roda
  antes (S-29…S-32);
- capacidades do motor: aviso para gatilho de pergunta/plano sem `questions`/`planApproval`, erro
  para `output.schema` sem `structuredOutput` ou num `session.prompt`, erro para `maxCostUsd` com
  `cost: none`, erro para motor não registrado (S-33…S-36) — §10.13 da proposta de múltiplos
  motores;
- pasta fora da allowlist pela porta do `workspace` (`WorkspaceResolver` é do `session`; o
  `workflow` declara a dele) (S-37);
- `notify` que interpola campo de conteúdo (S-38);
- `permissions` obrigatório e com os valores de [D-08](decisions.md#f1--o-formato-do-workflow)
  (S-39); `allow` só com `auto`, e `auto` só com `allow` não vazio; cada item com um `kind`
  canônico conhecido e um escopo obrigatório (`under` para os `file.*`, `command` para `shell`),
  normalizado e dentro do `workspace` do passo; `kind` cujo alvo o motor não extrai é erro
  ([D-23](decisions.md#f5--ações-e-controles), S-241);
- `files.changed`: `workspace` na allowlist, `paths` (glob) válidos, `debounce` entre 1 s e 60 s
  ([D-09](decisions.md#f1--o-formato-do-workflow), S-247);
- `maxParallel` só com `concurrency: parallel` (S-253);
- ação incompatível com o gatilho (`session.start` sob `permission.requested`, S-80).
- **nomes de passo únicos no workflow inteiro**, sub-fluxos dos planos seguintes (`foreach`,
  `repeat`) inclusive, no padrão `[a-z][a-z0-9-]*`; `$trigger`, `$end` e `$fail` são reservados para
  o desenho do fluxo do plano 36, e o `$` não passa no padrão (S-234).

O resultado é `{ valid, errors[], warnings[] }`. Inválido é salvo e marcado
([D-10](decisions.md#f1--o-formato-do-workflow)) — a decisão de gravar é da F2.

### B-10 — Limites, padrões e tetos ✅

Os padrões do §6.9 da proposta no domínio; os tetos da instalação como variáveis
`RC_WORKFLOW_*` ([D-22](decisions.md#f4--o-motor)) — mais as quatro que as decisões revistas
trouxeram: `RC_WORKFLOW_MAX_PARALLEL` (10), `RC_WORKFLOW_MAX_WATCHERS` (20),
`RC_WORKFLOW_HELD_MAX` (20) e `RC_WORKFLOW_HELD_TTL` (24h) —, validadas em
`backend/src/infrastructure/config/environment.ts` com zod, como as `RC_SESSION_*`, e levadas ao
domínio num `WorkflowCeilings`. Cada variável com comentário no `.env.example` e entrada pelo
`pnpm env:docs` (AGENTS.md, regra 13). Acima do teto é erro de validação com `params.ceiling`
(S-41); o teto vale mesmo que o workflow peça mais, inclusive um importado (proposta §6.9).

Testes: unit para cada função do domínio (S-07…S-43), integration para a leitura pelo adapter e a
checagem de pasta pela porta real (S-37).

---

## Cenários cobertos

S-07…S-43, S-234, S-235…S-238, S-241.

---

## Critério de conclusão

```bash
pnpm verify
```
