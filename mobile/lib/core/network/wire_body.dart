/// Reading a decoded body with a generated reader, without letting a body of another shape throw.
///
/// Every mapper of the app reads the wire this way; one copy is what keeps the mappers from drifting
/// apart (plan 37, B-17 — the duplication gate found the third).
library;

/// Reads [body] with [read], or `null` when it is not a map or not the shape [read] expects — which
/// the repository turns into a failure.
T? readBody<T>(Object? body, T Function(Map<String, Object?> json) read) {
  if (body is! Map<String, Object?>) {
    return null;
  }
  try {
    return read(body);
  } on TypeError {
    return null;
  }
}
