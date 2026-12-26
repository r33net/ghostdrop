#!/bin/sh
# Start script of the ghostdrop image: sets defaults, checks the data folder,
# then runs Apache in the foreground. Extra arguments go to httpd.
set -eu

# Header with the client address, and the proxies that may set it.
# Default: X-Forwarded-For from private networks (a proxy on the same host or
# in the same Docker network). Narrow it to the address of your proxy.
: "${GHOSTDROP_IP_HEADER:=X-Forwarded-For}"
: "${GHOSTDROP_TRUSTED_PROXIES:=10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 127.0.0.0/8 fc00::/7}"
GHOSTDROP_TRUSTED_PROXIES=$(printf '%s' "$GHOSTDROP_TRUSTED_PROXIES" | tr ',' ' ')
export GHOSTDROP_IP_HEADER GHOSTDROP_TRUSTED_PROXIES

data=/var/lib/ghostdrop
owner=$(stat -c %u "$data")
fix_hint() {
    echo "ghostdrop: $data belongs to uid $owner, but must belong to uid $(id -u apache) (user apache)." >&2
    echo "ghostdrop: $1" >&2
    echo "ghostdrop: fix it on the host: chown -R $(id -u apache):$(id -g apache) <folder>; chmod 700 <folder>" >&2
    exit 1
}
if [ "$owner" != "$(id -u apache)" ]; then
    # Without CAP_DAC_READ_SEARCH root cannot look into a folder that belongs
    # to someone else and is closed to others; then we cannot tell if it holds data.
    entries=$(ls -A "$data" 2>/dev/null) || fix_hint "it cannot be read, so it is not taken over."
    [ -z "$entries" ] || fix_hint "it is not empty, so it is not taken over."
    # chmod before chown: once the folder belongs to apache, root may no longer
    # change its mode (no CAP_FOWNER). It fails for folders of other users too.
    chmod 700 "$data" 2>/dev/null \
        || echo "ghostdrop: note: could not set the mode of $data to 700, set it on the host." >&2
    chown apache:apache "$data" 2>/dev/null || fix_hint "it could not be taken over (CAP_CHOWN missing?)."
    echo "ghostdrop: empty data folder handed to user apache (uid $(id -u apache))" >&2
fi

# A typo must not turn a limit off: PHP reads any other text as 0.
for name in MAX_TEXT_BYTES POW_BITS RATE_WRITE RATE_READ RATE_CHAT RECEIPT_DAYS; do
    eval "value=\${GHOSTDROP_$name:-}"
    case $value in
        *[!0-9]*) echo "ghostdrop: GHOSTDROP_$name must be a whole number, not \"$value\"." >&2; exit 1 ;;
    esac
done

exec httpd -D FOREGROUND "$@"
