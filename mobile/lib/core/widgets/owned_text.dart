/// A text field's controller a state owns: made from what it starts with, disposed with the state.
library;

import 'package:flutter/widgets.dart';

/// Gives a [State] the controller of one text field — [initialText] at first —, and disposes it
/// with the state, so a dialog or a sheet never leaves it to the route that closes it.
mixin OwnedText<T extends StatefulWidget> on State<T> {
  /// What the field starts with.
  String get initialText => '';

  late final TextEditingController text = TextEditingController(text: initialText);

  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }
}
