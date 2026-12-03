// 本地打包配置（新文件，不提交到仓库）
// 用途：在开发者自己的机器上打出 macOS / Windows 安装包。
//
// 与官方 electron-builder-config.js 的差异：
// 1. mac.identity = null  -> 关闭代码签名。官方配置里硬编码了 Bruno 作者的
//    Developer ID ("Anoop MD (W7LPPWA48L)")，本地没有这张证书会直接报错退出。
// 2. afterSign = null     -> 关闭 notarize.js 的 Apple 公证（需要 APPLE_ID 账号）。
// 3. 去掉 pkg target      -> 本地只打 dmg + zip，省时间。
// 4. 默认只打 arm64       -> 因为 node_modules 里只有 @lydell/node-pty-darwin-arm64，
//    打 x64 包会让终端功能在 Intel Mac 上不可用。
//    需要 Intel 包时：BRUNO_ARCHS=x64,arm64 并且先装 @lydell/node-pty-darwin-x64。
// 5. win 只打 x64 的 nsis 安装包（arm64 Windows 可省略，加快速度）。
// 6. toolsets.wine = '1.0.1' -> macOS 上交叉打 NSIS 需要 wine，用 electron-builder
//    自带的 wine 11 工具链（Apple Silicon 上比默认的 wine 4.0.1 靠谱）。
const base = require('./electron-builder-config.js');

const macArchs = process.env.BRUNO_ARCHS ? process.env.BRUNO_ARCHS.split(',') : ['arm64'];
const winArchs = process.env.BRUNO_WIN_ARCHS ? process.env.BRUNO_WIN_ARCHS.split(',') : ['x64'];

module.exports = {
  ...base,
  afterSign: null,
  // 跳过 @electron/rebuild：依赖里 @usebruno/node-machine-id -> native-reg 是
  // 仅 Windows 的 registry 原生模块，在 macOS 上 rebuild 会走 node-gyp 编译
  // （必然失败，而且需要写 ~/.electron-gyp）。
  // 其余原生依赖 @lydell/node-pty 用的是现成分平台预编译包，不需要 rebuild。
  npmRebuild: false,
  mac: {
    ...base.mac,
    identity: null,
    notarize: false,
    target: [
      { target: 'dmg', arch: macArchs },
      { target: 'zip', arch: macArchs }
    ]
  },
  win: {
    ...base.win,
    target: [{ target: 'nsis', arch: winArchs }]
  },
  toolsets: {
    ...base.toolsets,
    wine: '1.0.1'
  }
};
