# F0 — Spike do estacionamento

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [plano 32](../32-workflow-engine/README.md) concluído (a fase não usa o motor de
workflow, mas o plano não começa antes dele), e da [D-03](decisions.md#f0--spike-do-estacionamento) (✅).
**Entrega:** o comportamento do agente ao ser interrompido e fechado com uma pergunta, um plano ou
uma permissão de ferramenta pendente, e ao ser retomado com a resposta num prompt — medido com o
agente real, escrito na discovery 01 e no 04a-claude, e reproduzível no fake por fixtures. As
decisões [D-01](decisions.md#f0--spike-do-estacionamento), [D-02](decisions.md#f0--spike-do-estacionamento)
e [D-24](decisions.md#f5--espera-longa) saem decididas.

**Por quê primeiro:** a [proposta §10.5](../../discovery/02-workflow-de-sessoes.md) deixa a espera
longa condicionada a este spike. O desenho da F5 inteiro — estacionar, a regra de sessão que deixa a chamada aprovada passar
([D-01](decisions.md#f0--spike-do-estacionamento)), o recuo sem estacionamento — depende do que o agente faz com uma chamada que ficou sem resposta.
Descobrir isso na F5, com código escrito, é o caso caro.

**Sem código de produto.** Nada em `backend/src`, `web/src` ou `mobile/lib`. O que a fase deixa é
documento, fixtures e um cenário do gravador.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — Medir o estacionamento com o agente real ✅

Um cenário novo no gravador `scripts/record-agent-sdk-fixtures.mjs` (o caminho da
[D-03](decisions.md#f0--spike-do-estacionamento)), para cada tipo de chamada pendente — pergunta
(`interaction.kind = question`), plano (`plan`) e permissão de ferramenta de escrita:

1. abrir a sessão com um prompt que leva o agente à chamada;
2. com o `canUseTool` pendente, interromper o turno e fechar a sessão, como o estacionamento faria;
3. ler o que ficou no transcript: `tool_use` sem `tool_result`, resultado sintético, ou nada;
4. retomar a conversa (`resume`) e mandar o prompt da proposta: "Resposta à sua pergunta «…»:
   «…». Continue." — e, para a permissão, "O pedido «…» foi aprovado. Continue.";
5. anotar: o agente usou a resposta? refez a chamada aprovada, com o mesmo input? o histórico do
   [plano 22](../22-live-history/README.md) lê a conversa inteira? quanto custou a retomada
   (cache lido e escrito, do `result`)? os hooks `PreToolUse` da chamada interrompida e da repetida
   chegaram como esperado à trilha?

Rodar também o caso de controle: a mesma chamada respondida pelo `canUseTool` com a sessão viva,
para comparar o transcript.

### B-02 — Registrar o resultado e decidir ✅

- [discovery 01](../../discovery/01-descoberta-claude-agent-sdk.md): uma seção nova, numerada
  depois da última, com o que foi medido, as respostas às perguntas da B-01 e os trechos de
  transcript que provam.
- [backend/04a-claude](../../architecture/backend/04a-claude.md), seção da retomada: o que o
  adapter precisa fazer para estacionar e reabrir (ou por que não pode).
- [shared/12-engines](../../architecture/shared/12-engines.md): se a
  [D-02](decisions.md#f0--spike-do-estacionamento) concluir que estacionar é uma capacidade própria,
  a linha nova na tabela de capacidades, com o motor neutro de teste declarando-a.
- fixtures `park-question.json`, `park-plan.json` e `park-permission.json` em
  `backend/test/fakes/agent-sdk/fixtures/`, gravadas pelo cenário da B-01, para a F5 testar sem o
  agente real.
- [decisions.md](decisions.md): D-01, D-02 e D-24 viram ✅ com o resultado — ou a F5 é refeita
  com o recuo da D-24 (encerrar e reabrir o lote numa sessão nova), registrada no
  [progresso](progress.md).

---

## Cenários cobertos

S-01, S-02, S-03, S-04.

---

## Critério de conclusão

```bash
pnpm verify
```

Com o spike, a fase também exige a execução do cenário do gravador contra o agente real,
registrada no [progresso](progress.md) com a data e a versão do CLI.
