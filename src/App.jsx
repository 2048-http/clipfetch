import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { siBilibili, siKuaishou, siTiktok, siXiaohongshu } from 'simple-icons'
import 'altcha/i18n/zh-cn'
import 'altcha'
import QRCode from 'qrcode'
import wxpayQRCode from '../wxpay_qrcode.png'
import { API_BASE_URL, checkQrLoginSession, createQrLoginSession, loginWithPassword, normalizeAvatarUrl, registerWithVerification, sendLoginCode, sendRegisterCode } from './lib/authApi'
import { getAccountProfile } from './lib/accountApi'
import { deleteParseRecord, getParseRecord, getParseRecords } from './lib/parseRecordsApi'
import { addFavorite, checkFavoriteIds, getFavorites, removeFavorite } from './lib/favoritesApi'
import { extractShareUrl, extractShareUrls, getParseEngines, parseVideoLink } from './lib/videoParseApi'
import { hasParseSession } from './lib/parseService'
import { cancelVipOrder, createAlipayPayment, createVipOrder, getVipInfo, getVipPlans, getVipRecords, notifyWechatPaid, purchaseVipWithPoints, queryAlipayPayment } from './lib/vipApi'
import { LAST_PAGE_STORAGE_KEY, formatDownloadTitle, readSettings, resetSettings, writeSettings } from './lib/settings'
import { checkDownloadAllowance, getUserUsage, recordDownloadUsage } from './lib/usageApi'
import { APP_BUILD_NUMBER, APP_VERSION, checkForUpdates } from './lib/updateApi'
import {
  AlertCircle, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardPaste, Clock3, Copy,
  Clipboard, Download, FileText, FileVideo2, FolderDown, FolderOpen, Gauge, Heart, History, Home, Images, Info, Link2, ListVideo, Maximize2, Monitor, MoreHorizontal,
  Pause, Play, RefreshCw, RotateCcw, Settings, ShieldCheck, Sparkles, Video, Volume2, VolumeX, X, Eye, EyeOff, Zap,
  KeyRound, LockKeyhole, LogOut, Mail, MousePointerClick, QrCode, Smartphone, Trash2, UserRound,
} from 'lucide-react'
import './App.css'

const navigation = [
  { id: 'home', label: '解析', icon: Home },
  { id: 'batch', label: '批量解析', icon: ListVideo },
  { id: 'history', label: '解析记录', icon: History },
  { id: 'favorites', label: '收藏', icon: Heart },
  { id: 'vip', label: '会员中心', icon: Sparkles },
]

const AUTH_STORAGE_KEY = 'clipfetch.auth.user'
const RECORDS_PAGE_SIZE = 20

const legalDocuments = {
  terms: {
    kicker: '使用规则与双方约定',
    title: 'ClipFetch 服务条款',
    intro: '请在注册或使用 ClipFetch 前仔细阅读。本条款用于说明你可以如何使用本软件，以及你与 ClipFetch 运营方之间的权利和责任。',
    icon: FileText,
    sections: [
      { title: '1. 条款的接受与适用', paragraphs: ['当你注册账号、勾选同意或继续使用 ClipFetch，即表示你已阅读、理解并同意本条款及《隐私政策》。如果你不同意其中任何内容，请停止注册或使用。', '本条款适用于 ClipFetch Windows 客户端及其提供的账号、短视频解析、记录、收藏和下载辅助服务。'] },
      { title: '2. 账号注册与安全', bullets: ['注册信息应真实、准确、有效，不得冒用他人手机号、邮箱或身份。', '你应妥善保管密码和验证码；因主动泄露、设备失管或使用弱密码造成的风险由你承担。', '发现账号异常使用时，请及时修改密码并通过文末联系方式反馈。', '不得转让、出租、出售账号，或以批量注册方式干扰正常服务。'] },
      { title: '3. 服务内容', paragraphs: ['ClipFetch 提供分享链接识别、媒体信息展示、下载辅助、解析记录和收藏等功能。解析结果取决于来源平台、网络环境和第三方接口，可能因链接失效、权限限制或平台调整而变化。', '我们可以基于安全、合规和产品运营需要调整功能，但会尽量避免不必要地影响正常使用。'] },
      { title: '4. 合法使用与内容权利', bullets: ['仅解析和保存你有权访问、下载或使用的内容，并遵守来源平台的规则。', '视频、图片、音乐、文字、商标及其他内容的权利归原作者或相应权利人所有；ClipFetch 不因提供技术工具而取得这些权利。', '未经授权，不得将解析内容用于侵权传播、商业盗用、违法交易或其他损害权利人利益的用途。', '不得利用本软件绕过付费、访问控制、地域限制或其他技术保护措施。'] },
      { title: '5. 禁止行为', bullets: ['上传、传播或处理违法、有害、欺诈、侵权或侵犯隐私的内容。', '逆向攻击服务接口，恶意抓取、压测、注入、破解、绕过人机验证或干扰服务器运行。', '使用自动化工具批量请求、占用带宽，或以任何方式影响其他用户正常使用。', '伪造请求、冒充他人，或利用解析结果实施诈骗、骚扰及其他违法活动。'] },
      { title: '6. 第三方服务与可用性', paragraphs: ['部分功能依赖来源平台、短信和邮件服务商、对象存储及网络基础设施。第三方服务可能独立变更、限流或中断，我们无法保证所有链接在任何时间都能解析。', '第三方页面、内容与规则由相应第三方负责；访问或使用前，请自行判断其安全性与适用条款。'] },
      { title: '7. 服务暂停与账号处理', paragraphs: ['为排查故障、维护升级、应对安全风险或履行法律义务，我们可能临时限制部分功能。若账号存在违法、侵权、攻击、滥用或严重违反本条款的行为，我们可以限制功能、暂停或终止服务，并保留必要记录。'] },
      { title: '8. 免责声明与责任限制', paragraphs: ['ClipFetch 按现状提供服务，不对第三方内容的真实性、合法性、完整性或持续可用性作保证。请在下载、发布或商业使用前自行核实权利与风险。', '在法律允许的范围内，对于由第三方平台变化、网络故障、不可抗力、用户违规操作或未经授权使用造成的损失，我们不承担超出法定范围的责任。'] },
      { title: '9. 条款更新与联系我们', paragraphs: ['当服务功能或法律要求发生变化时，我们可能更新条款，并在软件内展示新的版本与生效日期。重大变化会以合理方式提示。', '如对条款、账号或内容处理有疑问，可联系 support@xiaofi.cn。'] },
    ],
  },
  privacy: {
    kicker: '数据处理与用户权利',
    title: 'ClipFetch 隐私政策',
    intro: '我们重视你的个人信息与解析记录安全。本政策说明 ClipFetch 会处理哪些信息、为何处理、如何保护，以及你可以如何管理自己的数据。',
    icon: ShieldCheck,
    sections: [
      { title: '1. 我们处理的信息', bullets: ['账号信息：用户名、用户 ID、手机号或邮箱、头像、账号状态及会员信息。', '验证信息：短信或邮箱验证码记录、人机验证结果、验证时间和请求 IP。我们不会保存明文密码，密码由服务器进行不可逆哈希处理。', '解析与收藏数据：你提交的分享链接、来源平台、标题、作者、封面、媒体地址、解析状态、解析记录及收藏关系。', '运行与安全信息：请求时间、IP 地址、接口错误和必要的安全日志，用于故障排查、反滥用和账号保护。', '本机偏好：下载目录、界面设置和登录保持选项等主要保存在你的设备上。'] },
      { title: '2. 信息的使用目的', bullets: ['创建和管理账号，完成登录、验证、找回与安全检查。', '识别分享链接、返回解析结果、同步解析记录和收藏。', '发送必要的短信或邮件验证码，以及处理用户反馈。', '维护服务稳定性，识别异常请求、攻击、欺诈和接口滥用。', '改进功能体验、修复错误并履行适用法律要求。'] },
      { title: '3. 本机保存与云端同步', paragraphs: ['界面偏好、下载位置等设置通常保存在当前 Windows 设备。账号资料、解析记录和收藏需要保存到服务器，才能在登录后展示和管理。实际下载的媒体文件保存在你选择的本机目录，除非某项解析服务明确需要临时中转。', '退出登录会清除当前客户端保存的登录状态，但不会自动删除服务器中的账号、解析记录或收藏。'] },
      { title: '4. 第三方处理者', paragraphs: ['为提供服务，我们可能使用短信服务商、邮件服务商、云存储与内容分发服务，以及访问你主动提交链接所对应的来源平台。我们仅在实现具体功能所需的范围内传递必要信息。', '人机验证采用自托管的工作量证明方案，不使用广告追踪型验证码。第三方服务可能依据其隐私政策处理网络请求，请同时查阅对应服务规则。'] },
      { title: '5. 信息保存期限', bullets: ['账号信息在账号存续期间保存；申请注销后依照注销流程和法定义务处理。', '验证码仅在短时间内有效，使用后会被标记失效；安全记录按防滥用所需的合理期限保存。', '解析记录与收藏保留至你主动删除、账号注销或服务不再需要；备份中的残留数据会在合理周期内更新或清除。', '法律法规要求保留或为处理争议所必需的信息，可能在规定期限内继续保存。'] },
      { title: '6. 信息安全', paragraphs: ['我们通过 HTTPS 传输、密码哈希、验证码一次性使用、访问控制、人机验证和请求频率限制等措施降低风险。但任何网络系统都无法保证绝对安全，请使用独立且足够强的密码，并妥善保护设备和验证码。'] },
      { title: '7. 你的权利', bullets: ['在软件中查看账号资料、解析记录和收藏。', '更正可编辑的账号信息，删除单条解析记录或收藏。', '退出登录、申请注销账号，或就个人信息访问、更正、删除和处理限制提出请求。', '撤回非必要授权；撤回后，依赖该信息的相关功能可能无法继续使用。'] },
      { title: '8. 未成年人保护', paragraphs: ['未成年人应在监护人指导下使用本服务，不应提交与使用目的无关的个人信息。若监护人发现未成年人信息被不当处理，请联系我们核实并处理。'] },
      { title: '9. 政策更新与联系我们', paragraphs: ['我们会在数据处理方式或法律要求发生变化时更新本政策，并在软件内标注新版本和生效日期。重大变化会以合理方式提示。', '如需行使数据权利、反馈安全问题或咨询本政策，请联系 support@xiaofi.cn。'] },
    ],
  },
}

const platformBrandIcons = {
  douyin: siTiktok,
  kuaishou: siKuaishou,
  redbook: siXiaohongshu,
  bilibili: siBilibili,
  tiktok: siTiktok,
}

function detectPlatform(value) {
  const link = extractShareUrl(value).toLowerCase()
  if (link.includes('douyin') || link.includes('iesdouyin')) return '抖音'
  if (link.includes('kuaishou') || link.includes('gifshow')) return '快手'
  if (link.includes('xiaohongshu') || link.includes('xhslink')) return '小红书'
  if (link.includes('bilibili') || link.includes('b23.tv')) return '哔哩哔哩'
  if (link.includes('channels.weixin') || link.includes('weixin.qq')) return '微信视频号'
  if (link.includes('weibo')) return '微博'
  if (link.includes('tiktok')) return 'TikTok'
  if (link.includes('youtube') || link.includes('youtu.be')) return 'YouTube'
  if (link.includes('instagram')) return 'Instagram'
  if (link.includes('threads.net') || link.includes('threads.com')) return 'Threads'
  if (link.includes('facebook') || link.includes('fb.watch')) return 'Facebook'
  if (link.includes('twitter') || link.includes('x.com')) return 'X / Twitter'
  return link ? '自动识别平台' : '等待粘贴链接'
}

function isLikelyVideoUrl(value) {
  const url = String(value || '').toLowerCase().split('?')[0]
  return /\.(mp4|mov|m4v|webm)$/.test(url) || url.includes('/video/') || url.includes('video_dashinit')
}

function readStoredUser() {
  try {
    const value = window.localStorage.getItem(AUTH_STORAGE_KEY) || window.sessionStorage.getItem(AUTH_STORAGE_KEY)
    if (!value) return null
    const user = JSON.parse(value)
    if (!hasParseSession(user)) return null
    return { ...user, avatarUrl: normalizeAvatarUrl(user.avatarUrl) }
  } catch {
    return null
  }
}

function BrandMark({ size = 36 }) {
  return (
    <svg className="brand-svg" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="currentColor" />
      <path d="M12.25 13.5a3 3 0 0 1 3-3h7.5a3 3 0 0 1 3 3v3.25" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M27.75 26.5a3 3 0 0 1-3 3h-7.5a3 3 0 0 1-3-3v-3.25" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="m23 15 5 5-5 5M28 20H16" stroke="#9ED8FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlatformBrandIcon({ platform }) {
  const icon = platformBrandIcons[platform]
  if (!icon) return null
  return <i className={`platform-brand-icon ${platform}`} aria-hidden="true"><svg viewBox="0 0 24 24" role="img"><path d={icon.path} /></svg></i>
}

function EmptyIllustration() {
  return (
    <svg className="empty-illustration" viewBox="0 0 240 154" fill="none" aria-hidden="true">
      <path d="M39 129.5h162" stroke="#D9E3F0" strokeWidth="2" strokeLinecap="round" />
      <rect x="65" y="28" width="110" height="88" rx="16" fill="#F6F9FD" stroke="#CAD8E8" strokeWidth="2" />
      <rect x="76" y="40" width="88" height="64" rx="10" fill="white" />
      <path d="m108 59 24 13-24 13V59Z" fill="#4E8FF7" />
      <circle cx="175" cy="39" r="17" fill="#E7F1FF" />
      <path d="M168 39h14M175 32v14" stroke="#4E8FF7" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="57" cy="105" r="11" fill="#EAF9F1" />
      <path d="m52 105 3.5 3.5 6.5-7" stroke="#28A86B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M90 94h60" stroke="#DCE5EF" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function VideoThumb({ item, large = false }) {
  return (
    <div className={`video-thumb ${item.accent || 'sunset'} ${large ? 'is-large' : ''}`} style={item.thumbnail ? { backgroundImage: `linear-gradient(180deg, transparent, rgba(8,18,32,.46)), url(${item.thumbnail})` } : undefined}>
      {large && <span className="thumb-play"><Play size={16} fill="currentColor" /></span>}
      {item.duration && <span className="thumb-duration">{item.duration}</span>}
    </div>
  )
}

function StatusPill({ status }) {
  const downloaded = status === 'downloaded'
  const failed = status === 'failed' || status === 'error'
  const pending = status === 'pending' || status === 'processing'
  const label = downloaded ? '已下载' : failed ? '解析失败' : pending ? '处理中' : '解析成功'
  return <span className={`status-pill ${downloaded ? 'is-downloaded' : ''} ${failed ? 'is-failed' : ''} ${pending ? 'is-pending' : ''}`}>{downloaded ? <Check size={12} /> : failed ? <X size={12} /> : pending ? <Clock3 size={12} /> : <CheckCircle2 size={12} />}{label}</span>
}

function UserAvatar({ user }) {
  const [imageFailed, setImageFailed] = useState(false)
  const initial = user.name?.trim().slice(0, 1).toUpperCase() || 'U'

  return (
    <span className="account-avatar">
      {user.avatarUrl && !imageFailed ? (
        <img src={user.avatarUrl} alt={`${user.name}的头像`} referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
      ) : initial}
    </span>
  )
}

function formatAccountDate(value) {
  if (!value) return '未记录'
  const normalized = typeof value === 'string' && !value.includes('T') ? value.replace(' ', 'T') : value
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function accountStatusLabel(status) {
  const normalized = String(status ?? '').toLowerCase()
  if (normalized === '1' || normalized === 'active' || normalized === 'normal') return '正常使用'
  if (normalized === 'pending_deletion') return '注销冷静期'
  if (normalized === 'deleted' || normalized === 'disabled' || normalized === '0') return '已停用'
  return normalized ? `状态：${normalized}` : '未记录'
}

function vipLevelLabel(level) {
  return ({ 0: '普通用户', 1: '月度会员', 2: '季度会员', 3: '年度会员', 4: '永久会员' })[Number(level)] || `会员等级 ${level}`
}

function AccountInfoField({ label, value, wide = false, mono = false }) {
  const displayValue = value === '' || value === null || value === undefined ? '未设置' : String(value)
  return <div className={`account-info-field ${wide ? 'is-wide' : ''}`}><span>{label}</span><strong className={mono ? 'is-mono' : ''} title={displayValue}>{displayValue}</strong></div>
}

function AccountProfileModal({ profile, loading, error, onClose, onRetry }) {
  const account = profile || {}
  const vipExpire = Number(account.vipLevel) === 4 ? '永久有效' : formatAccountDate(account.vipExpire)

  return (
    <div className="account-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-profile-title">
        <header className="account-modal-header">
          <div className="account-modal-identity">
            <UserAvatar user={{ name: account.name || '用户', avatarUrl: account.avatarUrl || '' }} />
            <div><span>当前登录账号</span><h2 id="account-profile-title">{account.name || '账号资料'}</h2><p>{account.email || account.phone || `UID ${account.uid || '—'}`}</p></div>
          </div>
          <div className="account-modal-badges"><span><ShieldCheck size={14} />{accountStatusLabel(account.status)}</span><span className="is-vip"><Sparkles size={14} />{vipLevelLabel(account.vipLevel || 0)}</span></div>
          <button className="account-modal-close" type="button" aria-label="关闭账号资料" onClick={onClose}><X size={19} /></button>
        </header>

        <div className="account-modal-body">
          {loading && <div className="account-profile-loading" aria-label="正在加载账号全部信息"><span className="spinner dark" /><strong>正在同步账号全部信息…</strong><p>包括基础资料、会员、积分和第三方绑定</p></div>}
          {!loading && error && <div className="account-profile-error" role="alert"><AlertCircle size={24} /><strong>账号信息加载失败</strong><p>{error}</p><button type="button" onClick={onRetry}><RefreshCw size={14} />重新加载</button></div>}
          {!loading && !error && <>
            <div className="account-profile-summary">
              <div><span>用户 UID</span><strong>{account.uid || '未设置'}</strong></div>
              <div><span>内部账号 ID</span><strong>{account.id || '未设置'}</strong></div>
              <div><span>当前积分</span><strong>{Number(account.points || 0)}</strong></div>
              <div><span>会员身份</span><strong>{vipLevelLabel(account.vipLevel || 0)}</strong></div>
            </div>

            <section className="account-info-section">
              <div className="account-info-section-title"><UserRound size={17} /><div><h3>基础资料</h3><p>账号身份、联系方式与使用状态</p></div></div>
              <div className="account-info-grid">
                <AccountInfoField label="用户名" value={account.name} />
                <AccountInfoField label="用户 UID" value={account.uid} mono />
                <AccountInfoField label="内部账号 ID" value={account.id} mono />
                <AccountInfoField label="账号状态" value={accountStatusLabel(account.status)} />
                <AccountInfoField label="邮箱" value={account.email} />
                <AccountInfoField label="手机号" value={account.phone} />
                <AccountInfoField label="注册时间" value={formatAccountDate(account.createdAt)} />
                <AccountInfoField label="最近登录" value={formatAccountDate(account.lastLoginTime)} />
              </div>
            </section>

            <section className="account-info-section">
              <div className="account-info-section-title"><Sparkles size={17} /><div><h3>会员与积分</h3><p>会员等级、有效期和全部积分数据</p></div></div>
              <div className="account-info-grid">
                <AccountInfoField label="会员等级" value={`${vipLevelLabel(account.vipLevel || 0)}（等级 ${Number(account.vipLevel || 0)}）`} />
                <AccountInfoField label="会员有效期" value={vipExpire} />
                <AccountInfoField label="当前积分" value={`${Number(account.points || 0)} 分`} />
                <AccountInfoField label="累计积分" value={`${Number(account.totalPoints || 0)} 分`} />
              </div>
            </section>

            <section className="account-info-section">
              <div className="account-info-section-title"><Link2 size={17} /><div><h3>第三方账号绑定</h3><p>即使尚未绑定，也会完整列出对应字段</p></div></div>
              <div className="account-info-grid">
                <AccountInfoField label="QQ 昵称" value={account.qqNickname} />
                <AccountInfoField label="QQ OpenID" value={account.qqOpenId} mono />
                <AccountInfoField label="微信昵称" value={account.weixinNickname} />
                <AccountInfoField label="微信 OpenID" value={account.weixinOpenId} mono />
                <AccountInfoField label="小米昵称" value={account.xiaomiNickname} />
                <AccountInfoField label="小米 Union ID" value={account.xiaomiUnionId} mono />
                <AccountInfoField label="小米 OpenID" value={account.xiaomiOpenId} mono wide />
              </div>
            </section>

            <section className="account-info-section is-resource-section">
              <div className="account-info-section-title"><Images size={17} /><div><h3>资料资源</h3><p>头像、背景图和背景显示参数</p></div></div>
              <div className="account-info-grid">
                <AccountInfoField label="头像地址" value={account.avatarUrl} mono wide />
                <AccountInfoField label="背景图地址" value={account.profileBgUrl} mono wide />
                <AccountInfoField label="背景遮罩" value={`${Math.round(Number(account.profileBgMask ?? 0.35) * 100)}%`} />
                <AccountInfoField label="背景模糊" value={`${Number(account.profileBgBlur ?? 0)} px`} />
                <AccountInfoField label="背景亮度" value={`${Math.round(Number(account.profileBgBright ?? 1) * 100)}%`} />
              </div>
            </section>
          </>}
        </div>

        <footer className="account-modal-footer"><ShieldCheck size={15} /><span>以上为账号接口返回的全部非密码资料</span><button type="button" onClick={onClose}>完成</button></footer>
      </section>
    </div>
  )
}

function DownloadProgressModal({ progress, onClose }) {
  if (!progress) return null
  const isUpdate = Boolean(progress.isUpdate)
  const failed = progress.phase === 'error'
  const completed = progress.phase === 'completed'
  const installing = progress.phase === 'installing'
  const hasPercent = Number.isFinite(progress.percent)
  const total = Math.max(1, Number(progress.total) || 1)
  const current = Math.min(total, Math.max(0, Number(progress.current) || 0))
  const percent = hasPercent
    ? Math.min(100, Math.max(0, ((current + Number(progress.percent) / 100) / total) * 100))
    : Math.min(99, (current / total) * 100)
  const title = failed
    ? (isUpdate ? '更新下载失败' : '下载失败')
    : completed
      ? (isUpdate ? '安装程序已启动' : '下载完成')
      : installing
        ? '正在启动安装程序'
        : isUpdate ? '正在下载更新' : '正在下载文件'
  const status = failed
    ? progress.message || '下载过程中发生错误'
    : completed
      ? (isUpdate ? '安装程序已启动，应用即将进入更新流程' : '文件已经保存到本机下载目录')
      : installing
        ? '下载完成，正在启动安装程序…'
      : progress.fileName
        ? `正在保存：${progress.fileName}`
        : '正在连接媒体地址，请稍候…'

  return (
    <div className="download-progress-backdrop" role="presentation">
      <section className={`download-progress-dialog ${failed ? 'is-error' : ''}`} role="dialog" aria-modal="true" aria-labelledby="download-progress-title">
        <div className="download-progress-header">
          <span className={`download-progress-icon ${completed ? 'is-complete' : failed ? 'is-error' : ''}`}>
            {completed ? <CheckCircle2 size={21} /> : failed ? <X size={21} /> : <Download size={21} />}
          </span>
          <div>
            <h2 id="download-progress-title">{title}</h2>
            <p>{progress.title || '媒体文件'}</p>
          </div>
          {(completed || failed) && <button className="download-progress-close" type="button" aria-label="关闭" onClick={onClose}><X size={17} /></button>}
        </div>
        <div className="download-progress-status"><span>{status}</span>{hasPercent && !failed && <strong>{Math.round(percent)}%</strong>}</div>
        <div className={`download-progress-track ${hasPercent && !failed ? 'is-determinate' : ''} ${completed ? 'is-complete' : ''}`} aria-label={hasPercent ? `下载进度 ${Math.round(percent)}%` : '下载进行中'}>
          <span style={hasPercent && !failed ? { width: `${completed ? 100 : percent}%` } : undefined} />
        </div>
        <div className="download-progress-footer">
          {failed ? <span>请检查网络后重试</span> : completed ? <span>可以继续使用软件</span> : <span>下载过程中请保持软件运行</span>}
          {completed && <button type="button" onClick={onClose}>{isUpdate ? '关闭' : '完成'}</button>}
          {failed && <button type="button" onClick={onClose}>关闭</button>}
        </div>
      </section>
    </div>
  )
}

function DailyUsageModal({ usage, loading, error, onRefresh, onOpenChange, onUpgrade }) {
  const modalRef = useRef(null)
  const closeButtonRef = useRef(null)

  useEffect(() => {
    const previousFocus = document.activeElement
    closeButtonRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onOpenChange(false)
        return
      }
      if (event.key !== 'Tab' || !modalRef.current) return
      const focusable = [...modalRef.current.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => { window.removeEventListener('keydown', handleKeyDown); previousFocus?.focus?.() }
  }, [onOpenChange])

  const metrics = [
    { key: 'parse', label: '今日解析', icon: Zap },
    { key: 'download', label: '今日下载', icon: Download },
  ]
  return (
    <div className="usage-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onOpenChange(false) }}>
      <section ref={modalRef} className={`usage-modal${usage?.isVip ? ' is-vip' : ''}`} role="dialog" aria-modal="true" aria-labelledby="usage-modal-title" aria-describedby="usage-modal-description">
        <header className="usage-modal-header">
          <span className="usage-modal-icon"><Gauge size={23} /></span>
          <div><h2 id="usage-modal-title">今日额度</h2><p id="usage-modal-description">随时查看今天的解析与下载用量</p></div>
          <button ref={closeButtonRef} className="usage-modal-close" type="button" aria-label="关闭今日额度" onClick={() => onOpenChange(false)}><X size={19} /></button>
        </header>
        <div className="usage-modal-body" aria-busy={loading}>
          <div className="usage-account-strip">
            <span className="usage-account-type">{usage?.isVip ? <Sparkles size={15} /> : <UserRound size={15} />}<strong>{usage ? usage.isVip ? '会员用户' : '普通用户' : loading ? '正在同步身份' : '身份待同步'}</strong></span>
            <span className="usage-reset-note"><Clock3 size={13} />每日自动重置</span>
          </div>
          <div className="usage-modal-metrics">
            {metrics.map(({ key, label, icon: Icon }) => {
              const limit = usage?.[`${key}Limit`]
              const remaining = usage?.[`${key}Remaining`]
              const used = usage?.[`${key}Used`]
              const available = Boolean(usage && !error)
              const unlimited = limit === -1
              const exhausted = available && !unlimited && remaining === 0
              return <section className={`usage-quota-card is-${key}${exhausted ? ' is-exhausted' : ''}`} key={key} aria-label={label}>
                <div className="usage-quota-heading"><span><Icon size={17} /></span><h3>{label}</h3>{exhausted && <em>已用完</em>}</div>
                <div className="usage-quota-value"><strong>{!available ? '—' : unlimited ? '不限' : remaining}</strong>{available && <span>{unlimited ? '次数' : '次'}</span>}</div>
                <p>{!available ? loading ? '正在读取额度…' : '等待额度同步' : unlimited ? '当前享有不限次权益' : '今日剩余额度'}</p>
                <div className={`usage-quota-track${available && unlimited ? ' is-unlimited' : ''}`} aria-hidden="true"><i style={{ width: available ? `${unlimited ? 100 : limit > 0 ? Math.max(0, Math.min(100, remaining / limit * 100)) : 0}%` : '0%' }} /></div>
                <dl><div><dt>已使用</dt><dd>{available ? `${used} 次` : '—'}</dd></div><div><dt>每日总额</dt><dd>{!available ? '—' : unlimited ? '不限次数' : `${limit} 次`}</dd></div></dl>
              </section>
            })}
          </div>
          {error && <div className="usage-modal-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
          <p className="usage-sync-note"><ShieldCheck size={14} />额度以当前账号权益为准，使用后自动同步。</p>
        </div>
        <footer className="usage-modal-footer">
          <button className="usage-refresh-button" type="button" disabled={loading} onClick={onRefresh}><RefreshCw size={14} className={loading ? 'is-spinning' : ''} />{loading ? '正在同步…' : error ? '重新获取额度' : '刷新额度'}</button>
          <span className="usage-sync-status" role="status">{loading ? '正在获取最新用量' : error ? '同步失败，请重试' : usage ? '已同步最新额度' : '等待额度同步'}</span>
          {usage && !usage.isVip && <button className="usage-upgrade-button" type="button" onClick={onUpgrade}>查看会员权益<ChevronRight size={14} /></button>}
        </footer>
      </section>
    </div>
  )
}

function formatUpdateSize(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return ''
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

function UpdateDialog({ update, action, onLater, onDownload }) {
  if (!update) return null
  const isForce = Boolean(update.isForce)
  const hasDownload = Boolean(update.downloadUrl)
  const updateLines = update.updateContent.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)

  return (
    <div className="update-backdrop" role="presentation" onMouseDown={(event) => { if (!isForce && event.target === event.currentTarget) onLater() }}>
      <section className="update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-dialog-title" aria-describedby="update-dialog-description">
        <div className="update-dialog-header">
          <span className="update-dialog-icon"><RefreshCw size={21} /></span>
          <div><span className="update-dialog-kicker">ClipFetch Windows 版本更新</span><h2 id="update-dialog-title">发现新版本 v{update.versionName || update.versionCode}</h2></div>
          {!isForce && <button className="update-dialog-close" type="button" aria-label="稍后再说" onClick={onLater}><X size={17} /></button>}
        </div>
        <p className="update-dialog-intro" id="update-dialog-description">ClipFetch 已发布新的 Windows 正式版。当前版本 v{APP_VERSION}（构建 {APP_BUILD_NUMBER}），建议及时更新以获得最新功能和稳定性改进。</p>
        <div className="update-dialog-meta"><span>最新版本 v{update.versionName || update.versionCode}</span><span>构建号 {update.versionCode}</span>{formatUpdateSize(update.fileSize) && <span>安装包 {formatUpdateSize(update.fileSize)}</span>}</div>
        <div className="update-dialog-content">
          <strong>本次更新</strong>
          {updateLines.length ? <ul>{updateLines.map((line, index) => <li key={`${line}-${index}`}>{line.replace(/^[•·*-]\s*/, '')}</li>)}</ul> : <p>本次版本包含功能优化、稳定性改进和问题修复。</p>}
        </div>
        {action && <div className={`update-dialog-action is-${action.type}`} role={action.type === 'error' ? 'alert' : 'status'}>{action.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}{action.text}</div>}
        <div className="update-dialog-footer">
          {!isForce && <button className="update-dialog-later" type="button" onClick={onLater}>稍后再说</button>}
          <button className="update-dialog-download" type="button" disabled={!hasDownload} onClick={onDownload}><Download size={15} />{hasDownload ? '下载并安装' : '暂时没有下载地址'}</button>
        </div>
        {isForce && <small className="update-dialog-force-tip">这是必须更新的版本，点击“下载并安装”后会在应用内下载并启动安装程序。</small>}
      </section>
    </div>
  )
}

function AuthVisual() {
  return (
    <div className="auth-visual" aria-hidden="true">
      <div className="auth-glow auth-glow-one" />
      <div className="auth-glow auth-glow-two" />
      <div className="auth-preview-card">
        <div className="auth-preview-top"><span /><span /><span /></div>
        <div className="auth-preview-link"><Link2 size={16} /><i /><ArrowRight size={15} /></div>
        <div className="auth-preview-video"><Play size={22} fill="currentColor" /></div>
        <div className="auth-preview-copy"><i /><i /></div>
        <div className="auth-preview-success"><CheckCircle2 size={15} /><span>视频解析完成</span></div>
      </div>
      <div className="auth-floating-badge badge-shield"><ShieldCheck size={17} /><span>本地隐私保护</span></div>
      <div className="auth-floating-badge badge-download"><Download size={17} /><span>高清无水印</span></div>
    </div>
  )
}

function PasswordField({ label, value, onChange, placeholder = '请输入密码', autoComplete = 'current-password' }) {
  const [visible, setVisible] = useState(false)
  return <label className="auth-field"><span>{label}</span><div><LockKeyhole size={17} /><input type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} /><button type="button" aria-label={visible ? '隐藏密码' : '显示密码'} onClick={() => setVisible((shown) => !shown)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
}

function QrLoginPanel({ onAuthenticated }) {
  const [qrData, setQrData] = useState('')
  const [remaining, setRemaining] = useState(300)
  const [revision, setRevision] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    let countdownTimer
    let pollTimer

    const start = async () => {
      try {
        const session = await createQrLoginSession({ signal: controller.signal })
        if (!active) return
        setRemaining(session.expiresIn)
        const expiresAt = Date.now() + session.expiresIn * 1000
        const data = await QRCode.toDataURL(session.content, {
          width: 260,
          margin: 2,
          errorCorrectionLevel: 'H',
          color: { dark: '#17263b', light: '#ffffff' },
        })
        if (!active) return
        setQrData(data)
        setStatus('pending')
        countdownTimer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))), 1000)

        const poll = async () => {
          if (Date.now() >= expiresAt) {
            setStatus('expired')
            window.clearInterval(countdownTimer)
            return
          }
          try {
            const result = await checkQrLoginSession(session.token, { signal: controller.signal })
            if (!active) return
            setStatus(result.status)
            if (result.status === 'confirmed' && result.user) { onAuthenticated(result.user, true); return }
            if (['expired', 'cancelled'].includes(result.status)) return
            pollTimer = window.setTimeout(poll, 1500)
          } catch (requestError) {
            if (!active) return
            setLoadError(requestError instanceof Error ? requestError.message : '扫码登录服务异常')
            setStatus('error')
          }
        }
        pollTimer = window.setTimeout(poll, 1000)
      } catch (requestError) {
        if (!active) return
        setLoadError(requestError instanceof Error ? requestError.message : '二维码生成失败，请重试')
        setStatus('error')
      }
    }

    start()
    return () => { active = false; controller.abort(); window.clearInterval(countdownTimer); window.clearTimeout(pollTimer) }
  }, [revision, onAuthenticated])

  const refresh = () => {
    setQrData('')
    setLoadError('')
    setRemaining(300)
    setStatus('loading')
    setRevision((value) => value + 1)
  }

  const expired = remaining === 0 || ['expired', 'cancelled'].includes(status)

  return (
    <section className="qr-login-panel" aria-labelledby="qr-login-title">
      <div className={`qr-login-code ${qrData ? 'is-ready' : ''}`}>
        <span className="qr-corner corner-top-left" /><span className="qr-corner corner-top-right" />
        <span className="qr-corner corner-bottom-left" /><span className="qr-corner corner-bottom-right" />
        {qrData && <img src={qrData} alt="ClipFetch 扫码登录二维码" />}
        {!qrData && !loadError && <span className="qr-loading"><span className="spinner dark" />正在生成</span>}
        {!qrData && loadError && <button className="qr-expired" type="button" onClick={refresh}><RefreshCw size={22} /><strong>二维码加载失败</strong><small>点击重新获取</small></button>}
        {!expired && qrData && <span className="qr-scan-line" aria-hidden="true" />}
        {expired && <button className="qr-expired" type="button" onClick={refresh}><RefreshCw size={22} /><strong>二维码已失效</strong><small>点击刷新</small></button>}
      </div>
      <div className="qr-login-copy">
        <span className="qr-login-icon"><Smartphone size={19} /></span>
        <div><strong id="qr-login-title">使用清影 App 扫码</strong><p>打开清影 App，在“我的”中选择扫码登录</p></div>
      </div>
      <div className="qr-login-status" aria-live="polite">
        {loadError ? <span className="is-error">{loadError}</span> : status === 'scanned' ? <><i />已扫码，请在手机端确认</> : !expired ? <><i />等待扫码 <small>{remaining}s</small></> : <span>请刷新二维码</span>}
        <button type="button" onClick={refresh} aria-label="刷新二维码"><RefreshCw size={14} />刷新</button>
      </div>
    </section>
  )
}

function LegalDocumentModal({ documentType, onClose }) {
  const legalDocument = legalDocuments[documentType]
  const modalRef = useRef(null)
  const closeButtonRef = useRef(null)

  useEffect(() => {
    if (!legalDocument) return undefined
    const previousFocus = window.document.activeElement
    closeButtonRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') { onClose(); return }
      if (event.key !== 'Tab' || !modalRef.current) return
      const focusable = [...modalRef.current.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && window.document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && window.document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => { window.removeEventListener('keydown', handleKeyDown); previousFocus?.focus?.() }
  }, [legalDocument, onClose])

  if (!legalDocument) return null
  const DocumentIcon = legalDocument.icon
  return (
    <div className="legal-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section ref={modalRef} className="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-document-title" aria-describedby="legal-document-description">
        <header className="legal-modal-header">
          <div className="legal-modal-title-icon"><DocumentIcon size={21} /></div>
          <div><span>{legalDocument.kicker}</span><h2 id="legal-document-title">{legalDocument.title}</h2><p>版本 1.0 · 生效日期：2026 年 9 月 15 日</p></div>
          <button ref={closeButtonRef} type="button" aria-label={`关闭${legalDocument.title}`} onClick={onClose}><X size={19} /></button>
        </header>
        <div className="legal-modal-body">
          <div className="legal-intro"><Info size={18} /><p id="legal-document-description">{legalDocument.intro}</p></div>
          <div className="legal-sections">
            {legalDocument.sections.map((section) => <section key={section.title}>
              <h3>{section.title}</h3>
              {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
            </section>)}
          </div>
        </div>
        <footer className="legal-modal-footer"><span><ShieldCheck size={15} />内容可随时在注册页面重新查看</span><button type="button" onClick={onClose}>我已了解</button></footer>
      </section>
    </div>
  )
}

function HumanVerification({ onVerified }) {
  const widgetRef = useRef(null)

  useEffect(() => {
    const widget = widgetRef.current
    if (!widget) return undefined
    const handleStateChange = (event) => {
      const detail = event.detail || {}
      onVerified(detail.state === 'verified' ? detail.payload || '' : '')
    }
    widget.addEventListener('statechange', handleStateChange)
    return () => widget.removeEventListener('statechange', handleStateChange)
  }, [onVerified])

  return (
    <div className="human-verification">
      <div className="human-verification-heading">
        <span><ShieldCheck size={15} /></span>
        <div><strong>安全验证</strong><small>验证通过后才能获取验证码</small></div>
      </div>
      <altcha-widget
        ref={widgetRef}
        challenge={`${API_BASE_URL}/auth_verify.php?action=challenge`}
        configuration='{"hideFooter":true,"hideLogo":true}'
        language="zh-cn"
        type="checkbox"
        auto="off"
      />
    </div>
  )
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [loginMethod, setLoginMethod] = useState('username')
  const [registerMethod, setRegisterMethod] = useState('phone')
  const [name, setName] = useState('')
  const [account, setAccount] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [loginCode, setLoginCode] = useState('')
  const [humanPayload, setHumanPayload] = useState('')
  const [humanResetKey, setHumanResetKey] = useState(0)
  const [codeSending, setCodeSending] = useState(false)
  const [codeCountdown, setCodeCountdown] = useState(0)
  const [codeNotice, setCodeNotice] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [remember, setRemember] = useState(true)
  const [legalDocument, setLegalDocument] = useState(null)

  useEffect(() => {
    if (codeCountdown <= 0) return undefined
    const timer = window.setTimeout(() => setCodeCountdown((seconds) => Math.max(0, seconds - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [codeCountdown])

  const switchMode = (nextMode) => {
    setMode(nextMode); setError(''); setResetSent(false); setPassword(''); setConfirmPassword(''); setLoginCode(''); setHumanPayload(''); setCodeNotice(''); setCodeCountdown(0); setHumanResetKey((key) => key + 1)
  }
  const switchLoginMethod = (method) => {
    setLoginMethod(method); setError(''); setLoginCode(''); setHumanPayload(''); setCodeNotice(''); setCodeCountdown(0); setHumanResetKey((key) => key + 1)
  }
  const switchRegisterMethod = (method) => {
    setRegisterMethod(method); setError(''); setLoginCode(''); setHumanPayload(''); setCodeNotice(''); setCodeCountdown(0); setHumanResetKey((key) => key + 1)
  }
  const validEmail = /^\S+@\S+\.\S+$/.test(email)
  const validPhone = /^1[3-9]\d{9}$/.test(phone)
  const loginIdentifier = loginMethod === 'username' ? account.trim() : loginMethod === 'phone' ? phone.trim() : email.trim()
  const verificationMethod = mode === 'register' ? registerMethod : loginMethod
  const verificationIdentifier = verificationMethod === 'phone' ? phone.trim() : email.trim()
  const needsVerification = mode === 'register' || (mode === 'login' && ['phone', 'email'].includes(loginMethod))

  const requestVerificationCode = async () => {
    setError(''); setCodeNotice('')
    if (verificationMethod === 'phone' && !validPhone) { setError('请输入有效的 11 位手机号码'); return }
    if (verificationMethod === 'email' && !validEmail) { setError('请输入有效的邮箱地址'); return }
    if (!humanPayload) { setError('请先完成人机验证'); return }
    setCodeSending(true)
    try {
      const sendCode = mode === 'register' ? sendRegisterCode : sendLoginCode
      const message = await sendCode(verificationMethod, verificationIdentifier, humanPayload)
      setCodeNotice(`${message}，10 分钟内有效`)
      setCodeCountdown(60)
      setHumanPayload('')
      setHumanResetKey((key) => key + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '验证码发送失败，请稍后重试')
      setHumanPayload('')
      setHumanResetKey((key) => key + 1)
    } finally {
      setCodeSending(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault(); setError('')
    if (mode === 'login' && loginMethod === 'username' && !account.trim()) { setError('请输入账号'); return }
    if (mode === 'login' && loginMethod === 'phone' && !validPhone) { setError('请输入有效的 11 位手机号码'); return }
    if (mode === 'login' && loginMethod === 'email' && !validEmail) { setError('请输入有效的邮箱地址'); return }
    if (mode === 'login' && loginMethod !== 'username' && !/^\d{6}$/.test(loginCode)) { setError('请输入 6 位验证码'); return }
    if (mode === 'forgot') {
      if (!validEmail) { setError('请输入有效的邮箱地址'); return }
      setError('忘记密码接口将在下一步接入'); return
    }
    if (mode === 'register' && (name.trim().length < 2 || name.trim().length > 30)) { setError('用户名长度需要在 2 到 30 个字符之间'); return }
    if (mode === 'register' && registerMethod === 'phone' && !validPhone) { setError('请输入有效的 11 位手机号码'); return }
    if (mode === 'register' && registerMethod === 'email' && !validEmail) { setError('请输入有效的邮箱地址'); return }
    if (mode === 'register' && !/^\d{6}$/.test(loginCode)) { setError('请输入 6 位验证码'); return }
    if (password.length < 6) { setError('密码至少需要 6 个字符'); return }
    if (mode === 'register' && password !== confirmPassword) { setError('两次输入的密码不一致'); return }
    if (mode === 'register' && !agreed) { setError('请先阅读并同意服务条款与隐私政策'); return }
    setLoading(true)
    try {
      if (mode === 'login') {
        const user = await loginWithPassword(loginIdentifier, password, { type: loginMethod, code: loginCode })
        onAuthenticated(user, remember)
      } else if (mode === 'register') {
        const user = await registerWithVerification({
          type: registerMethod,
          username: name,
          identifier: verificationIdentifier,
          code: loginCode,
          password,
          confirmPassword,
        })
        onAuthenticated(user, true)
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '登录失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand-panel">
        <div className="auth-brand"><BrandMark size={44} /><span><strong>ClipFetch</strong><small>简单、清晰的视频解析工具</small></span></div>
        <div className="auth-brand-copy"><span className="auth-kicker"><Sparkles size={14} />专注于每一次下载</span><h1>喜欢的视频，<br />清晰地保存下来。</h1><p>支持主流短视频平台，一键解析高清无水印视频。你的链接与记录只保存在本机。</p><div className="auth-benefits"><span><Check size={15} />自动识别分享链接</span><span><Check size={15} />优先获取最高画质</span><span><Check size={15} />本地解析，保护隐私</span></div></div>
        <AuthVisual />
        <p className="auth-copyright">© 2026 ClipFetch · Desktop for Windows</p>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          {resetSent ? (
            <div className="reset-success"><span><KeyRound size={28} /></span><h2>重置邮件已发送</h2><p>我们已向 <strong>{email}</strong> 发送密码重置说明，请检查收件箱和垃圾邮件。</p><button className="auth-submit" type="button" onClick={() => switchMode('login')}><ChevronRight size={17} className="back-arrow" />返回登录</button><button className="auth-text-button" type="button" onClick={() => setResetSent(false)}>没有收到？重新发送</button></div>
          ) : (
            <>
              <div className="auth-mobile-brand"><BrandMark size={38} /><strong>ClipFetch</strong></div>
              <div className="auth-heading" key={mode}><span>{mode === 'login' ? '欢迎回来' : mode === 'register' ? '创建账户' : '找回密码'}</span><h2>{mode === 'login' ? '登录 ClipFetch' : mode === 'register' ? '开始使用 ClipFetch' : '重置你的密码'}</h2><p>{mode === 'login' ? '登录后继续管理你的解析记录' : mode === 'register' ? '创建账户，同步你的偏好与收藏' : '输入注册邮箱，我们会发送重置说明'}</p></div>
              {mode !== 'forgot' && <div className="auth-tabs" data-active={mode} role="tablist" aria-label="账户操作"><button className={mode === 'login' ? 'is-active' : ''} type="button" role="tab" aria-selected={mode === 'login'} onClick={() => switchMode('login')}>登录</button><button className={mode === 'register' ? 'is-active' : ''} type="button" role="tab" aria-selected={mode === 'register'} onClick={() => switchMode('register')}>注册</button></div>}
              <form className="auth-form" onSubmit={submit} noValidate>
                {mode === 'login' && <div className="login-method-tabs" data-active={loginMethod} role="tablist" aria-label="登录方式">
                  <button className={loginMethod === 'username' ? 'is-active' : ''} type="button" role="tab" aria-selected={loginMethod === 'username'} onClick={() => switchLoginMethod('username')}><UserRound size={15} />账号</button>
                  <button className={loginMethod === 'phone' ? 'is-active' : ''} type="button" role="tab" aria-selected={loginMethod === 'phone'} onClick={() => switchLoginMethod('phone')}><Smartphone size={15} />手机号</button>
                  <button className={loginMethod === 'email' ? 'is-active' : ''} type="button" role="tab" aria-selected={loginMethod === 'email'} onClick={() => switchLoginMethod('email')}><Mail size={15} />邮箱</button>
                  <button className={loginMethod === 'qr' ? 'is-active' : ''} type="button" role="tab" aria-selected={loginMethod === 'qr'} onClick={() => switchLoginMethod('qr')}><QrCode size={15} />扫码</button>
                </div>}
                {mode === 'register' && <div className="login-method-tabs is-register" data-active={registerMethod} role="tablist" aria-label="注册方式">
                  <button className={registerMethod === 'phone' ? 'is-active' : ''} type="button" role="tab" aria-selected={registerMethod === 'phone'} onClick={() => switchRegisterMethod('phone')}><Smartphone size={15} />手机号注册</button>
                  <button className={registerMethod === 'email' ? 'is-active' : ''} type="button" role="tab" aria-selected={registerMethod === 'email'} onClick={() => switchRegisterMethod('email')}><Mail size={15} />邮箱注册</button>
                </div>}
                <div className="auth-form-content" key={`${mode}-${mode === 'login' ? loginMethod : mode === 'register' ? registerMethod : 'default'}`}>
                {mode === 'login' && loginMethod === 'qr' && <QrLoginPanel onAuthenticated={onAuthenticated} />}
                {mode === 'register' && <div className="auth-register-row">
                  <label className="auth-field"><span>用户名</span><div><UserRound size={17} /><input value={name} maxLength={30} onChange={(event) => setName(event.target.value)} placeholder="2–30 个字符" autoComplete="username" /></div></label>
                  {registerMethod === 'phone' ? <label className="auth-field"><span>手机号</span><div><Smartphone size={17} /><input type="tel" inputMode="numeric" maxLength={11} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="11 位手机号" autoComplete="tel" /></div></label> : <label className="auth-field"><span>邮箱</span><div><Mail size={17} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" /></div></label>}
                </div>}
                {mode === 'login' && loginMethod === 'username' && <label className="auth-field"><span>账号</span><div><UserRound size={17} /><input value={account} onChange={(event) => setAccount(event.target.value)} placeholder="请输入账号" autoComplete="username" /></div></label>}
                {mode === 'login' && loginMethod === 'phone' && <label className="auth-field"><span>手机号</span><div><Smartphone size={17} /><input type="tel" inputMode="numeric" maxLength={11} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="请输入 11 位手机号" autoComplete="tel" /></div></label>}
                {((mode === 'login' && loginMethod === 'email') || mode === 'forgot') && <label className="auth-field"><span>邮箱</span><div><Mail size={17} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" /></div></label>}
                {needsVerification && <>
                  <HumanVerification key={`${mode}-${verificationMethod}-${verificationIdentifier}-${humanResetKey}`} onVerified={setHumanPayload} />
                  <label className="auth-field auth-code-field"><span>{verificationMethod === 'phone' ? '短信验证码' : '邮箱验证码'}</span><div><KeyRound size={17} /><input inputMode="numeric" maxLength={6} value={loginCode} onChange={(event) => setLoginCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="请输入 6 位验证码" autoComplete="one-time-code" /><button className="send-code-button" type="button" disabled={codeSending || codeCountdown > 0 || !humanPayload} onClick={requestVerificationCode}>{codeSending ? '发送中…' : codeCountdown > 0 ? `${codeCountdown}s 后重发` : '获取验证码'}</button></div></label>
                  {codeNotice && <div className="auth-code-notice" role="status"><CheckCircle2 size={15} />{codeNotice}</div>}
                </>}
                {mode === 'register' ? <div className="auth-register-row"><PasswordField label="密码" value={password} onChange={setPassword} placeholder="至少 6 个字符" autoComplete="new-password" /><PasswordField label="确认密码" value={confirmPassword} onChange={setConfirmPassword} placeholder="再次输入密码" autoComplete="new-password" /></div> : mode !== 'forgot' && loginMethod !== 'qr' && <PasswordField label="密码" value={password} onChange={setPassword} placeholder="请输入密码" autoComplete="current-password" />}
                {mode === 'login' && loginMethod !== 'qr' && <div className="auth-options"><label><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>保持登录</span></label><button type="button" onClick={() => switchMode('forgot')}>忘记密码？</button></div>}
                {mode === 'register' && <label className="auth-agreement"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /><span>我已阅读并同意 <button type="button" onClick={(event) => { event.preventDefault(); setLegalDocument('terms') }}>服务条款</button> 和 <button type="button" onClick={(event) => { event.preventDefault(); setLegalDocument('privacy') }}>隐私政策</button></span></label>}
                {error && <div className="auth-error" role="alert"><X size={14} />{error}</div>}
                {(mode !== 'login' || loginMethod !== 'qr') && <button className="auth-submit" type="submit" disabled={loading}>{loading ? <><span className="spinner" />请稍候…</> : <>{mode === 'login' ? '登录' : mode === 'register' ? '创建账户' : '发送重置邮件'}<ArrowRight size={17} /></>}</button>}
                {mode === 'forgot' && <button className="auth-back" type="button" onClick={() => switchMode('login')}><ChevronRight size={15} />返回登录</button>}
                </div>
              </form>
              <div className="auth-security"><ShieldCheck size={14} />{mode === 'login' && loginMethod === 'qr' ? '二维码仅用于本次登录，5 分钟后自动失效' : '密码经过加密传输，ClipFetch 不会保存明文密码'}</div>
            </>
          )}
        </div>
      </section>
      <LegalDocumentModal documentType={legalDocument} onClose={() => setLegalDocument(null)} />
    </main>
  )
}

function App() {
  const [user, setUser] = useState(readStoredUser)
  const [settings, setSettings] = useState(readSettings)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [accountProfileOpen, setAccountProfileOpen] = useState(false)
  const [accountProfile, setAccountProfile] = useState(null)
  const [accountProfileLoading, setAccountProfileLoading] = useState(false)
  const [accountProfileError, setAccountProfileError] = useState('')
  const [active, setActive] = useState(() => {
    const savedPage = window.localStorage.getItem(LAST_PAGE_STORAGE_KEY)
    return settings.rememberLastPage && ['home', 'batch', 'history', 'favorites', 'vip', 'settings'].includes(savedPage) ? savedPage : 'home'
  })
  const [url, setUrl] = useState('')
  const [batchUrl, setBatchUrl] = useState('')
  const [result, setResult] = useState(null)
  const [batchResults, setBatchResults] = useState([])
  const [batchTotal, setBatchTotal] = useState(0)
  const [selectedBatchIndex, setSelectedBatchIndex] = useState(null)
  const [batchDownloadOpen, setBatchDownloadOpen] = useState(false)
  const [batchDownloadSelection, setBatchDownloadSelection] = useState([])
  const [batchAction, setBatchAction] = useState(null)
  const [history, setHistory] = useState([])
  const [notice, setNotice] = useState(null)
  const [batchNotice, setBatchNotice] = useState(null)
  const [isParsing, setIsParsing] = useState(false)
  const [parseMode, setParseMode] = useState(null)
  const [parseEngine, setParseEngine] = useState('auto')
  const [parseEngines, setParseEngines] = useState([])
  const [parseEnginesLoading, setParseEnginesLoading] = useState(Boolean(user))
  const [parseEnginesError, setParseEnginesError] = useState('')
  const [parseEnginesRefreshKey, setParseEnginesRefreshKey] = useState(0)
  const [engineDialogOpen, setEngineDialogOpen] = useState(false)
  const [resultAction, setResultAction] = useState(null)
  const [downloadProgress, setDownloadProgress] = useState(null)
  const [dailyUsage, setDailyUsage] = useState(null)
  const [dailyUsageLoading, setDailyUsageLoading] = useState(Boolean(user))
  const [dailyUsageError, setDailyUsageError] = useState('')
  const [dailyUsageRefreshKey, setDailyUsageRefreshKey] = useState(0)
  const [dailyUsageOpen, setDailyUsageOpen] = useState(false)
  const [updateInfo, setUpdateInfo] = useState(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [updateAction, setUpdateAction] = useState(null)
  const [favoriteIds, setFavoriteIds] = useState([])
  const [favoriteItems, setFavoriteItems] = useState([])
  const [favoritesLoading, setFavoritesLoading] = useState(Boolean(user))
  const [favoritesError, setFavoritesError] = useState('')
  const [favoritesPage, setFavoritesPage] = useState(1)
  const [favoritesTotal, setFavoritesTotal] = useState(0)
  const [favoritesTotalPages, setFavoritesTotalPages] = useState(0)
  const [favoritesRefreshKey, setFavoritesRefreshKey] = useState(0)
  const [favoritePendingKeys, setFavoritePendingKeys] = useState([])
  const [favoriteNotice, setFavoriteNotice] = useState(null)
  const [recordsLoading, setRecordsLoading] = useState(Boolean(user))
  const [recordsError, setRecordsError] = useState('')
  const [recordsTotal, setRecordsTotal] = useState(0)
  const [recordsPage, setRecordsPage] = useState(1)
  const [recordsTotalPages, setRecordsTotalPages] = useState(0)
  const [recordsRefreshKey, setRecordsRefreshKey] = useState(0)
  const [recordDetail, setRecordDetail] = useState(null)
  const [recordDetailLoading, setRecordDetailLoading] = useState(false)
  const [recordDetailError, setRecordDetailError] = useState('')
  const [recordAction, setRecordAction] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const detailRequestId = useRef(0)
  const parseControllerRef = useRef(null)
  const accountProfileControllerRef = useRef(null)
  const lastClipboardLinkRef = useRef('')
  const updateAutoCheckRef = useRef(false)
  const downloadBusyRef = useRef(false)

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return undefined
    let active = true
    let unlisten
    listen('download-progress', (event) => {
      if (!active || !event?.payload) return
      setDownloadProgress((current) => current ? { ...current, ...event.payload } : current)
    }).then((cleanup) => {
      if (active) unlisten = cleanup
      else cleanup()
    })
    return () => {
      active = false
      if (unlisten) unlisten()
    }
  }, [])

  const batchInputUrls = useMemo(() => extractShareUrls(batchUrl), [batchUrl])
  const selectedPlatform = useMemo(() => detectPlatform(url), [url])
  const activeParseEngine = parseEngines.find((engine) => engine.key === parseEngine)
  const favoriteCheckIds = useMemo(() => [...new Set([
    ...history.filter((item) => item.isRemote !== false).map((item) => Number(item.id)),
    result?.isRemote !== false ? Number(result?.id) : 0,
    recordDetail?.isRemote !== false ? Number(recordDetail?.id) : 0,
  ].filter((id) => Number.isInteger(id) && id > 0))], [history, result?.id, result?.isRemote, recordDetail?.id, recordDetail?.isRemote])

  const updateSettings = (patch) => setSettings((current) => ({ ...current, ...patch }))
  const restoreDefaultSettings = () => setSettings(resetSettings())
  const retryParseEngines = () => {
    setParseEnginesLoading(true)
    setParseEnginesError('')
    setParseEnginesRefreshKey((key) => key + 1)
  }

  const refreshDailyUsage = () => {
    setDailyUsageLoading(true)
    setDailyUsageError('')
    setDailyUsageRefreshKey((key) => key + 1)
  }

  useEffect(() => {
    if (!user?.id) return undefined

    const controller = new AbortController()
    const loadUsage = () => getUserUsage(user.id, { signal: controller.signal })
      .then((usage) => {
        if (controller.signal.aborted) return
        setDailyUsage(usage)
        setDailyUsageError('')
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setDailyUsageError(error instanceof Error ? error.message : '获取今日额度失败')
      })
      .finally(() => {
        if (!controller.signal.aborted) setDailyUsageLoading(false)
      })
    loadUsage()
    const refreshOnFocus = () => { if (!document.hidden) loadUsage() }
    const timer = window.setInterval(refreshOnFocus, 60000)
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [user?.id, user?.vipLevel, user?.vipExpire, dailyUsageRefreshKey])

  const checkUpdates = async ({ interactive = false, signal } = {}) => {
    setUpdateChecking(true)
    if (interactive) setUpdateAction(null)
    try {
      const update = await checkForUpdates({ signal, userId: user?.id })
      setUpdateInfo(update.hasUpdate ? update : null)
      return update
    } catch (error) {
      if (interactive) throw error
      return null
    } finally {
      setUpdateChecking(false)
    }
  }

  const openUpdateDownload = async () => {
    if (!updateInfo?.downloadUrl) {
      setUpdateAction({ type: 'error', text: '服务器暂未提供可用的安装包地址' })
      return
    }
    setUpdateAction(null)
    setDownloadProgress({
      phase: 'starting',
      current: 0,
      total: 1,
      percent: null,
      fileName: '更新安装包',
      title: `ClipFetch v${updateInfo.versionName || updateInfo.versionCode}`,
      isUpdate: true,
    })
    setUpdateInfo(null)
    try {
      if (!('__TAURI_INTERNALS__' in window)) throw new Error('请在 Windows 客户端中执行更新')
      await invoke('download_update', {
        url: updateInfo.downloadUrl,
        version: updateInfo.versionName || String(updateInfo.versionCode || 'latest'),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setDownloadProgress((current) => current?.isUpdate ? { ...current, phase: 'error', message } : current)
      setUpdateAction({ type: 'error', text: message })
    }
  }

  useEffect(() => {
    if (!user?.id) {
      updateAutoCheckRef.current = false
      return undefined
    }
    if (updateAutoCheckRef.current) return undefined
    updateAutoCheckRef.current = true
    const controller = new AbortController()
    setUpdateChecking(true)
    checkForUpdates({ signal: controller.signal, userId: user.id })
      .then((update) => setUpdateInfo(update.hasUpdate ? update : null))
      .catch(() => {})
      .finally(() => setUpdateChecking(false))
    return () => controller.abort()
  }, [user?.id])

  const loadAccountProfile = async () => {
    accountProfileControllerRef.current?.abort()
    const controller = new AbortController()
    accountProfileControllerRef.current = controller
    setAccountProfileLoading(true)
    setAccountProfileError('')
    try {
      const profile = await getAccountProfile(user.id, { signal: controller.signal })
      setAccountProfile({
        ...user,
        ...profile,
        avatarUrl: profile.avatarUrl || user.avatarUrl || '',
        profileBgUrl: profile.profileBgUrl || user.profileBgUrl || '',
        status: profile.status || user.status,
        vipExpire: profile.vipExpire || user.vipExpire,
        qqOpenId: profile.qqOpenId || user.qqOpenId || '',
        qqNickname: profile.qqNickname || user.qqNickname || '',
      })
    } catch (error) {
      if (error?.name !== 'AbortError') setAccountProfileError(error instanceof Error ? error.message : '账号资料加载失败')
    } finally {
      if (accountProfileControllerRef.current === controller) {
        accountProfileControllerRef.current = null
        setAccountProfileLoading(false)
      }
    }
  }

  const openAccountProfile = () => {
    setAccountProfile({ ...user })
    setAccountProfileOpen(true)
    loadAccountProfile()
  }

  const refreshAuthenticatedUser = async () => {
    if (!user?.id) return
    refreshDailyUsage()
    const profile = await getAccountProfile(user.id)
    const nextUser = { ...user, ...profile }
    const localValue = window.localStorage.getItem(AUTH_STORAGE_KEY)
    const storage = localValue !== null ? window.localStorage : window.sessionStorage
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const closeAccountProfile = () => {
    accountProfileControllerRef.current?.abort()
    accountProfileControllerRef.current = null
    setAccountProfileOpen(false)
    setAccountProfileLoading(false)
  }

  const startParsing = async (mode) => {
    const isBatch = mode === 'batch'
    const setCurrentNotice = isBatch ? setBatchNotice : setNotice
    if (isParsing) {
      if (parseMode === mode) parseControllerRef.current?.abort()
      else setCurrentNotice({ type: 'error', text: '已有解析任务正在进行，请完成或取消后再试' })
      return
    }
    const sourceUrls = extractShareUrls(isBatch ? batchUrl : url)
    if (!sourceUrls.length) {
      setCurrentNotice({ type: 'error', text: isBatch ? '请先粘贴需要批量处理的链接' : '请先粘贴一个短视频链接' })
      return
    }
    if (!isBatch && sourceUrls.length > 1) {
      setCurrentNotice({ type: 'error', text: '单条解析页面一次仅支持一个链接，请前往“批量解析”页面' })
      return
    }
    if (isBatch && sourceUrls.length > 10) {
      setCurrentNotice({ type: 'error', text: `一次最多解析 10 条链接，当前识别到 ${sourceUrls.length} 条` })
      return
    }
    const controller = new AbortController()
    parseControllerRef.current = controller
    if (isBatch) setBatchUrl(sourceUrls.join('\n'))
    else setUrl(sourceUrls[0])
    setIsParsing(true)
    setParseMode(mode)
    if (isBatch) {
      setBatchResults([])
      setBatchTotal(sourceUrls.length)
      setSelectedBatchIndex(null)
      setBatchDownloadOpen(false)
      setBatchDownloadSelection([])
      setBatchAction(null)
    } else {
      setResult(null)
      setResultAction(null)
    }
    setCurrentNotice({ type: 'loading', text: isBatch
      ? `正在通过${activeParseEngine?.name || '智能路由'}批量解析 ${sourceUrls.length} 条链接…`
      : `正在通过${activeParseEngine?.name || '智能路由'}解析${detectPlatform(sourceUrls[0]) === '自动识别平台' ? '分享内容' : detectPlatform(sourceUrls[0])}…` })
    const knownSourceUrls = new Set(history.map((item) => item.sourceUrl).filter(Boolean))
    let completedCount = 0
    let successCount = 0
    let failureCount = 0
    try {
      if (isBatch) {
        for (let index = 0; index < sourceUrls.length; index += 1) {
          const sourceUrl = sourceUrls[index]
          try {
            const item = await parseVideoLink(user.id, sourceUrl, { signal: controller.signal, engine: parseEngine, engines: parseEngines })
            successCount += 1
            if (!knownSourceUrls.has(item.sourceUrl)) {
              knownSourceUrls.add(item.sourceUrl)
              setRecordsTotal((total) => total + 1)
            }
            setHistory((items) => [item, ...items.filter((record) => record.sourceUrl !== item.sourceUrl)].slice(0, RECORDS_PAGE_SIZE))
            setBatchResults((items) => [...items, { url: sourceUrl, result: item, error: '' }])
          } catch (error) {
            if (error?.name === 'AbortError') throw error
            failureCount += 1
            setBatchResults((items) => [...items, { url: sourceUrl, result: null, error: error instanceof Error ? error.message : '解析失败，请稍后重试' }])
          }
          completedCount += 1
          setBatchNotice({ type: 'loading', text: `正在批量解析，已完成 ${completedCount}/${sourceUrls.length} 条…` })
        }
        setBatchNotice({
          type: successCount ? 'success' : 'error',
          text: failureCount ? `批量解析完成：成功 ${successCount} 条，失败 ${failureCount} 条` : `批量解析完成，${successCount} 条内容均已就绪`,
        })
      } else {
        const item = await parseVideoLink(user.id, sourceUrls[0], { signal: controller.signal, engine: parseEngine, engines: parseEngines })
        setResult(item)
        setHistory((items) => [item, ...items.filter((record) => record.sourceUrl !== item.sourceUrl)].slice(0, RECORDS_PAGE_SIZE))
        if (!knownSourceUrls.has(item.sourceUrl)) setRecordsTotal((total) => total + 1)
        const mediaSummary = item.mediaType === 'image'
          ? `${item.images.length} 张图片${item.hasLivePhotos ? `，含 ${item.liveVideos.filter(Boolean).length} 个动态片段` : ''}`
          : item.resolution ? `${item.resolution} 高清视频` : '最高可用画质视频'
        setNotice({ type: 'success', text: `解析完成，已获取${mediaSummary}` })
      }
    } catch (error) {
      if (error?.name === 'AbortError') setCurrentNotice({ type: 'cancelled', text: isBatch && completedCount ? `已取消批量解析，保留已完成的 ${completedCount} 条结果` : '已取消本次解析，链接仍保留在输入框中' })
      else setCurrentNotice({ type: 'error', text: error instanceof Error ? error.message : '解析失败，请稍后重试' })
    } finally {
      if (parseControllerRef.current === controller) {
        parseControllerRef.current = null
        setIsParsing(false)
        setParseMode(null)
      }
      refreshDailyUsage()
    }
  }

  const pasteLink = async () => {
    try {
      const clipboardText = await navigator.clipboard.readText()
      if (!clipboardText.trim()) throw new Error('剪贴板中没有内容')
      setUrl(clipboardText)
      setResult(null)
      setResultAction(null)
      setNotice(null)
    } catch {
      setNotice({ type: 'error', text: '无法读取剪贴板，请直接按 Ctrl + V 粘贴链接' })
    }
  }

  const updateUrl = (nextUrl) => {
    setUrl(nextUrl)
    if (result && extractShareUrl(nextUrl) !== result.sourceUrl) {
      setResult(null)
      setResultAction(null)
    }
    if (notice?.type === 'error' || notice?.type === 'cancelled' || notice?.type === 'success') setNotice(null)
  }

  const pasteBatchLinks = async () => {
    try {
      const clipboardText = await navigator.clipboard.readText()
      if (!clipboardText.trim()) throw new Error('剪贴板中没有内容')
      setBatchUrl(clipboardText)
      setBatchResults([])
      setBatchTotal(0)
      setSelectedBatchIndex(null)
      setBatchAction(null)
      setBatchNotice(null)
    } catch {
      setBatchNotice({ type: 'error', text: '无法读取剪贴板，请直接按 Ctrl + V 粘贴链接' })
    }
  }

  const updateBatchUrl = (nextUrl) => {
    setBatchUrl(nextUrl)
    if (batchTotal > 0) {
      setBatchResults([])
      setBatchTotal(0)
      setSelectedBatchIndex(null)
      setBatchDownloadOpen(false)
      setBatchAction(null)
    }
    if (batchNotice?.type === 'error' || batchNotice?.type === 'cancelled' || batchNotice?.type === 'success') setBatchNotice(null)
  }

  const removeBatchUrl = (targetUrl) => {
    updateBatchUrl(batchInputUrls.filter((item) => item !== targetUrl).join('\n'))
  }

  const favoriteKey = (record) => record?.isRemote === false ? `url:${record.sourceUrl}` : `id:${record?.id}`

  const toggleFavorite = async (record) => {
    if (!record || !user?.id) return
    const key = favoriteKey(record)
    if (favoritePendingKeys.includes(key)) return

    const originalId = Number(record.id)
    const wasFavorite = record.isRemote !== false && favoriteIds.includes(originalId)
    const previousItems = favoriteItems
    const previousTotal = favoritesTotal
    setFavoritePendingKeys((keys) => [...keys, key])
    setFavoriteNotice(null)

    if (wasFavorite) {
      setFavoriteIds((ids) => ids.filter((id) => id !== originalId))
      setFavoriteItems((items) => items.filter((item) => item.id !== originalId))
      setFavoritesTotal((total) => Math.max(0, total - 1))
    }

    try {
      if (wasFavorite) {
        await removeFavorite(user.id, originalId)
        setFavoriteNotice({ type: 'success', text: '已取消收藏' })
      } else {
        let favoriteRecord = record
        if (record.isRemote === false && record.sourceUrl) {
          try {
            const latestRecords = await getParseRecords(user.id, { page: 1, pageSize: 20 })
            favoriteRecord = latestRecords.items.find((item) => item.sourceUrl === record.sourceUrl) || record
          } catch {
            // 新版收藏接口可以直接使用原始链接定位记录，列表预查询失败时继续尝试。
          }
        }
        const saved = await addFavorite(user.id, favoriteRecord)
        if (!saved.recordId) throw new Error('收藏成功，但没有返回解析记录编号')
        const savedRecord = { ...record, id: saved.recordId, favoriteId: saved.favoriteId, isRemote: true }
        setFavoriteIds((ids) => ids.includes(saved.recordId) ? ids : [...ids, saved.recordId])
        setFavoriteItems((items) => favoritesPage === 1 && !items.some((item) => item.id === saved.recordId) ? [savedRecord, ...items].slice(0, 20) : items)
        setFavoritesTotal((total) => favoriteIds.includes(saved.recordId) ? total : total + 1)
        setFavoritesTotalPages((pages) => Math.max(pages, Math.ceil((favoritesTotal + 1) / 20)))
        if (record.sourceUrl) {
          setResult((current) => current?.sourceUrl === record.sourceUrl ? { ...current, id: saved.recordId, isRemote: true } : current)
          setBatchResults((items) => items.map((item) => item.result?.sourceUrl === record.sourceUrl ? { ...item, result: { ...item.result, id: saved.recordId, isRemote: true } } : item))
          setHistory((items) => items.map((item) => item.sourceUrl === record.sourceUrl ? { ...item, id: saved.recordId, isRemote: true } : item))
          setRecordDetail((current) => current?.sourceUrl === record.sourceUrl ? { ...current, id: saved.recordId, isRemote: true } : current)
        }
        setFavoriteNotice({ type: 'success', text: '已添加到收藏' })
      }
      setFavoritesRefreshKey((value) => value + 1)
    } catch (error) {
      if (wasFavorite) {
        setFavoriteIds((ids) => ids.includes(originalId) ? ids : [...ids, originalId])
        setFavoriteItems(previousItems)
        setFavoritesTotal(previousTotal)
      }
      setFavoriteNotice({ type: 'error', text: error instanceof Error ? error.message : '收藏操作失败，请稍后重试' })
    } finally {
      setFavoritePendingKeys((keys) => keys.filter((item) => item !== key))
    }
  }

  const handleAuthenticated = (nextUser, remember) => {
    setDailyUsageOpen(false)
    setDailyUsage(null)
    setDailyUsageError('')
    setDailyUsageLoading(true)
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    const storage = remember ? window.localStorage : window.sessionStorage
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser))
    setRecordsPage(1)
    setRecordsLoading(true)
    setRecordsError('')
    setFavoriteIds([])
    setFavoriteItems([])
    setFavoritesPage(1)
    setFavoritesLoading(true)
    setFavoritesError('')
    setParseEngine('auto')
    setParseEngines([])
    setParseEnginesLoading(true)
    setParseEnginesError('')
    setBatchResults([])
    setBatchTotal(0)
    setSelectedBatchIndex(null)
    setBatchDownloadOpen(false)
    setBatchNotice(null)
    setUser(nextUser)
  }

  const logout = () => {
    setDailyUsageOpen(false)
    setDailyUsage(null)
    setDailyUsageError('')
    setDailyUsageLoading(false)
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    setLogoutConfirmOpen(false)
    closeAccountProfile()
    setAccountProfile(null)
    setAccountProfileError('')
    setRecordsPage(1)
    setHistory([])
    setRecordsTotal(0)
    setRecordsTotalPages(0)
    setRecordsError('')
    setRecordsLoading(false)
    setFavoriteIds([])
    setFavoriteItems([])
    setFavoritesPage(1)
    setFavoritesTotal(0)
    setFavoritesTotalPages(0)
    setFavoritesError('')
    setFavoritesLoading(false)
    setFavoritePendingKeys([])
    setFavoriteNotice(null)
    setParseEngine('auto')
    setParseEngines([])
    setParseEnginesLoading(false)
    setParseEnginesError('')
    setEngineDialogOpen(false)
    setUrl('')
    setBatchUrl('')
    setResult(null)
    setBatchResults([])
    setBatchTotal(0)
    setSelectedBatchIndex(null)
    setBatchDownloadOpen(false)
    setBatchDownloadSelection([])
    setBatchAction(null)
    setBatchNotice(null)
    setParseMode(null)
    setActive('home')
    detailRequestId.current += 1
    setRecordDetail(null)
    setUser(null)
  }

  const refreshRecords = () => {
    setRecordsLoading(true)
    setRecordsError('')
    setRecordsRefreshKey((value) => value + 1)
  }

  const refreshFavorites = () => {
    setFavoritesLoading(true)
    setFavoritesError('')
    setFavoritesRefreshKey((value) => value + 1)
  }

  const changeRecordsPage = (nextPage) => {
    setRecordsLoading(true)
    setRecordsError('')
    setRecordsPage(nextPage)
  }

  const changeFavoritesPage = (nextPage) => {
    setFavoritesLoading(true)
    setFavoritesError('')
    setFavoritesPage(nextPage)
  }

  const openRecord = async (item) => {
    const requestId = ++detailRequestId.current
    setRecordDetail(item)
    setRecordDetailError('')
    setRecordAction(null)
    setActive('record')

    if (!item?.isRemote) {
      setRecordDetailLoading(false)
      return
    }

    setRecordDetailLoading(true)
    try {
      const detail = await getParseRecord(user.id, item.id)
      if (detailRequestId.current === requestId) setRecordDetail(detail)
    } catch (error) {
      if (detailRequestId.current === requestId) {
        setRecordDetailError(error instanceof Error ? error.message : '加载解析记录详情失败')
      }
    } finally {
      if (detailRequestId.current === requestId) setRecordDetailLoading(false)
    }
  }

  const downloadRecord = async (record, selection = {}, setAction = setRecordAction, options = {}) => {
    if (!record || downloadBusyRef.current) return false
    downloadBusyRef.current = true
    setAction({ type: 'loading', text: '正在保存媒体文件…' })
    const downloadTitle = formatDownloadTitle(record, settings.filenameStyle)
    setDownloadProgress({ phase: 'starting', current: 0, total: 1, percent: null, fileName: null, title: downloadTitle })
    try {
      if (!('__TAURI_INTERNALS__' in window)) throw new Error('请在 Windows 客户端中下载文件')
      await checkDownloadAllowance(user.id)
      const directories = []
      let fileCount = 0
      const downloadDirectory = settings.downloadDirectory || null
      if (record.mediaType === 'image') {
        const imageUrls = record.images?.length ? record.images : [record.thumbnail].filter(Boolean)
        const liveVideos = record.liveVideos || []
        const selectedIndexes = new Set(Array.isArray(selection.indexes) ? selection.indexes : imageUrls.map((_, index) => index))
        const selectedImageUrls = imageUrls.filter((_, index) => selectedIndexes.has(index))
        const selectedLiveGifs = imageUrls
          .map((posterUrl, index) => ({ videoUrl: liveVideos[index], posterUrl }))
          .filter((item, index) => selectedIndexes.has(index) && Boolean(item.videoUrl))
        const selectedLivePhotoUrls = imageUrls.filter((_, index) => selectedIndexes.has(index) && Boolean(liveVideos[index]))
        const mediaFiles = []
        const appendFiles = (urls, label, kind = undefined) => urls.filter(Boolean).forEach((mediaUrl, index) => {
          const resolvedLabel = typeof label === 'function' ? label(mediaUrl) : label
          mediaFiles.push({ url: mediaUrl, label: `${resolvedLabel}-${String(index + 1).padStart(2, '0')}`, ...(kind ? { kind } : {}) })
        })
        const appendLiveGifs = (items) => items.forEach((item, index) => {
          mediaFiles.push({
            url: item.videoUrl,
            poster: item.posterUrl,
            label: `动图-${String(index + 1).padStart(2, '0')}`,
            kind: 'gif',
          })
        })

        if (selection.all) {
          appendFiles(selectedImageUrls, (mediaUrl) => isLikelyVideoUrl(mediaUrl) ? '视频片段' : '图片')
          appendLiveGifs(selectedLiveGifs)
          if (record.thumbnail) mediaFiles.push({ url: record.thumbnail, label: '封面' })
        }
        else {
          if (selection.images) appendFiles(selectedImageUrls, (mediaUrl) => isLikelyVideoUrl(mediaUrl) ? '视频片段' : '图片')
          if (selection.livePhotos) appendFiles(selectedLivePhotoUrls, '动图照片')
          if (selection.liveVideos) appendLiveGifs(selectedLiveGifs)
          if (selection.cover && record.thumbnail) mediaFiles.push({ url: record.thumbnail, label: '封面' })
        }

        if (!mediaFiles.length) throw new Error('请至少选择一项可保存的内容')
        directories.push(await invoke('download_files', { files: mediaFiles, title: downloadTitle, directory: downloadDirectory }))
        fileCount += mediaFiles.length
      } else {
        const mediaUrl = record.downloadUrl || record.videoUrl || record.liveVideoUrl || record.sourceUrl
        if (selection.video) {
          if (!mediaUrl) throw new Error('这条记录没有可下载的视频地址')
          const hasDirectMediaUrl = Boolean(record.downloadUrl || record.videoUrl || record.liveVideoUrl)
          directories.push(await (hasDirectMediaUrl
            ? invoke('download_record_video', { url: mediaUrl, title: downloadTitle, directory: downloadDirectory })
            : invoke('download_video', { url: mediaUrl, title: downloadTitle, directory: downloadDirectory, quality: settings.videoQuality })))
          fileCount += 1
        }
        if (selection.cover) {
          if (!record.thumbnail) throw new Error('这条记录没有可下载的视频封面')
          directories.push(await invoke('download_files', { files: [{ url: record.thumbnail, label: '视频封面' }], title: `${downloadTitle} - 视频封面`, directory: downloadDirectory }))
          fileCount += 1
        }
        if (!fileCount) throw new Error('请至少选择一项可保存的内容')
      }
      let usageSyncMessage = ''
      try {
        await recordDownloadUsage(user.id)
      } catch {
        usageSyncMessage = '，文件已保存，但下载额度同步失败，请刷新今日额度'
      }
      const savedDirectories = [...new Set(directories)].join('、')
      let openDirectoryFailed = false
      let openDirectoryError = ''
      if (settings.openAfterDownload && options.openAfterDownload !== false && directories[0]) {
        try {
          await invoke('open_directory', { path: directories[0] })
        } catch (error) {
          openDirectoryFailed = true
          openDirectoryError = error instanceof Error ? error.message : String(error)
        }
      }
      const openDirectoryMessage = openDirectoryFailed
        ? `，但未能自动打开目录${openDirectoryError ? `：${openDirectoryError}` : ''}`
        : ''
      setAction({ type: 'success', text: `已保存 ${fileCount} 个文件到 ${savedDirectories}${openDirectoryMessage}${usageSyncMessage}` })
      setDownloadProgress((current) => current ? { ...current, phase: 'completed', current: current.total, total: current.total, percent: 100 } : current)
      window.setTimeout(() => setDownloadProgress((current) => current?.phase === 'completed' ? null : current), 1400)
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setAction({ type: 'error', text: message })
      setDownloadProgress((current) => current ? { ...current, phase: 'error', message } : current)
      return false
    } finally {
      downloadBusyRef.current = false
      refreshDailyUsage()
    }
  }

  const downloadResult = async (record, selection) => {
    const saved = await downloadRecord(record, selection, setResultAction)
    if (!saved) return
    setResult((current) => current?.sourceUrl === record.sourceUrl ? { ...current, status: 'downloaded' } : current)
    setBatchResults((items) => items.map((item) => item.result?.sourceUrl === record.sourceUrl ? { ...item, result: { ...item.result, status: 'downloaded' } } : item))
    setHistory((items) => items.map((item) => item.sourceUrl === record.sourceUrl ? { ...item, status: 'downloaded' } : item))
  }

  const downloadBatchItem = async (record, selection) => {
    const saved = await downloadRecord(record, selection, setBatchAction)
    if (!saved) return
    setBatchResults((items) => items.map((item) => item.result?.sourceUrl === record.sourceUrl ? { ...item, result: { ...item.result, status: 'downloaded' } } : item))
    setHistory((items) => items.map((item) => item.sourceUrl === record.sourceUrl ? { ...item, status: 'downloaded' } : item))
  }

  const openBatchDownload = () => {
    const successfulIndices = batchResults.map((item, index) => item.result ? index : -1).filter((index) => index >= 0)
    setBatchDownloadSelection(successfulIndices)
    setBatchAction(null)
    setBatchDownloadOpen(true)
  }

  const toggleBatchDownloadItem = (index) => {
    setBatchDownloadSelection((items) => items.includes(index) ? items.filter((item) => item !== index) : [...items, index].sort((a, b) => a - b))
  }

  const downloadBatchResults = async () => {
    const selectedItems = batchDownloadSelection.map((index) => ({ index, record: batchResults[index]?.result })).filter((item) => item.record)
    if (!selectedItems.length) return
    setBatchDownloadOpen(false)
    setBatchAction({ type: 'loading', text: `准备批量保存 ${selectedItems.length} 条内容…` })
    let savedCount = 0
    let failedCount = 0
    for (let position = 0; position < selectedItems.length; position += 1) {
      const { record } = selectedItems[position]
      const selection = record.mediaType === 'image' ? { images: true } : { video: true }
      const saved = await downloadRecord(record, selection, (action) => {
        if (action.type === 'loading') setBatchAction({ type: 'loading', text: `正在保存 ${position + 1}/${selectedItems.length}：${record.title}` })
        if (action.type === 'error') setBatchAction({ type: 'error', text: `${record.title}：${action.text}` })
      }, { openAfterDownload: position === selectedItems.length - 1 })
      if (saved) {
        savedCount += 1
        setBatchResults((items) => items.map((item) => item.result?.sourceUrl === record.sourceUrl ? { ...item, result: { ...item.result, status: 'downloaded' } } : item))
        setHistory((items) => items.map((item) => item.sourceUrl === record.sourceUrl ? { ...item, status: 'downloaded' } : item))
      } else {
        failedCount += 1
      }
    }
    setBatchAction({
      type: failedCount ? 'error' : 'success',
      text: failedCount ? `批量下载完成：成功 ${savedCount} 条，失败 ${failedCount} 条` : `批量下载完成，已保存 ${savedCount} 条内容`,
    })
  }

  const copyRecordSource = async (record, setAction = setRecordAction) => {
    if (!record?.sourceUrl) return
    try {
      await navigator.clipboard.writeText(record.sourceUrl)
      setAction({ type: 'success', text: '原始分享链接已复制' })
    } catch {
      setAction({ type: 'error', text: '复制失败，请稍后重试' })
    }
  }

  const copyResultCover = async (record) => {
    if (!record?.thumbnail) return
    try {
      await navigator.clipboard.writeText(record.thumbnail)
      setResultAction({ type: 'success', text: '高清封面链接已复制' })
    } catch {
      setResultAction({ type: 'error', text: '复制封面链接失败，请稍后重试' })
    }
  }

  const useRecordLink = (record) => {
    if (!record?.sourceUrl) return
    setUrl(record.sourceUrl)
    setNotice(null)
    setActive('home')
  }

  const requestDeleteRecord = (record) => {
    setDeleteError('')
    setDeleteTarget(record)
  }

  const closeDeleteDialog = () => {
    if (deleteLoading) return
    setDeleteTarget(null)
    setDeleteError('')
  }

  const confirmDeleteRecord = async () => {
    if (!deleteTarget || deleteLoading) return
    setDeleteLoading(true)
    setDeleteError('')
    try {
      await deleteParseRecord(user.id, deleteTarget.id)
      if (favoriteIds.includes(deleteTarget.id)) await removeFavorite(user.id, deleteTarget.id).catch(() => {})
      const nextTotal = Math.max(0, recordsTotal - 1)
      const nextTotalPages = Math.ceil(nextTotal / RECORDS_PAGE_SIZE)
      const nextPage = Math.min(recordsPage, Math.max(1, nextTotalPages))
      setHistory((items) => items.filter((item) => item.id !== deleteTarget.id))
      setFavoriteIds((ids) => ids.filter((id) => id !== deleteTarget.id))
      setFavoriteItems((items) => items.filter((item) => item.id !== deleteTarget.id))
      setFavoritesTotal((total) => favoriteIds.includes(deleteTarget.id) ? Math.max(0, total - 1) : total)
      setFavoritesRefreshKey((value) => value + 1)
      setRecordsTotal(nextTotal)
      setRecordsTotalPages(nextTotalPages)
      setDeleteTarget(null)
      setRecordsLoading(true)
      if (nextPage !== recordsPage) setRecordsPage(nextPage)
      else setRecordsRefreshKey((value) => value + 1)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '删除失败，请稍后重试')
    } finally {
      setDeleteLoading(false)
    }
  }

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return undefined
    const unlisten = getCurrentWindow().onCloseRequested((event) => {
      event.preventDefault()
      setExitConfirmOpen(true)
    })
    return () => { unlisten.then((stopListening) => stopListening()) }
  }, [])

  useEffect(() => {
    if (!exitConfirmOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        setExitConfirmOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [exitConfirmOpen])

  useEffect(() => {
    if (!user?.id) return undefined

    const controller = new AbortController()
    getParseEngines(user.id, { signal: controller.signal }).then((engines) => {
      setParseEngines(engines)
      setParseEngine((current) => current === 'auto' || engines.some((engine) => engine.key === current && engine.accessible) ? current : 'auto')
    }).catch((error) => {
      if (error?.name !== 'AbortError') setParseEnginesError(error instanceof Error ? error.message : '获取接口引擎失败')
    }).finally(() => {
      if (!controller.signal.aborted) setParseEnginesLoading(false)
    })
    return () => controller.abort()
  }, [user?.id, parseEnginesRefreshKey])

  useEffect(() => {
    if (!user?.id) return undefined

    const controller = new AbortController()

    getParseRecords(user.id, {
      page: recordsPage,
      pageSize: RECORDS_PAGE_SIZE,
      signal: controller.signal,
    }).then((records) => {
      setHistory(records.items)
      setRecordsTotal(records.total)
      setRecordsTotalPages(records.totalPages)
    }).catch((error) => {
      if (error?.name !== 'AbortError') {
        setRecordsError(error instanceof Error ? error.message : '加载解析记录失败，请稍后重试')
      }
    }).finally(() => {
      if (!controller.signal.aborted) setRecordsLoading(false)
    })

    return () => controller.abort()
  }, [user?.id, recordsPage, recordsRefreshKey])

  useEffect(() => {
    writeSettings(settings)
    if (!settings.rememberLastPage) window.localStorage.removeItem(LAST_PAGE_STORAGE_KEY)
  }, [settings])

  useEffect(() => {
    if (!user?.id || !settings.rememberLastPage) return
    window.localStorage.setItem(LAST_PAGE_STORAGE_KEY, active === 'record' ? 'history' : active)
  }, [active, settings.rememberLastPage, user?.id])

  useEffect(() => {
    if (!user?.id || !settings.autoClipboard || active !== 'home' || url.trim() || isParsing) return undefined
    const readClipboardLink = async () => {
      try {
        if (typeof navigator.clipboard?.readText !== 'function') return
        const clipboardText = await navigator.clipboard.readText()
        const link = extractShareUrl(clipboardText)
        if (!link || link === lastClipboardLinkRef.current) return
        lastClipboardLinkRef.current = link
        setUrl(link)
        setNotice({ type: 'success', text: '已从剪贴板识别并填入视频链接' })
      } catch {
        // 系统未授予剪贴板权限时保持静默，仍可使用页面上的“粘贴”按钮。
      }
    }
    const handleVisibility = () => { if (document.visibilityState === 'visible') readClipboardLink() }
    readClipboardLink()
    window.addEventListener('focus', readClipboardLink)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('focus', readClipboardLink)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [active, isParsing, settings.autoClipboard, url, user?.id])

  useEffect(() => {
    if (!user?.id) return undefined
    const controller = new AbortController()

    getFavorites(user.id, {
      page: favoritesPage,
      pageSize: 20,
      signal: controller.signal,
    }).then((response) => {
      const lastAvailablePage = Math.max(1, response.totalPages)
      if (favoritesPage > lastAvailablePage) {
        setFavoritesPage(lastAvailablePage)
        setFavoritesLoading(true)
        return
      }
      setFavoriteItems(response.items)
      setFavoritesTotal(response.total)
      setFavoritesTotalPages(response.totalPages)
      setFavoritesError('')
      setFavoriteIds((ids) => [...new Set([...ids, ...response.items.map((item) => item.id)])])
    }).catch((error) => {
      if (error?.name !== 'AbortError') setFavoritesError(error instanceof Error ? error.message : '加载收藏失败，请稍后重试')
    }).finally(() => {
      if (!controller.signal.aborted) setFavoritesLoading(false)
    })

    return () => controller.abort()
  }, [user?.id, favoritesPage, favoritesRefreshKey])

  useEffect(() => {
    if (!user?.id || !favoriteCheckIds.length) return undefined
    const controller = new AbortController()

    checkFavoriteIds(user.id, favoriteCheckIds, { signal: controller.signal }).then((checkedIds) => {
      setFavoriteIds((ids) => [...new Set([
        ...ids.filter((id) => !favoriteCheckIds.includes(id)),
        ...checkedIds,
      ])])
    }).catch(() => {})

    return () => controller.abort()
  }, [user?.id, favoriteCheckIds])

  useEffect(() => {
    if (!favoriteNotice) return undefined
    const timeout = window.setTimeout(() => setFavoriteNotice(null), 2600)
    return () => window.clearTimeout(timeout)
  }, [favoriteNotice])

  useEffect(() => {
    if (!engineDialogOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setEngineDialogOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [engineDialogOpen])

  useEffect(() => {
    if (!logoutConfirmOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setLogoutConfirmOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [logoutConfirmOpen])

  useEffect(() => {
    if (!accountProfileOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        accountProfileControllerRef.current?.abort()
        accountProfileControllerRef.current = null
        setAccountProfileOpen(false)
        setAccountProfileLoading(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [accountProfileOpen])

  useEffect(() => {
    if (!deleteTarget) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !deleteLoading) {
        setDeleteTarget(null)
        setDeleteError('')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [deleteTarget, deleteLoading])

  const exitConfirmDialog = exitConfirmOpen && <div className="confirm-backdrop exit-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setExitConfirmOpen(false) }}><section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-dialog-title" aria-describedby="exit-dialog-description"><span className="confirm-dialog-icon"><LogOut size={22} /></span><div className="confirm-dialog-copy"><h2 id="exit-dialog-title">确认退出应用？</h2><p id="exit-dialog-description">退出后当前任务将停止，确定要关闭 ClipFetch 吗？</p></div><div className="confirm-dialog-actions"><button className="confirm-cancel" type="button" autoFocus onClick={() => setExitConfirmOpen(false)}>取消</button><button className="confirm-danger" type="button" onClick={() => getCurrentWindow().destroy()}><LogOut size={15} />确认退出</button></div></section></div>

  if (!user) return <><AuthScreen onAuthenticated={handleAuthenticated} />{exitConfirmDialog}</>

  return (
    <div className={`app-shell ${settings.reduceMotion ? 'reduce-motion' : ''}`}>
      <aside className="sidebar">
        <button className="brand" type="button" onClick={() => setActive('home')}>
          <BrandMark />
          <span><strong>ClipFetch</strong><small>视频解析工具</small></span>
        </button>

        <nav className="nav-list" aria-label="主导航">
          <p>工作区</p>
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} className={active === id || (active === 'record' && id === 'history') ? 'is-active' : ''} type="button" onClick={() => { setActive(id); if (id === 'home' && recordsPage !== 1) setRecordsPage(1) }}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'history' && recordsTotal > 0 && <em>{recordsTotal > 99 ? '99+' : recordsTotal}</em>}
              {id === 'favorites' && favoritesTotal > 0 && <em>{favoritesTotal > 99 ? '99+' : favoritesTotal}</em>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className={active === 'settings' ? 'settings-link is-active' : 'settings-link'} type="button" onClick={() => setActive('settings')}>
            <Settings size={18} strokeWidth={1.8} /><span>设置</span><ChevronRight size={15} />
          </button>
          <div className="privacy-note"><ShieldCheck size={17} /><span><strong>账号数据保护</strong><small>解析记录仅对当前账号可见</small></span></div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div><h1>{active === 'home' ? '视频解析' : active === 'batch' ? '批量解析' : active === 'history' ? '解析记录' : active === 'record' ? '记录详情' : active === 'favorites' ? '我的收藏' : active === 'vip' ? '会员中心' : '应用设置'}</h1><p>{active === 'home' ? '从单条分享链接提取清晰、无水印的媒体' : active === 'batch' ? '一次处理最多 10 条分享链接，并集中下载结果' : active === 'history' ? '查看当前账号最近解析完成的内容' : active === 'record' ? '观看并保存这条记录中的媒体内容' : active === 'favorites' ? '集中查看你保存的视频' : active === 'vip' ? '升级会员，解锁更高额度和高清保存能力' : '设置下载与应用行为'}</p></div>
          <div className="topbar-actions">
            <button className="topbar-usage" type="button" aria-haspopup="dialog" aria-expanded={dailyUsageOpen} title="查看今日解析与下载额度" onClick={() => { setDailyUsageOpen(true); refreshDailyUsage() }}><span className="topbar-usage-icon"><Gauge size={19} /></span><span className="topbar-usage-copy"><strong>今日额度</strong><small>查看使用情况</small></span><ChevronRight size={13} /></button>
            <button className={`engine-status${parseEnginesError ? ' is-error' : ''}`} type="button" aria-haspopup="dialog" aria-expanded={engineDialogOpen} title={parseEnginesError || '点击切换解析接口引擎'} onClick={() => { setEngineDialogOpen(true); if (parseEnginesError) retryParseEngines() }}><span /><div><strong>{parseEnginesError ? '引擎列表加载失败' : '解析服务可用'}</strong><small>{parseEnginesLoading ? '正在读取接口引擎' : activeParseEngine ? `${activeParseEngine.name} · ${activeParseEngine.description}` : '智能路由 · 自动匹配'}</small></div><ChevronRight className="engine-status-chevron" size={14} /></button><button className="account-chip" type="button" aria-label="查看账号全部信息" title="查看账号全部信息" onClick={openAccountProfile}><UserAvatar user={user} /><span className="account-chip-copy"><strong>{user.name}</strong><small>{user.email || `UID ${user.uid}`}</small></span><ChevronRight className="account-chip-arrow" size={15} /></button><button className="topbar-logout" type="button" aria-label="退出登录" title="退出登录" onClick={() => setLogoutConfirmOpen(true)}><LogOut size={17} /></button>
          </div>
        </header>

        {active === 'home' && (
          <div className="home-page">
            <section className="parse-section">
              <div className="parse-heading"><span className="sparkle"><Sparkles size={17} /></span><div><h2>粘贴视频分享链接</h2><p>自动识别平台，并优先获取最高可用清晰度</p></div></div>
              <div className={`link-field ${notice?.type === 'error' ? 'has-error' : ''}`}>
                <Link2 size={20} strokeWidth={1.8} />
                <input aria-label="视频链接" value={url} onChange={(event) => updateUrl(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && !isParsing && startParsing('single')} placeholder="粘贴一条分享链接或包含链接的整段分享文案" />
                {!url && <button className="paste-link" aria-label="粘贴链接" title="从剪贴板粘贴" type="button" onClick={pasteLink}><ClipboardPaste size={15} />粘贴</button>}
                {url && !(isParsing && parseMode === 'single') && <button className="clear-link" aria-label="清空链接" type="button" onClick={() => { setUrl(''); setResult(null); setResultAction(null); setNotice(null) }}><X size={16} /></button>}
                <button className={`parse-action ${isParsing && parseMode === 'single' ? 'is-cancel' : ''}`} type="button" onClick={() => startParsing('single')}>{isParsing && parseMode === 'single' ? <><X size={16} />取消解析</> : <>开始解析<ArrowRight size={17} /></>}</button>
              </div>
              <div className="parse-meta"><span><ShieldCheck size={14} />仅用于解析媒体，结果自动同步至当前账号</span><span className={`platform-detected ${extractShareUrl(url) ? 'is-detected' : ''}`}>{selectedPlatform}</span></div>
              {notice && <div className={`notice is-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.type === 'success' ? <CheckCircle2 size={16} /> : notice.type === 'error' ? <X size={16} /> : notice.type === 'cancelled' ? <AlertCircle size={16} /> : <span className="spinner dark" />}{notice.text}</div>}
            </section>

            <div className={`home-grid ${result || !settings.showRecentRecords ? 'has-result' : ''}`}>
              <section className={`result-card ${result ? 'has-result' : ''}`}>
                <div className="section-title"><div><span>解析结果</span><h2>{result ? result.mediaType === 'image' ? '图片已准备好' : '视频已准备好' : '等待视频链接'}</h2></div>{result && <StatusPill status={result.status} />}</div>
                {result ? (
                  <HomeParseResult key={result.id} result={result} action={resultAction} onDownload={downloadResult} onCopySource={(record) => copyRecordSource(record, setResultAction)} onCopyCover={copyResultCover} onFavorite={toggleFavorite} isFavorite={favoriteIds.includes(result.id)} favoritePending={favoritePendingKeys.includes(favoriteKey(result))} autoplayMotion={settings.autoplayMotion && !settings.reduceMotion} onReset={() => { setResult(null); setResultAction(null); setNotice(null) }} />
                ) : (
                  <div className="empty-result"><EmptyIllustration /><h3>视频信息会显示在这里</h3><p>粘贴分享链接后，你可以预览封面、确认标题并选择下载。</p></div>
                )}
              </section>

              {!result && settings.showRecentRecords && <section className="recent-card">
                <div className="section-title"><div><span>最近活动</span><h2>解析记录</h2></div><button className="view-all" type="button" onClick={() => setActive('history')}>查看全部<ArrowRight size={14} /></button></div>
                <RecentRecords items={history.slice(0, 4)} loading={recordsLoading} error={recordsError} onRetry={refreshRecords} onOpen={openRecord} />
              </section>}
            </div>

            <section className="platform-strip"><span>支持平台</span><div><PlatformBrandIcon platform="douyin" />抖音</div><div><PlatformBrandIcon platform="kuaishou" />快手</div><div><PlatformBrandIcon platform="redbook" />小红书</div><div><PlatformBrandIcon platform="bilibili" />哔哩哔哩</div><div><PlatformBrandIcon platform="tiktok" />TikTok</div><small>另支持 X、Instagram、YouTube、Facebook 等平台</small></section>
          </div>
        )}

        {active === 'batch' && (
          <div className="home-page batch-page">
            <div className="batch-workspace-grid">
              <section className={`batch-compose-card ${batchNotice?.type === 'error' ? 'has-error' : ''}`}>
                <header className="batch-card-heading"><span>01</span><div><h3>添加解析链接</h3><p>每行一条，或直接粘贴包含多个链接的分享文案</p></div><div className={`batch-limit-pill ${batchInputUrls.length > 10 ? 'is-over' : ''}`}><strong>{batchInputUrls.length}</strong><span>/ 10</span><small>条链接</small></div></header>
                <div className="batch-editor-toolbar"><span><Link2 size={13} />链接输入区</span><div><button type="button" onClick={pasteBatchLinks}><ClipboardPaste size={13} />从剪贴板粘贴</button><button type="button" disabled={!batchUrl || (isParsing && parseMode === 'batch')} onClick={() => { setBatchUrl(''); setBatchResults([]); setBatchTotal(0); setSelectedBatchIndex(null); setBatchDownloadOpen(false); setBatchAction(null); setBatchNotice(null) }}><Trash2 size={13} />清空</button></div></div>
                <div className="batch-editor-shell"><textarea aria-label="批量解析链接" value={batchUrl} onChange={(event) => updateBatchUrl(event.target.value)} placeholder={'在这里粘贴链接，例如：\nhttps://v.douyin.com/...\nhttps://www.xiaohongshu.com/...'} /><span className="batch-editor-corner"><ListVideo size={15} /></span></div>
                <div className="batch-capacity"><div><span style={{ width: `${Math.min(100, batchInputUrls.length * 10)}%` }} /></div><small>{batchInputUrls.length > 10 ? `超出 ${batchInputUrls.length - 10} 条，请移除后开始` : batchInputUrls.length ? `还可添加 ${10 - batchInputUrls.length} 条链接` : '最多可添加 10 条链接'}</small></div>
                <button className={`batch-primary-action ${isParsing && parseMode === 'batch' ? 'is-cancel' : ''}`} type="button" disabled={(isParsing && parseMode !== 'batch') || (!isParsing && (!batchInputUrls.length || batchInputUrls.length > 10))} onClick={() => startParsing('batch')}>{isParsing && parseMode === 'batch' ? <><X size={17} />取消当前批量任务</> : <><Sparkles size={17} />{batchInputUrls.length ? `开始解析 ${batchInputUrls.length} 条链接` : '添加链接后开始解析'}<ArrowRight size={17} /></>}</button>
                <footer><ShieldCheck size={13} /><span>链接只用于媒体解析，成功结果会同步到当前账号的解析记录。</span></footer>
              </section>

              <section className="batch-queue-card">
                <header className="batch-card-heading"><span>02</span><div><h3>确认任务队列</h3><p>解析前检查平台与链接，点击右侧按钮可移除单条</p></div><em>{batchInputUrls.length ? `${batchInputUrls.length} 个任务` : '空队列'}</em></header>
                <div className="batch-queue-list">
                  {batchInputUrls.length ? batchInputUrls.map((itemUrl, index) => {
                    const completed = batchResults[index]
                    const activeItem = isParsing && parseMode === 'batch' && batchResults.length === index
                    const state = completed?.result ? 'success' : completed?.error ? 'error' : activeItem ? 'active' : 'pending'
                    return <div className={`batch-queue-item is-${state}`} key={`${itemUrl}-${index}`}><span className="batch-queue-index">{String(index + 1).padStart(2, '0')}</span><span className="batch-queue-platform"><i /><strong>{detectPlatform(itemUrl)}</strong><small>{itemUrl}</small></span><span className="batch-queue-state">{state === 'success' ? <CheckCircle2 size={14} /> : state === 'error' ? <AlertCircle size={14} /> : state === 'active' ? <span className="spinner dark" /> : <Clock3 size={14} />}{state === 'success' ? '完成' : state === 'error' ? '失败' : state === 'active' ? '解析中' : '待处理'}</span>{!(isParsing && parseMode === 'batch') && <button type="button" aria-label={`移除第 ${index + 1} 条链接`} onClick={() => removeBatchUrl(itemUrl)}><X size={14} /></button>}</div>
                  }) : <div className="batch-queue-empty"><span><Link2 size={23} /></span><strong>等待添加链接</strong><p>识别到的链接会自动排列在这里，方便开始前检查。</p></div>}
                </div>
                <footer><span><i className="is-pending" />待处理</span><span><i className="is-active" />解析中</span><span><i className="is-success" />已完成</span><span><i className="is-error" />失败</span></footer>
              </section>
            </div>

            {batchNotice && <div className={`batch-workspace-notice is-${batchNotice.type}`} role={batchNotice.type === 'error' ? 'alert' : 'status'}><span>{batchNotice.type === 'success' ? <CheckCircle2 size={17} /> : batchNotice.type === 'error' ? <AlertCircle size={17} /> : batchNotice.type === 'cancelled' ? <X size={17} /> : <span className="spinner dark" />}</span><div><strong>{batchNotice.type === 'loading' ? '任务正在执行' : batchNotice.type === 'success' ? '任务处理完成' : batchNotice.type === 'cancelled' ? '任务已取消' : '需要处理'}</strong><p>{batchNotice.text}</p></div></div>}

            <section className={`batch-result-panel ${batchTotal > 0 ? 'has-result' : ''}`}>
              <header className="batch-result-heading"><span><FolderDown size={19} /></span><div><small>03 · 解析结果</small><h3>{batchTotal > 0 ? `已完成 ${batchResults.length}/${batchTotal} 条任务` : '等待任务开始'}</h3></div>{batchTotal > 0 && <StatusPill status={isParsing && parseMode === 'batch' ? 'processing' : batchResults.some((item) => item.error) ? 'error' : 'ready'} />}</header>
              {batchTotal > 0 ? <BatchParseResults items={batchResults} total={batchTotal} isParsing={isParsing && parseMode === 'batch'} selectedIndex={selectedBatchIndex} action={batchAction} favoriteIds={favoriteIds} favoritePendingKeys={favoritePendingKeys} autoplayMotion={settings.autoplayMotion && !settings.reduceMotion} onSelect={(index) => { setSelectedBatchIndex((current) => current === index ? null : index); setBatchAction(null) }} onBatchDownload={openBatchDownload} onDownload={downloadBatchItem} onCopySource={(record) => copyRecordSource(record, setBatchAction)} onCopyCover={async (record) => { try { await navigator.clipboard.writeText(record.thumbnail); setBatchAction({ type: 'success', text: '高清封面链接已复制' }) } catch { setBatchAction({ type: 'error', text: '复制封面链接失败，请稍后重试' }) } }} onFavorite={toggleFavorite} onReset={() => { setBatchResults([]); setBatchTotal(0); setSelectedBatchIndex(null); setBatchAction(null); setBatchNotice(null) }} /> : <div className="batch-result-empty"><span><ListVideo size={29} /></span><div><strong>尚未开始批量解析</strong><p>任务完成后会生成媒体卡片，可查看详情、单独保存或选择多个作品批量下载。</p></div><div className="batch-result-empty-steps"><span><b>1</b>添加链接</span><i /><span><b>2</b>确认队列</span><i /><span><b>3</b>查看结果</span></div></div>}
            </section>
          </div>
        )}

        {active === 'history' && <LibraryPage grid title="全部解析记录" description={recordsLoading && !history.length ? '正在同步解析记录…' : `共 ${recordsTotal} 条解析记录`} items={history} loading={recordsLoading} error={recordsError} onRetry={refreshRecords} onOpen={openRecord} onUse={useRecordLink} onDelete={requestDeleteRecord} onFavorite={toggleFavorite} favoriteIds={favoriteIds} favoritePendingKeys={favoritePendingKeys} page={recordsPage} totalPages={recordsTotalPages} onPageChange={changeRecordsPage} />}
        {active === 'record' && <RecordDetailPage key={recordDetail ? `${recordDetail.id}-${recordDetail.images?.length || 0}-${recordDetail.liveVideos?.length || 0}` : 'record-loading'} record={recordDetail} loading={recordDetailLoading} error={recordDetailError} action={recordAction} onBack={() => setActive('history')} onRetry={() => openRecord(recordDetail)} onDownload={downloadRecord} onCopySource={copyRecordSource} onFavorite={toggleFavorite} isFavorite={recordDetail ? favoriteIds.includes(recordDetail.id) : false} favoritePending={recordDetail ? favoritePendingKeys.includes(favoriteKey(recordDetail)) : false} autoplayMotion={settings.autoplayMotion && !settings.reduceMotion} />}
        {active === 'favorites' && <LibraryPage title="我的收藏" description={favoritesLoading && !favoriteItems.length ? '正在同步收藏…' : `共 ${favoritesTotal} 个收藏`} items={favoriteItems} loading={favoritesLoading} error={favoritesError} onRetry={refreshFavorites} refreshLabel="刷新收藏" onOpen={openRecord} onUse={useRecordLink} onDelete={requestDeleteRecord} onFavorite={toggleFavorite} favoriteIds={favoriteIds} favoritePendingKeys={favoritePendingKeys} page={favoritesPage} totalPages={favoritesTotalPages} onPageChange={changeFavoritesPage} emptyIcon={Heart} emptyTitle="收藏夹还是空的" emptyText="解析内容后点击收藏按钮，常用内容会同步保存在当前账号下。" emptyAction="去解析视频" onEmptyAction={() => setActive('home')} />}
        {active === 'vip' && <VipPage user={user} onRefreshAccount={refreshAuthenticatedUser} onRefreshUsage={refreshDailyUsage} />}
        {active === 'settings' && <SettingsPage settings={settings} onChange={updateSettings} onReset={restoreDefaultSettings} onCheckUpdates={checkUpdates} updateChecking={updateChecking} />}
      </main>
      {favoriteNotice && <div className={`favorite-toast is-${favoriteNotice.type}`} role={favoriteNotice.type === 'error' ? 'alert' : 'status'}>{favoriteNotice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}<span>{favoriteNotice.text}</span></div>}
      {accountProfileOpen && <AccountProfileModal profile={accountProfile} loading={accountProfileLoading} error={accountProfileError} onClose={closeAccountProfile} onRetry={loadAccountProfile} />}
      {dailyUsageOpen && <DailyUsageModal usage={dailyUsage} loading={dailyUsageLoading} error={dailyUsageError} onRefresh={refreshDailyUsage} onOpenChange={setDailyUsageOpen} onUpgrade={() => { setDailyUsageOpen(false); setActive('vip') }} />}
      {batchDownloadOpen && <BatchDownloadDialog items={batchResults} selectedIndices={batchDownloadSelection} onToggle={toggleBatchDownloadItem} onToggleAll={() => { const successful = batchResults.map((item, index) => item.result ? index : -1).filter((index) => index >= 0); setBatchDownloadSelection((current) => current.length === successful.length ? [] : successful) }} onClose={() => setBatchDownloadOpen(false)} onConfirm={downloadBatchResults} />}
      {engineDialogOpen && <div className="confirm-backdrop engine-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEngineDialogOpen(false) }}><section className="confirm-dialog engine-dialog" role="dialog" aria-modal="true" aria-labelledby="engine-dialog-title" aria-describedby="engine-dialog-description"><div className="engine-dialog-header"><span className="engine-dialog-icon"><Zap size={21} /></span><div><h2 id="engine-dialog-title">选择接口引擎</h2><p id="engine-dialog-description">接口状态由云端实时返回，智能路由会自动匹配平台专线。</p></div></div><div className="engine-dialog-list" role="radiogroup" aria-label="解析接口引擎"><button className={parseEngine === 'auto' ? 'is-selected' : ''} type="button" role="radio" aria-checked={parseEngine === 'auto'} onClick={() => { setParseEngine('auto'); setEngineDialogOpen(false) }}><span><Sparkles size={17} /></span><div><strong>智能路由</strong><small>自动匹配最佳接口与平台专线</small></div><em>推荐</em>{parseEngine === 'auto' && <Check size={16} />}</button>{parseEnginesLoading && !parseEngines.length && <div className="engine-dialog-state"><span className="spinner dark" />正在获取接口引擎…</div>}{parseEnginesError && !parseEngines.length && <div className="engine-dialog-state is-error"><AlertCircle size={17} /><span>{parseEnginesError}</span><button type="button" onClick={retryParseEngines}>重试</button></div>}{parseEngines.map((engine) => <button className={parseEngine === engine.key ? 'is-selected' : ''} key={engine.key} type="button" role="radio" aria-checked={parseEngine === engine.key} disabled={!engine.accessible} title={!engine.accessible ? engine.ban_reason || (engine.vip_only ? '仅会员可用' : '接口已停用') : engine.description} onClick={() => { setParseEngine(engine.key); setEngineDialogOpen(false) }}><span><Zap size={17} /></span><div><strong>{engine.name}</strong><small>{engine.description}</small></div>{engine.vip_only && <em>VIP</em>}{!engine.accessible && <em>{engine.banned ? '受限' : '停用'}</em>}{parseEngine === engine.key && <Check size={16} />}</button>)}</div><div className="confirm-dialog-actions"><button className="confirm-cancel" type="button" autoFocus onClick={() => setEngineDialogOpen(false)}>取消</button></div></section></div>}
      {exitConfirmDialog}
      {logoutConfirmOpen && <div className="confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLogoutConfirmOpen(false) }}><section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-dialog-title" aria-describedby="logout-dialog-description"><span className="confirm-dialog-icon"><LogOut size={22} /></span><div className="confirm-dialog-copy"><h2 id="logout-dialog-title">确认退出登录？</h2><p id="logout-dialog-description">退出后将结束当前会话，下次使用需要重新输入账号和密码。</p></div><div className="confirm-dialog-actions"><button className="confirm-cancel" type="button" autoFocus onClick={() => setLogoutConfirmOpen(false)}>取消</button><button className="confirm-danger" type="button" onClick={logout}><LogOut size={15} />确认退出</button></div></section></div>}
      {deleteTarget && <div className="confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeleteDialog() }}><section className="confirm-dialog delete-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title" aria-describedby="delete-dialog-description"><span className="confirm-dialog-icon is-delete"><Trash2 size={22} /></span><div className="confirm-dialog-copy"><h2 id="delete-dialog-title">删除这条解析记录？</h2><p id="delete-dialog-description">“{deleteTarget.title}”将从解析记录中移除，此操作无法撤销。</p></div>{deleteError && <div className="confirm-error" role="alert"><AlertCircle size={14} />{deleteError}</div>}<div className="confirm-dialog-actions"><button className="confirm-cancel" type="button" autoFocus disabled={deleteLoading} onClick={closeDeleteDialog}>取消</button><button className="confirm-danger" type="button" disabled={deleteLoading} onClick={confirmDeleteRecord}>{deleteLoading ? <><span className="spinner" />正在删除</> : <><Trash2 size={15} />确认删除</>}</button></div></section></div>}
      <DownloadProgressModal progress={downloadProgress} onClose={() => setDownloadProgress(null)} />
      <UpdateDialog update={updateInfo} action={updateAction} onLater={() => { setUpdateInfo(null); setUpdateAction(null) }} onDownload={openUpdateDownload} />
    </div>
  )
}

function recordMeta(item) {
  return [item.platform, item.author, item.mediaType === 'image' ? '图文' : '视频', item.time].filter(Boolean).join(' · ')
}

function RecentRecords({ items, loading, error, onRetry, onOpen }) {
  if (loading && !items.length) {
    return <div className="recent-list recent-skeletons" aria-label="正在加载解析记录">{[0, 1, 2].map((value) => <div className="recent-skeleton" key={value}><i /><span><i /><i /></span></div>)}</div>
  }
  if (error && !items.length) {
    return <div className="recent-state is-error"><AlertCircle size={22} /><strong>记录加载失败</strong><p>{error}</p><button type="button" onClick={onRetry}><RefreshCw size={13} />重新加载</button></div>
  }
  if (!items.length) {
    return <div className="recent-state"><History size={23} /><strong>还没有解析记录</strong><p>成功解析的内容会自动显示在这里</p></div>
  }
  return <div className="recent-list">{items.map((item) => <button className="recent-item" key={item.id} type="button" onClick={() => onOpen(item)}><VideoThumb item={item} /><span className="recent-copy"><strong>{item.title}</strong><small>{item.platform} · {item.time}</small></span><ChevronRight size={16} /></button>)}</div>
}

function BatchParseResults({ items, total, isParsing, selectedIndex, action, favoriteIds, favoritePendingKeys, autoplayMotion, onSelect, onBatchDownload, onDownload, onCopySource, onCopyCover, onFavorite, onReset }) {
  const successCount = items.filter((item) => item.result).length
  const failedCount = items.filter((item) => item.error).length
  const selectedItem = selectedIndex === null ? null : items[selectedIndex]
  const selectedDetailRef = useRef(null)

  useEffect(() => {
    if (selectedIndex === null) return undefined
    const frame = window.requestAnimationFrame(() => {
      selectedDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selectedIndex])

  return (
    <div className="batch-results">
      <div className="batch-results-toolbar">
        <div className="batch-results-summary"><span>{isParsing ? <span className="spinner dark" /> : <CheckCircle2 size={17} />}</span><div><strong>{isParsing ? '正在逐条解析' : '批量解析已完成'}</strong><small>{isParsing ? `当前进度 ${items.length}/${total}` : '点击结果卡片可展开完整媒体详情'}</small></div></div>
        <div className="batch-result-stats"><span className="is-success"><b>{successCount}</b>成功</span><span className="is-error"><b>{failedCount}</b>失败</span><span><b>{Math.max(0, total - items.length)}</b>待处理</span></div>
        {!isParsing && items.length === total && successCount > 0 && <button type="button" onClick={onBatchDownload}><Download size={15} />批量下载</button>}
      </div>
      <div className="batch-progress" aria-label={`批量解析进度 ${items.length}/${total}`}><span style={{ width: `${total ? (items.length / total) * 100 : 0}%` }} /></div>
      <div className="batch-result-grid">
        {items.map((item, index) => {
          const parsed = item.result
          const selected = selectedIndex === index
          const cover = parsed?.thumbnail || parsed?.images?.[0] || ''
          return (
            <button className={`batch-result-card ${selected ? 'is-selected' : ''} ${parsed ? '' : 'is-failed'}`} key={`${item.url}-${index}`} type="button" disabled={!parsed} onClick={() => onSelect(index)}>
              <span className="batch-result-cover">{cover ? <img src={cover} alt="" referrerPolicy="no-referrer" /> : parsed ? <Images size={25} /> : <AlertCircle size={25} />}<i>{index + 1}</i></span>
              <span className="batch-result-copy"><strong>{parsed?.title || item.url}</strong><small>{parsed ? `${parsed.platform} · 点击查看详情` : item.error || '解析失败'}</small></span>
              <span className={`batch-result-state ${parsed ? 'is-success' : 'is-error'}`}>{parsed ? <CheckCircle2 size={13} /> : <X size={13} />}{parsed ? '成功' : '失败'}</span>
            </button>
          )
        })}
        {isParsing && items.length < total && <div className="batch-result-pending"><span className="spinner dark" /><strong>正在解析第 {items.length + 1} 条</strong><small>剩余 {total - items.length} 条</small></div>}
      </div>
      {!selectedItem?.result && action && action.type !== 'loading' && <div className={`detail-action-message batch-action-message is-${action.type}`} role={action.type === 'error' ? 'alert' : 'status'}>{action.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}<span>{action.text}</span></div>}
      {selectedItem?.result && <div className="batch-selected-detail" ref={selectedDetailRef}><HomeParseResult key={`${selectedItem.result.sourceUrl}-${selectedItem.result.id}`} result={selectedItem.result} action={action} onDownload={onDownload} onCopySource={onCopySource} onCopyCover={onCopyCover} onFavorite={onFavorite} isFavorite={favoriteIds.includes(selectedItem.result.id)} favoritePending={favoritePendingKeys.includes(selectedItem.result.isRemote === false ? `url:${selectedItem.result.sourceUrl}` : `id:${selectedItem.result.id}`)} autoplayMotion={autoplayMotion} onReset={onReset} /></div>}
    </div>
  )
}

function BatchDownloadDialog({ items, selectedIndices, onToggle, onToggleAll, onClose, onConfirm }) {
  const successfulItems = items.map((item, index) => ({ ...item, index })).filter((item) => item.result)
  const allSelected = successfulItems.length > 0 && selectedIndices.length === successfulItems.length

  useEffect(() => {
    const handleKeyDown = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="confirm-backdrop batch-download-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="batch-download-dialog" role="dialog" aria-modal="true" aria-labelledby="batch-download-title">
        <header>
          <span className="batch-download-symbol"><FolderDown size={22} /></span>
          <div className="batch-download-title-copy"><small>DOWNLOAD QUEUE</small><h2 id="batch-download-title">批量下载</h2><p>选择需要保存的作品，系统将按队列顺序下载原始媒体</p></div>
          <span className="batch-download-total"><strong>{successfulItems.length}</strong> 个作品</span>
          <button type="button" aria-label="关闭" onClick={onClose}><X size={17} /></button>
        </header>
        <div className="batch-download-toolbar">
          <button className="batch-select-all" type="button" onClick={onToggleAll}>
            <span className={allSelected ? 'is-checked' : ''}>{allSelected && <Check size={12} />}</span>
            <div><strong>{allSelected ? '已选择全部作品' : '选择全部作品'}</strong><small>点击一次快速切换全部项目</small></div>
          </button>
          <div className="batch-download-selection"><span>已选</span><strong>{selectedIndices.length}</strong><i>/</i><small>{successfulItems.length}</small></div>
        </div>
        <div className="batch-download-list">
          {successfulItems.map((item) => {
            const selected = selectedIndices.includes(item.index)
            const cover = item.result.thumbnail || item.result.images?.[0] || ''
            const isImage = item.result.mediaType === 'image'
            const mediaCount = item.result.images?.length || 1
            return (
              <button className={selected ? 'is-selected' : ''} type="button" aria-pressed={selected} key={`${item.url}-${item.index}`} onClick={() => onToggle(item.index)}>
                <span className="batch-download-media">{cover ? <img src={cover} alt="" referrerPolicy="no-referrer" /> : isImage ? <Images size={22} /> : <Video size={22} />}<i>{String(item.index + 1).padStart(2, '0')}</i></span>
                <span className="batch-download-item-copy"><strong title={item.result.title}>{item.result.title}</strong><small><span>{item.result.platform}</span><i />{isImage ? <><Images size={12} />{mediaCount} 项原始媒体</> : <><Video size={12} />视频原片</>}</small></span>
                <span className={`batch-download-check ${selected ? 'is-checked' : ''}`}>{selected && <Check size={12} />}</span>
              </button>
            )
          })}
        </div>
        <footer><div className="batch-download-footer-copy"><strong>{selectedIndices.length ? `准备下载 ${selectedIndices.length} 个作品` : '尚未选择作品'}</strong><small>{selectedIndices.length ? '文件将保存到设置中的下载目录' : '至少选择一个作品后才能开始下载'}</small></div><div><button className="confirm-cancel" type="button" onClick={onClose}>取消</button><button className="batch-download-confirm" type="button" disabled={!selectedIndices.length} onClick={onConfirm}><Download size={15} />开始下载<span>{selectedIndices.length}</span></button></div></footer>
      </section>
    </div>
  )
}

function HomeParseResult({ result, action, onDownload, onCopySource, onCopyCover, onFavorite, isFavorite, favoritePending, autoplayMotion, onReset }) {
  const images = result.images?.length ? result.images : [result.thumbnail].filter(Boolean)
  const liveVideos = result.liveVideos || []
  const liveCount = liveVideos.filter(Boolean).length
  const mixedVideoCount = images.filter(isLikelyVideoUrl).length
  const isImageResult = result.mediaType === 'image'
  const [selectedIndexes, setSelectedIndexes] = useState(() => images.length === 1 ? [0] : [])
  const toggleIndex = (index) => setSelectedIndexes((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index].sort((a, b) => a - b))
  const toggleAll = () => setSelectedIndexes((current) => current.length === images.length ? [] : images.map((_, index) => index))
  const mediaLabel = isImageResult ? mixedVideoCount ? '图文与视频合集' : liveCount ? '动态图片' : '图文内容' : '视频内容'
  const detailLabel = isImageResult
    ? `${images.length} 项媒体${liveCount ? ` · ${liveCount} 个动态片段` : ''}`
    : [result.resolution, '无水印原片'].filter(Boolean).join(' · ')

  return (
    <div className="home-result-layout">
      <section className="home-result-media">
        <div className="home-result-media-head"><span>{isImageResult ? <Images size={16} /> : <FileVideo2 size={16} />}<strong>{mediaLabel}</strong></span><small>{detailLabel}</small></div>
        {isImageResult ? <ImageGallery images={images} liveVideos={liveVideos} title={result.title} selectedIndexes={selectedIndexes} onToggleIndex={toggleIndex} onToggleAll={toggleAll} autoPlayMotion={autoplayMotion} /> : <VideoPlayer src={result.videoUrl} sources={result.playbackUrls} poster={result.thumbnail} title={result.title} />}
        <footer><ShieldCheck size={13} /><span>媒体直接来自解析结果，可预览后再保存</span></footer>
      </section>

      <aside className="home-result-info">
        <div className="home-result-toolbar"><span>{result.platform}</span><button type="button" onClick={onReset}><RotateCcw size={14} />重新解析</button></div>
        <h3>{result.title}</h3>
        {result.description && result.description !== result.title && <p className="home-result-description">{result.description}</p>}
        <div className="home-result-author"><span>{result.avatarUrl ? <img src={result.avatarUrl} alt="" referrerPolicy="no-referrer" /> : (result.author?.slice(0, 1) || '创')}</span><div><small>内容作者</small><strong>{result.author || '作者信息未提供'}</strong></div></div>
        <div className="home-result-facts"><span><Clock3 size={14} /><small>解析耗时</small><strong>{result.parseTime ? `${result.parseTime.toFixed(2)} 秒` : '已完成'}</strong></span><span>{isImageResult ? <Images size={14} /> : <Video size={14} />}<small>媒体规格</small><strong>{isImageResult ? `${images.length} 项` : (result.resolution || '高清')}</strong></span></div>
        <div className="home-result-source"><span><Link2 size={14} />原始分享链接</span><button type="button" onClick={() => onCopySource(result)}><Copy size={14} />复制</button></div>
        <DownloadOptionsPanel record={result} images={images} liveVideos={liveVideos} selectedIndexes={selectedIndexes} action={action} onDownload={(selection) => onDownload(result, selection)} />
        <div className="home-result-secondary-actions">{result.thumbnail && <button type="button" onClick={() => onCopyCover(result)}><Copy size={15} />复制封面链接</button>}<button className={isFavorite ? 'is-favorite' : ''} type="button" disabled={favoritePending} onClick={() => onFavorite(result)}>{favoritePending ? <span className="spinner dark" /> : <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} />}{favoritePending ? '同步中' : isFavorite ? '已收藏' : '收藏'}</button></div>
        {result.ossAsync && <div className="home-result-tip"><RefreshCw size={13} />长期下载地址正在后台同步，当前地址仍可播放和保存。</div>}
        {action && action.type !== 'loading' && <div className={`detail-action-message is-${action.type}`} role={action.type === 'error' ? 'alert' : 'status'}>{action.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}<span>{action.text}</span></div>}
      </aside>
    </div>
  )
}

function formatPlayerTime(value) {
  if (!Number.isFinite(value) || value < 0) return '00:00'
  const seconds = Math.floor(value)
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function VideoPlayer({ src, sources = null, poster, title }) {
  const videoRef = useRef(null)
  const playerRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [muted, setMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const [sourceIndex, setSourceIndex] = useState(0)
  const sourceList = useMemo(() => [...new Set([src, ...(Array.isArray(sources) ? sources : [])].filter(Boolean))], [src, sources])
  const currentSource = sourceList[sourceIndex] || ''
  const progress = duration ? Math.min(100, (currentTime / duration) * 100) : 0

  const tryNextSource = () => {
    setPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    if (sourceIndex < sourceList.length - 1) {
      setBuffering(true)
      setSourceIndex((index) => index + 1)
      return
    }
    setBuffering(false)
    setFailed(true)
  }

  const togglePlay = async () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      try { await video.play() } catch { tryNextSource() }
    } else {
      video.pause()
    }
  }

  const seek = (event) => {
    const value = Number(event.target.value)
    if (videoRef.current) videoRef.current.currentTime = value
    setCurrentTime(value)
  }

  const toggleMuted = () => {
    if (!videoRef.current) return
    videoRef.current.muted = !videoRef.current.muted
    setMuted(videoRef.current.muted)
  }

  if (failed) {
    return <div className="detail-media-empty player-error"><FileVideo2 size={31} /><strong>所有播放线路均不可用</strong><p>可能是视频编码暂不受系统支持，或媒体地址已经失效。你仍可直接保存原片。</p><button type="button" onClick={() => { setSourceIndex(0); setFailed(false); setBuffering(true) }}><RefreshCw size={14} />重新尝试播放</button></div>
  }

  return (
    <div className={`video-player ${playing ? 'is-playing' : 'is-paused'} ${buffering ? 'is-buffering' : ''}`} ref={playerRef}>
      <video key={currentSource} ref={videoRef} src={currentSource} poster={poster || undefined} playsInline preload="metadata" onClick={togglePlay} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onPlaying={() => setBuffering(false)} onWaiting={() => setBuffering(true)} onLoadStart={() => setBuffering(true)} onCanPlay={() => setBuffering(false)} onEnded={() => setPlaying(false)} onError={tryNextSource}>当前环境不支持视频播放</video>
      <div className="player-top"><span><Sparkles size={12} />无水印原片</span><small>{sourceIndex > 0 ? `备用播放线路 ${sourceIndex}` : '自动适配清晰度'}</small></div>
      <button className="player-center" type="button" aria-label={playing ? '暂停视频' : '播放视频'} onClick={togglePlay}>{buffering ? <span className="spinner" /> : playing ? <Pause size={23} fill="currentColor" /> : <Play size={24} fill="currentColor" />}</button>
      <div className="player-controls" onClick={(event) => event.stopPropagation()}>
        <input className="player-progress" aria-label="播放进度" type="range" min="0" max={duration || 0} step="0.05" value={currentTime} onChange={seek} style={{ '--player-progress': `${progress}%` }} />
        <div className="player-control-row"><button type="button" aria-label={playing ? '暂停' : '播放'} onClick={togglePlay}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button><span>{formatPlayerTime(currentTime)} <i>/</i> {formatPlayerTime(duration)}</span><button className="player-volume" type="button" aria-label={muted ? '打开声音' : '静音'} onClick={toggleMuted}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button><small>{title}</small><button type="button" aria-label="全屏播放" onClick={() => playerRef.current?.requestFullscreen?.()}><Maximize2 size={17} /></button></div>
      </div>
    </div>
  )
}

function ImageGallery({ images, liveVideos, title, selectedIndexes, onToggleIndex, onToggleAll, autoPlayMotion = true }) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [motionEnabled, setMotionEnabled] = useState(autoPlayMotion)
  const [failedMotion, setFailedMotion] = useState('')
  const stageRef = useRef(null)
  const selectedImage = images[selectedIndex] || images[0]
  const motionUrl = liveVideos[selectedIndex] || ''
  const embeddedVideoUrl = isLikelyVideoUrl(selectedImage) ? selectedImage : ''
  const playableUrl = motionUrl || embeddedVideoUrl
  const showingMotion = Boolean(playableUrl && (embeddedVideoUrl || motionEnabled) && failedMotion !== playableUrl)
  const posterImage = embeddedVideoUrl ? images.find((item) => !isLikelyVideoUrl(item)) || '' : selectedImage
  const select = (index) => { setSelectedIndex(index); setMotionEnabled(autoPlayMotion) }
  const move = (direction) => select((selectedIndex + direction + images.length) % images.length)

  return (
    <div className={`gallery-shell ${images.length > 1 ? 'has-rail' : ''}`}>
      <div className="gallery-stage" ref={stageRef}>
        <img className="gallery-backdrop" src={selectedImage} alt="" aria-hidden="true" referrerPolicy="no-referrer" />
        {showingMotion ? <video key={playableUrl} className="gallery-main-media" src={playableUrl} poster={posterImage || undefined} autoPlay loop muted playsInline controls={Boolean(embeddedVideoUrl)} onError={() => setFailedMotion(playableUrl)} /> : <img className="gallery-main-media" src={selectedImage} alt={`${title} 第 ${selectedIndex + 1} 张`} referrerPolicy="no-referrer" />}
        <div className="gallery-stage-top"><span>{embeddedVideoUrl ? <><FileVideo2 size={12} />视频片段</> : showingMotion ? <><Zap size={12} fill="currentColor" />实况播放中</> : '高清原图'}</span><button type="button" aria-label="全屏查看" onClick={() => stageRef.current?.requestFullscreen?.()}><Maximize2 size={16} /></button></div>
        {images.length > 1 && <><button className="gallery-arrow is-prev" type="button" aria-label="上一张" onClick={() => move(-1)}><ChevronLeft size={20} /></button><button className="gallery-arrow is-next" type="button" aria-label="下一张" onClick={() => move(1)}><ChevronRight size={20} /></button></>}
        <span className="gallery-counter">{selectedIndex + 1} / {images.length}</span>
        {motionUrl && !embeddedVideoUrl && <div className="gallery-mode"><button className={!motionEnabled ? 'is-active' : ''} type="button" onClick={() => setMotionEnabled(false)}>静态</button><button className={motionEnabled ? 'is-active' : ''} type="button" onClick={() => setMotionEnabled(true)}><Zap size={11} />动态</button></div>}
      </div>
      {images.length > 1 && <div className="gallery-rail"><div className="gallery-rail-head"><strong>选择媒体</strong><span>已选 {selectedIndexes.length} / {images.length}</span><label className="gallery-select-all"><input type="checkbox" checked={selectedIndexes.length === images.length} onChange={onToggleAll} /><i><Check size={9} /></i>全选</label></div><div className="detail-thumbnails">{images.map((imageUrl, index) => <div className="gallery-thumb-item" key={`${imageUrl}-${index}`}><button className={selectedIndex === index ? 'is-active' : ''} type="button" onClick={() => select(index)}>{isLikelyVideoUrl(imageUrl) ? <video src={imageUrl} muted playsInline preload="metadata" aria-label={`查看第 ${index + 1} 个视频`} /> : <img src={imageUrl} alt={`查看第 ${index + 1} 张`} referrerPolicy="no-referrer" />}{isLikelyVideoUrl(imageUrl) ? <i title="视频片段"><FileVideo2 size={9} /></i> : liveVideos[index] && <i title="动态照片"><Zap size={9} fill="currentColor" /></i>}<span>{index + 1}</span></button><label className={`gallery-thumb-check ${selectedIndexes.includes(index) ? 'is-checked' : ''}`} title={`选择第 ${index + 1} 项`}><input type="checkbox" checked={selectedIndexes.includes(index)} onChange={() => onToggleIndex(index)} /><span><Check size={10} /></span></label></div>)}</div></div>}
    </div>
  )
}

function DownloadOptionIcon({ type }) {
  if (type === 'all') return <FolderDown size={18} />
  if (type === 'liveVideos') return <Zap size={18} />
  if (type === 'video') return <FileVideo2 size={18} />
  if (type === 'livePhotos') return <Zap size={18} />
  return <Images size={18} />
}

function DownloadOptionsPanel({ record, images, liveVideos, selectedIndexes, action, onDownload }) {
  const isImageRecord = record.mediaType === 'image'
  const liveCount = liveVideos.filter(Boolean).length
  const hasLivePhotos = isImageRecord && liveCount > 0
  const hasMixedMedia = isImageRecord && images.some(isLikelyVideoUrl)
  const hasCover = Boolean(record.thumbnail)
  const hasVideo = Boolean(record.videoUrl || record.liveVideoUrl || record.sourceUrl)
  const selectedLiveCount = liveVideos.filter((url, index) => Boolean(url) && selectedIndexes.includes(index)).length
  const selectedImageCount = selectedIndexes.length
  const options = hasLivePhotos ? [
    { id: 'all', label: '保存全部所选素材', description: '照片、动态视频与封面一次保存', available: selectedImageCount > 0, primary: true },
    { id: 'livePhotos', label: '保存为照片', description: `${selectedLiveCount} 张`, available: selectedLiveCount > 0 },
     { id: 'liveVideos', label: '保存为 GIF 动图', description: `${selectedLiveCount} 个`, available: selectedLiveCount > 0 },
    { id: 'cover', label: '保存封面', description: '高清图片', available: hasCover },
  ] : isImageRecord ? [
    { id: 'images', label: hasMixedMedia ? '保存已选媒体' : '保存已选图片', description: hasMixedMedia ? `${selectedImageCount} 项图片或视频` : `${selectedImageCount} 张高清无水印图片`, available: selectedImageCount > 0, primary: true },
    { id: 'cover', label: '单独保存封面', description: '高清图片', available: hasCover },
  ] : [
    { id: 'video', label: '保存视频原片', description: '最高可用画质 · 无水印', available: hasVideo, primary: true },
    { id: 'cover', label: '保存视频封面', description: '高清图片', available: hasCover },
  ]
  const primaryOption = options.find((option) => option.primary)
  const secondaryOptions = options.filter((option) => !option.primary)
  const selectionProgress = isImageRecord && images.length ? Math.round((selectedImageCount / images.length) * 100) : 100
  const saveOption = (option) => onDownload({ [option.id]: true, indexes: selectedIndexes })
  const isSaving = action?.type === 'loading'
  const statusText = isImageRecord && images.length > 1 ? selectedImageCount ? `已选 ${selectedImageCount} 项` : '等待选择' : '资源就绪'

  return (
    <section className={`detail-download-panel download-workspace ${isImageRecord && !selectedImageCount ? 'is-empty' : ''}`} aria-labelledby="download-options-title">
      <header className="download-workspace-header"><span className="download-workspace-symbol"><FolderDown size={18} /></span><div><strong id="download-options-title">下载保存</strong><small>{isImageRecord ? images.length === 1 ? '原图与封面可分别保存' : '勾选左侧媒体后选择保存格式' : '原片与视频封面可分别保存'}</small></div><span className={`download-ready-state ${isImageRecord && images.length > 1 && !selectedImageCount ? 'is-waiting' : ''}`}><i />{statusText}</span></header>
      {isImageRecord && images.length > 1 && <div className="download-selection-progress" aria-label={`已选择 ${selectedImageCount} / ${images.length} 张`}><span style={{ width: `${selectionProgress}%` }} /></div>}
      <div className="download-save-options">
        <button className="download-save-row is-primary" type="button" disabled={!primaryOption.available || isSaving} onClick={() => saveOption(primaryOption)}><span className="download-save-icon">{isSaving ? <span className="spinner" /> : <DownloadOptionIcon type={primaryOption.id} />}</span><span className="download-save-copy"><strong>{isSaving ? '正在保存媒体…' : primaryOption.label}</strong><small>{primaryOption.available ? primaryOption.description : '请先勾选需要保存的媒体'}</small></span><span className="download-save-trigger"><Download size={15} /></span></button>
        {secondaryOptions.map((option, index) => <button className={`download-save-row ${index === secondaryOptions.length - 1 && secondaryOptions.length % 2 ? 'is-wide' : ''}`} key={option.id} type="button" disabled={!option.available || isSaving} onClick={() => saveOption(option)}><span className="download-save-icon"><DownloadOptionIcon type={option.id} /></span><span className="download-save-copy"><strong>{option.label}</strong><small>{option.available ? option.description : '暂无可保存内容'}</small></span><span className="download-save-trigger"><Download size={14} /></span></button>)}
      </div>
      <footer className="download-workspace-footer"><ShieldCheck size={13} /><span>文件将安全保存至 ClipFetch 默认目录</span></footer>
    </section>
  )
}

function RecordDetailPage({ record, loading, error, action, onBack, onRetry, onDownload, onCopySource, onFavorite, isFavorite, favoritePending, autoplayMotion }) {
  const images = record?.images?.length ? record.images : [record?.thumbnail].filter(Boolean)
  const liveVideos = record?.liveVideos || []
  const liveCount = liveVideos.filter(Boolean).length
  const isImageRecord = record?.mediaType === 'image'
  const mixedVideoCount = images.filter(isLikelyVideoUrl).length
  const [selectedImageIndexes, setSelectedImageIndexes] = useState(() => images.length === 1 ? [0] : [])
  const toggleImageSelection = (index) => setSelectedImageIndexes((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index].sort((a, b) => a - b))
  const toggleAllImages = () => setSelectedImageIndexes((current) => current.length === images.length ? [] : images.map((_, index) => index))

  if (!record && loading) {
    return <div className="detail-page"><button className="detail-back" type="button" onClick={onBack}><ChevronLeft size={16} />返回解析记录</button><div className="detail-skeleton"><i /><span><i /><i /><i /><b /></span></div></div>
  }
  if (!record) {
    return <div className="detail-page"><button className="detail-back" type="button" onClick={onBack}><ChevronLeft size={16} />返回解析记录</button><div className="detail-fatal"><AlertCircle size={28} /><h2>无法打开这条记录</h2><p>{error || '记录数据不存在'}</p><button type="button" onClick={onBack}>返回解析记录</button></div></div>
  }

  const mediaDescription = isImageRecord ? `${images.length} 项媒体${mixedVideoCount ? ` · ${mixedVideoCount} 个视频片段` : liveCount ? ` · ${liveCount} 个动态片段` : ''}` : '在线播放 · 无水印原片'
  return (
    <div className="detail-page">
      <div className="detail-toolbar"><button className="detail-back" type="button" onClick={onBack}><ChevronLeft size={16} />返回解析记录</button><span>记录编号 #{record.id}</span></div>
      {loading && <div className="detail-syncing"><span className="spinner dark" />正在同步完整媒体数据…</div>}
      {error && <div className="records-error detail-error" role="alert"><AlertCircle size={16} /><span><strong>详情加载失败</strong>{error}</span><button type="button" onClick={onRetry}>重新加载</button></div>}
      <div className="detail-layout">
        <section className="detail-viewer-card">
          <div className="detail-viewer-heading"><div><span className="detail-viewer-icon">{isImageRecord ? <Images size={17} /> : <FileVideo2 size={17} />}</span><span><strong>{isImageRecord ? liveCount ? '动态图集' : '图片合集' : '视频播放器'}</strong><small>{mediaDescription}</small></span></div><StatusPill status={record.status} /></div>
          {isImageRecord ? images.length ? <ImageGallery images={images} liveVideos={liveVideos} title={record.title} selectedIndexes={selectedImageIndexes} onToggleIndex={toggleImageSelection} onToggleAll={toggleAllImages} autoPlayMotion={autoplayMotion} /> : <div className="detail-media-empty"><Images size={30} /><strong>暂无可预览图片</strong><p>接口没有返回这条记录的图片地址。</p></div> : record.videoUrl ? <VideoPlayer src={record.videoUrl} sources={record.playbackUrls} poster={record.thumbnail} title={record.title} /> : <div className="detail-media-empty has-cover" style={record.thumbnail ? { backgroundImage: `linear-gradient(rgba(13,24,39,.68), rgba(13,24,39,.78)), url(${record.thumbnail})` } : undefined}><FileVideo2 size={31} /><strong>暂无可播放地址</strong><p>详情接口没有返回视频文件地址，你仍可尝试下载原始内容。</p></div>}
          <div className="detail-viewer-foot"><span><ShieldCheck size={13} />媒体直接来自解析结果</span><small>{isImageRecord ? '点击缩略图切换，带闪电标记的图片支持动态预览' : '支持拖动进度、静音和全屏播放'}</small></div>
        </section>

        <aside className="detail-info-card">
          <div className="detail-platform"><span>{record.platform}</span><small>{isImageRecord ? mixedVideoCount ? '图文与视频合集' : liveCount ? '动态图片' : '图文内容' : '视频内容'}</small></div>
          <h2>{record.title}</h2>
          <div className="detail-author"><span>{record.avatarUrl && <img src={record.avatarUrl} alt="" referrerPolicy="no-referrer" />}{record.author?.slice(0, 1) || '创'}</span><div><small>内容作者</small><strong>{record.author || '作者信息未提供'}</strong></div></div>
          <div className="detail-facts"><div><CalendarDays size={15} /><span><small>解析时间</small><strong>{record.time}</strong></span></div><div>{isImageRecord ? <Images size={15} /> : <FileVideo2 size={15} />}<span><small>媒体内容</small><strong>{isImageRecord ? `${images.length} 项` : '视频'}</strong></span></div>{isImageRecord && <div>{mixedVideoCount ? <FileVideo2 size={15} /> : <Zap size={15} />}<span><small>{mixedVideoCount ? '视频片段' : '动态片段'}</small><strong>{mixedVideoCount || liveCount} 个</strong></span></div>}</div>
          <div className="detail-source"><label>原始分享链接</label><div><span>{record.sourceUrl || '未提供原链接'}</span><button type="button" aria-label="复制原始链接" disabled={!record.sourceUrl} onClick={() => onCopySource(record)}><Copy size={15} /></button></div></div>
          <DownloadOptionsPanel record={record} images={images} liveVideos={liveVideos} selectedIndexes={selectedImageIndexes} action={action} onDownload={(selection) => onDownload(record, selection)} />
          <div className="detail-actions"><button className={`detail-favorite is-wide ${isFavorite ? 'is-favorite' : ''}`} type="button" disabled={favoritePending} onClick={() => onFavorite(record)}>{favoritePending ? <span className="spinner dark" /> : <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />}{favoritePending ? '正在同步收藏…' : isFavorite ? '已收藏' : '收藏这条记录'}</button></div>
          {action && action.type !== 'loading' && <div className={`detail-action-message is-${action.type}`} role={action.type === 'error' ? 'alert' : 'status'}>{action.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}<span>{action.text}</span></div>}
        </aside>
      </div>
    </div>
  )
}

function RecordActions({ item, open, onToggle, onUse, onDelete }) {
  return <div className={`record-action-menu-wrap ${open ? 'is-open' : ''}`}><button className="row-icon" aria-label="更多操作" aria-expanded={open} aria-haspopup="menu" type="button" onClick={onToggle}><MoreHorizontal size={18} /></button>{open && <div className="record-action-menu" role="menu"><button type="button" role="menuitem" disabled={!item.sourceUrl} onClick={() => onUse(item)}><span className="record-action-icon is-use"><MousePointerClick size={15} /></span><span><strong>使用</strong><small>{item.sourceUrl ? '填入视频解析链接' : '原始链接不可用'}</small></span></button><button className="is-danger" type="button" role="menuitem" onClick={() => onDelete(item)}><span className="record-action-icon"><Trash2 size={15} /></span><span><strong>删除</strong><small>移除此条解析记录</small></span></button></div>}</div>
}

function LibraryPage({ title, description, items, loading, error, onRetry, refreshLabel = '刷新记录', onOpen, onUse, onDelete, onFavorite, favoriteIds, favoritePendingKeys = [], page = 1, totalPages = 0, onPageChange, grid = false, emptyIcon: EmptyIcon = History, emptyTitle = '暂无解析记录', emptyText = '成功解析的内容会保存在当前账号下，并显示在这里。', emptyAction = '', onEmptyAction }) {
  const [openActionId, setOpenActionId] = useState(null)

  useEffect(() => {
    if (openActionId === null) return undefined
    const closeMenu = (event) => {
      if (!event.target.closest?.('.record-action-menu-wrap')) setOpenActionId(null)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenActionId(null)
    }
    document.addEventListener('mousedown', closeMenu)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeMenu)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openActionId])

  const actionMenu = (item) => <RecordActions item={item} open={openActionId === item.id} onToggle={() => setOpenActionId((id) => id === item.id ? null : item.id)} onUse={(record) => { setOpenActionId(null); onUse(record) }} onDelete={(record) => { setOpenActionId(null); onDelete(record) }} />

  return (
    <div className="library-page">
      <div className={`library-card ${grid ? 'is-grid-view' : ''}`}>
        <div className="library-header">
          <div><h2>{title}</h2><p>{description}</p></div>
          {onRetry ? <button className="soft-button" type="button" onClick={onRetry} disabled={loading}><RefreshCw className={loading ? 'is-spinning' : ''} size={16} />{loading ? '正在刷新' : refreshLabel}</button> : <button className="soft-button" type="button"><FolderDown size={16} />打开下载目录</button>}
        </div>
        {error && <div className="records-error" role="alert"><AlertCircle size={16} /><span><strong>同步失败</strong>{error}</span><button type="button" onClick={onRetry}>重试</button></div>}
        {loading && !items.length ? (
          grid ? <div className="record-grid record-grid-skeletons" aria-label="正在加载解析记录">{[0, 1, 2, 3, 4, 5].map((value) => <div className="record-card-skeleton" key={value}><i /><span><i /><i /><i /></span></div>)}</div> : <div className="library-list library-skeletons" aria-label="正在加载解析记录">{[0, 1, 2, 3, 4].map((value) => <div className="library-skeleton" key={value}><i /><span><i /><i /></span><b /></div>)}</div>
        ) : items.length ? (
          grid ? <div className="record-grid">{items.map((item) => { const pending = favoritePendingKeys.includes(`id:${item.id}`); return <article className="record-card" key={item.id}><button className="record-card-main" type="button" onClick={() => onOpen(item)}><div className="record-card-media"><VideoThumb item={item} large /><StatusPill status={item.status} /></div><div className="record-card-copy"><span className="record-card-kind">{item.mediaType === 'image' ? '图文内容' : '视频内容'}</span><h3>{item.title}</h3><p>{item.author ? `@${item.author}` : item.platform}</p></div></button><footer><span><Clock3 size={13} />{item.time}</span><div><button className={`row-icon ${favoriteIds.includes(item.id) ? 'is-favorite' : ''}`} aria-label={favoriteIds.includes(item.id) ? '取消收藏' : '收藏'} type="button" disabled={pending} onClick={() => onFavorite(item)}>{pending ? <span className="spinner dark" /> : <Heart size={16} fill={favoriteIds.includes(item.id) ? 'currentColor' : 'none'} />}</button>{actionMenu(item)}</div></footer></article> })}</div> : <div className="library-list">{items.map((item) => { const pending = favoritePendingKeys.includes(`id:${item.id}`); return <div className="library-row" key={item.id}><button className="row-main" type="button" onClick={() => onOpen(item)}><VideoThumb item={item} /><span><strong>{item.title}</strong><small>{recordMeta(item)}</small></span></button><StatusPill status={item.status} /><button className={`row-icon ${favoriteIds.includes(item.id) ? 'is-favorite' : ''}`} aria-label={favoriteIds.includes(item.id) ? '取消收藏' : '收藏'} type="button" disabled={pending} onClick={() => onFavorite(item)}>{pending ? <span className="spinner dark" /> : <Heart size={17} fill={favoriteIds.includes(item.id) ? 'currentColor' : 'none'} />}</button>{actionMenu(item)}</div> })}</div>
        ) : !error && (
          <div className="records-empty"><span><EmptyIcon size={25} /></span><h3>{emptyTitle}</h3><p>{emptyText}</p>{emptyAction && <button type="button" onClick={onEmptyAction}>{emptyAction}<ArrowRight size={14} /></button>}</div>
        )}
        {totalPages > 1 && <div className="records-pagination"><span>第 {page} / {totalPages} 页</span><div><button type="button" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={15} />上一页</button><button type="button" disabled={loading || page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页<ChevronRight size={15} /></button></div></div>}
      </div>
    </div>
  )
}

function SettingsSelect({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const [dropUp, setDropUp] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const listboxId = useId()
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const selectedOption = options[selectedIndex] || options[0]

  const openMenu = () => {
    const rect = rootRef.current?.getBoundingClientRect()
    const menuHeight = Math.min(options.length * 58 + 12, 300)
    const roomBelow = rect ? window.innerHeight - rect.bottom : menuHeight
    const roomAbove = rect?.top || 0
    setDropUp(roomBelow < menuHeight && roomAbove > roomBelow)
    setHighlightedIndex(selectedIndex)
    setOpen(true)
  }

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const selectOption = (option) => {
    if (option.value !== value) onChange(option.value)
    closeMenu(true)
  }

  useEffect(() => {
    if (!open) return undefined
    const handleOutsidePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) closeMenu()
    }
    const handleViewportChange = () => closeMenu()
    document.addEventListener('pointerdown', handleOutsidePointer)
    window.addEventListener('resize', handleViewportChange)
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer)
      window.removeEventListener('resize', handleViewportChange)
    }
  }, [open])

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      closeMenu(true)
      return
    }

    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      openMenu()
      return
    }

    if (!open) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const offset = event.key === 'ArrowDown' ? 1 : -1
      setHighlightedIndex((current) => (current + offset + options.length) % options.length)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setHighlightedIndex(event.key === 'Home' ? 0 : options.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectOption(options[highlightedIndex])
    } else if (event.key === 'Tab') {
      closeMenu()
    }
  }

  return (
    <div className={`settings-select${open ? ' is-open' : ''}${dropUp ? ' is-drop-up' : ''}`} ref={rootRef}>
      <button
        ref={triggerRef}
        className="settings-select-trigger"
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-activedescendant={open ? `${listboxId}-option-${highlightedIndex}` : undefined}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className="settings-select-value">{selectedOption?.label}</span>
        <span className="settings-select-chevron"><ChevronRight size={14} /></span>
      </button>
      {open && (
        <div className="settings-select-menu" id={listboxId} role="listbox" aria-label={label}>
          {options.map((option, index) => {
            const selected = option.value === value
            return (
              <button
                className={`settings-select-option${selected ? ' is-selected' : ''}${highlightedIndex === index ? ' is-highlighted' : ''}`}
                id={`${listboxId}-option-${index}`}
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => selectOption(option)}
              >
                <span className="settings-select-option-copy"><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
                <span className="settings-select-check" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

async function loadVipData(userId, { signal } = {}) {
  const [nextPlans, nextInfo, nextRecords] = await Promise.all([
    getVipPlans({ signal }),
    getVipInfo(userId, { signal }),
    getVipRecords(userId, { signal }),
  ])
  return { plans: nextPlans, info: nextInfo, records: nextRecords }
}

function formatVipPrice(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '0.00'
  return amount.toFixed(2).replace(/\.00$/, '')
}

function createVipOrderNo(userId) {
  const suffix = String(Number(userId) || 0).padStart(4, '0').slice(-4)
  return `VIP${Date.now()}${suffix}${Math.floor(100 + Math.random() * 900)}`
}

function currentTimeMs() {
  return Date.now()
}

function vipOrderStatusLabel(status) {
  return ({ pending: '待支付', completed: '已完成', cancelled: '已取消', closed: '已关闭' })[status] || status || '未知状态'
}

function AlipayCashierFrame({ src }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <div className="vip-alipay-cashier">
      {!loaded && !failed && <span className="vip-cashier-loading"><span className="spinner dark" />正在加载支付宝付款码…</span>}
      {failed && <span className="vip-cashier-error">支付宝付款码加载失败，请取消订单后重试</span>}
      {!failed && <iframe
        title="支付宝官方付款码"
        src={src}
        width="220"
        height="220"
        marginWidth="0"
        marginHeight="0"
        scrolling="no"
        sandbox="allow-forms allow-scripts allow-same-origin"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />}
    </div>
  )
}

function VipPage({ user, onRefreshAccount, onRefreshUsage }) {
  const [plans, setPlans] = useState([])
  const [vipInfo, setVipInfo] = useState(null)
  const [records, setRecords] = useState([])
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [paymentMethod, setPaymentMethod] = useState('alipay')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState('')
  const [action, setAction] = useState(null)
  const [paymentOrder, setPaymentOrder] = useState(null)
  const [successOrder, setSuccessOrder] = useState(null)
  const [paymentNow, setPaymentNow] = useState(0)
  const paymentOrderRef = useRef(null)

  const updatePaymentOrder = (nextOrder) => {
    paymentOrderRef.current = nextOrder
    setPaymentNow(nextOrder.openedAtMs || 0)
    setPaymentOrder(nextOrder)
  }

  const clearPaymentOrder = () => {
    paymentOrderRef.current = null
    setPaymentOrder(null)
  }

  const applyVipData = (data) => {
    setPlans(data.plans)
    setVipInfo(data.info)
    setRecords(data.records)
    setSelectedPlanId((current) => current || data.plans.find((plan) => plan.recommend)?.id || data.plans[0]?.id || null)
  }

  useEffect(() => {
    const controller = new AbortController()
    loadVipData(user.id, { signal: controller.signal })
      .then(applyVipData)
      .catch((error) => {
        if (error?.name !== 'AbortError') setAction({ type: 'error', text: error instanceof Error ? error.message : '加载会员信息失败，请稍后重试' })
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [user.id])

  const refreshVipData = async (showLoading = true, activeOrder = paymentOrderRef.current) => {
    if (showLoading) setRefreshing(true)
    if (showLoading) onRefreshUsage?.()
    try {
      const data = await loadVipData(user.id)
      applyVipData(data)
      const paidOrder = activeOrder && data.records.find((record) => record.order_no === activeOrder.orderNo)
      if (paidOrder?.status === 'completed') {
        clearPaymentOrder()
        setSuccessOrder({
          ...activeOrder,
          record: paidOrder,
          info: data.info,
          completedAt: paidOrder.paid_at || new Date().toISOString(),
        })
        try {
          await onRefreshAccount?.()
        } catch {
          // 会员页面的数据已经刷新，账号资料刷新失败不影响购买结果。
        }
      } else if (activeOrder && ['cancelled', 'closed'].includes(paidOrder?.status)) {
        clearPaymentOrder()
        setAction({ type: 'error', text: '该订单已取消，请重新选择套餐购买' })
      }
      return data
    } catch (error) {
      setAction({ type: 'error', text: error instanceof Error ? error.message : '刷新会员信息失败，请稍后重试' })
      throw error
    } finally {
      if (showLoading) setRefreshing(false)
    }
  }

  const selectedPlan = plans.find((plan) => Number(plan.id) === Number(selectedPlanId)) || null

  const handlePointsPurchase = async () => {
    if (!selectedPlan) return
    setBusy('points')
    setAction({ type: 'loading', text: `正在使用积分兑换${selectedPlan.name}…` })
    try {
      const result = await purchaseVipWithPoints({ userId: user.id, planId: selectedPlan.id })
      await refreshVipData(false)
      try {
        await onRefreshAccount?.()
      } catch {
        // 会员页已完成刷新。
      }
      setAction({ type: 'success', text: result.message || `${selectedPlan.name}已开通` })
    } catch (error) {
      setAction({ type: 'error', text: error instanceof Error ? error.message : '积分兑换失败，请稍后重试' })
    } finally {
      setBusy('')
    }
  }

  const handleOnlinePayment = async () => {
    if (!selectedPlan) return
    setBusy('online')
    setAction({ type: 'loading', text: '正在创建支付订单…' })
    let orderNo = ''
    try {
      orderNo = createVipOrderNo(user.id)
      const isWechat = paymentMethod === 'wxpay'
      const orderData = await createVipOrder({
        userId: user.id,
        planId: selectedPlan.id,
        orderNo,
        payType: isWechat ? 'wechat' : 'alipay',
      })
      let qrCode = wxpayQRCode
      let cashierUrl = ''
      let countdown = Math.max(0, Number(orderData.countdown) || 0)
      if (!isWechat) {
        const payment = await createAlipayPayment({
          orderNo,
          amount: orderData.amount ?? selectedPlan.price,
          title: orderData.plan_name || selectedPlan.name,
          userId: user.id,
        })
        cashierUrl = payment.pay_url
        countdown = Math.max(0, Number(payment.countdown) || countdown)
      }
      const expiredAt = orderData.expired_at || ''
      const openedAtMs = currentTimeMs()
      updatePaymentOrder({
        orderNo,
        planId: Number(selectedPlan.id),
        planName: orderData.plan_name || selectedPlan.name,
        amount: Number(orderData.amount ?? selectedPlan.price),
        paymentMethod: isWechat ? 'wechat' : 'alipay',
        qrCode: isWechat ? qrCode : '',
        cashierUrl,
        expiredAt,
        openedAtMs,
        expiresAtMs: openedAtMs + countdown * 1000,
        notified: false,
      })
      setAction(null)
    } catch (error) {
      if (orderNo && paymentMethod !== 'wxpay') {
        try {
          await cancelVipOrder({ userId: user.id, orderNo })
        } catch {
          // If payment page creation/opening fails, best effort cancel the pending order.
        }
      }
      setAction({ type: 'error', text: error instanceof Error ? error.message : '创建支付订单失败，请稍后重试' })
    } finally {
      setBusy('')
    }
  }

  const handleWechatPaid = async () => {
    const activeOrder = paymentOrderRef.current
    if (!activeOrder || activeOrder.paymentMethod !== 'wechat' || activeOrder.notified) return
    setBusy('notify')
    try {
      const result = await notifyWechatPaid({ userId: user.id, planId: activeOrder.planId })
      updatePaymentOrder({
        ...activeOrder,
        orderNo: result.order_no || activeOrder.orderNo,
        notified: true,
      })
      setAction({ type: 'success', text: result.message || '已通知管理员，请等待审核开通' })
    } catch (error) {
      setAction({ type: 'error', text: error instanceof Error ? error.message : '通知管理员失败，请稍后重试' })
    } finally {
      setBusy('')
    }
  }

  const handleCancelPayment = async () => {
    const activeOrder = paymentOrderRef.current
    if (!activeOrder) return
    setBusy('cancel')
    try {
      await cancelVipOrder({ userId: user.id, orderNo: activeOrder.orderNo })
      clearPaymentOrder()
      await refreshVipData(false, null)
      setAction({ type: 'success', text: '订单已取消' })
    } catch (error) {
      setAction({ type: 'error', text: error instanceof Error ? error.message : '取消订单失败，请稍后重试' })
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    if (!paymentOrder) return undefined
    const timer = window.setInterval(() => setPaymentNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [paymentOrder])

  useEffect(() => {
    if (!paymentOrder) return undefined
    let cancelled = false
    const poll = async () => {
      try {
        const data = await loadVipData(user.id)
        if (cancelled) return
        applyVipData(data)
        const currentOrder = paymentOrderRef.current
        if (currentOrder?.paymentMethod === 'alipay') {
          try {
            await queryAlipayPayment({ orderNo: currentOrder.orderNo })
          } catch {
            // 支付宝查询失败时继续以会员订单回调状态为准。
          }
        }
        const matched = currentOrder && data.records.find((record) => record.order_no === currentOrder.orderNo)
        if (matched?.status === 'completed') {
          clearPaymentOrder()
          setSuccessOrder({
            ...currentOrder,
            record: matched,
            info: data.info,
            completedAt: matched.paid_at || new Date().toISOString(),
          })
          try {
            await onRefreshAccount?.()
          } catch {
            // 会员数据已刷新，账号资料刷新失败不影响订单结果。
          }
        } else if (['cancelled', 'closed'].includes(matched?.status)) {
          clearPaymentOrder()
          setAction({ type: 'error', text: '订单已关闭，请重新选择套餐购买' })
        }
      } catch {
        // 自动轮询失败时保留弹窗，下一次轮询继续尝试。
      }
    }
    poll()
    const timer = window.setInterval(poll, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [paymentOrder, user.id, onRefreshAccount])

  const paymentSeconds = paymentOrder?.expiresAtMs
    ? Math.max(0, Math.ceil((paymentOrder.expiresAtMs - paymentNow) / 1000))
    : 0
  const paymentMinutes = String(Math.floor(paymentSeconds / 60)).padStart(2, '0')
  const paymentSecondsPart = String(paymentSeconds % 60).padStart(2, '0')
  const paymentMethodLabel = paymentOrder?.paymentMethod === 'wechat' ? '微信支付' : '支付宝'

  return (
    <div className="vip-page">
      <section className="vip-hero">
        <div className="vip-hero-copy">
          <span className="vip-hero-icon"><Sparkles size={22} /></span>
          <div><span className="vip-kicker">ClipFetch VIP</span><h2>升级会员，保存更自由</h2><p>解锁更高解析额度、高清保存和批量处理能力，按需选择适合你的会员套餐。</p></div>
        </div>
        <div className="vip-current-card">
          <span>当前会员状态</span>
          <strong>{vipInfo?.vip_name || vipLevelLabel(vipInfo?.vip_level || 0)}</strong>
          <small>{vipInfo?.is_permanent ? '永久有效' : vipInfo?.expire_date ? `有效期至 ${vipInfo.expire_date}` : '当前为普通用户'}</small>
        </div>
      </section>

      {action && <div className={`vip-action is-${action.type}`} role={action.type === 'error' ? 'alert' : 'status'}>{action.type === 'loading' ? <span className="spinner dark" /> : action.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}{action.text}</div>}

      <section className="vip-overview-card">
        <div><span>会员权益</span><strong>{vipInfo?.is_vip ? `${vipInfo.vip_name || '会员'}${vipInfo.is_permanent ? '' : ` · 剩余 ${vipInfo.days_left || 0} 天`}` : '开通会员后立即生效'}</strong></div>
        <div><span>当前积分</span><strong>{Number(vipInfo?.points || 0)} 分</strong></div>
        <button className="soft-button" type="button" disabled={refreshing || loading} onClick={() => refreshVipData()}>{refreshing ? <span className="spinner dark" /> : <RefreshCw size={14} />}刷新状态</button>
      </section>

      <section className="vip-section-card">
        <header className="vip-section-header"><div><span>选择套餐</span><h2>会员方案</h2><p>选择套餐后，可使用积分兑换或在线支付。</p></div><span className="vip-safe-note"><ShieldCheck size={14} />支付由服务器安全处理</span></header>
        {loading ? (
          <div className="vip-loading"><span className="spinner dark" />正在加载会员套餐…</div>
        ) : plans.length ? (
          <div className="vip-plan-grid">
            {plans.map((plan) => {
              const selected = Number(plan.id) === Number(selectedPlanId)
              return <button className={`vip-plan-card ${selected ? 'is-selected' : ''} ${plan.recommend ? 'is-recommend' : ''}`} type="button" key={plan.id} onClick={() => setSelectedPlanId(plan.id)}>
                {plan.recommend && <span className="vip-plan-badge">推荐方案</span>}
                <span className="vip-plan-name">{plan.name}</span>
                <span className="vip-plan-duration">{plan.days > 0 ? `${plan.days} 天有效期` : '永久有效'}</span>
                <span className="vip-plan-price"><small>¥</small>{formatVipPrice(plan.price)}</span>
                {Number(plan.original_price) > Number(plan.price) && <span className="vip-plan-original">原价 ¥{formatVipPrice(plan.original_price)} · {plan.discount}</span>}
                <span className="vip-plan-points">积分兑换需 {Number(plan.points || 0)} 分</span>
                <span className="vip-plan-description">{plan.description || '更高解析额度与高清保存能力'}</span>
                <span className="vip-plan-check">{selected ? '已选择' : '选择套餐'}{selected && <Check size={14} />}</span>
              </button>
            })}
          </div>
        ) : (
          <div className="vip-empty"><Sparkles size={22} /><strong>暂时没有可购买的套餐</strong><p>请稍后刷新，或联系管理员检查会员套餐配置。</p></div>
        )}
      </section>

      {selectedPlan && !loading && <section className="vip-checkout-card">
        <div className="vip-checkout-summary"><div><span>已选择套餐</span><strong>{selectedPlan.name}</strong><small>{selectedPlan.days > 0 ? `${selectedPlan.days} 天有效期` : '永久有效'} · {selectedPlan.description || '会员权益即时生效'}</small></div><div className="vip-checkout-price"><small>¥</small>{formatVipPrice(selectedPlan.price)}</div></div>
        <div className="vip-payment-options">
          <div className="vip-payment-methods"><span>在线支付方式</span><button className={paymentMethod === 'alipay' ? 'is-selected' : ''} type="button" onClick={() => setPaymentMethod('alipay')}>支付宝</button><button className={paymentMethod === 'wxpay' ? 'is-selected' : ''} type="button" onClick={() => setPaymentMethod('wxpay')}>微信支付</button></div>
          <div className="vip-payment-actions"><button className="vip-points-button" type="button" disabled={Boolean(busy) || Number(vipInfo?.points || 0) < Number(selectedPlan.points || 0)} onClick={handlePointsPurchase}><Sparkles size={15} />{busy === 'points' ? '兑换中…' : Number(vipInfo?.points || 0) < Number(selectedPlan.points || 0) ? '积分不足' : `用 ${Number(selectedPlan.points || 0)} 积分兑换`}</button><button className="vip-pay-button" type="button" disabled={Boolean(busy)} onClick={handleOnlinePayment}><Download size={15} />{busy === 'online' ? '创建订单…' : '在线支付并开通'}</button></div>
        </div>
        <p className="vip-payment-tip">支付宝官方付款码或微信收款码会直接显示在应用内，扫码完成后系统会自动确认订单状态。</p>
      </section>}

      {paymentOrder && <div className="vip-modal-backdrop" role="presentation">
        <section className="vip-payment-modal" role="dialog" aria-modal="true" aria-labelledby="vip-payment-title">
          <header className="vip-payment-modal-header">
            <div><span className="vip-kicker">订单支付</span><h2 id="vip-payment-title">{paymentOrder.paymentMethod === 'wechat' ? '微信扫码支付' : '支付宝扫码支付'}</h2></div>
            <button className="icon-button" type="button" aria-label="取消支付" onClick={handleCancelPayment} disabled={Boolean(busy)}><X size={18} /></button>
          </header>
          <div className="vip-payment-modal-body">
            {paymentOrder.paymentMethod === 'wechat' ? <div className="vip-wechat-payment-panel">
              <div className="vip-wechat-receipt">
                {paymentOrder.qrCode && <img src={paymentOrder.qrCode} alt="微信支付收款码" />}
              </div>
              <strong>¥{formatVipPrice(paymentOrder.amount)}</strong>
              <small>请使用微信扫描收款码，按订单金额付款</small>
            </div> : <div className="vip-alipay-qr-panel">
              <div className="vip-alipay-qr-frame">
                {paymentOrder.cashierUrl && <AlipayCashierFrame src={paymentOrder.cashierUrl} />}
              </div>
              <strong>¥{formatVipPrice(paymentOrder.amount)}</strong>
              <small>请使用支付宝扫描二维码</small>
            </div>}
            <div className="vip-payment-modal-info">
              <div className="vip-payment-state"><Clock3 size={16} /><span>{paymentOrder.notified ? '已通知管理员，等待审核' : '等待支付'}</span></div>
              <dl className="vip-payment-details">
                <div><dt>会员套餐</dt><dd>{paymentOrder.planName}</dd></div>
                <div><dt>订单号</dt><dd>{paymentOrder.orderNo}</dd></div>
                <div><dt>支付方式</dt><dd>{paymentMethodLabel}</dd></div>
              </dl>
              <div className={`vip-payment-countdown ${paymentSeconds < 120 ? 'is-warning' : ''}`}><span>订单倒计时</span><strong>{paymentSeconds > 0 ? `${paymentMinutes}:${paymentSecondsPart}` : '已超时'}</strong></div>
              {paymentOrder.paymentMethod === 'wechat' ? <div className="vip-wechat-notice"><strong>微信收款码支付</strong><p>请使用微信扫描收款码完成付款，支付后请联系客服开通。</p><p>UID：<b>{user.uid || user.id}</b></p><p>客服微信：<b>F-fovik-H-0111</b></p><p>点击“我已支付”后，系统会发送邮件通知管理员核对。</p></div> : <p className="vip-alipay-notice"><strong>支付宝官方付款码</strong><br />请使用支付宝扫描付款码完成付款。支付成功后系统会自动检测回调并关闭此弹窗。</p>}
            </div>
          </div>
          <footer className="vip-payment-modal-footer">
            <button className="soft-button" type="button" onClick={handleCancelPayment} disabled={Boolean(busy)}>{busy === 'cancel' ? '取消中…' : '取消支付'}</button>
            {paymentOrder.paymentMethod === 'wechat' && <button className="vip-pay-button" type="button" onClick={handleWechatPaid} disabled={Boolean(busy) || paymentOrder.notified}>{busy === 'notify' ? '通知中…' : paymentOrder.notified ? '已通知管理员' : '我已支付'}</button>}
          </footer>
        </section>
      </div>}

      {successOrder && <div className="vip-modal-backdrop" role="presentation">
        <section className="vip-success-modal" role="dialog" aria-modal="true" aria-labelledby="vip-success-title">
          <div className="vip-success-icon"><CheckCircle2 size={28} /></div>
          <span className="vip-kicker">支付完成</span>
          <h2 id="vip-success-title">会员已开通</h2>
          <p className="vip-success-copy">支付已确认，会员权益已经生效。</p>
          <dl className="vip-success-details">
            <div><dt>会员套餐</dt><dd>{successOrder.planName}</dd></div>
            <div><dt>支付金额</dt><dd>¥{formatVipPrice(successOrder.amount)}</dd></div>
            <div><dt>订单号</dt><dd>{successOrder.record?.order_no || successOrder.orderNo}</dd></div>
            <div><dt>支付方式</dt><dd>{successOrder.paymentMethod === 'wechat' ? '微信支付' : '支付宝'}</dd></div>
            <div><dt>会员有效期</dt><dd>{successOrder.info?.is_permanent ? '永久有效' : successOrder.record?.expire_time || successOrder.info?.expire_date || '已生效'}</dd></div>
            <div><dt>完成时间</dt><dd>{formatAccountDate(successOrder.completedAt)}</dd></div>
          </dl>
          <button className="vip-pay-button vip-success-close" type="button" onClick={() => setSuccessOrder(null)}>完成</button>
        </section>
      </div>}

      <section className="vip-orders-card">
        <header className="vip-section-header"><div><span>购买记录</span><h2>最近订单</h2><p>查看会员购买和支付状态。</p></div></header>
        {records.length ? <div className="vip-order-list">{records.slice(0, 6).map((record) => <div className="vip-order-row" key={record.id || record.order_no}><div><strong>{record.plan_name}</strong><small>{record.order_no} · {formatAccountDate(record.created_at)}</small></div><span className={`vip-order-status is-${record.status}`}>{vipOrderStatusLabel(record.status)}</span><strong className="vip-order-amount">¥{formatVipPrice(record.amount)}</strong></div>)}</div> : <div className="vip-empty vip-orders-empty"><Clock3 size={21} /><strong>还没有会员订单</strong><p>选择一个套餐后，订单会显示在这里。</p></div>}
      </section>
    </div>
  )
}

function SettingToggle({ checked, onChange, label }) {
  return <label className="switch" aria-label={label}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span /></label>
}

function SettingsPage({ settings, onChange, onReset, onCheckUpdates, updateChecking }) {
  const [effectiveDirectory, setEffectiveDirectory] = useState(settings.downloadDirectory || '系统视频 / ClipFetch')
  const [directoryBusy, setDirectoryBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const isDesktop = '__TAURI_INTERNALS__' in window
  const displayedDirectory = settings.downloadDirectory || effectiveDirectory

  useEffect(() => {
    if (settings.downloadDirectory || !isDesktop) return undefined
    let cancelled = false
    invoke('get_download_directory').then((directory) => {
      if (!cancelled) setEffectiveDirectory(directory)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [isDesktop, settings.downloadDirectory])

  useEffect(() => {
    if (!feedback) return undefined
    const timeout = window.setTimeout(() => setFeedback(null), 2600)
    return () => window.clearTimeout(timeout)
  }, [feedback])

  const chooseDirectory = async () => {
    if (!isDesktop) {
      setFeedback({ type: 'error', text: '请在 Windows 客户端中选择下载目录' })
      return
    }
    setDirectoryBusy(true)
    try {
      const selected = await invoke('choose_download_directory', { current: settings.downloadDirectory || effectiveDirectory })
      if (selected) {
        onChange({ downloadDirectory: selected })
        setEffectiveDirectory(selected)
        setFeedback({ type: 'success', text: '下载位置已更新' })
      }
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setDirectoryBusy(false)
    }
  }

  const openDownloadDirectory = async () => {
    if (!isDesktop) {
      setFeedback({ type: 'error', text: '请在 Windows 客户端中打开下载目录' })
      return
    }
    setDirectoryBusy(true)
    try {
      const opened = await invoke('open_directory', { path: settings.downloadDirectory || null })
      setEffectiveDirectory(opened)
      setFeedback({ type: 'success', text: '已打开下载目录' })
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setDirectoryBusy(false)
    }
  }

  const confirmReset = () => {
    onReset()
    setEffectiveDirectory('系统视频 / ClipFetch')
    setResetConfirmOpen(false)
    setFeedback({ type: 'success', text: '已恢复默认设置' })
  }

  const checkUpdates = async () => {
    setFeedback(null)
    try {
      const update = await onCheckUpdates({ interactive: true })
      setFeedback(update?.hasUpdate
        ? { type: 'success', text: `发现新版本 v${update.versionName || update.versionCode}（构建 ${update.versionCode}）` }
        : { type: 'success', text: '当前已是最新版本' })
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    }
  }

  return (
    <div className="settings-page settings-page-redesign">
      <section className="settings-overview">
        <div className="settings-overview-icon"><Settings size={22} /></div>
        <div><span>本机偏好</span><h2>让 ClipFetch 更符合你的使用习惯</h2><p>所有设置仅保存在这台电脑上，更改后立即生效。</p></div>
        <div className="settings-overview-status"><span><ShieldCheck size={13} />本地保存</span><span><CheckCircle2 size={13} />自动生效</span></div>
        <button type="button" onClick={() => setResetConfirmOpen(true)}><RotateCcw size={14} />恢复默认</button>
      </section>

      {feedback && <div className={`settings-feedback is-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}{feedback.text}</div>}

      <div className="settings-grid">
        <section className="settings-card settings-download-card">
          <div className="settings-header"><div><span className="settings-section-icon is-blue"><FolderDown size={17} /></span><div><h2>下载与文件</h2><p>设置文件保存位置、清晰度与命名方式</p></div></div></div>
          <div className="setting-directory">
            <div className="setting-directory-label"><span><FolderOpen size={16} /></span><div><strong>下载位置</strong><p title={displayedDirectory}>{displayedDirectory}</p></div></div>
            <div><button type="button" disabled={directoryBusy} onClick={openDownloadDirectory}><FolderOpen size={14} />打开目录</button><button className="is-primary" type="button" disabled={directoryBusy} onClick={chooseDirectory}>{directoryBusy ? <span className="spinner" /> : <FolderDown size={14} />}更改位置</button></div>
          </div>
          <div className="setting-row"><span className="setting-icon"><Gauge size={18} /></span><div><strong>默认视频质量</strong><p>存在多条清晰度线路时优先使用此画质</p></div><SettingsSelect label="默认视频质量" value={settings.videoQuality} options={[{ value: 'best', label: '最高可用画质', description: '优先选择解析结果中的最高画质' }, { value: '1080', label: '最高 1080P', description: '兼顾清晰度与文件大小' }, { value: '720', label: '最高 720P', description: '适合日常保存与分享' }, { value: '480', label: '流畅 480P', description: '文件更小，下载速度更快' }]} onChange={(videoQuality) => onChange({ videoQuality })} /></div>
          <div className="setting-row"><span className="setting-icon"><FileText size={18} /></span><div><strong>文件命名方式</strong><p>统一视频、图片文件夹与封面的名称</p></div><SettingsSelect label="文件命名方式" value={settings.filenameStyle} options={[{ value: 'title', label: '仅内容标题', description: '保持文件名简洁直观' }, { value: 'platform-title', label: '平台 + 标题', description: '方便区分内容来源' }, { value: 'date-title', label: '日期 + 标题', description: '按照保存日期整理文件' }]} onChange={(filenameStyle) => onChange({ filenameStyle })} /></div>
          <div className="setting-row"><span className="setting-icon"><FolderOpen size={18} /></span><div><strong>下载完成后自动打开文件夹</strong><p>下载成功后在 Windows 资源管理器中打开保存位置，可随时关闭</p></div><SettingToggle label="下载完成后自动打开文件夹" checked={settings.openAfterDownload} onChange={(value) => onChange({ openAfterDownload: value })} /></div>
        </section>

        <section className="settings-card">
          <div className="settings-header"><div><span className="settings-section-icon is-violet"><Clipboard size={17} /></span><div><h2>解析体验</h2><p>控制链接识别和媒体预览行为</p></div></div></div>
          <div className="setting-row"><span className="setting-icon"><ClipboardPaste size={18} /></span><div><strong>自动读取剪贴板链接</strong><p>回到应用且输入框为空时自动识别分享链接</p></div><SettingToggle label="自动读取剪贴板链接" checked={settings.autoClipboard} onChange={(value) => onChange({ autoClipboard: value })} /></div>
          <div className="setting-row"><span className="setting-icon"><ListVideo size={18} /></span><div><strong>首页显示最近记录</strong><p>在解析输入区下方展示最近成功解析的内容</p></div><SettingToggle label="首页显示最近记录" checked={settings.showRecentRecords} onChange={(value) => onChange({ showRecentRecords: value })} /></div>
          <div className="setting-row"><span className="setting-icon"><Images size={18} /></span><div><strong>自动播放动态图片</strong><p>打开动态图集时优先播放对应的动态片段</p></div><SettingToggle label="自动播放动态图片" checked={settings.autoplayMotion} onChange={(value) => onChange({ autoplayMotion: value })} /></div>
        </section>

        <section className="settings-card">
          <div className="settings-header"><div><span className="settings-section-icon is-green"><Monitor size={17} /></span><div><h2>界面与启动</h2><p>调整界面动效以及页面记忆方式</p></div></div></div>
          <div className="setting-row"><span className="setting-icon"><Sparkles size={18} /></span><div><strong>减少界面动效</strong><p>关闭过渡和装饰动画，同时停止动态图自动播放</p></div><SettingToggle label="减少界面动效" checked={settings.reduceMotion} onChange={(value) => onChange({ reduceMotion: value })} /></div>
          <div className="setting-row"><span className="setting-icon"><Clock3 size={18} /></span><div><strong>记住上次页面</strong><p>下次登录后回到最近使用的解析、记录或设置页面</p></div><SettingToggle label="记住上次页面" checked={settings.rememberLastPage} onChange={(value) => onChange({ rememberLastPage: value })} /></div>
        </section>

        <section className="settings-card settings-about-card">
          <div className="settings-header"><div><span className="settings-section-icon is-slate"><Info size={17} /></span><div><h2>关于 ClipFetch</h2><p>应用版本与本机运行状态</p></div></div></div>
          <div className="settings-about-body"><BrandMark size={42} /><div><strong>ClipFetch for Windows</strong><p>轻量、清晰的短视频解析与媒体保存工具</p><span>版本 {APP_VERSION} · 构建 {APP_BUILD_NUMBER}</span></div><div className="settings-about-actions"><button type="button" disabled={directoryBusy} onClick={openDownloadDirectory}><FolderOpen size={14} />打开下载目录</button><button className="is-primary" type="button" disabled={updateChecking} onClick={checkUpdates}>{updateChecking ? <span className="spinner" /> : <RefreshCw size={14} />}{updateChecking ? '检查中…' : '检查更新'}</button></div></div>
          <footer><span><ShieldCheck size={13} />设置、登录状态与操作偏好仅保存在本机</span><span><CheckCircle2 size={13} />解析服务当前可用</span></footer>
        </section>
      </div>

      {resetConfirmOpen && <div className="confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setResetConfirmOpen(false) }}><section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-reset-title"><span className="confirm-dialog-icon settings-reset-icon"><RotateCcw size={21} /></span><div className="confirm-dialog-copy"><h2 id="settings-reset-title">恢复全部默认设置？</h2><p>下载位置、画质、文件命名和应用偏好都会恢复为初始状态，不会删除解析记录与收藏。</p></div><div className="confirm-dialog-actions"><button className="confirm-cancel" type="button" autoFocus onClick={() => setResetConfirmOpen(false)}>取消</button><button className="settings-reset-confirm" type="button" onClick={confirmReset}><RotateCcw size={14} />恢复默认</button></div></section></div>}
    </div>
  )
}

export default App
