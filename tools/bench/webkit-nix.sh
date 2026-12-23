#!/bin/sh
# Safari's engine without cdn.playwright.dev (blocked in the cloud environment): the same Playwright WebKit from Nix's official cache.
#   export WEBKIT=$(sh webkit-nix.sh) ENGINE=webkit      then run the bench as usual
# Takes a few seconds the first time. Prints the path of a small launcher script.
set -e
[ -z "$NIX_SSL_CERT_FILE" ] && [ -f "$HOME/.ccr/ca-bundle.crt" ] && export NIX_SSL_CERT_FILE="$HOME/.ccr/ca-bundle.crt"
get() { nix build --max-jobs 0 --extra-experimental-features 'nix-command flakes' --impure --no-link --print-out-paths \
  --expr "with import (fetchTarball \"https://channels.nixos.org/nixos-unstable/nixexprs.tar.xz\") {}; $1" | head -1; }
W=$(get playwright-driver.components.webkit); M=$(get mesa)
[ -x "$W/pw_run.sh" ] && [ -d "$M/lib/dri" ] || { echo "webkit-nix: could not get WebKit or Mesa from the Nix cache" >&2; exit 1; }
L="${TMPDIR:-/tmp}/playback-webkit.sh"
# LP_NATIVE_VECTOR_WIDTH: Mesa's software renderer segfaults on some pages with wide vectors, which looks like a page crash (History did, Dec 23)
cat > "$L" <<S
#!/bin/sh
export __EGL_VENDOR_LIBRARY_DIRS=$M/share/glvnd/egl_vendor.d LIBGL_DRIVERS_PATH=$M/lib/dri GBM_BACKENDS_PATH=$M/lib/gbm LIBGL_ALWAYS_SOFTWARE=1 LP_NATIVE_VECTOR_WIDTH=128
exec $W/pw_run.sh "\$@"
S
chmod +x "$L"; echo "$L"
