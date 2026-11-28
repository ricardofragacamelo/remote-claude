/// Where a file waits for the share sheet (plan 18, D-53).
///
/// One folder under the app's temporary directory, emptied before each new file: the app that
/// receives a share reads it after the sheet closed, so the file cannot be deleted when the call
/// returns — it is the next share that takes it away. Never more than one file waits.
library;

import 'dart:io';

import 'package:path_provider/path_provider.dart';

/// The folder's name under the temporary directory — the one the Android `FileProvider` serves.
const String shareFolderName = 'share';

/// The folder of files on their way to the share sheet.
class ShareFolder {
  /// [base] is the platform's temporary directory unless a test brings one.
  ShareFolder({Future<Directory> Function()? base}) : _base = base ?? getTemporaryDirectory;

  final Future<Directory> Function() _base;

  /// A path for [name] in the folder, emptied of whatever waited before.
  Future<String> fresh(String name) async {
    final Directory folder = Directory(
      '${(await _base()).path}${Platform.pathSeparator}$shareFolderName',
    );

    if (folder.existsSync()) {
      await folder.delete(recursive: true);
    }
    await folder.create(recursive: true);

    return '${folder.path}${Platform.pathSeparator}${name.split('/').last}';
  }
}
