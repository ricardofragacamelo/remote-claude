/// The system's way out of the app, recorded — or refusing, as a phone with no browser does.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:plugin_platform_interface/plugin_platform_interface.dart';
import 'package:url_launcher_platform_interface/link.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

/// What one launch does: answers whether it opened, or throws.
typedef LaunchAnswer = Future<bool> Function();

class RecordingLauncher extends Fake
    with MockPlatformInterfaceMixin
    implements UrlLauncherPlatform {
  RecordingLauncher({this.answer});

  /// Absent, every address opens.
  LaunchAnswer? answer;

  final List<String> launched = <String>[];

  /// How each address was opened — outside the app, always.
  final List<PreferredLaunchMode> modes = <PreferredLaunchMode>[];

  @override
  LinkDelegate? get linkDelegate => null;

  @override
  Future<bool> launchUrl(String url, LaunchOptions options) async {
    launched.add(url);
    modes.add(options.mode);
    return await answer?.call() ?? true;
  }

  @override
  Future<bool> canLaunch(String url) async => true;
}
