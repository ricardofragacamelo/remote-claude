/// [Sharer] over the app's own channel, `remote_claude/share` (plan 18, D-53) — in the mould of
/// `remote_claude/save`: a method channel with the product's name, and the system's sheet on the
/// other side. Both edges are logged: the name and the type, never the content.
library;

import 'dart:io';

import 'package:flutter/services.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';

/// The channel's name, the same on both platforms.
const String shareChannelName = 'remote_claude/share';

/// [Sharer] by method channel.
class ChannelSharer implements Sharer {
  const ChannelSharer({
    required this._logger,
    required this._folder,
    this._channel = const MethodChannel(shareChannelName),
  });

  final AppLogger _logger;
  final ShareFolder _folder;
  final MethodChannel _channel;

  @override
  Future<ShareOutcome> shareText({required String text, required String subject}) =>
      _ask('text', <String, String>{'text': text, 'subject': subject}, name: subject);

  @override
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  }) => _ask('file', <String, String>{'path': path, 'name': name, 'type': mimeType}, name: name);

  @override
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  }) async {
    final String path = await _folder.fresh(name);
    await File(path).writeAsString(content);
    return shareFile(path: path, name: name, mimeType: mimeType);
  }

  Future<ShareOutcome> _ask(
    String method,
    Map<String, String> arguments, {
    required String name,
  }) async {
    _logger.debug(
      'handing to the share sheet',
      op: LogOp.diagnosticsShare,
      fields: <String, Object?>{'method': method, 'name': name, 'type': arguments['type']},
    );
    final ShareOutcome outcome = await _invoke(method, arguments);
    _logger.debug(
      'the share sheet answered',
      op: LogOp.diagnosticsShare,
      fields: <String, Object?>{
        'outcome': outcome.runtimeType.toString(),
        if (outcome case ShareFailed(:final String reason)) 'reason': reason,
      },
    );
    return outcome;
  }

  Future<ShareOutcome> _invoke(String method, Map<String, String> arguments) async {
    try {
      final String? answer = await _channel.invokeMethod<String>(method, arguments);
      return answer == 'shared' ? const Shared() : ShareFailed('unexpected answer: $answer');
    } on PlatformException catch (error) {
      return ShareFailed('${error.code}: ${error.message ?? ''}');
    } on MissingPluginException {
      return const ShareFailed('no share channel on this platform');
    }
  }
}
