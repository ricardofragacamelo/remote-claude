# remote-claude — shell integration for fish (plan 12, B-15, D-12).
#
# fish finds this file through XDG_DATA_DIRS and reads it before the user's own config.fish, which
# it still reads as always. It adds the OSC 633 marks, nothing else.
status is-interactive; or exit
set -q __rc_si_loaded; and exit
set -g __rc_si_loaded 1

function __rc_si_escape
    string replace -a -- '\\' '\\\\' $argv[1] | string replace -a -- ';' '\\x3b' | string replace -a -- \n '\\x0a'
end

function __rc_si_preexec --on-event fish_preexec
    printf '\e]633;E;%s\a\e]633;C\a' (__rc_si_escape "$argv")
    set -g __rc_si_ran 1
end

function __rc_si_postexec --on-event fish_postexec
    set -g __rc_si_status $status
end

function __rc_si_prompt --on-event fish_prompt
    if set -q __rc_si_ran
        printf '\e]633;D;%s\a' $__rc_si_status
        set -e __rc_si_ran
    end
    printf '\e]633;P;Cwd=%s\a' (__rc_si_escape "$PWD")
    printf '\e]633;A\a'
end
