# F5 — E2E

Plano: [18 — Logs e diagnóstico](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-mobile-diagnostics.md).
**Entrega:** as duas promessas que justificam o plano — **o segredo não aparece** e **o log do
backend não aparece para quem não é operador** — provadas pela porta do usuário, junto com o tail sob carga, o nível com
salvaguardas e os checks falhando um a um com a explicação traduzida — no web e, para a tela de
logs, também no app.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-32 — Redação, isolamento e a cadeia, pela porta do usuário ✅

Specs em `e2e/specs/diagnostics/`, sobre o stack do `run-e2e-local` (build de produção do web):

- um segredo com forma de credencial digitado num campo e num prompt nunca aparece na tela de logs,
  na gaveta do rastreio nem no arquivo exportado (S-117);
- dois usuários do Keycloak de teste: B, não operador, não lê linha nenhuma — a tela de logs explica,
  traduzida, que o log é do operador, e o "ver nos logs" não aparece para ele —; o operador vê as
  linhas de B pelo `userId` (S-118);
- um erro provocado pela UI, pelo operador → "ver nos logs" → a cadeia do `traceId` no backend, da
  requisição do clique à resposta (S-124).

### B-33 — Tail sob carga e nível elevado ✅

- o backend roteirizado (`backend/test/e2e/scripted-main.ts`) ganha um gatilho de rajada de log; a
  tela seguindo ao vivo pelo `diag.logs.*` acompanha, mostra o divisor de `gap` e continua
  respondendo a clique e teclado durante a rajada — e uma sessão aberta na mesma connection segue
  recebendo os seus frames sem atraso perceptível (S-119);
- o operador eleva o nível do backend (sem prazo, [D-06](decisions.md#d-06--mudar-o-nível-do-backend-em-execução)):
  o indicador acende na status bar, a saúde fica em `warn` com o limiar curto do stack de teste
  (`RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`), e "voltar" devolve ao `LOG_LEVEL`, com as duas entradas
  na trilha (S-120).

### B-34 — A saúde com checks falhando um a um ✅

O backend roteirizado ganha a forma de falhar cada check isoladamente — banco inalcançável, allowlist
inválida, CLI ausente, push sem credencial, identidade inalcançável —, e a spec percorre um por vez:
o item certo em `fail`, os outros intactos, a explicação e o "o que fazer" traduzidos, em `en` e em
`pt-BR` (S-121). O ping de ponta a ponta pela tela (S-122).

Nenhuma falha é provocada derrubando container do stack — o backend roteirizado finge a dependência
fora, para a spec não depender de tempo de subida de Docker.

### B-35 — Celular, axe, deep link e ajuda ✅

As duas telas em viewport de celular, axe sem violação, a ajuda aberta pelo ícone e pela palette, e
um link com filtros de `/diagnostics/logs` reproduzindo a mesma lista depois de recarregar (S-123).

### B-42 — Logs e saúde no app, pela porta do usuário ✅

`integration_test` do app sobre o stack do `pnpm test:e2e:mobile`
([D-18](decisions.md#d-18--o-app-ganha-a-tela-de-logs)): o operador abre Logs pela navegação do app,
liga o seguir ao vivo, provoca uma ação e vê a linha dela chegar, abre a cadeia do `traceId` e a
exportação abre o compartilhamento; o usuário de teste que não é operador vê a explicação no lugar da
lista (S-147). O contrato `diag.logs.*` atravessa o socket real do app — não um dublê.

E a saúde ([D-19](decisions.md#d-19--o-app-ganha-a-tela-de-saúde)): com um check falhando no backend
roteirizado, o item certo aparece em `fail` no app com a explicação e o "o que fazer" traduzidos, os
outros intactos, e o ping de ponta a ponta mede a ida e volta pela tela (S-157).

---

## Cenários cobertos

S-117…S-124, S-147, S-157.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile    # o portão 9 é só do web: o contrato diag.logs.* e as telas do app (D-04, D-18, D-19)
```
