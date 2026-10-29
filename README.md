# ClipFetch · 短视频解析器

一个面向 Windows 的轻量短视频解析桌面应用，界面参考 [SkyMusicPlay Lite](https://github.com/Whitewind0987/sky-music-play-lite) 的布局语言：窄侧栏、浅灰工作区、蓝色强调色与卡片化面板。

## 技术栈

- Tauri v2（Windows 桌面壳）
- React 19 + Vite
- Rust（`src-tauri`，用于后续接入解析、下载与文件系统能力）

## 本地开发

```bash
npm install
npm run dev
```

浏览器访问终端输出的本地地址即可预览。浏览器模式使用演示数据；Tauri 桌面模式会调用本机 `yt-dlp` 执行真实解析与下载。

登录已连接 `login_api.php`。默认接口根地址为 `https://xiaofi.cn/Q-api`，如需切换测试环境，可复制 `.env.example` 为 `.env.local` 并修改 `VITE_API_BASE_URL`。

## Windows 客户端更新推送

客户端使用自有服务器检查更新，不依赖 GitHub。管理员在后台的“Windows版本”页面上传安装包并启用版本后，客户端登录时会静默检查；也可以在“设置 → 关于 ClipFetch”点击“检查更新”。发现新版本后，客户端在应用内展示版本号和更新内容。点击“下载并安装”后，会直接在应用内下载 Windows EXE 安装包并启动安装向导。

Windows 版本同时维护用户可见的版本号和递增的构建号：当前客户端版本为 `1.1.5`，构建号为 `115`。构建号只在准备正式打包 EXE 时按功能规模递增，普通开发改动不应修改它。后台 Windows 版本页面的 `version_name` 填版本号、`version_code` 填构建号；客户端接口为 `Q-api/check_win_update.php`，它读取后台 Windows 版本页面维护的 `win_versions` 表。用户更新说明见 `CHANGELOG.md`。

客户端“会员中心”读取 `Q-api/vip.php` 的套餐、会员状态和订单接口。积分兑换直接调用 `action=purchase`；在线支付先调用 `action=create_order` 创建订单。支付宝通过官方通道 `Q-api/payment/alipay.php?action=create_qr` 在应用内嵌入付款码，客户端自动检测服务端订单状态，异步回调负责开通权益。微信使用独立样式完整展示收款码，点击“我已支付”后调用 `Q-api/notify_wechat_paid.php` 发送邮件通知管理员核对。

真实解析前请确保 `yt-dlp` 已加入系统 PATH；高清视频合并和 Live 动图合成 GIF 需要同时安装 FFmpeg，并将其加入 PATH。

## 构建 Windows 安装包

安装 Rust stable 与 Windows WebView2 后执行：

```bash
npm run tauri build
```

安装包输出在 `src-tauri/target/release/bundle/nsis/`。

也可以使用项目内置的现代 Inno Setup 安装器：

```bash
npm run build:installer
```

## 下载与代码签名

正式版本将发布在 [GitHub Releases](https://github.com/2048-http/clipfetch/releases)。

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). 详细流程与维护者职责请参阅[代码签名政策](CODE_SIGNING_POLICY.md)。

## 隐私

ClipFetch 会连接 `xiaofi.cn` 完成账号、解析记录和收藏等功能。数据处理方式与用户权利请参阅[隐私政策](PRIVACY.md)。服务端源码和凭据不属于本客户端仓库，也不会提交到 GitHub。

## 下一步接入真实解析

前端解析入口位于 `src/App.jsx` 的 `parseVideo`。将演示定时器替换为 Tauri `invoke` 调用，并在 `src-tauri/src/lib.rs` 中注册 Rust command，即可接入自有解析服务或本地解析模块。
