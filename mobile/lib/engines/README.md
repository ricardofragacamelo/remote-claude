# Engine extensions of the app

What only one coding agent has, one folder per engine (`engines/<engine>/`), as in the backend and the
web ([ADR-025](../../../docs/architecture/shared/00-decisions.md#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)).

What the app had of Claude as interpretation moved to the backend (plan 28, D-15). What is left here
are the pieces only one engine offers, plugged into a core screen through a registry, never imported
by it: `claude/usage/` (the plan usage) and `claude/diagnostics/` (the probe on the health screen,
plan 18, D-55). The rules of `analysis_options.yaml` hold — the core never imports this folder, and
one extension never imports another — and `lib/app/engines/registration.dart` is the one file that
may.
