#!/bin/sh
# Export the Godot experiment for the web and get it ready to publish: dist-godot/web/.
# GODOT is the Godot 4.7 editor binary (headless works). Run from the repo root.
set -e
GODOT="${GODOT:-godot}"
rm -rf dist-godot/web && mkdir -p dist-godot/web
(cd godot && "$GODOT" --headless --import >/dev/null 2>&1 || true)
(cd godot && "$GODOT" --headless --export-release "Web" ../dist-godot/web/index.html)
python3 godot/tools/webpage.py dist-godot/web
