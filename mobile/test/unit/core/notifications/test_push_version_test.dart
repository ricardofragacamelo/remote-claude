/// The version this build reports is one the backend sends the test notification to
/// (plan 17, B-15 · S-76).
///
/// The backend refuses the test with `appTooOld` below `0.0.2` — the first version that recognises
/// the kind, recorded in docs/plans/17-devices/progress.md — comparing the semver core of the
/// `appVersion`, which the scripts read from `pubspec.yaml`. A build that recognises the kind and
/// reports less would never be sent one.
library;

import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// The first version that recognises the `test` kind.
const List<int> _recognisesTestPush = <int>[0, 0, 2];

/// The `major.minor.patch` of [version], before any `+build` or `-pre`.
List<int> _core(String version) =>
    version.split(RegExp('[+-]')).first.split('.').map(int.parse).toList(growable: false);

bool _atLeast(List<int> version, List<int> minimum) {
  for (int index = 0; index < minimum.length; index += 1) {
    if (version[index] != minimum[index]) {
      return version[index] > minimum[index];
    }
  }

  return true;
}

void main() {
  test('S-76 · this build reports a version at or above the one that recognises the test', () {
    final String? version = RegExp(
      r'^version:\s*(\S+)',
      multiLine: true,
    ).firstMatch(File('pubspec.yaml').readAsStringSync())?.group(1);

    expect(version, isNotNull);
    expect(_atLeast(_core(version!), _recognisesTestPush), isTrue, reason: version);
  });

  test('S-76 · an app from before it — 0.0.1+1 — is below, and is refused the test', () {
    expect(_atLeast(_core('0.0.1+1'), _recognisesTestPush), isFalse);
    expect(_atLeast(_core('0.0.2+2'), _recognisesTestPush), isTrue);
    expect(_atLeast(_core('0.1.0'), _recognisesTestPush), isTrue);
  });
}
