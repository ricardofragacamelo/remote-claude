# F1 — Backend

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o contexto de cada intenção, os anexos lidos com segurança, os achados estruturados, a
conversa a partir de uma execução e a conversa sem workflow.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — As intenções no contexto ✅

`application/workflow/builder/builder-context.ts`:

- a instrução de cada intenção (D-04);
- o destaque do passo em `focus`, com o trecho dele no texto;
- a instrução de `describe`, que só pode trocar a `description`.

No `builder.use-cases.ts`, a proposta de `describe` que muda outra coisa conta como rodada de
correção, com a mensagem dizendo o que mudou além. Uma intenção desconhecida é recusada pelo DTO.

### B-04 — Os anexos ✅

`application/workflow/builder/builder-attachments.ts` lê cada caminho pela porta de arquivos das
sessões:

- o caminho é resolvido dentro da pasta da conversa;
- valem a allowlist de pastas e os tetos de D-03, sem recusa por nome de arquivo (D-14);
- o arquivo binário é detectado pelos primeiros bytes.

Cada recusa tem código próprio (`WORKFLOW_BUILDER_ATTACHMENT_*`), com status 422 e `messageKey`. O
conteúdo entra cercado no prompt, como dado. O log `debug` leva caminho e tamanho, nunca o conteúdo.

### B-05 — Os achados da revisão ✅

- `BUILDER_OUTPUT_SCHEMA` ganha `findings` (D-02), e o turno guarda os achados.
- O mapeador do payload os leva ao contrato.
- Um achado com um `step` que não existe no texto é mantido, com `step: null` e o nome no texto (o
  modelo pode errar o nome).
- Achados acima do teto são cortados, com log `debug` da contagem.

### B-06 — A conversa de uma execução ✅

- O `POST workflow-builder/conversations` aceita `purpose: diagnose` com `runId` (D-05).
- A execução tem que ser do usuário (outra dá `WORKFLOW_RUN_NOT_FOUND`, sem dizer que existe) e
  estar falha ou parada com erro (outra dá `WORKFLOW_BUILDER_RUN_NOT_FAILED`, 409).
- Uma execução importada é recusada com `WORKFLOW_RUN_IMPORTED`, 409 (D-19).
- A pasta é a do passo que falhou; sem ela, a última da execução (D-18).
- O contexto leva o texto da versão da execução, o caminho, o `RunError` e o `RunDiagnosis`.

### B-07 — A conversa sem workflow ✅

- `purpose: create` abre sem `workflowId`, com pasta e modelo (D-06).
- O contexto não tem texto atual: o pedido é montar um workflow do zero.
- `PATCH workflow-builder/conversations/:id` transfere a conversa para um workflow do usuário. Um
  workflow de outro dá 404, e uma conversa que já tem workflow dá 409.
- O watch do 39 continua valendo nas duas.

---

## Cenários cobertos

S-10…S-42.

## Critério de conclusão

```bash
pnpm verify
```
