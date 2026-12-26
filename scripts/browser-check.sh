#!/usr/bin/env bash
# Creator Video Kit: can Remotion's hidden browser start here?
#   bash kit/browser-check.sh        (run it in the project folder, after npm install)
# On a Mac there is nothing to do. On Linux (the workspace a Claude chat runs commands in) the browser
# often lacks a few system libraries. This finds which, fetches only those into the project folder
# without admin rights, and writes kit-env.json so the kit's other scripts pick them up.
set -u
case "$(uname -s)" in Darwin) echo "KIT browser ok (macOS, nothing to check)"; exit 0;; esac

# The binary is "chrome-headless-shell" on most systems and "headless_shell" on Linux arm64.
find_shell() { find node_modules/.remotion -type f \( -name 'chrome-headless-shell' -o -name 'headless_shell' \) 2>/dev/null | head -1; }
BIN="$(find_shell)"
if [ -z "$BIN" ]; then npx remotion browser ensure >/dev/null 2>&1; BIN="$(find_shell)"; fi
if [ -z "$BIN" ]; then echo "KIT no hidden browser in this folder. Run: npx remotion browser ensure"; exit 3; fi

LIBDIR="$PWD/.kit-libs"; ROOT="$LIBDIR/root"
libpath() { [ -d "$ROOT" ] && find "$ROOT" \( -type f -o -type l \) -name '*.so*' -exec dirname {} \; 2>/dev/null | sort -u | paste -sd: -; }
missing() {
  local lp; lp="$(libpath)"
  { LD_LIBRARY_PATH="$lp:${LD_LIBRARY_PATH:-}" ldd "$BIN" 2>/dev/null
    [ -d "$ROOT" ] && find "$ROOT" -type f -name '*.so*' 2>/dev/null | while read -r f; do LD_LIBRARY_PATH="$lp:${LD_LIBRARY_PATH:-}" ldd "$f" 2>/dev/null; done
  } | awk '/not found/{print $1}' | sort -u
}
declare -A PKG=(
  [libatk-1.0.so.0]=libatk1.0-0 [libatk-bridge-2.0.so.0]=libatk-bridge2.0-0 [libatspi.so.0]=libatspi2.0-0
  [libXdamage.so.1]=libxdamage1 [libXcomposite.so.1]=libxcomposite1 [libXrandr.so.2]=libxrandr2 [libXfixes.so.3]=libxfixes3
  [libXext.so.6]=libxext6 [libX11.so.6]=libx11-6 [libxcb.so.1]=libxcb1 [libXrender.so.1]=libxrender1 [libXi.so.6]=libxi6
  [libgbm.so.1]=libgbm1 [libdrm.so.2]=libdrm2 [libxkbcommon.so.0]=libxkbcommon0 [libcups.so.2]=libcups2
  [libnss3.so]=libnss3 [libnssutil3.so]=libnss3 [libsmime3.so]=libnss3 [libnspr4.so]=libnspr4
  [libasound.so.2]=libasound2 [libpango-1.0.so.0]=libpango-1.0-0 [libcairo.so.2]=libcairo2
  [libdbus-1.so.3]=libdbus-1-3 [libexpat.so.1]=libexpat1 [libglib-2.0.so.0]=libglib2.0-0 [libgobject-2.0.so.0]=libglib2.0-0
  [libgio-2.0.so.0]=libglib2.0-0 [libwayland-client.so.0]=libwayland-client0 [libwayland-server.so.0]=libwayland-server0
  [libudev.so.1]=libudev1 [libfontconfig.so.1]=libfontconfig1 [libfreetype.so.6]=libfreetype6 [libharfbuzz.so.0]=libharfbuzz0b
  [libpixman-1.so.0]=libpixman-1-0 [libXau.so.6]=libxau6 [libXdmcp.so.6]=libxdmcp6 [libthai.so.0]=libthai0 [libfribidi.so.0]=libfribidi0
  [libdatrie.so.1]=libdatrie1 [libavahi-client.so.3]=libavahi-client3 [libavahi-common.so.3]=libavahi-common3
)
FETCHED=""; UNKNOWN=""
for round in 1 2 3 4; do
  M="$(missing)"; [ -z "$M" ] && break
  WANT=""
  for so in $M; do
    p="${PKG[$so]:-}"
    if [ -z "$p" ]; then case " $UNKNOWN " in *" $so "*) ;; *) UNKNOWN="$UNKNOWN $so";; esac
    else case " $WANT $FETCHED " in *" $p "*) ;; *) WANT="$WANT $p";; esac; fi
  done
  [ -z "$WANT" ] && break
  if ! command -v apt-get >/dev/null 2>&1 || ! command -v dpkg >/dev/null 2>&1; then
    echo "KIT the hidden browser lacks: $(echo $M | tr '\n' ' '). This system has no apt-get, so the kit cannot fetch them. Packages needed:$WANT"; exit 4
  fi
  mkdir -p "$LIBDIR" "$ROOT"
  for p in $WANT; do
    ( cd "$LIBDIR" && apt-get download "$p" >/dev/null 2>&1 ) || echo "KIT could not download $p"
    FETCHED="$FETCHED $p"
  done
  for d in "$LIBDIR"/*.deb; do [ -f "$d" ] && dpkg -x "$d" "$ROOT" 2>/dev/null; done
done

LP="$(libpath)"
STILL="$(missing | tr '\n' ' ')"
if [ -n "$LP" ]; then printf '{"LD_LIBRARY_PATH":"%s"}\n' "$LP" > kit-env.json; fi
if LD_LIBRARY_PATH="$LP:${LD_LIBRARY_PATH:-}" timeout 40 "$BIN" --no-sandbox --headless --disable-gpu --dump-dom about:blank >/dev/null 2>"$PWD/.kit-browser.err"; then
  [ -n "$FETCHED" ] && echo "KIT browser ok (fetched into .kit-libs:$FETCHED)" || echo "KIT browser ok"
  rm -f "$PWD/.kit-browser.err"; exit 0
fi
echo "KIT the hidden browser still does not start."
[ -n "$STILL" ] && echo "KIT missing libraries: $STILL"
[ -n "$UNKNOWN" ] && echo "KIT no package known for:$UNKNOWN"
tail -3 "$PWD/.kit-browser.err" 2>/dev/null
exit 5
