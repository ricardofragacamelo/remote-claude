/// What one engine's extension brings to the health screen (plan 18, B-45, D-17, D-55): the action
/// an operator may take on that engine's group — the active probe of an agent —, the titles of the
/// checks only that engine has, the sentences of its own keys, and its part of the help.
///
/// The screen reads this registry and never imports `engines/` (ADR-025); the extension registers
/// itself from `app/engines/registration.dart`, the one file of the app that may — the web's
/// `engineHealthExtensions` (D-46), in Dart.
library;

import 'package:flutter/widgets.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// One engine's part of the health screen.
class EngineHealthExtension {
  const EngineHealthExtension({
    required this.engine,
    this.action,
    this.title,
    this.translate,
    this.help,
  });

  /// The engine's id, as `GET /engines` and the items name it.
  final String engine;

  /// Shown in the engine's group, to an operator only — the backend refuses anybody else anyway.
  final WidgetBuilder? action;

  /// The title of a check only this engine has, by its id — `null` for one it does not know.
  final String? Function(AppLocalizations l10n, String checkId)? title;

  /// A key of this engine's namespace, translated with [params] — `null` for one it does not know.
  final String? Function(AppLocalizations l10n, String key, Map<String, String> params)? translate;

  /// Its part of the help: a heading and a body.
  final (String, String) Function(AppLocalizations l10n)? help;

  /// Whether [item] is this engine's — by its engine, or by an id of its own namespace.
  bool owns(HealthItem item) =>
      item.engine?.id == engine ||
      item.id.startsWith('$engine.') ||
      item.messageKey.startsWith('engines.$engine.');
}

/// The extensions on the health screen, by engine. Filled once, before the first frame.
final Map<String, EngineHealthExtension> engineHealthExtensions = <String, EngineHealthExtension>{};

/// Puts [extension] on the health screen — the one way in, called by the app's composition.
void registerEngineHealth(EngineHealthExtension extension) =>
    engineHealthExtensions[extension.engine] = extension;
