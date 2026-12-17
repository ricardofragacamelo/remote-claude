# F4 — Web — execução e versões

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F3.
**Entrega:** no editor:

- executar e acompanhar a execução no mesmo desenho;
- a camada "onde mais falha";
- a estimativa de custo;
- o painel Permissões;
- comparar versões;
- o diff com o desenho antes de ativar;
- voltar à versão anterior num clique;
- a linha do tempo da execução.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-15 — Executar do editor 🔲

- **Executar** na barra (D-11).
- O modo Execução do editor reaproveita o `RunFlow` e o watch das execuções do plano 32.
- O inspetor mostra as execuções do passo escolhido (`FlowNodeRuns`).
- "Voltar a editar" sai do modo.
- O comando "Executar" entra na paleta do app (plano 40).

### B-16 — Onde mais falha 🔲

- `useStepStats` busca as estatísticas.
- Uma camada opcional do desenho (botão na barra do canvas) pinta cada nó pela taxa de falha, numa
  escala de três faixas com legenda, e mostra no nó a taxa, a duração média e o custo médio.
- O tooltip mostra a última falha e, quando o passo rodou com mais de um agente, a divisão por agente
  ([D-16](decisions.md#f0--normas-e-contrato)).
- A camada desliga sozinha no modo Execução.

### B-17 — A estimativa de custo 🔲

- `lib/cost-estimate.ts` calcula a faixa pelo caminho do dry-run e pelas estatísticas (D-07). É
  puro e testável.
- Cada passo usa só o histórico do agente que ele usaria hoje — o espelho do `sessionAgent` que o web
  já tem, sobre o texto em edição e os padrões configurados —; sem esse histórico, o passo conta como
  "sem dados para este agente", e a estimativa diz quantos ([D-16](decisions.md#f0--normas-e-contrato)).
- A estimativa aparece no formulário de executar e no painel de teste, com "pelas últimas N
  execuções" e a contagem de passos sem dados.

### B-18 — O painel Permissões 🔲

- A aba **Permissões** no inspetor (D-12), sobre o `sensitiveLines`, ao vivo.
- Cada sessão e cada responder dizem o agente, o modelo e o esforço efetivos, com o padrão à vista
  quando vazio e a herança do topo só no mesmo motor ([ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente), [D-16](decisions.md#f0--normas-e-contrato)).
- Cada linha leva ao trecho do texto.
- Sem nada sensível, o painel diz isso.

### B-19 — Comparar versões 🔲

- **Versões** ganha a seleção de duas e **Comparar**.
- `VersionCompare` mostra as abas Texto (o `TextDiff`) e Desenho (a comparação do plano 41, com a
  legenda).
- Comparar uma versão com ela mesma diz "iguais".

### B-20 — O diff antes de ativar 🔲

- A revisão da ativação abre no diff contra a versão ativa, quando há (D-13), e ganha a aba
  Desenho.
- A primeira ativação mostra o texto inteiro, como hoje.

### B-21 — Voltar à versão anterior 🔲

- `useActivations` lê o histórico.
- A barra do editor e Versões mostram **"Voltar à v7"** quando há anterior. O botão abre a revisão
  da ativação dessa versão, e a confirmação ativa (D-08).
- Versões marca, em cada versão, quando ela esteve ativa.

### B-22 — A linha do tempo da execução 🔲

- `RunGantt` na aba **Linha do tempo** do painel da execução (D-14).
- Cada barra é acessível: o rótulo diz o passo, o estado e a duração, e a tabela equivalente fica
  para leitores de tela.
- Tem zoom horizontal, agrupamento acima de 200 linhas e crescimento ao vivo numa execução em
  curso.

---

## Cenários cobertos

S-93…S-128, S-136, S-137.

## Critério de conclusão

```bash
pnpm verify
```
