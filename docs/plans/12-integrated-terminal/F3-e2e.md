# F3 — E2E

Plano: [12 — Terminal integrado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-terminal-ui.md).
**Entrega:** o terminal provado pela porta do usuário — abrir, digitar, redimensionar, reconectar,
dividir, buscar, seguir um link — e as recusas que o tornam seguro provadas do mesmo jeito:
desligado por padrão, sem step-up, sem segredo no ambiente, sem tecla na trilha. E o app verde com o
contrato novo.

---

## Por quê

As garantias de segurança deste plano são, quase todas, garantias **entre** camadas: o arquivo que
liga, o provedor que carimba `auth_time`, o backend que filtra o ambiente, o navegador que não abre
sozinho depois do step-up. Cada uma tem teste na sua camada; o e2e é o que prova que elas continuam
de pé montadas juntas ([testing strategy](../../architecture/shared/06-testing-strategy.md)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-23 — A pilha e2e com o terminal ✅

- O arquivo de allowlist do e2e liga o terminal para o usuário A **e não** para o B — as duas
  metades da recusa na mesma pilha, sem reiniciar.
- Janela de step-up, carência e TTL curtos no ambiente do e2e, dentro dos pisos (o piso existe
  também para o e2e: se o teste precisar de menos, o piso está errado ou o teste está).
- O realm do provedor fake com `auth_time` no access token (B-03).
- Fixtures: uma pasta de trabalho com um `~/.profile` de teste e um arquivo para o link de caminho.
- Ajudante de spec que lê a trilha pela leitura que existir — a tela de Auditoria, se a leitura de
  `audit_events` já tiver chegado a ela, senão a fixture de banco do e2e.

Sem Claude roteirizado: nada aqui precisa de sessão.

### B-24 — O ciclo pela porta do usuário ✅

`e2e/specs/terminal.spec.ts`, Playwright:

- abrir; `pwd` mostra a pasta; `echo` de um marcador volta;
- redimensionar a janela muda o `stty size`;
- recarregar a página dentro da carência → o mesmo terminal, com o scrollback;
- duas abas de pasta, dois terminais, cada um no seu `cwd`;
- dividir o painel, buscar no scrollback e seguir um link de caminho até o editor;
- fechar a aba de pasta → depois da carência, `GET /terminals` vazio.

### B-25 — As recusas e a segurança pela porta do usuário ✅

- usuário B → recusa traduzida, sem processo;
- janela de step-up vencida → recusa, reautenticação no provedor fake, volta, **clique** e abre;
- `env` no terminal não mostra `DATABASE_URL`, `OIDC_*` nem `RC_*`;
- a trilha tem `terminal.opened` e `terminal.closed` do ciclo, e o marcador digitado não está nela;
- axe sem violação no painel com terminal aberto, nos dois temas.

### B-26 — O contrato no app: `test:e2e:mobile` verde ✅

O app ganhou só os tipos (B-04) e não oferece terminal. A suíte mobile continua verde com o contrato
novo, e o `contracts:check` garante que o Dart gerado é o do schema.

---

## Execução (2026-11-26)

- **B-23:** a pilha gera, por execução, a allowlist de `infra/` mais `terminal: { users: [dev] }`
  (`e2eAllowlistFile`/`writeE2eAllowlist` em `scripts/lib/stack.mjs`) — `approver` fica de fora, e a
  allowlist distribuída continua com o terminal desligado. Janela de step-up, carência e TTL nos pisos;
  `RC_TERMINAL_MAX_PER_USER` no teto (20), porque o spec abre uma dúzia de shells e cada um vive a
  carência depois que a página vai. O realm já tinha `auth_time` no access token (B-03). **Sem**
  `~/.profile` de fixture: o backend do e2e roda com o `HOME` real, e trocá-lo mudaria a configuração
  do CLI do agente; a leitura do perfil está provada em integração (S-48). A trilha é lida pela API
  (`GET /audit-events?kind=terminal.`), não pelo banco.
- **B-24, B-25:** `e2e/specs/terminal.spec.ts` + `e2e/scenarios/terminal.json` — 13 testes, todos
  verdes numa pilha real (Keycloak, PostgreSQL, backend, web, xterm.js com renderizador DOM). S-165
  mede com o painel maximizado: com ele no tamanho normal, as barras laterais absorvem a mudança da
  janela e o `stty size` não muda — a prova passaria ou falharia por acaso. S-171 espera a janela de
  60 s passar de verdade (o piso), reautentica no provedor com `max_age` (S-23) e confere que nada
  abriu sozinho antes do clique.
- Achados do próprio spec, nenhum de produto: o clique tem de chegar à camada de tela do xterm (o
  teclado entra pelo textarea dele); digitar antes do primeiro prompt perde as teclas; um `Locator`
  `.last()` muda de alvo depois de dividir o painel.

- **B-26:** a suíte do app no emulador — 39 verdes, e as duas falhas de `live_history_test.dart`
  (S-128/S-129) que são a **R-12 do plano 13**, determinísticas desde 2026-11-01 e aceitas pelo usuário
  como pendência conhecida (o backend respondeu `activeElsewhere` certo; o app não muda neste plano além
  dos tipos `terminal.*` gerados). `contracts:check` confirma o Dart gerado igual ao schema.
- **O critério do plano:** `pnpm verify:full` com os onze portões verdes (ciclo 11), `pnpm test:e2e:mobile`
  (acima) e `pnpm test:e2e:live` verde contra o Claude real (6/6).

## Cenários cobertos

S-164…S-175.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
pnpm test:e2e:live
```
