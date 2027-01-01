#!/usr/bin/env bash
# Cover Builder for BookStack: installer
#
# Finds BookStack installs on this machine (Docker containers and bare-metal folders),
# asks which to use, makes sure a theme is enabled, and installs or updates the module with
# BookStack's own `bookstack:install-module` command.
#
#   bash install.sh                  interactive install or update
#   bash install.sh --version v1.4.3 install a specific release
#   bash install.sh --zip ./file.zip install from a local zip
#   bash install.sh --uninstall      remove the module (keeps templates and saved designs)
#   bash install.sh --dry-run        show what would happen, change nothing
#   bash install.sh --yes            don't ask for confirmation (still lists what it does)
#
# https://github.com/Nerdy-Technician/bookstack-cover-builder
set -euo pipefail

REPO="Nerdy-Technician/bookstack-cover-builder"
MODULE_NAME="Cover Builder"
VERSION=""
LOCAL_ZIP=""
MODE="install"
DRY_RUN=false
ASSUME_YES=false

# ---------- output helpers ----------
if [[ -t 1 ]]; then
  B=$'\e[1m'; DIM=$'\e[2m'; RED=$'\e[31m'; GRN=$'\e[32m'; YEL=$'\e[33m'; BLU=$'\e[34m'; R=$'\e[0m'
else
  B=""; DIM=""; RED=""; GRN=""; YEL=""; BLU=""; R=""
fi
say()  { printf '%s\n' "$*"; }
info() { printf '%s==>%s %s\n' "$BLU" "$R" "$*"; }
ok()   { printf '%s✓%s %s\n' "$GRN" "$R" "$*"; }
warn() { printf '%s!%s %s\n' "$YEL" "$R" "$*" >&2; }
die()  { printf '%sError:%s %s\n' "$RED" "$R" "$*" >&2; exit 1; }

# Read answers from the terminal, so `curl ... | bash` still works interactively
TTY=/dev/tty
ask() { # ask "question" default -> echoes answer
  local q=$1 def=${2:-} ans=""
  if [[ ! -r $TTY ]]; then printf '%s' "$def"; return; fi
  printf '%s%s%s ' "$B" "$q" "$R" > "$TTY"
  IFS= read -r ans < "$TTY" || true
  printf '%s' "${ans:-$def}"
}
confirm() { # confirm "question" -> 0 for yes
  $ASSUME_YES && return 0
  local a; a=$(ask "$1 [y/N]" "n")
  [[ $a =~ ^[Yy] ]]
}
run() { # run a command, or just print it in dry-run mode
  if $DRY_RUN; then printf '%s[dry-run]%s %s\n' "$DIM" "$R" "$*"; else "$@"; fi
}

usage() {
  cat <<'HELP'
Cover Builder for BookStack: installer

Finds BookStack installs on this machine (Docker containers and bare-metal folders),
asks which to use, makes sure a theme is enabled, and installs or updates the module.

Usage: install.sh [options]
  --version TAG   install a specific release (default: latest), e.g. v1.4.3
  --zip PATH      install from a local module zip
  --uninstall     remove the module (templates and saved designs are kept)
  --dry-run       show what would happen without changing anything
  --yes, -y       don't ask for confirmation
  -h, --help      show this help
HELP
  exit 0
}

while [[ $# -gt 0 ]]; do
  case $1 in
    --version) VERSION=${2:?--version needs a tag like v1.4.3}; shift 2 ;;
    --zip) LOCAL_ZIP=${2:?--zip needs a path}; shift 2 ;;
    --uninstall) MODE="uninstall"; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --yes|-y) ASSUME_YES=true; shift ;;
    -h|--help) usage ;;
    *) die "Unknown option: $1 (see --help)" ;;
  esac
done

have() { command -v "$1" >/dev/null 2>&1; }

# ---------- discovery ----------
# Each target: TYPE|ID|APPDIR|LABEL   (TYPE docker: ID = container name; TYPE local: ID = path)
TARGETS=()

docker_ok() { have docker && docker info >/dev/null 2>&1; }

find_docker() {
  docker_ok || return 0
  local name image dir
  while IFS=$'\t' read -r name image; do
    [[ -z $name ]] && continue
    dir=$(docker exec "$name" sh -c 'for d in /app/www /var/www/bookstack /var/www/html /var/www; do [ -f "$d/artisan" ] && grep -qi bookstack "$d/composer.json" 2>/dev/null && { echo "$d"; exit; }; done' 2>/dev/null || true)
    [[ -n $dir ]] && TARGETS+=("docker|$name|$dir|$image")
  done < <(docker ps --format '{{.Names}}\t{{.Image}}' | grep -i bookstack || true)
}

find_local() {
  local seen=" " d
  local candidates=(/var/www/bookstack /var/www/BookStack /var/www/html /var/www/html/bookstack /srv/bookstack /srv/www/bookstack /opt/bookstack /usr/share/nginx/bookstack)
  while IFS= read -r d; do candidates+=("$(dirname "$d")"); done < <(find /var/www /srv /opt -maxdepth 3 -name artisan -type f 2>/dev/null || true)
  for d in "${candidates[@]}"; do
    d=$(cd "$d" 2>/dev/null && pwd -P) || continue
    [[ $seen == *" $d "* ]] && continue
    seen+="$d "
    [[ -f $d/artisan && -f $d/composer.json ]] && grep -qi bookstack "$d/composer.json" && TARGETS+=("local|$d|$d|bare metal")
  done
}

# Run a command in a target's BookStack folder as the web user
t_exec() { # t_exec TYPE ID APPDIR USER cmd...
  local type=$1 id=$2 dir=$3 user=$4; shift 4
  if [[ $type == docker ]]; then
    docker exec -u "$user" -w "$dir" "$id" "$@"
  elif [[ $(id -un) == "$user" ]]; then
    (cd "$dir" && "$@")
  elif [[ $EUID -eq 0 ]]; then
    (cd "$dir" && runuser -u "$user" -- "$@")
  else
    (cd "$dir" && sudo -u "$user" "$@")
  fi
}
t_sh() { local type=$1 id=$2 dir=$3 user=$4; shift 4; t_exec "$type" "$id" "$dir" "$user" sh -c "$*"; }

web_user() { # the owner of the themes folder (or the app folder), i.e. who BookStack runs as
  local type=$1 id=$2 dir=$3 u
  if [[ $type == docker ]]; then
    u=$(docker exec "$id" sh -c "stat -L -c %U '$dir/themes' 2>/dev/null || stat -c %U '$dir/storage' 2>/dev/null || echo root")
    # linuxserver.io images run BookStack as "abc"
    if docker exec "$id" id abc >/dev/null 2>&1; then u=abc; fi
  else
    u=$(stat -L -c %U "$dir/storage" 2>/dev/null || stat -c %U "$dir" 2>/dev/null || id -un)
  fi
  printf '%s' "${u:-root}"
}

describe() { # fills globals for a target: T_TYPE T_ID T_DIR T_USER T_VER T_THEME T_ENV T_MODS
  IFS='|' read -r T_TYPE T_ID T_DIR T_EXTRA <<<"$1"
  T_USER=$(web_user "$T_TYPE" "$T_ID" "$T_DIR")
  T_VER=$(t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" "cat version 2>/dev/null" || true)
  # shellcheck disable=SC2016 # expanded by the remote shell
  T_THEME=$(t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" 'printenv APP_THEME 2>/dev/null || sed -n "s/^APP_THEME=//p" .env 2>/dev/null | tail -n1 | tr -d "\" \r"' || true)
  T_MODS=$(t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" "php artisan list --raw 2>/dev/null | grep -c '^bookstack:install-module'" || true)
}

label_text() { # uses the globals set by describe
  local where
  if [[ $T_TYPE == docker ]]; then where="Docker container ${B}$T_ID${R} ${DIM}($T_EXTRA)${R}"; else where="Bare metal ${B}$T_DIR${R}"; fi
  printf '%s  %sBookStack %s, theme: %s%s' "$where" "$DIM" "${T_VER:-unknown}" "${T_THEME:-none}" "$R"
}

# ---------- module zip ----------
ZIP=""
fetch_zip() {
  [[ -n $ZIP ]] && return
  if [[ -n $LOCAL_ZIP ]]; then
    [[ -f $LOCAL_ZIP ]] || die "Zip not found: $LOCAL_ZIP"
    ZIP=$(cd "$(dirname "$LOCAL_ZIP")" && pwd -P)/$(basename "$LOCAL_ZIP")
    return
  fi
  local dl
  if have curl; then dl="curl -fsSL"; elif have wget; then dl="wget -qO-"; else die "Install curl or wget"; fi
  if [[ -z $VERSION ]]; then
    VERSION=$($dl "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n1)
    [[ -n $VERSION ]] || die "Couldn't find the latest release. Use --version or --zip."
  fi
  ZIP=$(mktemp "${TMPDIR:-/tmp}/cover-builder-XXXXXX.zip")
  trap 'rm -f "$ZIP"' EXIT
  info "Downloading $MODULE_NAME $VERSION"
  # prefer the release's zip asset, fall back to the tag's source zip
  $dl "https://github.com/$REPO/releases/download/$VERSION/cover-builder-$VERSION.zip" > "$ZIP" 2>/dev/null \
    || $dl "https://github.com/$REPO/archive/refs/tags/$VERSION.zip" > "$ZIP" \
    || die "Download failed for $VERSION"
  [[ -s $ZIP ]] || die "Downloaded file is empty"
  ok "Downloaded $(du -h "$ZIP" | cut -f1)"
}

# ---------- per-target actions ----------
existing_modules() { # prints module folder paths of installed Cover Builder copies
  [[ -n $T_THEME ]] || return 0
  t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" \
    "for f in themes/$T_THEME/modules/*/bookstack-module.json; do [ -f \"\$f\" ] && grep -q '\"$MODULE_NAME\"' \"\$f\" && dirname \"\$f\"; done; true"
}

ensure_theme() {
  [[ -n $T_THEME ]] && return 0
  warn "No BookStack theme is enabled here. Modules need one."
  local has_env
  has_env=$(t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" "[ -w .env ] && echo yes || true")
  if [[ $has_env != yes ]]; then
    say "  Add ${B}APP_THEME=custom${R} to this BookStack's environment (e.g. your docker-compose file),"
    say "  restart it, then run this installer again."
    return 1
  fi
  if confirm "  Create a theme folder 'custom' and set APP_THEME=custom in .env?"; then
    run t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" "mkdir -p themes/custom && printf '\nAPP_THEME=custom\n' >> .env"
    T_THEME=custom
    ok "Theme 'custom' enabled"
  else
    return 1
  fi
}

backup_and_remove() { # backup_and_remove folder...
  local stamp; stamp=$(date +%Y%m%d-%H%M%S)
  local out="./cover-builder-backup-${T_ID//\//_}-$stamp.tar.gz"
  out=${out//|/_}
  info "Backing up the current module to $out"
  if ! $DRY_RUN; then
    t_exec "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" tar czf - "$@" > "$out"
  else
    printf '%s[dry-run]%s tar czf %s %s\n' "$DIM" "$R" "$out" "$*"
  fi
  run t_exec "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" rm -rf "$@"
}

install_to() {
  say ""
  describe "$1"; say "$(label_text)"
  [[ ${T_MODS:-0} -ge 1 ]] || { warn "This BookStack is too old for theme modules (needs a version with bookstack:install-module). Skipping."; return 0; }
  ensure_theme || { warn "Skipped."; return 0; }

  local current; mapfile -t current < <(existing_modules)
  if [[ ${#current[@]} -gt 0 && -n ${current[0]} ]]; then
    local cur_ver
    cur_ver=$(t_sh "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" "sed -n 's/.*\"version\": *\"\\([^\"]*\\)\".*/\\1/p' '${current[0]}/bookstack-module.json'" || true)
    say "  Installed now: $MODULE_NAME ${cur_ver:-?} in ${current[*]}"
    confirm "  Replace it with ${VERSION:-the new version}? (templates and saved designs are kept)" || { say "  Left as is."; return 0; }
    backup_and_remove "${current[@]}"
  else
    confirm "  Install $MODULE_NAME ${VERSION:-} here?" || { say "  Skipped."; return 0; }
  fi

  local remote_zip=$ZIP
  if [[ $T_TYPE == docker ]]; then
    remote_zip="/tmp/cover-builder-install.zip"
    run docker cp "$ZIP" "$T_ID:$remote_zip"
    run docker exec "$T_ID" chmod 644 "$remote_zip"
  elif [[ $(id -un) != "$T_USER" ]]; then
    chmod 644 "$ZIP"
  fi
  # Local file + theme already set up => no prompts, so run non-interactively
  run t_exec "$T_TYPE" "$T_ID" "$T_DIR" "$T_USER" php artisan bookstack:install-module "$remote_zip" --no-interaction
  [[ $T_TYPE == docker ]] && run docker exec "$T_ID" rm -f "$remote_zip"
  $DRY_RUN || ok "Installed. Open BookStack and look for ${B}Covers${R} in the header."
}

uninstall_from() {
  say ""
  describe "$1"; say "$(label_text)"
  local current; mapfile -t current < <(existing_modules)
  if [[ ${#current[@]} -eq 0 || -z ${current[0]:-} ]]; then say "  $MODULE_NAME isn't installed here."; return 0; fi
  say "  Found: ${current[*]}"
  confirm "  Remove it? (covers you saved stay on your books)" || { say "  Left as is."; return 0; }
  backup_and_remove "${current[@]}"
  $DRY_RUN || ok "Removed. Templates and saved designs remain in themes/$T_THEME/cover-builder-data/"
}

# ---------- main ----------
say "${B}Cover Builder for BookStack${R}: $([[ $MODE == install ]] && echo installer || echo uninstaller)"
$DRY_RUN && warn "Dry run: nothing will be changed."

info "Looking for BookStack installs"
find_docker
find_local

if [[ ${#TARGETS[@]} -eq 0 ]]; then
  warn "No BookStack found automatically."
  if docker_ok; then say "  Docker is available but no running container looks like BookStack."; fi
  manual=$(ask "Enter a Docker container name or a BookStack folder path (or press Enter to quit):" "")
  [[ -z $manual ]] && exit 1
  if [[ -d $manual ]]; then TARGETS+=("local|$(cd "$manual" && pwd -P)|$(cd "$manual" && pwd -P)|bare metal")
  elif docker_ok && docker inspect "$manual" >/dev/null 2>&1; then
    dir=$(docker exec "$manual" sh -c 'for d in /app/www /var/www/bookstack /var/www/html /var/www; do [ -f "$d/artisan" ] && { echo "$d"; exit; }; done' || true)
    [[ -n $dir ]] || die "No BookStack found in container $manual"
    TARGETS+=("docker|$manual|$dir|$(docker inspect -f '{{.Config.Image}}' "$manual")")
  else die "Not a folder or a running container: $manual"; fi
fi

say ""
say "${B}Found:${R}"
for i in "${!TARGETS[@]}"; do describe "${TARGETS[$i]}"; say "  $((i + 1))) $(label_text)"; done
say ""

if [[ ${#TARGETS[@]} -eq 1 ]]; then
  picks="1"
  confirm "Use this one?" || exit 0
else
  picks=$(ask "Which ones? Numbers separated by commas, 'a' for all, or 'q' to quit:" "q")
  [[ $picks =~ ^[Qq]?$ ]] && exit 0
  [[ $picks =~ ^[Aa]$ ]] && picks=$(seq -s, 1 ${#TARGETS[@]})
fi

SELECTED=()
IFS=',' read -ra nums <<<"${picks// /}"
for n in "${nums[@]}"; do
  [[ $n =~ ^[0-9]+$ && $n -ge 1 && $n -le ${#TARGETS[@]} ]] || die "Not a valid choice: $n"
  SELECTED+=("${TARGETS[$((n - 1))]}")
done

[[ $MODE == install ]] && fetch_zip
for t in "${SELECTED[@]}"; do
  if [[ $MODE == install ]]; then install_to "$t"; else uninstall_from "$t"; fi
done
say ""
ok "Done."
