/// The models of the product and the evidence of a run, from the contract (plan 34, F8).
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/features/workflow/data/mappers/workflow_mapper.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';

TemplateInputType _typeOf(String type) => switch (type) {
  'path' => TemplateInputType.path,
  'list' => TemplateInputType.list,
  _ => TemplateInputType.text,
};

/// The models of `GET /workflow-templates`.
List<WorkflowTemplate>? templatesFrom(Object? body) => readBody(
  body,
  (Map<String, Object?> json) => <WorkflowTemplate>[
    for (final wire.WorkflowTemplate template in wire.WorkflowTemplateListPayload.fromJson(
      json,
    ).templates)
      WorkflowTemplate(
        id: template.id,
        titleKey: template.titleKey,
        descriptionKey: template.descriptionKey,
        available: template.available,
        budgetRequired: template.budgetRequired,
        inputs: <TemplateInput>[
          for (final wire.WorkflowTemplateInput input in template.inputs)
            TemplateInput(
              name: input.name,
              type: _typeOf(input.type),
              labelKey: input.labelKey,
              required: input.required,
              defaultValue: input.defaultValue,
            ),
        ],
      ),
  ],
);

/// The body of `POST /workflow-templates/:id/runs`: what was left empty is left out.
Map<String, Object?> templateBodyOf(TemplateRequest request) => <String, Object?>{
  'inputs': request.inputs,
  'workspace': request.workspace,
  'autonomy': request.autonomy.name,
  'commit': request.commit.name,
  'budgetUsd': ?request.budgetUsd,
  'timeout': ?request.timeout,
};

/// A log of a run, as text.
RunEvidenceText? logFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowRunLogPayload log = wire.WorkflowRunLogPayload.fromJson(json);
  return RunEvidenceText(text: log.text, truncated: log.truncated);
});

/// A diff of a run, as text.
RunEvidenceText? diffFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowRunDiffPayload diff = wire.WorkflowRunDiffPayload.fromJson(json);
  return RunEvidenceText(text: diff.text, truncated: diff.truncated);
});
