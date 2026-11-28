/// The parts of the feature the app's composition puts in place: "see in the logs" for an
/// operator, the address of a filter, the registry of the engines, and the texts of a check (plan
/// 18, B-40, B-41, B-44, S-142, S-145).
library;

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/trace_link.dart';
import 'package:remote_claude/features/diagnostics/diagnostics.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_texts.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/diagnostics.dart';
import '../../../support/fakes/diagnostics_overrides.dart';
import '../../../support/pump_app.dart';

class _Probe extends StatelessWidget {
  const _Probe();

  @override
  Widget build(BuildContext context) =>
      Text(TraceLinkScope.of(context) == null ? 'no way' : TraceLinkScope.of(context)!('t-1'));
}

void main() {
  late AppLocalizations l10n;
  late DiagnosticsWorld world;

  setUpAll(() async => l10n = await englishCatalogue());
  setUp(() => world = DiagnosticsWorld());
  tearDown(() => world.dispose());

  group('S-142 · "see in the logs" is the operator\'s', () {
    testWidgets('an operator has the way to a trace\'s lines', (WidgetTester tester) async {
      await tester.pumpApp(const OperatorTraceLinks(child: _Probe()), overrides: world.overrides());
      await tester.pumpAndSettle();

      expect(find.text(logsRouteForTrace('t-1')), findsOneWidget);
    });

    testWidgets('anybody else — or a capability that did not come — has none', (
      WidgetTester tester,
    ) async {
      world.logs.capabilitiesAnswer = const LogCapabilities(
        operator: false,
        operatorsConfigured: true,
      );
      await tester.pumpApp(const OperatorTraceLinks(child: _Probe()), overrides: world.overrides());
      await tester.pumpAndSettle();

      expect(find.text('no way'), findsOneWidget);
    });
  });

  group('S-143 · the entry carries a mark while the backend\'s level is raised', () {
    testWidgets('an operator sees it, with a word for a screen reader', (
      WidgetTester tester,
    ) async {
      world.logs.capabilitiesAnswer = LogCapabilities(
        operator: true,
        operatorsConfigured: true,
        level: BackendLevel(
          current: LogLevel.debug,
          configured: LogLevel.info,
          elevatedSince: DateTime.utc(2026),
        ),
      );
      await tester.pumpApp(const DiagnosticsEntryIcon(), overrides: world.overrides());
      await tester.pumpAndSettle();

      expect(tester.widget<Badge>(find.byType(Badge)).isLabelVisible, isTrue);
      expect(find.bySemanticsLabel(l10n.diagnosticsStatusBadgeBackend), findsOneWidget);
    });

    testWidgets('nobody else does, nor anybody at the configured level', (
      WidgetTester tester,
    ) async {
      world.logs.capabilitiesAnswer = const LogCapabilities(
        operator: false,
        operatorsConfigured: true,
        level: BackendLevel(current: LogLevel.debug, configured: LogLevel.info),
      );
      await tester.pumpApp(const DiagnosticsEntryIcon(), overrides: world.overrides());
      await tester.pumpAndSettle();

      expect(tester.widget<Badge>(find.byType(Badge)).isLabelVisible, isFalse);
    });
  });

  test('the address of the logs: what it can read, and nothing it cannot', () {
    expect(
      logFilterFromQuery(<String, String>{
        'level': 'warn',
        'levels': 'error,loud,fatal',
        'module': 'session',
        'op': ' ',
        'traceId': 't',
        'q': 'x !y',
      }),
      const LogFilter(
        level: LogLevel.warn,
        levels: <LogLevel>[LogLevel.error, LogLevel.fatal],
        module: 'session',
        traceId: 't',
        q: 'x !y',
      ),
    );
    expect(logFilterFromQuery(const <String, String>{'level': 'loud'}), const LogFilter());
  });

  test('an extension owns its engine\'s items and its own namespace', () {
    const EngineHealthExtension extension = EngineHealthExtension(engine: 'x');

    expect(
      extension.owns(
        anItem(
          'a',
          engine: const HealthEngine(id: 'x', displayName: 'X'),
        ),
      ),
      isTrue,
    );
    expect(extension.owns(anItem('x.own')), isTrue);
    expect(extension.owns(anItem('b', messageKey: 'engines.x.health.fix')), isTrue);
    expect(extension.owns(anItem('b')), isFalse);
  });

  test('every key the backend sends for a check has its sentence, in both languages', () async {
    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
    const Map<String, String> params = <String, String>{'agent': 'A', 'version': '1'};

    for (final AppLocalizations catalogue in <AppLocalizations>[l10n, pt]) {
      for (final String key in <String>[...checkSentences.keys, ...fixSentences.keys]) {
        final String said =
            checkSentences[key]?.call(catalogue, params) ??
            fixSentences[key]!.call(catalogue, params);
        expect(said, isNotEmpty, reason: key);
        expect(said, isNot(contains('{')), reason: key);
      }
      for (final HealthStatus status in HealthStatus.values) {
        expect(statusText(catalogue, status), isNotEmpty);
      }
      for (final HealthCategory category in HealthCategory.values) {
        expect(
          groupTitle(
            catalogue,
            HealthGroup(id: 'g', category: category, items: const <HealthItem>[]),
          ),
          isNotEmpty,
        );
      }
    }
    expect(fixText(l10n, anItem('a')), isNull);
    expect(fixText(l10n, anItem('a', fixKey: 'diagnostics.fix.nothing')), isNull);
  });

  // S-145: a literal in the screens of the logs or the health would be a sentence nobody translates.
  test('S-145 · no literal sentence in the screens of the logs or the health', () {
    final RegExp literal = RegExp(r'''Text\(\s*'[A-Za-z]''');
    final List<String> offenders = <String>[
      for (final FileSystemEntity file in Directory(
        'lib/features/diagnostics/presentation',
      ).listSync(recursive: true))
        if (file is File &&
            file.path.endsWith('.dart') &&
            literal.hasMatch(file.readAsStringSync()))
          file.path,
      for (final FileSystemEntity file in Directory(
        'lib/engines/claude/diagnostics',
      ).listSync(recursive: true))
        if (file is File &&
            file.path.endsWith('.dart') &&
            literal.hasMatch(file.readAsStringSync()))
          file.path,
    ];

    expect(offenders, isEmpty);
  });
}
