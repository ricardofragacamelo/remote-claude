/// One tool, running on somebody's own machine — a card that starts folded, says what the call is
/// for, and shows IN and OUT with the whole output asked for once (plan 22, B-32).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/conversation/conversation_key.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/scrolling_box.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/domain/entities/tool_diff.dart';
import 'package:remote_claude/features/session/domain/entities/transcript_content.dart';
import 'package:remote_claude/features/session/presentation/widgets/ansi_text.dart';
import 'package:remote_claude/features/session/presentation/widgets/image_marker.dart';
import 'package:remote_claude/features/session/presentation/widgets/tool_card.dart';
import 'package:remote_claude/features/session/presentation/widgets/tool_output_view.dart';
import 'package:remote_claude/features/session/session_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'package:remote_claude/core/conversation/tool_call.dart';

import '../../../support/fakes/fake_tool_diff_repository.dart';
import '../../../support/fakes/fake_transcript_content_repository.dart';
import '../../../support/builders/questions.dart';
import '../../../support/builders/tools.dart';
import '../../../support/pump_app.dart';

ToolExecution tool({
  ToolStatus status = ToolStatus.running,
  String? elapsed,
  String? summary,
  ToolCall? call,
  String? title,
  bool isSubagent = false,
  Map<String, Object?>? question,
  List<ToolAttachment> attachments = const <ToolAttachment>[],
}) => ToolExecution(
  toolUseId: 't1',
  call: call ?? shellCall('rm -rf /tmp/scratch'),
  status: status,
  elapsed: elapsed,
  summary: summary,
  title: title,
  parentToolUseId: isSubagent ? 'agent-1' : null,
  question: question,
  attachments: attachments,
);

/// The conversation the content is read from.
const ConversationKey c1 = ConversationKey(engine: 'engine-a', id: 'c-1');

void main() {
  late AppLocalizations l10n;
  late FakeTranscriptContentRepository content;
  late FakeToolDiffRepository diffs;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  setUp(() {
    content = FakeTranscriptContentRepository();
    diffs = FakeToolDiffRepository();
  });

  Future<void> pump(
    WidgetTester tester,
    ToolExecution shown, {
    ConversationKey? conversationKey = c1,
    String? sessionId,
  }) => tester.pumpApp(
    ToolCard(tool: shown, conversationKey: conversationKey, sessionId: sessionId),
    overrides: <Override>[
      transcriptContentRepositoryProvider.overrideWithValue(content),
      toolDiffRepositoryProvider.overrideWithValue(diffs),
    ],
  );

  /// Opens or folds the card by its line.
  Future<void> toggle(WidgetTester tester) async {
    await tester.tap(
      find.byIcon(Icons.expand_more).hitTestable().evaluate().isEmpty
          ? find.byIcon(Icons.expand_less)
          : find.byIcon(Icons.expand_more),
    );
    await tester.pumpAndSettle();
  }

  group('S-117 · folded until asked', () {
    testWidgets('starts folded, with what it is and how it is going', (WidgetTester tester) async {
      await pump(tester, tool());

      expect(find.text('Shell: rm -rf /tmp/scratch'), findsOneWidget);
      expect(find.text(l10n.sessionToolStatusRunning), findsOneWidget);
      expect(find.text('rm -rf /tmp/scratch'), findsNothing);
    });

    testWidgets('opens by a tap, and folds again', (WidgetTester tester) async {
      await pump(tester, tool());

      await toggle(tester);
      expect(find.text('rm -rf /tmp/scratch'), findsOneWidget);

      await toggle(tester);
      expect(find.text('rm -rf /tmp/scratch'), findsNothing);
    });

    testWidgets('opens by accessibility: a button that says it is folded, and whose tap opens it', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pump(tester, tool(status: ToolStatus.succeeded));

      final String name = l10n.sessionToolRowLabel(
        'Shell: rm -rf /tmp/scratch',
        l10n.sessionToolStatusSucceeded,
      );
      final Finder line = find.bySemanticsLabel(name);
      expect(
        tester.getSemantics(line),
        isSemantics(isButton: true, hasExpandedState: true, isExpanded: false, hasTapAction: true),
      );

      tester.semantics.tap(find.semantics.byLabel(name));
      await tester.pumpAndSettle();

      expect(tester.getSemantics(line), isSemantics(isExpanded: true));
      expect(find.text('rm -rf /tmp/scratch'), findsOneWidget);
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      semantics.dispose();
    });

    testWidgets('names each outcome the contract carries', (WidgetTester tester) async {
      final Map<ToolStatus, String> expected = <ToolStatus, String>{
        ToolStatus.running: l10n.sessionToolStatusRunning,
        ToolStatus.succeeded: l10n.sessionToolStatusSucceeded,
        ToolStatus.failed: l10n.sessionToolStatusFailed,
        ToolStatus.denied: l10n.sessionToolStatusDenied,
      };

      for (final MapEntry<ToolStatus, String> entry in expected.entries) {
        await pump(tester, tool(status: entry.key));

        expect(find.text(entry.value), findsOneWidget, reason: entry.key.name);
      }
    });

    testWidgets('the decision about it is on the card, folded too', (WidgetTester tester) async {
      await tester.pumpApp(
        ToolCard(
          tool: tool(status: ToolStatus.denied),
          decision: const PermissionOutcome.expired('r1', toolUseId: 't1'),
        ),
      );

      expect(find.byType(PermissionOutcomeLine), findsOneWidget);
    });
  });

  group('media and the denied reason — plan 27, F6 · B-22', () {
    testWidgets('a tool the CLI itself refused (not a question) shows the reason, once opened', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(status: ToolStatus.denied, summary: 'blocked by rule'));
      await toggle(tester);

      expect(find.text(l10n.sessionToolRowDenied('blocked by rule')), findsOneWidget);
    });

    testWidgets('an image attachment draws the marker, inside the card', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          status: ToolStatus.succeeded,
          attachments: const <ToolAttachment>[
            ImageAttachment(blockId: 'm1:0:0', mediaType: 'image/png', size: 12),
          ],
        ),
      );
      await toggle(tester);

      expect(find.byType(ImageMarker), findsOneWidget);
    });

    testWidgets('a link attachment with a safe scheme is clickable, and asks before it opens', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          status: ToolStatus.succeeded,
          attachments: const <ToolAttachment>[
            LinkAttachment(uri: 'https://example.com', title: 'Example'),
          ],
        ),
      );
      await toggle(tester);

      expect(find.text('Example'), findsOneWidget);

      await tester.tap(find.text('Example'));
      await tester.pumpAndSettle();

      expect(find.text('https://example.com'), findsWidgets);
    });

    testWidgets('a link attachment with an unsafe scheme is text only, never clickable', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          status: ToolStatus.succeeded,
          attachments: const <ToolAttachment>[
            LinkAttachment(uri: 'javascript:alert(1)', title: 'Click me'),
          ],
        ),
      );
      await toggle(tester);

      expect(find.text('Click me'), findsOneWidget);
      expect(find.byIcon(Icons.open_in_new), findsNothing);
    });

    testWidgets('an unknown attachment reads generically, with its own type', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          status: ToolStatus.succeeded,
          attachments: const <ToolAttachment>[UnknownAttachment(type: 'resource')],
        ),
      );
      await toggle(tester);

      expect(find.text(l10n.sessionMessageUnknownBlock('resource')), findsOneWidget);
    });
  });

  group('S-111 · the label says what the call is for', () {
    testWidgets('with a title: the short name of the kind and the description the model gave', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(title: 'Remove the scratch folder'));

      expect(find.text('Shell · Remove the scratch folder'), findsOneWidget);
    });

    testWidgets('S-58 · the label the backend built, never the engine name of the tool', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(call: agentCall(), title: 'Explore'));
      expect(find.text('Subagent (general-purpose): Explore'), findsOneWidget);

      await pump(tester, tool(call: mcpCall(), title: 'Open the bug'));
      expect(find.text('github · create_issue · Open the bug'), findsOneWidget);
    });

    testWidgets('S-59 · a kind this build does not know is the generic line, and still opens', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          call: aToolCall(
            kind: 'file.copy',
            messageKey: 'sessions.tool.fileCopy',
            params: const <String, Object>{'path': 'a.txt'},
            rawInput: const <String, Object?>{'from': 'a.txt'},
          ),
        ),
      );

      expect(find.text('file.copy'), findsOneWidget);

      await toggle(tester);
      expect(find.text('{\n  "from": "a.txt"\n}'), findsOneWidget);
    });
  });

  group('S-112 · IN and OUT of a shell command', () {
    testWidgets('IN is the command, whole and in mono; OUT is the end the timeline keeps', (
      WidgetTester tester,
    ) async {
      content.gate = Completer<void>();
      await pump(tester, tool(status: ToolStatus.succeeded, summary: '…\nremoved 2 files'));
      await toggle(tester);

      expect(find.text(l10n.sessionToolRowIn), findsOneWidget);
      expect(find.text(l10n.sessionToolRowOut), findsOneWidget);
      expect(tester.widget<Text>(find.text('rm -rf /tmp/scratch')).style?.fontFamily, 'monospace');
      expect(find.text('…\nremoved 2 files'), findsOneWidget);
      expect(find.text(l10n.sessionToolRowOutputLoading), findsOneWidget);
      // IN scrolls sideways rather than wrapping a long command (plan 26, B-13).
      expect(
        find.ancestor(of: find.text('rm -rf /tmp/scratch'), matching: find.byType(ScrollingBox)),
        findsOneWidget,
      );
      content.gate!.complete();
    });

    testWidgets('S-54 · the colours of a terminal are drawn, the words kept', (
      WidgetTester tester,
    ) async {
      content.failure = const NetworkFailure(traceId: 't');
      await pump(
        tester,
        tool(status: ToolStatus.succeeded, summary: '\x1B[32m✓ 12 passed\x1B[0m\x1B]0;title\x07'),
      );
      await toggle(tester);

      expect(find.text('✓ 12 passed'), findsOneWidget);
      expect(find.byType(AnsiText), findsOneWidget);
    });

    testWidgets('S-56 · copying coloured output copies the words, never the escapes', (
      WidgetTester tester,
    ) async {
      content.failure = const NetworkFailure(traceId: 't');
      await pump(
        tester,
        tool(status: ToolStatus.succeeded, summary: '\x1B[32m✓ 12 passed\x1B[0m\x1B]0;title\x07'),
      );
      await toggle(tester);

      final EditableText copied = tester.widget<EditableText>(find.byType(EditableText));
      expect(copied.controller.text, '✓ 12 passed');
    });

    testWidgets('S-52 · B-14 · a command still running shows only IN; OUT waits for it to finish', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool());
      await toggle(tester);
      expect(find.text(l10n.sessionToolRowOut), findsNothing);

      // The engine ticks the elapsed time — never the tool's own output any more.
      await pump(tester, tool(elapsed: '3s'));
      expect(find.text(l10n.sessionToolRowOut), findsNothing);

      await pump(tester, tool(status: ToolStatus.succeeded, elapsed: '3s', summary: 'removed'));
      expect(find.text(l10n.sessionToolRowOut), findsOneWidget);
      expect(find.text('removed'), findsOneWidget);
    });

    testWidgets('B-14 · the elapsed time moves on the line while it runs', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(elapsed: '3s'));

      expect(find.text('3s'), findsOneWidget);
      expect(find.text(l10n.sessionToolStatusRunning), findsNothing);
    });

    testWidgets('another tool keeps its input as it came, laid out — never Map.toString()', (
      WidgetTester tester,
    ) async {
      content.outputs['t1'] = const ToolOutput(text: '1: hello');
      await pump(
        tester,
        tool(
          call: readCall(rawInput: const <String, Object?>{'file_path': '/w/a.txt', 'limit': 3}),
          status: ToolStatus.succeeded,
        ),
      );
      await toggle(tester);

      expect(find.text('{\n  "file_path": "/w/a.txt",\n  "limit": 3\n}'), findsOneWidget);
      expect(find.text(l10n.sessionToolRowIn), findsNothing);
      expect(find.text('1: hello'), findsOneWidget);
      // The exact input scrolls sideways rather than wrapping (plan 26, B-13).
      expect(
        find.ancestor(
          of: find.text('{\n  "file_path": "/w/a.txt",\n  "limit": 3\n}'),
          matching: find.byType(ScrollingBox),
        ),
        findsOneWidget,
      );
    });

    testWidgets('a value JSON does not know is written as text, not dropped', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(call: aToolCall(rawInput: <String, Object?>{'at': DateTime.utc(2026, 10, 7)})),
      );
      await toggle(tester);

      expect(find.text('{\n  "at": "2026-10-07 00:00:00.000Z"\n}'), findsOneWidget);
    });

    testWidgets('a shell call whose subject has no command is shown as its input', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(
          call: aToolCall(
            kind: 'shell',
            messageKey: 'sessions.tool.shell',
            params: const <String, Object>{'command': ''},
            rawInput: const <String, Object?>{'command': 3},
          ),
        ),
      );
      await toggle(tester);

      expect(find.text('{\n  "command": 3\n}'), findsOneWidget);
    });
  });

  group('B-16 · the diff of a file-writing call', () {
    ToolExecution editTool({ToolStatus status = ToolStatus.succeeded}) => tool(
      status: status,
      call: aToolCall(
        kind: 'file.edit',
        messageKey: 'sessions.tool.fileEdit',
        changes: const <FileChange>[FileChange(path: '/w/a.ts', op: 'edit')],
      ),
    );

    testWidgets('S-57 · a finished edit, in a live session, shows its diff once opened', (
      WidgetTester tester,
    ) async {
      diffs.diffs['t1'] = const ToolDiff(
        path: '/w/a.ts',
        hunks: <DiffHunk>[
          DiffHunk(
            id: 'h1',
            lines: <DiffLine>[DiffLine(kind: DiffLineKind.added, text: 'new line', newLine: 1)],
          ),
        ],
      );
      await pump(tester, editTool(), sessionId: 's1');
      await toggle(tester);
      await tester.pumpAndSettle();

      expect(find.text('new line'), findsOneWidget);
      expect(diffs.reads, <(String, String)>[('s1', 't1')]);
    });

    testWidgets('a call still running asks the route nothing — it has no diff yet', (
      WidgetTester tester,
    ) async {
      await pump(tester, editTool(status: ToolStatus.running), sessionId: 's1');
      await toggle(tester);
      await tester.pumpAndSettle();

      expect(diffs.reads, isEmpty);
    });

    testWidgets('reading the history — no live session — never asks for a diff', (
      WidgetTester tester,
    ) async {
      await pump(tester, editTool());
      await toggle(tester);
      await tester.pumpAndSettle();

      expect(diffs.reads, isEmpty);
      expect(find.text('{}'), findsOneWidget);
    });

    testWidgets('a call that changes no file (shell) never asks the diff route', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(status: ToolStatus.succeeded), sessionId: 's1');
      await toggle(tester);
      await tester.pumpAndSettle();

      expect(diffs.reads, isEmpty);
    });

    testWidgets('S-60 · DIFF_NOT_APPLICABLE sits under the input, which stays visible', (
      WidgetTester tester,
    ) async {
      diffs.failure = const ServerFailure(
        code: 'DIFF_NOT_APPLICABLE',
        messageKey: 'session.error.diffNotApplicable',
        traceId: 't',
      );
      await pump(tester, editTool(), sessionId: 's1');
      await toggle(tester);
      await tester.pumpAndSettle();

      expect(find.text(l10n.sessionErrorDiffNotApplicable), findsOneWidget);
      expect(find.text('{}'), findsOneWidget);
    });
  });

  group('B-32 · the link to the trail', () {
    testWidgets('a live session offers it, whatever the tool\'s kind or status', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(status: ToolStatus.running), sessionId: 's1');
      await toggle(tester);

      expect(find.text(l10n.sessionToolRowTrail), findsOneWidget);
    });

    testWidgets('reading the history — no live session — offers no link to the trail', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(status: ToolStatus.succeeded));
      await toggle(tester);

      expect(find.text(l10n.sessionToolRowTrail), findsNothing);
    });

    testWidgets('opens the trail of the session and the kind of the call — never its own name', (
      WidgetTester tester,
    ) async {
      String? opened;
      await tester.pumpRouted(
        <RouteBase>[
          GoRoute(
            path: '/',
            builder: (BuildContext _, GoRouterState _) => ToolCard(
              tool: tool(status: ToolStatus.succeeded, call: shellCall('ls')),
              sessionId: 's1',
            ),
          ),
          GoRoute(
            path: auditTrailRoute,
            builder: (BuildContext _, GoRouterState state) {
              opened = state.uri.toString();
              return const Text('trail');
            },
          ),
        ],
        overrides: <Override>[
          transcriptContentRepositoryProvider.overrideWithValue(content),
          toolDiffRepositoryProvider.overrideWithValue(diffs),
        ],
      );
      await toggle(tester);

      await tester.tap(find.text(l10n.sessionToolRowTrail));
      await tester.pumpAndSettle();

      expect(opened, '$auditTrailRoute?session=s1&kind=shell');
    });
  });

  group('S-113 · the whole output, asked for once', () {
    testWidgets('opening asks for it; folding and opening again asks nothing', (
      WidgetTester tester,
    ) async {
      content.outputs['t1'] = const ToolOutput(text: 'every line\nof it');
      await pump(tester, tool(status: ToolStatus.succeeded, summary: 'of it'));

      expect(content.toolReads, isEmpty);

      await toggle(tester);
      expect(find.text('every line\nof it'), findsOneWidget);
      expect(find.text('of it'), findsNothing);

      await toggle(tester);
      await toggle(tester);

      expect(content.toolReads, <(ConversationKey, String)>[(c1, 't1')]);
      expect(find.text('every line\nof it'), findsOneWidget);
    });
  });

  group('S-114 · an output cut by the server', () {
    testWidgets('says how large it was, and marks where it was cut', (WidgetTester tester) async {
      content.outputs['t1'] = const ToolOutput(
        text: 'startend',
        truncated: true,
        bytes: 400000,
        cutAt: 5,
      );
      await pump(tester, tool(status: ToolStatus.succeeded));
      await toggle(tester);

      expect(find.text('start\n${l10n.sessionToolRowOutputCut}\nend'), findsOneWidget);
      expect(find.text(l10n.sessionToolRowOutputTruncated('400 kB')), findsOneWidget);
    });

    test('nothing is marked when nothing was cut', () {
      expect(withCut(const ToolOutput(text: 'all'), 'cut'), 'all');
    });
  });

  group('S-115 · the route fails', () {
    testWidgets('the end stays, says the whole did not load, and "try again" asks once more', (
      WidgetTester tester,
    ) async {
      content.failure = const ServerFailure(
        code: 'NOT_FOUND',
        messageKey: 'transcript.error.notFound',
        traceId: 't',
      );
      await pump(tester, tool(status: ToolStatus.failed, summary: 'exit 1'));
      await toggle(tester);

      expect(find.text('exit 1'), findsOneWidget);
      expect(find.text(l10n.sessionToolRowOutputFailed), findsOneWidget);

      content
        ..failure = null
        ..outputs['t1'] = const ToolOutput(text: 'the whole of it\nexit 1');
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();

      expect(content.toolReads, hasLength(2));
      expect(find.text(l10n.sessionToolRowOutputFailed), findsNothing);
      expect(find.text('the whole of it\nexit 1'), findsOneWidget);
    });
  });

  group('S-116 · nothing to ask for', () {
    final Map<String, ToolExecution> cases = <String, ToolExecution>{
      'still running': tool(),
      'refused': tool(status: ToolStatus.denied, summary: 'not now'),
      "a subagent's": tool(status: ToolStatus.succeeded, isSubagent: true),
    };

    for (final MapEntry<String, ToolExecution> each in cases.entries) {
      testWidgets('${each.key}: opening asks the route nothing', (WidgetTester tester) async {
        await pump(tester, each.value);
        await toggle(tester);

        expect(content.toolReads, isEmpty);
      });
    }

    testWidgets('no conversation known yet: the end the timeline keeps, and no request', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        tool(status: ToolStatus.succeeded, summary: 'done'),
        conversationKey: null,
      );
      await toggle(tester);

      expect(find.text('done'), findsOneWidget);
      expect(content.toolReads, isEmpty);
    });

    testWidgets('a tool that ends while open asks then', (WidgetTester tester) async {
      content.outputs['t1'] = const ToolOutput(text: 'finished');
      await pump(tester, tool());
      await toggle(tester);
      expect(content.toolReads, isEmpty);

      await pump(tester, tool(status: ToolStatus.succeeded));
      await tester.pumpAndSettle();

      expect(content.toolReads, <(ConversationKey, String)>[(c1, 't1')]);
      expect(find.text('finished'), findsOneWidget);
    });
  });

  group('a question of Claude — plan 24, B-19', () {
    Future<void> pumpQuestion(
      WidgetTester tester,
      ToolExecution shown,
      PermissionOutcome decision,
    ) => tester.pumpApp(
      SingleChildScrollView(
        child: ToolCard(tool: shown, decision: decision),
      ),
      overrides: <Override>[transcriptContentRepositoryProvider.overrideWithValue(content)],
    );

    final ToolExecution asked = tool(
      call: questionCall(rawInput: const <String, Object?>{'questions': <Object?>[]}),
      status: ToolStatus.succeeded,
      summary: 'answered',
    );

    testWidgets('S-95 · shows the questions answered, never the raw input', (
      WidgetTester tester,
    ) async {
      await pumpQuestion(
        tester,
        asked,
        const PermissionOutcome(
          requestId: 'r',
          decision: PermissionDecision.allow,
          auto: false,
          interaction: threeQuestions,
          answers: <QuestionAnswer>[
            QuestionAnswer(questionId: 'q1', selected: <String>['Usage']),
            QuestionAnswer(questionId: 'q2', selected: <String>['Plain list']),
            QuestionAnswer(questionId: 'q3', selected: <String>[], other: 'dry'),
          ],
        ),
      );

      expect(find.text(l10n.sessionToolQuestions('3')), findsOneWidget);
      expect(find.byType(AnsweredQuestions), findsOneWidget);
      expect(find.text(l10n.permissionQuestionOtherAnswer('dry')), findsOneWidget);
      expect(find.textContaining('{questions'), findsNothing);
    });

    testWidgets('S-95 · refused, it says why', (WidgetTester tester) async {
      await pumpQuestion(
        tester,
        tool(call: questionCall(), status: ToolStatus.denied, summary: 'ask me later'),
        const PermissionOutcome(
          requestId: 'r',
          decision: PermissionDecision.deny,
          auto: false,
          interaction: QuestionInteraction(questions: <Question>[tone]),
        ),
      );

      expect(find.text(l10n.permissionQuestionDeclined('ask me later')), findsOneWidget);
      expect(find.text(l10n.sessionToolQuestion('Tone')), findsOneWidget);
    });

    testWidgets('plan 35, S-121 · answered by a workflow, it says which, beside the answers', (
      WidgetTester tester,
    ) async {
      await pumpQuestion(
        tester,
        tool(call: questionCall(), status: ToolStatus.succeeded, summary: 'answered'),
        const PermissionOutcome(
          requestId: 'r',
          decision: PermissionDecision.allow,
          auto: true,
          via: AnswerVia.workflow,
          answeredBy: WorkflowRef(workflowId: 'w', workflowName: 'deps', runId: 'run-1'),
          interaction: QuestionInteraction(questions: <Question>[tone]),
        ),
      );

      expect(find.text(l10n.permissionWorkflowAnsweredAllowed('deps')), findsOneWidget);
      expect(find.byType(AnsweredQuestions), findsOneWidget);
    });

    testWidgets('S-96 · still open, it waits for an answer rather than running', (
      WidgetTester tester,
    ) async {
      await pump(tester, tool(call: questionCall()));

      expect(find.text(l10n.permissionQuestionPending), findsOneWidget);
    });

    ToolExecution reopened(Map<String, Object?> question, {String summary = 'answered'}) => tool(
      call: questionCall(),
      status: ToolStatus.succeeded,
      summary: summary,
      question: question,
    );

    const Map<String, Object?> wire = <String, Object?>{
      'kind': 'question',
      'malformed': false,
      'questions': <Object?>[
        <String, Object?>{
          'id': 'q1',
          'header': 'Tone',
          'prompt': 'Which tone?',
          'multiSelect': false,
          'options': <Object?>[
            <String, Object?>{'label': 'Friendly', 'description': ''},
            <String, Object?>{'label': 'Formal', 'description': ''},
          ],
        },
      ],
    };

    testWidgets('S-103 · reopened, it draws the questions answered from the history, as live', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        reopened(<String, Object?>{
          'interaction': wire,
          'outcome': 'answered',
          'answers': <Object?>[
            <String, Object?>{
              'questionId': 'q1',
              'selected': <Object?>['Formal'],
            },
          ],
        }),
      );

      expect(find.text(l10n.sessionToolQuestion('Tone')), findsOneWidget);
      expect(find.byType(AnsweredQuestions), findsOneWidget);
      expect(find.textContaining('{'), findsNothing);
    });

    testWidgets('S-103 · reopened, a refusal says the reason recorded, and a lapse says so', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        reopened(<String, Object?>{
          'interaction': wire,
          'outcome': 'declined',
          'reason': 'Not now.',
        }),
      );
      expect(find.text(l10n.permissionQuestionDeclined('Not now.')), findsOneWidget);

      await pump(tester, reopened(<String, Object?>{'interaction': wire, 'outcome': 'expired'}));
      expect(find.text(l10n.permissionQuestionExpired), findsOneWidget);
    });

    testWidgets('S-103 · with no record here, it was answered elsewhere, and the CLI says how', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        reopened(<String, Object?>{'interaction': wire}, summary: 'Your answers: Formal'),
      );

      expect(find.text(l10n.permissionQuestionAnsweredElsewhere), findsOneWidget);
      expect(find.text('Your answers: Formal'), findsOneWidget);
    });

    testWidgets('an end it cannot read is drawn like any other tool', (WidgetTester tester) async {
      await pump(tester, reopened(<String, Object?>{'interaction': 'none'}));

      expect(find.byType(AnsweredQuestions), findsNothing);
    });
  });
}
