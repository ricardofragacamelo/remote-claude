/// The words of the chained work on the phone (plan 34, F8): every key the engine writes, said in
/// the app's own words — and the text itself for a key this build does not know.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;

  setUpAll(() async => l10n = await englishCatalogue());

  const Map<String, String> params = <String, String>{
    'command': 'npm test',
    'folder': '/srv/app',
    'item': 'routes',
    'step': 'check',
    'count': '2',
    'kind': 'shell',
    'subject': 'rm',
    'branch': 'b',
    'estimate': '3.00',
    'batches': '4',
    'budget': '2.00',
  };

  test('says every key the engine writes in a decision', () {
    final Map<String, String> expected = <String, String>{
      'workflow.decision.authorizeTitle': l10n.workflowDecisionAuthorizeTitle('npm test'),
      'workflow.decision.authorizePrompt': l10n.workflowDecisionAuthorizePrompt(
        'npm test',
        '/srv/app',
      ),
      'workflow.decision.authorizeDuringRun': l10n.workflowDecisionAuthorizeDuringRun,
      'workflow.decision.authorizeAlways': l10n.workflowDecisionAuthorizeAlways,
      'workflow.decision.authorizeNo': l10n.workflowDecisionAuthorizeNo,
      'workflow.decision.escalatedTitle': l10n.workflowDecisionEscalatedTitle('routes', 'check'),
      'workflow.decision.escalatedPrompt': l10n.workflowDecisionEscalatedPrompt,
      'workflow.decision.parkedTitle': l10n.workflowDecisionParkedTitle('check'),
      'workflow.decision.preflightTitle': l10n.workflowDecisionPreflightTitle('2'),
      'workflow.parked.approve': l10n.workflowParkedApprove,
      'workflow.parked.reject': l10n.workflowParkedReject,
      'workflow.parked.permissionPrompt': l10n.workflowParkedPermissionPrompt('shell', 'rm'),
      'workflow.parked.planPrompt': l10n.workflowParkedPlanPrompt,
      'workflow.preflight.dirtyPrompt': l10n.workflowPreflightDirtyPrompt('2'),
      'workflow.preflight.branchPrompt': l10n.workflowPreflightBranchPrompt('b'),
      'workflow.preflight.identityPrompt': l10n.workflowPreflightIdentityPrompt('/srv/app'),
      'workflow.preflight.budgetPrompt': l10n.workflowPreflightBudgetPrompt('3.00', '4', '2.00'),
      'workflow.preflight.optionContinue': l10n.workflowPreflightOptionContinue,
      'workflow.preflight.optionWorktree': l10n.workflowPreflightOptionWorktree,
      'workflow.preflight.optionCancel': l10n.workflowPreflightOptionCancel,
      'workflow.preflight.optionReuse': l10n.workflowPreflightOptionReuse,
      'workflow.preflight.optionSuffix': l10n.workflowPreflightOptionSuffix,
      'workflow.preflight.optionRaise': l10n.workflowPreflightOptionRaise,
      'workflow.remediation.skipItem': l10n.workflowRemediationSkipItem,
      'workflow.consequence.stop': l10n.workflowConsequenceStop,
    };
    for (final MapEntry<String, String> entry in expected.entries) {
      expect(keyedText(l10n, entry.key, params, 'raw'), entry.value, reason: entry.key);
    }
    for (final String? unknown in <String?>[
      null,
      'workflow.decision.fromTheFuture',
      'workflow.remediation.teleport',
      'workflow.consequence.teleport',
    ]) {
      expect(keyedText(l10n, unknown, params, 'raw'), 'raw', reason: '$unknown');
    }
  });

  test('says every remediation and what it sets in motion', () {
    for (final String name in <String>[
      'retry',
      'stop',
      'raiseLimitAndContinue',
      'resumeConversation',
      'resumeWithOldVersion',
      'retryWithGuidance',
      'skipItem',
      'resumeFrom',
      'grantRuleAndRetry',
      'takeOver',
      'editAndResume',
    ]) {
      expect(remediationText(l10n, name), isNot(l10n.workflowRemediationUnknown), reason: name);
      expect(consequenceText(l10n, name), isNotNull, reason: name);
    }
    expect(consequenceText(l10n, 'teleport'), isNull);
  });

  test('says every model key, state of a batch, control, profile and policy', () {
    for (final String key in <String>[
      'batchesTitle',
      'batchesDescription',
      'untilDoneTitle',
      'untilDoneDescription',
      'workItemTitle',
      'workItemDescription',
      'inputSpec',
      'inputBatches',
      'inputVerify',
      'inputSize',
      'inputItem',
      'workItemApproveTitle',
      'workItemApprovePrompt',
    ]) {
      expect(templateText(l10n, 'workflow.template.$key'), isNot('workflow.template.$key'));
    }
    expect(templateText(l10n, 'workflow.template.future'), 'workflow.template.future');
    expect(
      ItemStatus.values.map((ItemStatus status) => itemStatusText(l10n, status)).toSet(),
      hasLength(ItemStatus.values.length),
    );
    expect(
      ItemControl.values.map((ItemControl control) => itemControlText(l10n, control)).toSet(),
      hasLength(ItemControl.values.length),
    );
    expect(
      AutonomyProfile.values.map((AutonomyProfile p) => autonomyText(l10n, p).$2).toSet(),
      hasLength(3),
    );
    expect(CommitPolicy.values.map((CommitPolicy p) => commitText(l10n, p)).toSet(), hasLength(3));
    expect(itemStatusNamed('verifying'), ItemStatus.verifying);
  });
}
