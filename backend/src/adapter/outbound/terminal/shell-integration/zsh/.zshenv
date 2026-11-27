# remote-claude — shell integration for zsh (plan 12, B-15, D-12).
#
# zsh is started with ZDOTDIR pointing here: each of these files reads the user's own file of the
# same name from their home first, and .zshrc then adds the OSC 633 marks. ZDOTDIR goes back to the
# user's once the startup is over, so a zsh opened inside this one is plain.
__rc_si_zdotdir="$ZDOTDIR"
ZDOTDIR="$HOME"
[[ -r "$ZDOTDIR/.zshenv" ]] && source "$ZDOTDIR/.zshenv"
__rc_si_user_zdotdir="$ZDOTDIR"
ZDOTDIR="$__rc_si_zdotdir"
