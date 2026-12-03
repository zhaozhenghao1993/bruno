#!/usr/bin/env bash
# 本地一键打包脚本（新文件，不提交到仓库）
# 用法：
#   ./scripts/build-installers-local.sh mac     # 只打 macOS 包
#   ./scripts/build-installers-local.sh win     # 只打 Windows 包
#   ./scripts/build-installers-local.sh all     # 两个都打
#   SKIP_WEB_BUILD=1 ./scripts/build-installers-local.sh all   # 跳过前端重新构建
#
# 产物：packages/bruno-electron/out/
#   macOS   : Bruno-2.0.0-arm64.dmg / .zip （artifactName 里 ${name} 是 bruno）
#   Windows : bruno_2.0.0_x64_win.exe (NSIS 安装包)
set -euo pipefail

cd "$(dirname "$0")/.."

TARGET="${1:-all}"
CONFIG="electron-builder-config.local.js"

# 1. 构建前端（bruno-app/dist），打包脚本只负责拷贝 dist，不会自己构建
if [ "${SKIP_WEB_BUILD:-}" != "1" ]; then
  echo "==> building web (bruno-app/dist)"
  npm run build:web
fi

# 2. 准备 packages/bruno-electron/web（等价于 scripts/build-electron.js 的拷贝逻辑）
echo "==> preparing packages/bruno-electron/web"
rm -rf packages/bruno-electron/web
mkdir -p packages/bruno-electron/web
cp -R packages/bruno-app/dist/. packages/bruno-electron/web/

# 把产物 HTML 里的 /static 改成相对路径，并把字体路径上移两级
find packages/bruno-electron/web -maxdepth 1 -name '*.html' -exec sed -i '' 's@/static@./static@g' {} +
find packages/bruno-electron/web/static/css -name '*.css' -exec sed -i '' 's@/static/font@../../static/font@g' {} +
find packages/bruno-electron/web -name '*.map' -delete

# 3. 打包
build() {
  local platform="$1"
  echo "==> packaging $platform"
  ( cd packages/bruno-electron && npx electron-builder --"$platform" --config "$CONFIG" --publish never )
}

case "$TARGET" in
  mac) build mac ;;
  win)
    # macOS 上交叉打 Windows 包，NSIS 生成 uninstaller 时需要 wine；
    # electron-builder 会自动下载 wine 工具链（首次约 100MB，走 GitHub）。
    # @lydell/node-pty 是分平台的预编译包，交叉打包前补上 win32 版本，
    # 否则 Windows 上的终端功能会报错。
    if [ ! -d node_modules/@lydell/node-pty-win32-x64 ]; then
      echo "==> installing @lydell/node-pty-win32-x64 for cross build"
      npm install --no-save --no-package-lock @lydell/node-pty-win32-x64@1.1.0
    fi
    build win
    ;;
  all)
    build mac
    if [ ! -d node_modules/@lydell/node-pty-win32-x64 ]; then
      echo "==> installing @lydell/node-pty-win32-x64 for cross build"
      npm install --no-save --no-package-lock @lydell/node-pty-win32-x64@1.1.0
    fi
    build win
    ;;
  *)
    echo "usage: $0 {mac|win|all}" >&2
    exit 1
    ;;
esac

echo "==> done. artifacts:"
ls -lh packages/bruno-electron/out/*.dmg packages/bruno-electron/out/*.zip packages/bruno-electron/out/*.exe 2>/dev/null || true
