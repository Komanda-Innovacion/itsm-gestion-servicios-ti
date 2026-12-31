#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
VERSION_FILE="$PROJECT_DIR/VERSION"

if [ ! -f "$VERSION_FILE" ]; then
  echo "Error: VERSION file not found at $VERSION_FILE"
  exit 1
fi

CURRENT_VERSION="$(cat "$VERSION_FILE" | tr -d ' \n')"
MAJOR="${CURRENT_VERSION%.*}"
MINOR="${CURRENT_VERSION#*.}"
BUMP_TYPE="${1:-minor}"

case "$BUMP_TYPE" in
  major)
    MAJOR=$((10#$MAJOR + 1))
    MINOR=0
    ;;
  minor)
    MINOR=$((10#$MINOR + 1))
    if [ "$MINOR" -ge 100 ]; then
      MAJOR=$((MAJOR + 1))
      MINOR=0
    fi
    ;;
  *)
    echo "Usage: $0 {minor|major}"
    exit 1
    ;;
esac

NEW_VERSION=$(printf "%d.%02d" "$MAJOR" "$MINOR")
echo "➡️  Bumping version: $CURRENT_VERSION → $NEW_VERSION ($BUMP_TYPE)"

# 1. Update VERSION file
echo "$NEW_VERSION" > "$VERSION_FILE"

# 2. Update index.html
sed -i "s/Gestión TI V[0-9.]*/Gestión TI V$NEW_VERSION/g" "$PROJECT_DIR/index.html"

# 3. Update AppSidebar.tsx (badge de versión junto a la marca)
sed -i -E "s/(>)V[0-9]+\.[0-9]+(<)/\1V$NEW_VERSION\2/g" "$PROJECT_DIR/src/components/layout/AppSidebar.tsx"

# 4. Update CHANGELOG.md
TODAY=$(date +%Y-%m-%d)
CHANGELOG="$PROJECT_DIR/CHANGELOG.md"

python3 << EOF
import re

changelog = "$CHANGELOG"
old_version = "$CURRENT_VERSION"
new_version = "$NEW_VERSION"
today = "$TODAY"

with open(changelog, 'r') as f:
    content = f.read()

# Evita duplicar entrada si el hook se re-ejecuta sobre la misma versión.
if f"## [v{new_version}]" in content:
    print('CHANGELOG: version already present, skipped')
    raise SystemExit(0)

# Find Unreleased section (between ## [Unreleased] and next ## [)
pattern = r'## \[Unreleased\](.*?)(?=## \[)'
match = re.search(pattern, content, re.DOTALL)
if match:
    unreleased = match.group(1).strip()
    new_block = (
        f'## [Unreleased]\n\n'
        f'## [v{new_version}] - {today}\n\n'
        f'{unreleased}\n\n'
        f'### Chore\n\n'
        f'- chore: bump to v{new_version}\n\n'
    )
    content = re.sub(pattern, new_block, content, count=1, flags=re.DOTALL)

    with open(changelog, 'w') as f:
        f.write(content)
    print('CHANGELOG updated')
else:
    print('CHANGELOG: no Unreleased section found, skipped')
EOF

echo ""
echo "✅ Bumped to v$NEW_VERSION"
echo ""
echo "Updated files:"
echo "  VERSION"
echo "  index.html"
echo "  src/components/layout/AppSidebar.tsx"
echo "  CHANGELOG.md"
