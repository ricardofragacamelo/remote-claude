/// The system's share sheet (plan 18, B-40, B-45, D-53).
///
/// A port, because it is the platform's own sheet, which the `flutter test` does not open. The app
/// hands it a text or a file; where it goes is the person's choice. Copying a link does not exist in
/// the app — there is no address to copy (B-40).
library;

/// How handing something to the sheet went.
sealed class ShareOutcome {
  const ShareOutcome();
}

/// The sheet opened with it.
final class Shared extends ShareOutcome {
  const Shared();
}

/// The system could not open the sheet.
final class ShareFailed extends ShareOutcome {
  const ShareFailed(this.reason);

  /// The platform's own words, for the log — never shown as they are.
  final String reason;
}

/// Hands a text or a file to the system's share sheet. Never throws.
abstract interface class Sharer {
  /// Shares [text], with [subject] where the target takes one.
  Future<ShareOutcome> shareText({required String text, required String subject});

  /// Shares the file at [path] as [name], of [mimeType].
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  });

  /// Writes [content] to a temporary of the app as [name], and shares it.
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  });
}
