import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

void main() {
  late AppLocalizations en;
  late AppLocalizations pt;

  setUpAll(() async {
    en = await AppLocalizations.delegate.load(const Locale('en'));
    pt = await AppLocalizations.delegate.load(const Locale('pt'));
  });

  test('every key the backend can send has a sentence', () {
    const List<String> keys = <String>[
      'common.error.offline',
      'common.error.invalidInput',
      'common.error.notFound',
      'common.error.forbidden',
      'common.error.payloadTooLarge',
      'common.error.rateLimited',
      'auth.error.unauthenticated',
      'auth.error.tokenExpired',
      'auth.error.invalidState',
      'connection.error.unsupportedVersion',
      'session.error.notFound',
      'auth.error.deviceNotRegistered',
      'auth.error.deviceRevoked',
      'auth.error.deviceNotFound',
      'auth.error.deviceApprovalForbidden',
      'session.error.agentUnavailable',
      'workspace.error.forbidden',
      // Plan 10, F7: the folder screens' refusals.
      'workspace.error.notFound',
      'workspace.error.notADirectory',
      'transcript.error.notFound',
      'transcript.error.agentUnavailable',
      'transcript.error.agentTimeout',
      'transcript.error.cursorStale',
      'session.error.agentTimeout',
      // Plan 28, B-13: the engine named by the server, and what it cannot do.
      'engine.error.capabilityUnavailable',
      'session.error.locked',
      'session.error.rewindTargetUnknown',
      // Plan 22, B-04: following a conversation, and the image of a prompt (S-05, S-81, S-100).
      'transcript.error.followLimit',
      'transcript.error.followLiveHere',
      'transcript.error.imageTypeUnsupported',
      'transcript.error.imageTooLarge',
      // Plan 25, B-06: the refusals the file browser meets (S-10).
      'files.error.invalidPath',
      // Plan 18, B-40: the refusals of the logs and the health screens.
      'diagnostics.error.operatorRequired',
      'diagnostics.error.invalidCursor',
      'diagnostics.error.trailUnavailable',
      // Plan 16, B-26: the refusal of a prompt by a blocking budget (S-04).
      'usage.error.budgetExceeded',
    ];

    for (final String key in keys) {
      final String message = translateFailure(
        en,
        ServerFailure(code: 'X', messageKey: key, traceId: 't'),
      );

      expect(message, isNotEmpty, reason: key);
      expect(message, isNot(contains(key)), reason: key);
    }
  });

  // Plan 37, B-17: the refusals of the test email, in the web's words, in both languages (S-102).
  test('every refusal of the test email has its own sentence, with what the server said', () {
    String said(AppLocalizations l10n, String key, [Map<String, String> params = const {}]) =>
        translateFailure(
          l10n,
          ServerFailure(code: 'X', messageKey: key, traceId: 't', params: params),
        );

    expect(said(en, 'mail.error.notConfigured'), en.mailErrorNotConfigured);
    expect(said(pt, 'mail.error.noAddress'), pt.mailErrorNoAddress);
    expect(
      said(en, 'mail.error.sendFailed', <String, String>{'outcome': 'timeout'}),
      contains('(timeout)'),
    );
    expect(said(pt, 'mail.error.sendFailed'), pt.mailErrorSendFailed(''));
    expect(en.mailErrorNotConfigured, isNot(en.commonErrorUnexpected));
  });

  // Plan 32, S-05: the refusals of the workflows, said in words in both languages.
  test('every refusal of the workflows has its own sentence, in English and in Portuguese', () {
    final Map<String, String Function(AppLocalizations)> keys =
        <String, String Function(AppLocalizations)>{
          'workflow.error.notFound': (AppLocalizations l) => l.workflowErrorNotFound,
          'workflow.error.runNotFound': (AppLocalizations l) => l.workflowErrorRunNotFound,
          'workflow.error.runForbidden': (AppLocalizations l) => l.workflowErrorRunForbidden,
          'workflow.error.importMediaType': (AppLocalizations l) => l.workflowErrorImportMediaType,
          'workflow.error.changed': (AppLocalizations l) => l.workflowErrorChanged,
          'workflow.error.invalid': (AppLocalizations l) => l.workflowErrorInvalid,
          'workflow.error.notActive': (AppLocalizations l) => l.workflowErrorNotActive,
          'workflow.error.alreadyRunning': (AppLocalizations l) => l.workflowErrorAlreadyRunning,
          'workflow.error.heldQueueFull': (AppLocalizations l) => l.workflowErrorHeldQueueFull,
          'workflow.error.watchLimit': (AppLocalizations l) => l.workflowErrorWatchLimit,
          'workflow.error.activationStale': (AppLocalizations l) => l.workflowErrorActivationStale,
          'workflow.error.runStateConflict': (AppLocalizations l) =>
              l.workflowErrorRunStateConflict,
          'workflow.error.remediationStale': (AppLocalizations l) =>
              l.workflowErrorRemediationStale,
          'workflow.error.importUnsupported': (AppLocalizations l) =>
              l.workflowErrorImportUnsupported,
        };

    for (final MapEntry<String, String Function(AppLocalizations)> entry in keys.entries) {
      for (final AppLocalizations l10n in <AppLocalizations>[en, pt]) {
        expect(
          translateFailure(l10n, ServerFailure(code: 'X', messageKey: entry.key, traceId: 't')),
          entry.value(l10n),
          reason: entry.key,
        );
      }
    }
    expect(en.workflowErrorNotFound, isNot(pt.workflowErrorNotFound));
  });

  // S-21 of plan 03 — a failed revocation is said in words, not as a code.
  test('a rule that is gone by the time it is revoked has its own sentence', () {
    expect(
      translateFailure(
        en,
        const ServerFailure(
          code: 'PERMISSION_RULE_NOT_FOUND',
          messageKey: 'permission.error.ruleNotFound',
          traceId: 't',
        ),
      ),
      en.permissionErrorRuleNotFound,
    );
  });

  test('interpolates the params the key declares', () {
    final String message = translateFailure(
      en,
      const ServerFailure(
        code: 'INVALID_SESSION_ID',
        messageKey: 'session.error.invalidSessionId',
        traceId: 't',
        params: <String, String>{'sessionId': 'abc'},
      ),
    );

    expect(message, contains('abc'));
  });

  // S-17, S-23 and S-26 of plan 04 — the refusals of reading and resuming, said in words and
  // with what they are about.
  test('the refusals of the history and of a resume interpolate what they are about', () {
    const Map<String, (String, Map<String, String>)>
    cases = <String, (String, Map<String, String>)>{
      'session.error.limitReached': ('4', <String, String>{'limit': '4'}),
      'workspace.error.notAllowed': ('/etc', <String, String>{'path': '/etc'}),
      'workspace.error.directoryUnreadable': ('/w/x', <String, String>{'path': '/w/x'}),
      'workspace.error.openFoldersLimitReached': ('8', <String, String>{'limit': '8'}),
      'transcript.error.invalidSessionId': ('abc', <String, String>{'sessionId': 'abc'}),
      // Plan 04, F3 and F4: a command the installation lacks (S-34), and an undo that could
      // not put every file back (S-44).
      'session.error.unknownCommand': ('/heapdumb', <String, String>{'command': '/heapdumb'}),
      'session.error.rewindIncomplete': ('2', <String, String>{'failed': '2'}),
      // Plan 22, B-04: the ceiling of followed conversations, and the image type refused.
      'transcript.error.followLimit': ('16', <String, String>{'limit': '16'}),
      'transcript.error.imageTypeUnsupported': (
        'image/svg+xml',
        <String, String>{'mediaType': 'image/svg+xml'},
      ),
      // Plan 25, B-06: the refusals about a file of the folder name it (S-10).
      'files.error.notFound': ('docs/a.md', <String, String>{'path': 'docs/a.md'}),
      'files.error.notAFile': ('docs', <String, String>{'path': 'docs'}),
      'files.error.rangeNotSatisfiable': ('a.pdf', <String, String>{'path': 'a.pdf'}),
      'files.error.notText': ('a.bin', <String, String>{'path': 'a.bin'}),
      'files.error.accessDenied': ('secret.txt', <String, String>{'path': 'secret.txt'}),
      // Plan 25, B-27: the rest of a download asked of a version that is gone.
      'files.error.changed': ('big.log', <String, String>{'path': 'big.log'}),
      // Plan 18, S-141: the ceiling of follows of the backend's log.
      'diagnostics.error.followLimit': ('12', <String, String>{'limit': '12'}),
      // Plan 16, B-26: the refusal by a budget says what was spent of what (S-04).
      'usage.error.budgetExceeded': ('10.42', <String, String>{'spent': '10.42', 'limit': '10.00'}),
    };

    cases.forEach((String key, (String, Map<String, String>) expected) {
      for (final AppLocalizations l10n in <AppLocalizations>[en, pt]) {
        final String message = translateFailure(
          l10n,
          ServerFailure(code: 'X', messageKey: key, traceId: 't', params: expected.$2),
        );

        expect(message, contains(expected.$1), reason: key);
        expect(message, isNot(l10n.commonErrorUnexpected), reason: key);
      }
    });
  });

  test(
    'a file over the ceiling says the ceiling as a size, or as it came when it is no number',
    () {
      String tooLarge(AppLocalizations l10n, String limit) => translateFailure(
        l10n,
        ServerFailure(
          code: 'FILE_TOO_LARGE',
          messageKey: 'files.error.tooLarge',
          traceId: 't',
          params: <String, String>{'path': 'big.log', 'limit': limit},
        ),
      );

      expect(tooLarge(en, '10485760'), contains('10.5 MB'));
      expect(tooLarge(pt, '10485760'), contains('10,5 MB'));
      expect(tooLarge(en, 'lots'), contains('lots'));
      expect(
        translateFailure(
          en,
          const ServerFailure(
            code: 'FILE_TOO_LARGE',
            messageKey: 'files.error.tooLarge',
            traceId: 't',
          ),
        ),
        isNot(en.commonErrorUnexpected),
      );
    },
  );

  test('a history refusal has its own sentence, not the generic one', () {
    expect(
      translateFailure(
        en,
        const ServerFailure(
          code: 'AGENT_UNAVAILABLE',
          messageKey: 'transcript.error.agentUnavailable',
          traceId: 't',
          params: <String, String>{'engine': 'engine-a'},
        ),
        agents: const AgentNames(names: <String, String>{'engine-a': 'Agent A'}),
      ),
      en.transcriptErrorAgentUnavailable('Agent A'),
    );
  });

  group('S-40 · a refusal about the engine names it by its display name', () {
    const AgentNames agents = AgentNames(
      names: <String, String>{'engine-a': 'Agent A', 'engine-b': 'Agent B'},
      defaultEngine: 'engine-a',
    );

    ServerFailure refusal(String key, {String? engine}) => ServerFailure(
      code: 'X',
      messageKey: key,
      traceId: 't',
      params: <String, String>{'engine': ?engine},
    );

    test('each key fills {agent} with the name of the engine it carries, in both languages', () {
      final Map<String, String Function(AppLocalizations, String)> sentences =
          <String, String Function(AppLocalizations, String)>{
            'session.error.agentUnavailable': (AppLocalizations l10n, String agent) =>
                l10n.sessionErrorAgentUnavailable(agent),
            'session.error.agentTimeout': (AppLocalizations l10n, String agent) =>
                l10n.sessionErrorAgentTimeout(agent),
            'transcript.error.agentUnavailable': (AppLocalizations l10n, String agent) =>
                l10n.transcriptErrorAgentUnavailable(agent),
            'transcript.error.agentTimeout': (AppLocalizations l10n, String agent) =>
                l10n.transcriptErrorAgentTimeout(agent),
            'engine.error.capabilityUnavailable': (AppLocalizations l10n, String agent) =>
                l10n.engineErrorCapabilityUnavailable(agent),
          };

      for (final MapEntry<String, String Function(AppLocalizations, String)> each
          in sentences.entries) {
        for (final AppLocalizations l10n in <AppLocalizations>[en, pt]) {
          final String said = translateFailure(
            l10n,
            refusal(each.key, engine: 'engine-b'),
            agents: agents,
          );

          expect(said, each.value(l10n, 'Agent B'), reason: each.key);
          expect(said, contains('Agent B'), reason: each.key);
        }
      }
    });

    test('an engine the list does not know is named by its id — never an empty gap', () {
      expect(
        translateFailure(
          en,
          refusal('session.error.agentTimeout', engine: 'engine-z'),
          agents: agents,
        ),
        en.sessionErrorAgentTimeout('engine-z'),
      );
    });

    test('a refusal that names no engine is said with the default one', () {
      expect(
        translateFailure(en, refusal('session.error.agentUnavailable'), agents: agents),
        en.sessionErrorAgentUnavailable('Agent A'),
      );
    });

    test('with no names known yet, the id the server sent is the name', () {
      expect(
        translateFailure(en, refusal('engine.error.capabilityUnavailable', engine: 'engine-a')),
        en.engineErrorCapabilityUnavailable('engine-a'),
      );
    });
  });

  test('a param the server forgot does not crash the screen', () {
    for (final String key in <String>[
      'session.error.invalidSessionId',
      'session.error.limitReached',
      'workspace.error.notAllowed',
      'transcript.error.invalidSessionId',
      'session.error.unknownCommand',
      'session.error.rewindIncomplete',
      'transcript.error.followLimit',
      'transcript.error.imageTypeUnsupported',
      'diagnostics.error.followLimit',
      'usage.error.budgetExceeded',
    ]) {
      expect(
        translateFailure(en, ServerFailure(code: 'X', messageKey: key, traceId: 't')),
        isNotEmpty,
        reason: key,
      );
    }
  });

  // S-43 of plan 04 — the refusal of an undo during a turn says what is going on.
  test('a locked session has its own sentence in both languages', () {
    const Failure locked = ServerFailure(
      code: 'SESSION_LOCKED',
      messageKey: 'session.error.locked',
      traceId: 't',
    );

    expect(translateFailure(en, locked), en.sessionErrorLocked);
    expect(translateFailure(pt, locked), pt.sessionErrorLocked);
    expect(pt.sessionErrorLocked, isNot(en.sessionErrorLocked));
  });

  test('a key nobody mapped falls back rather than showing the key', () {
    final String message = translateFailure(
      en,
      const ServerFailure(code: 'FUTURE', messageKey: 'future.error.unknown', traceId: 't'),
    );

    expect(message, en.commonErrorUnexpected);
  });

  test('the other language answers its own sentence', () {
    expect(
      translateFailure(pt, const NetworkFailure(traceId: 't')),
      isNot(translateFailure(en, const NetworkFailure(traceId: 't'))),
    );
  });
}
