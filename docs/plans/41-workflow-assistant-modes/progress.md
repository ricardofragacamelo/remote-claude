# Plano 41 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F2 — no editor
**Última atualização:** 2026-12-17
**Bloqueios:** nenhum — o plano 40 está concluído

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-backend.md) | B-03…B-07 | 5/5 | ✅ |
| [F2](F2-in-the-editor.md) | B-08…B-11 | 0/4 | 🔲 |
| [F3](F3-beyond-the-editor.md) | B-12…B-15 | 0/4 | 🔲 |
| [F4](F4-e2e.md) | B-16, B-17 | 0/2 | 🔲 |
| **Total** | **B-01…B-17** | **7/17** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 102 | 60 | 0 | 42 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 20 | 0 | 0 | 20 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-16 | F0 e F1 | — | — | — | ✅ portões 1–7 verdes (o 7 em 2 105 s) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-16 | F0 e F1 fecham juntas, num `pnpm verify` só | o contrato da F0 declara o `PATCH` da conversa, e a checagem de rotas reprova enquanto o controller da F1 não existe (como no plano 40) | F0, F1 |
| 2026-12-16 | `workspace` e `workflowId` seguem obrigatórios ao abrir, agora anuláveis | um cliente antigo continua mandando os dois, e o guard segue recusando a falta deles; quem confere o que cada propósito exige é o zod do backend | B-02, S-06 |
| 2026-12-16 | a descrição proposta entra no **texto da pessoa**, escrita pelo backend, e não no texto que o modelo devolveu | é o que garante "nada mais muda" byte a byte: comentário, aspas e ordem ficam como estavam | B-03, B-15, S-12, S-85, S-87 |
| 2026-12-16 | dois pedidos simultâneos na mesma conversa: o segundo é recusado também depois de ler os anexos | a checagem de ocupado só vinha antes das leituras, e dois pedidos juntos passavam | B-04, S-54 do 38 |
| 2026-12-16 | um pedido recusado por um anexo não vira turno: a recusa é a resposta do `POST`, e a caixa guarda o pedido | nada foi enviado ao agente; criar um turno falho apagaria o que a pessoa escreveu | B-04, B-11, S-63 |
| 2026-12-16 | o S-16 usa quatro anexos | três de 64 KiB somam exatamente o teto de 192 KiB | B-04, S-16 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | um anexo com `@` lê um arquivo fora da pasta da conversa | 🔲 aberto | o anexo passa pela mesma política de pastas das sessões, com teto de tamanho; segredo não é recusado pelo nome, risco aceito pelo usuário (D-14) |
| R-02 | a explicação de uma falha leva dados de outra pessoa | 🔲 aberto | a conversa de uma execução só abre para o dono da execução, e o contexto leva o erro e o diagnóstico daquela execução, nunca o log inteiro |
| R-03 | a revisão vira um texto solto que ninguém lê | 🔲 aberto | os achados são estruturados (gravidade, passo, texto), aparecem na revisão da ativação e levam ao passo no editor |
| R-04 | a proposta no desenho engana sobre o que muda | 🔲 aberto | a comparação é por nome de passo e pelo corpo de cada um. Um passo renomeado aparece como removido e adicionado, e a legenda diz isso |
| R-05 | o custo de abrir uma sessão por clique (pedidos prontos, revisão) | 🔲 aberto | a conversa do editor é reaproveitada: um pedido pronto é um turno da conversa aberta, não uma sessão nova. A revisão e a falha abrem uma con |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).
