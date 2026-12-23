# shellcheck shell=sh
# The callers read the variables that this file sets, and the date method needs whole-number
# division.
# shellcheck disable=SC2034,SC2017
# Shared by backup.sh, offsite.sh and restore-test.sh. POSIX sh, also BusyBox.
#
# A dump is named othertongue-YYYYMMDDTHHMMSSZ.dump.age. The time is UTC. The scripts take
# the date from the name, not from the file system, because a copy can change the file time.

is_dump_name() {
  case "$1" in
    othertongue-[0-9][0-9][0-9][0-9][0-1][0-9][0-3][0-9]T[0-2][0-9][0-5][0-9][0-6][0-9]Z.dump.age) ;;
    *) return 1 ;;
  esac
}

# Prints the names of the dumps in folder $1, oldest first.
list_dumps() {
  for path in "$1"/othertongue-*.dump.age; do
    if [ -f "$path" ] && is_dump_name "${path##*/}"; then
      printf '%s\n' "${path##*/}"
    fi
  done | LC_ALL=C sort
}

# Reads dump name $1. Sets: day (YYYYMMDD), month (YYYYMM), week (a number that is the same
# from Monday to Sunday) and epoch (seconds since 1970). BusyBox `date` and GNU `date` read
# dates in different ways, so this uses arithmetic only.
read_dump_name() {
  stamp=${1#othertongue-}
  stamp=${stamp%Z.dump.age}
  day=${stamp%T*}
  month=${day%??}
  y=${day%????}
  m=${month#????}
  d=${day#??????}
  clock=${stamp#*T}
  hour=${clock%????}
  minute=${clock#??}
  minute=${minute%??}
  second=${clock#????}
  # A leading 0 would make the shell read the number as octal.
  m=${m#0}
  d=${d#0}
  # Days since 1970-01-01 (the "days from civil" method). The year starts in March.
  if [ "$m" -le 2 ]; then y=$((y - 1)); fi
  yoe=$((y % 400))
  doy=$(((153 * ((m + 9) % 12) + 2) / 5 + d - 1))
  days=$((y / 400 * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468))
  # 1970-01-01 was a Thursday.
  week=$(((days + 3) / 7))
  epoch=$((days * 86400 + ${hour#0} * 3600 + ${minute#0} * 60 + ${second#0}))
}
