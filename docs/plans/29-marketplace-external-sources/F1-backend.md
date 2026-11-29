# F1 — Backend

Plano: [29 — Fontes externas de marketplace](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-contract.md).
**Entrega:** o catálogo diz a origem de cada entrada; uma entrada `url`, `git-subdir` ou `github`
instala e atualiza como a local, fixada no commit do catálogo, sob a política de URL de terceiro; a
atualização acha a entrada pelo nome do catálogo.

**Decisões que bloqueiam:** [D-03 … D-08](decisions.md#f1--backend).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — A leitura das formas de `source` ✅

Função pura no domínio da extensão (`domain/engines/claude/services/`) que lê o `source` cru de uma
entrada e responde a origem: `marketplace { path }` para a string relativa, `git { repository, path,
sha, ref }` para `url`, `git-subdir` e `github` (este vira `https://github.com/<repo>.git`), e
`unsupported { kind }` para o resto — `npm`, `pip`, `command`, objeto sem `source`, tipo
desconhecido. Campo ausente ou do tipo errado é `unsupported`, nunca exceção; `sha` que não é 40
hexadecimais é ignorado (fica só o `ref`), não aceito torto. O adapter usa essa leitura no
`listPlugins` e no `prepare`, e a entidade `MarketplacePluginEntry` passa a carregar a origem.

### B-04 — A instalação de uma entrada externa ✅

`prepare` de uma entrada `git`: num diretório temporário do mesmo `baseDir`, `git init`, `fetch
--depth 1` do `sha` (ou do `ref`, ou do `HEAD`) e `checkout` do que veio ([D-02](decisions.md#f0--contrato)).
Com `sha`, o `HEAD` resultante tem de ser ele — senão `unavailable`. A pasta do plugin é `path` (ou a
raiz), conferida por `realpath` dentro do clone, como a local já é; o resto segue igual: mover para o
staging, ler o manifesto, entregar digest e commit. O commit gravado continua o **do marketplace**
([D-03](decisions.md#f1--backend)); a trilha `engine.pluginAdded` diz também o repositório e o commit
de onde o código veio. Teto de tempo próprio ([D-07](decisions.md#f1--backend)).

### B-05 — A política da URL de terceiro ✅

Uma URL de entrada só é buscada se: o esquema está em `RC_PLUGIN_SOURCE_SCHEMES` (padrão `https`);
não traz credencial (`user:senha@`); e não começa por `-`. O `git` da busca externa roda com
`GIT_ALLOW_PROTOCOL` igual à mesma lista (sem `ext::`, sem `file` a menos que configurado, sem
submódulo por outro transporte), `GIT_TERMINAL_PROMPT=0` e a URL depois de `--`. Recusada a URL, a
entrada é `pathInvalid` com o motivo, e o catálogo a mostra como não suportada com
`unsupportedKind: 'blockedUrl'`. A variável nova entra em `.env.example`, no schema de ambiente e no
catálogo gerado ([D-04](decisions.md#f1--backend)).

### B-06 — Nada da URL no log ✅

A URL de terceiro nunca vai para o log (pode carregar o que o operador não escreveu); o log diz o
tipo da origem, o subcomando e a razão — como o `logDebug` de hoje já faz com a do marketplace
([13 · D-77](../13-claude-settings/decisions.md)).

### B-07 — A atualização pelo nome do catálogo ✅

`CheckMarketplacePluginUpdateUseCase` e `ApplyMarketplacePluginUpdateUseCase` procuram a entrada pelo
nome **do catálogo** — o último segmento do destino, que `marketplacePluginDestination` montou com
ele —, não pelo `name` do manifesto, que um plugin externo pode escrever diferente
([D-08](decisions.md#f1--backend)). Sem isso, uma entrada cujo `plugin.json` diz outro nome nunca
acharia atualização.

---

## Cenários cobertos

S-03…S-38.

---

## Critério de conclusão

```bash
pnpm verify
```
