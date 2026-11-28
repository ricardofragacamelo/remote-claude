/// The system's share sheet over the app's own channel, and the folder a file waits in (plan 18,
/// D-53, S-144, S-156).
library;

import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/features/diagnostics/data/engines/channel_sharer.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';

import '../../../../support/fakes/recording_writer.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Directory temp;
  late RecordingWriter recorder;
  late AppLogger logger;
  late List<MethodCall> calls;
  late Object? Function(MethodCall call) answer;
  const MethodChannel channel = MethodChannel(shareChannelName);

  setUp(() {
    temp = Directory.systemTemp.createTempSync('share-');
    recorder = RecordingWriter();
    logger = AppLogger(
      context: const LogContext(appVersion: '0.0.1', platform: 'android'),
      writer: recorder.writer,
    );
    calls = <MethodCall>[];
    answer = (MethodCall _) => 'shared';
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      channel,
      (MethodCall call) async {
        calls.add(call);
        return answer(call);
      },
    );
  });

  tearDown(() async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      channel,
      null,
    );
    temp.deleteSync(recursive: true);
    await logger.dispose();
  });

  ChannelSharer sharer() => ChannelSharer(
    logger: logger,
    folder: ShareFolder(base: () async => temp),
  );

  test('a text goes with its subject, a file with its name and type', () async {
    expect(await sharer().shareText(text: '# r', subject: 'Report'), isA<Shared>());
    expect(calls.last.method, 'text');
    expect(calls.last.arguments, <String, String>{'text': '# r', 'subject': 'Report'});

    await sharer().shareFile(
      path: '/c/share/a.jsonl',
      name: 'a.jsonl',
      mimeType: 'application/x-ndjson',
    );
    expect(calls.last.method, 'file');
    expect(calls.last.arguments, <String, String>{
      'path': '/c/share/a.jsonl',
      'name': 'a.jsonl',
      'type': 'application/x-ndjson',
    });
    // The name and the type reach the log; the text never does.
    expect(recorder.lines.join(), isNot(contains('# r')));
  });

  test('content is written to the share folder first — the one file waiting there', () async {
    await sharer().shareContent(content: '{"a":1}', name: 'old.json', mimeType: 'application/json');
    await sharer().shareContent(
      content: '{"b":2}',
      name: '../report.json',
      mimeType: 'application/json',
    );

    final List<FileSystemEntity> waiting = Directory('${temp.path}/share').listSync();
    expect(waiting, hasLength(1));
    expect(File(waiting.single.path).readAsStringSync(), '{"b":2}');
    expect((calls.last.arguments as Map<Object?, Object?>)['path'], endsWith('report.json'));
  });

  test(
    'a refusal, a strange answer and no channel at all are failures, never exceptions',
    () async {
      answer = (MethodCall _) => throw PlatformException(code: 'SHARE_FAILED', message: 'no');
      expect(await sharer().shareText(text: 't', subject: 's'), isA<ShareFailed>());

      answer = (MethodCall _) => 'maybe';
      expect(
        (await sharer().shareText(text: 't', subject: 's') as ShareFailed).reason,
        contains('maybe'),
      );

      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
        channel,
        null,
      );
      expect(await sharer().shareText(text: 't', subject: 's'), isA<ShareFailed>());
    },
  );
}
