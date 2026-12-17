# Plano 19 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-17
**Bloqueios:** o plano é o último, e espera os anteriores — entre eles o [28 — Núcleo neutro de agente](../28-agent-neutral-core/README.md) concluído ([D-09](decisions.md#d-09--ajuste-às-diretivas-do-plano-28)). Nenhum por decisão — D-01, D-04 e D-05 decididas em 2026-09-26 pelo usuário: Linux,
macOS e Windows suportados com teste só em Linux; a exposição e o certificado são da infraestrutura
([arquitetura](../../architecture/README.md#onde-o-produto-roda-e-como-é-alcançado)). A F1 precisa
ser revista quando o plano começar — ver abaixo.

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-packaging.md) | B-01…B-06 | 0/6 | 🔲 |
| [F1](F1-exposure.md) | B-07…B-11 | 0/5 | 🔲 |
| [F2](F2-updates.md) | B-12…B-15 | 0/4 | 🔲 |
| [F3](F3-e2e.md) | B-16…B-19 | 0/4 | 🔲 |
| **Total** | **B-01…B-19** | **0/19** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 43 | 43 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 10 | 5 | 0 | 5 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 2026-09-26 | Escolher entre túnel, VPN e porta com TLS, e emitir ou gerenciar certificado | [D-04 e D-05](decisions.md): a exposição é da infraestrutura, que provê o endereço externo e termina o TLS | fora do produto; a F1 fica com a URL externa configurável e o bind explícito fora do loopback |
| 2026-09-26 | Verificação automatizada em macOS e Windows | [D-01](decisions.md): os três são suportados, o teste é só em Linux | risco declarado no R-03, sem dono | — | — | *(sem ciclos ainda)* |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-10-10 | [D-09](decisions.md#d-09--ajuste-às-diretivas-do-plano-28): pré-requisitos, credencial, portão de atualização do SDK e versões são por motor habilitado, lidos da descrição de cada motor; a credencial `~/.claude/.credentials.json` é o caso do Claude | pedido do usuário: ajustar os planos não executados às diretivas do [plano 28](../28-agent-neutral-core/README.md) (isolamento, regras pelo dialeto, contrato canônico) | [README](README.md), B-02, B-05, B-12, B-15; S-02, S-12, S-23, S-32, S-38 |
| 2026-12-17 | [D-10](decisions.md#d-10--ajuste-à-configuração-da-instalação-adr-033): a instalação se configura sem `.env` — o ambiente da unidade com as `file` e os segredos, a seção "Variáveis de ambiente" para o resto, o `--set` para o que o instalador calcula e nunca para segredo, `--env-only` como recuperação; as variáveis de exposição nascem `file`; o backup leva `installation_settings` | ajuste ao trabalho feito sem plano em 2026-12-17 ([ADR-033](../../architecture/shared/00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou)), pedido do usuário: conferir os planos não executados para a próxima execução não contradizer | [README](README.md), B-04, B-05, B-07, B-11, B-14; S-39…S-43 novos |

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
| R-01 | Como o usuário alcança o backend de fora — túnel, VPN ou porta com TLS | ✅ **decidido** 2026-09-26 | bloqueia a F1; o default continua loopback |
| R-02 | O serviço precisa herdar o login do Claude | 🔲 aberto | instalação por usuário; primeiro cenário a provar (S-02) |
| R-03 | systemd, launchd e Windows são três mecanismos | 🔄 **aceito** 2026-09-26 — suportados os três, teste só em Linux | escopo declarado; o não suportado é dito, não fingido |
| R-04 | Atualização que roda migration e falha no meio | 🔲 aberto | backup obrigatório antes (B-14); migration aplicada não se edita (S-26) |
| R-05 | `dist:verify` precisa de máquina limpa de verdade | 🔲 aberto | container descartável; custo assumido |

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
