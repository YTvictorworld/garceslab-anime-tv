#!/usr/bin/env bash
# CPU and memory of the TV app on a real LG webOS TV (refactor plan §5.5, step T-13 a).
#
# Reads /proc on the TV twice, N seconds apart (3 by default), and prints, for each
# WebAppMgr renderer process: its RSS and its CPU over the window (percent of all the TV's
# CPUs, like busybox top), plus the TV's free/available memory and swap in use. One window
# at rest, then (with --action) a second window while you do the action on the TV.
#
#   tools/tv-perf.sh --device tv --label home-rest
#   tools/tv-perf.sh --device tv --label tab-switch --action "switch Anime -> Schedule -> Discover"
#   tools/tv-perf.sh --ssh root@192.0.2.10 --label home-rest --out perf.tsv
#   tools/tv-perf.sh --parse snapshot.txt          # offline: parse a saved snapshot (tests)
#
# Options:
#   --device NAME   ares-novacom device name (ares-setup-device), the developer-mode shell
#   --ssh TARGET    ssh target instead (a TV with root ssh); one of --device/--ssh is needed
#   --app-id ID     the app to look for in the renderers' command lines (default: the GA Test
#                   app, app.garceslab.anime.test). When no renderer names it, all are shown.
#   --seconds N     window length (default 3)
#   --label TEXT    names the measurement in the output
#   --action TEXT   after the rest window, asks you to do TEXT on the TV and measures again
#   --out FILE      also appends the result lines (tab-separated) to FILE
#   --save FILE     also keeps the raw snapshot text (for --parse later)
#   --parse FILE    parses a saved snapshot instead of asking a TV
#   --local         runs the TV's command on this computer instead (checks the script itself)
#   --print-remote  prints the command that runs on the TV, and stops
#
# How to run it on GA Test and record the baseline: docs/development/testing-on-tv.md,
# "Measuring CPU and memory". Never point it at a TV you are not allowed to use.
set -euo pipefail

device="" ssh_target="" app_id="app.garceslab.anime.test" seconds=3 label="measure"
action="" out="" save="" parse="" local=0 print_remote=0

usage() { sed -n '2,29p' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
    case "$1" in
        --device) device="$2"; shift 2 ;;
        --ssh) ssh_target="$2"; shift 2 ;;
        --app-id) app_id="$2"; shift 2 ;;
        --seconds) seconds="$2"; shift 2 ;;
        --label) label="$2"; shift 2 ;;
        --action) action="$2"; shift 2 ;;
        --out) out="$2"; shift 2 ;;
        --save) save="$2"; shift 2 ;;
        --parse) parse="$2"; shift 2 ;;
        --local) local=1; shift ;;
        --print-remote) print_remote=1; shift ;;
        -h|--help) usage; exit 0 ;;
        *) echo "tv-perf: unknown option $1" >&2; usage >&2; exit 2 ;;
    esac
done

case "$seconds" in ''|*[!0-9]*) echo "tv-perf: --seconds must be a whole number" >&2; exit 2 ;; esac

# The command that runs on the TV (busybox sh): two snapshots of /proc, $1 seconds apart.
# Renderers: processes whose command line has --type=renderer (WebAppMgr's Chromium).
remote_script() {
    cat <<EOF
snap() {
    echo "=== \$1"
    echo "--- meminfo"; cat /proc/meminfo
    echo "--- stat"; head -n 1 /proc/stat
    for d in /proc/[0-9]*; do
        [ -r "\$d/cmdline" ] || continue
        cmd=\$(tr '\\0' ' ' < "\$d/cmdline" 2>/dev/null) || continue
        case "\$cmd" in *--type=renderer*) ;; *) continue ;; esac
        echo "--- pid \${d#/proc/}"
        echo "cmdline: \$cmd"
        cat "\$d/stat" 2>/dev/null
        grep '^VmRSS:' "\$d/status" 2>/dev/null
    done
}
snap T0
sleep $seconds
snap T1
EOF
}

take_snapshot() {
    if [ "$local" = 1 ]; then
        remote_script | sh
    elif [ -n "$device" ]; then
        command -v ares-novacom >/dev/null || { echo "tv-perf: ares-novacom not found (webOS CLI)" >&2; exit 2; }
        ares-novacom --device "$device" --run "$(remote_script)"
    elif [ -n "$ssh_target" ]; then
        remote_script | ssh "$ssh_target" sh
    else
        echo "tv-perf: give --device NAME or --ssh TARGET (or --parse FILE)" >&2
        exit 2
    fi
}

# Parses a snapshot (stdin) into tab-separated lines:
#   label  pid  rss_kb  cpu_percent  app_match  mem_free_kb  mem_available_kb  swap_used_kb
# app_match is "yes" for a renderer whose command line names the app id. Without any match,
# every renderer is printed (app_match "no"); with matches, only those.
parse_snapshot() {
    awk -v label="$label" -v app="$app_id" '
        /^=== / { snap = $2; section = ""; next }
        /^--- meminfo/ { section = "mem"; next }
        /^--- stat/ { section = "stat"; next }
        /^--- pid / { section = "pid"; pid = $3; seen[pid] = 1; next }
        section == "mem" {
            key = $1; sub(":", "", key)
            mem[snap, key] = $2
            next
        }
        section == "stat" && $1 == "cpu" {
            total = 0
            for (i = 2; i <= NF; i++) total += $i
            jiffies[snap] = total
            next
        }
        section == "pid" && /^cmdline: / {
            if (index($0, app) > 0) match_app[pid] = 1
            next
        }
        section == "pid" && /^VmRSS:/ { rss[snap, pid] = $2; next }
        section == "pid" && /^[0-9]+ \(/ {
            line = $0
            sub(/^.*\) /, "", line)          # drop "pid (comm) ": comm may hold spaces
            n = split(line, f, " ")
            # f[1] is the state; utime and stime are the 14th and 15th fields of stat.
            cpu[snap, pid] = f[12] + f[13]
            next
        }
        END {
            dt = jiffies["T1"] - jiffies["T0"]
            free = mem["T1", "MemFree"]
            avail = mem["T1", "MemAvailable"]; if (avail == "") avail = "-"
            swap = mem["T1", "SwapTotal"] - mem["T1", "SwapFree"]
            any = 0
            for (p in match_app) any = 1
            printed = 0
            for (p in seen) {
                if (!(("T0", p) in cpu) || !(("T1", p) in cpu)) continue
                if (any && !(p in match_app)) continue
                pct = dt > 0 ? 100 * (cpu["T1", p] - cpu["T0", p]) / dt : 0
                printf "%s\t%s\t%s\t%.1f\t%s\t%s\t%s\t%s\n", label, p, rss["T1", p], pct, (p in match_app) ? "yes" : "no", free, avail, swap
                printed++
            }
            if (printed == 0) printf "%s\t-\t-\t-\tno\t%s\t%s\t%s\n", label, free, avail, swap
        }
    '
}

header() { printf "label\tpid\trss_kb\tcpu_percent\tapp_match\tmem_free_kb\tmem_available_kb\tswap_used_kb\n"; }

report() {
    local text="$1"
    local lines
    lines="$(printf '%s\n' "$text" | parse_snapshot | sort -t "$(printf '\t')" -k3,3nr)"
    printf '%s\n' "$lines"
    if [ -n "$out" ]; then
        [ -s "$out" ] || header > "$out"
        printf '%s\n' "$lines" >> "$out"
    fi
    if [ -n "$save" ]; then printf '%s\n' "$text" >> "$save"; fi
}

if [ "$print_remote" = 1 ]; then
    remote_script
    exit 0
fi

if [ -n "$parse" ]; then
    header
    report "$(cat "$parse")"
    exit 0
fi

if [ "$local" != 1 ] && [ -z "$device" ] && [ -z "$ssh_target" ]; then
    echo "tv-perf: give --device NAME or --ssh TARGET (or --parse FILE)" >&2
    exit 2
fi

# A failed TV command inside $(...) wouldn't stop the script, so keep it in a variable first.
snapshot() { local text; text="$(take_snapshot)" || exit 1; printf '%s\n' "$text"; }

header
echo "# $label: at rest, ${seconds} s (don't touch the remote)" >&2
rest="$(snapshot)" || exit 1
report "$rest"
if [ -n "$action" ]; then
    echo "# Press Enter, then at once: $action (measuring ${seconds} s)" >&2
    read -r _
    label="$label-action"
    during="$(snapshot)" || exit 1
    report "$during"
fi
