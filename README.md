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

浏览器访问终端输出的本地地址即可预览。浏览器与 Tauri 桌面模式均调用解析服务；本机文件下载需要使用 Tauri 桌面模式。

登录已连接 `login_api.php`。默认接口根地址为 `https://xiaofi.cn/Q-api`，如需切换测试环境，可复制 `.env.example` 为 `.env.local` 并修改 `VITE_API_BASE_URL`。

解析服务按 ClearShadow 的 `api` 协议适配，默认地址为 `https://xiaofi.cn/api`，可通过 `VITE_PARSE_API_BASE_URL` 单独配置。该地址同时用于解析引擎、解析记录、收藏和使用额度。普通开发改动不会修改或复制 ClearShadow 的服务端文件。

客户端完成桌面端账号验证后，会使用本次密码调用解析服务的 `login_api.php` 获取 API 会话，后续请求通过加密信封携带 Bearer 凭证。传输协议与清影 App 一致：P-256 ECDH、HKDF-SHA-256 和 AES-256-GCM，内置服务端公开密钥；自建服务可用 `VITE_PARSE_API_PUBLIC_KEY` 配置对应 SPKI Base64 公钥。Windows 通过原生请求发送加密信封，避免 PHP 预检响应影响接口调用。此前保存的无解析凭证登录状态需要重新登录。

扫码生成与轮询通过同一加密协议调用 `api/qr_login_generate.php`、`api/qr_login_check.php`，并提交 Windows 设备信息。桌面端兼容接口在 JSON 前输出 PHP 弃用提示的情况，并校验服务端二维码 token 与登录会话一致。二维码固定编码完整的 64 位纯 token，这是用户安装的 App 已验证可用的格式。带 IP 等参数的链接在该 App 上再次触发“二维码不存在”，即使独立解码器能够完整识别，也不能视为已兼容手机端。当前手机确认页仅从二维码读取设备详情，因此纯 token 会显示“未知 IP”；后续应通过 App/API 单独获取详情，不能为了显示 IP 切回链接二维码。手机确认后，桌面端从 `user.session_token` 获取独立的解析 API 凭证，不会把网页 token 当作 API 凭证；服务端需部署已授权的扫码凭证修复。

智能路由支持各平台独立入口，手动引擎使用后台 `get_parse_apis.php` 返回的安全相对 `endpoint`。播放与下载分别保留 `video_url`、`proxy_url` 和 `download_url`，图片和 `images_live` 按下标对应。收藏前通过状态接口取得后端记录 ID；服务端尚未生成记录时提示稍后重试。

## Windows 客户端更新推送

客户端使用自有服务器检查更新，不依赖 GitHub。管理员在后台的“Windows版本”页面上传安装包并启用版本后，客户端登录时会静默检查；也可以在“设置 → 关于 ClipFetch”点击“检查更新”。发现新版本后，客户端在应用内展示版本号和更新内容。点击“下载并安装”后，会直接在应用内下载 Windows EXE 安装包并启动安装向导。

Windows 版本同时维护用户可见的版本号和递增的构建号：当前客户端版本为 `1.1.7`，构建号为 `117`。构建号只在准备正式打包 EXE 时按功能规模递增，普通开发改动不应修改它。后台 Windows 版本页面的 `version_name` 填版本号、`version_code` 填构建号；客户端接口为 `Q-api/check_win_update.php`，它读取后台 Windows 版本页面维护的 `win_versions` 表。用户更新说明见 `CHANGELOG.md`。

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

## 解析适配验证

前端解析入口位于 `src/lib/videoParseApi.js`，安全传输位于 `src/lib/parseTransport.js`。可运行 `node --experimental-vm-modules --test scripts/test-parse-api.mjs` 检查加密传输、平台路由、媒体字段、历史记录、收藏和额度协议，再运行 `npm run lint`、`npm run build` 及 `cargo check --manifest-path src-tauri/Cargo.toml`。
