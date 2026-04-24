---
stepsCompleted: [1, 2, 3]
inputDocuments:
  - 'prd.md'
  - 'prd-validation-report.md'
  - 'architecture.md'
  - 'ux-design-specification.md'
---

# 云端同步记药器 - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for 云端同步记药器, decomposing the requirements from the PRD, UX Design, and Architecture requirements into implementable stories.

## Requirements Inventory

### Functional Requirements

FR-101: 用户使用自定义账号（字母+数字）和密码完成注册，无需手机号验证。注册接口接入图形验证码。
FR-102: 后端限制单一 IP 地址每天最多注册 10 个免费账号。
FR-103: 用户使用账号+密码登录。登录成功后服务端签发 Token。
FR-104: 同一账号同一时刻仅允许存在一个有效会话（Token 唯一性）。新设备登录立即废弃旧 Token，旧设备通过 WebSocket 收到强制下线指令，弹窗提示后回到登录页。不绑定任何硬件信息，用户可在任意设备自由登录。
FR-105: 用户在客户端输入卡密（CDK）激活 VIP。激活成功后界面展示"VIP"标识及剩余有效时长。
FR-106: CDK 验证必须在服务端完成，客户端不得包含任何验证逻辑。
FR-107: 同一账号 CDK 激活尝试失败超过 5 次/小时，临时锁定激活功能 30 分钟。后台记录异常激活日志。
FR-108: 卡密支持同类型时长累加。例如原剩 5 天，输入月卡后变为 35 天。
FR-109: VIP 到期时，若该账号当前有进行中的房间，该房间不强制解散，允许存活至房主主动退出。但该账号无法再创建新房间。客户端大厅界面顶部强制渲染 VIP 过期警告横幅。
FR-201: VIP 用户点击"创建房间"，系统生成唯一数字房号（4-6 位）。房主设置房间密码（数字，4-8 位）。同一 VIP 账号同一时间仅能创建一个有效房间。
FR-202: 任意已登录用户输入房号+密码加入房间。密码错误提示"密码不正确"。
FR-203: 房间人数硬性上限为 8 人。超出后提示"房间已满"。
FR-204: 房主创建房间成功后，界面提供"复制房间信息"按钮。点击自动生成标准文案存入剪贴板。
FR-205: 界面常驻网络状态指示灯：绿灯显示"实时同步中"，红灯闪烁显示"网络断开，正在重连..."。实时展示 WebSocket 连接延迟数值。
FR-206: 房主可在"房间成员"侧边栏/悬浮窗查看当前所有成员。房主可点击成员旁的"踢出"按钮移除该成员，被踢者本局无法再次输入该房号加入。
FR-207: VIP 用户被互踢强制下线时，该账号创建的房间同步解散，房间内所有成员收到"房间已解散"提示。
FR-301: 进入房间后展示 5 目标 × N 种药品/特技的网格面板。
FR-302: 房主可修改敌方 5 个单位的称呼/门派，修改结果全房间实时同步。
FR-303: 药品/特技数据通过管理后台配置（JSON 格式），客户端每次启动或进入房间前静默拉取最新字典。客户端不得硬编码药品数据。
FR-304: 客户端内置一套默认药品模板（"万金油配置"）。玩家可自由增删显示的药品/门派列。
FR-305: 药品模板保存规则：免费用户配置保存至本地缓存；VIP 用户配置自动云端同步至账号下。
FR-306: 鼠标左键点击网格单元格 +1，触发高亮动效提示。Shift+左键触发 -1。每个单元格右下角绝对定位 16px×16px 减号控制热区，常态透明度为 0，悬浮时透明度变为 1.0。数值不得低于 0。
FR-307: 面板底部/侧边实时显示：单个目标的总消耗统计、单类药品的全局总消耗统计。
FR-308: 界面顶部或侧边保留最近 5 条操作滚动日志，格式：[时间] 玩家A 对 目标3 记录 大还丹+1。
FR-309: 客户端后台按天生成本地 .log 文件，记录所有操作明细。
FR-401: 所有记药操作通过 WebSocket 实时广播至房间内全部客户端，同步延迟 < 200ms。
FR-402: 客户端断线后自动重连。重连成功后立即从服务端拉取当前房间完整数据快照，确保数据 100% 一致。
FR-403: 房间数据在服务端（Redis）以 JSON 格式存储。房间销毁仅受两个条件触发：房主主动解散、距最后一次操作超过 2 小时 TTL 自动销毁。
FR-404: 即使 WebSocket 服务进程崩溃重启，Redis 中的房间数据不受影响。客户端自动重连后数据无损。
FR-501: 底部常驻"开启新局"按钮，仅房主可操作。点击后弹出防误触确认弹窗，确认后全房间数据归零。
FR-502: 每次"开启新局"时，上一局的最终数据自动存入玩家本地 SQLite 数据库。玩家可在"历史记录"页面查看过往对局数据。
FR-601: 客户端启动第一步调用 /api/version 接口。若版本低于最低通行版本，锁死进入大厅按钮，弹出不可关闭的提示框。
FR-701: 管理员通过独立的 Web 后台使用账号+密码登录。
FR-702: 支持批量生成指定数量、指定时长的卡密。卡密格式使用加密规则生成。
FR-703: 支持将生成的卡密导出为 Excel 或文本格式。
FR-704: 卡密库实时查询：区分"已使用"/"未使用"状态，关联激活账号与到期时间。
FR-705: 支持按批次一键作废未使用的卡密。
FR-706: 一键封停账号 VIP 权限，或强制解散指定账号的在线房间。
FR-707: 运营看板包含实时监控、转化与留存、营收预警、风控审计四个核心模块。
FR-708: 后台所有敏感操作自动记录操作时间、操作人、操作对象，形成审计日志。

### NonFunctional Requirements

NFR-01 性能: 记药操作端到端延迟 < 200ms（P95）；系统支持至少 500 个并发房间；客户端启动到可操作 < 3 秒；管理后台页面加载 < 2 秒。
NFR-02 可靠性: 断线重连后数据 100% 一致，零丢失；WebSocket 进程崩溃重启后 Redis 数据完好；房间数据 2 小时 TTL 保活；上线前通过 500 并发房间压测。
NFR-03 安全: CDK 验证 100% 服务端完成；Token 唯一性；注册接口图形验证码 + 单 IP 日限 10 次；CDK 激活失败 5 次/小时锁定 30 分钟；管理后台敏感操作审计日志；CDK 加密生成支持批次作废。
NFR-04 兼容性: 支持 Windows 10 及以上；支持分辨率 1280×720 至 2560×1440；管理后台支持 Chrome/Edge/Firefox 最新两个大版本。
NFR-05 技术约束: WebSocket 协议（不接受 HTTP 轮询）；Redis 存储房间状态；药品字典动态下发禁止硬编码。

### Additional Requirements

- Monorepo 代码组织：pnpm workspace 管理四个包（client/server/admin/shared），shared 包导出 Prisma 生成类型、Socket.io 事件名常量、错误码枚举、API 请求/响应类型
- Prisma ORM 作为数据访问层，自动生成 TypeScript 类型定义，schema 文件管理数据模型
- Redis 数据结构：Hash per Room，room:{id}:grid（HINCRBY 原子操作）+ room:{id}:meta（元数据），TTL 联动保活 7200 秒
- Socket.io 事件命名规范：客户端→服务端 `动词:名词`，服务端→客户端 `名词:动词过去式`，错误 `error:名词`
- REST API 错误响应格式统一为 { code, error, message } 结构
- JWT 单 Access Token + Redis 会话策略（无 Refresh Token），24 小时有效期，互踢流程通过 Redis 覆写 + Socket 广播实现
- 密码哈希使用 bcryptjs（纯 JS 实现，cost factor = 10）
- 图形验证码使用 svg-captcha（服务端生成，答案存 Redis TTL 60 秒）
- Pinia Store 隔离策略：auth.ts / room.ts / drugGrid.ts / config.ts 四个独立 Store
- Docker Compose 部署拓扑：server（Node.js 20）+ mysql（8.0）+ redis（7.x）+ admin（Nginx）
- 服务端日志使用 winston（JSON 格式），客户端日志使用 electron-log
- Starter Template：electron-vite 官方脚手架（client）、Express + Socket.io 手动搭建（server）、vue-element-plus-admin mini 分支（admin）
- 测试框架：Vitest，co-located 测试文件
- VIP 云端模板同步端点：GET/PUT /api/users/drug-template
- 数据库命名规范：Model PascalCase 单数，字段 camelCase，表名 @@map snake_case 复数
- API 路径规范：小写复数名词 kebab-case，统一 /api 前缀
- 代码命名规范：Vue 组件 PascalCase.vue，TS 文件 camelCase.ts，常量 UPPER_SNAKE_CASE
- Vue 组件按功能模块（Feature-based）组织目录结构
- 错误处理模式：服务端统一 errorHandler 中间件，客户端 axios 拦截器统一捕获

### UX Design Requirements

UX-DR1: Tailwind CSS 设计令牌系统配置——在 tailwind.config.js 中配置完整的战术板色板（bg-tactical #1a1a2e、bg-cell #16213e、bg-cell-hover #0f3460、bg-cell-flash #e94560 等 12 个战术色）、大厅色板（bg-lobby #0d1117、bg-card #161b22 等 8 个大厅色）、间距令牌（cell-size 64px、cell-size-compact 48px 等 6 个间距）、动效令牌（duration-flash 150ms、duration-sync 250ms 等 4 个时长）
UX-DR2: 响应式双模式断点系统——实现 800px 单断点切换：紧凑模式（400-799px，48px 格子、16px 数字、隐藏日志/统计/控制栏、半透明背景 rgba(26,26,46,0.95)）和标准模式（≥800px，64px 格子、20px 数字、完整展示所有功能区），Electron 窗口 minWidth 锁定 400px
UX-DR3: GridCell.vue 格子组件——实现 6 种状态（default/hover/self-flash/sync-pulse/warn/danger/disabled）、+1/-1 交互（左键 +1 150ms 闪烁、Shift+左键 -1 暗色反馈）、16px×16px 隐藏撤销热区（常态透明 hover 显现）、阈值变色（50-79% 黄色 #ffc107、≥80% 红色 #f44336）、tabular-nums 等宽数字渲染
UX-DR4: DrugGrid.vue 记药网格主体组件——渲染 5 目标 × N 药品的响应式自适应网格，左侧固定目标列（80px）+ 上方固定药品列头 + 数据区支持滚动，通过 Pinia drugGrid Store 精准订阅单格数据实现局部渲染
UX-DR5: 认知分离动效设计——自己操作（150ms 短促亮色闪烁 #e94560，前台意识确认感）与队友操作（250ms 柔和暗色微闪，背景微亮 10%，潜意识边缘感知）的差异化动效，支持 prefers-reduced-motion 降级为即时变色
UX-DR6: StatusBar.vue 顶部状态栏组件——标准模式 48px 高、紧凑模式 32px 高，包含网络状态指示灯（绿灯 #4caf50 / 红灯闪烁 #f44336）、实时延迟数值（ms）、房间号 + 一键复制按钮、退出房间入口
UX-DR7: ControlBar.vue 底部控制栏组件——仅标准模式显示，64px 高，左侧 5 条灰底精简滚动操作日志（12px 字号 #8892a0），右侧红色"开启新局"警示按钮，紧凑模式下 v-if 隐藏
UX-DR8: NetworkOverlay.vue 断线遮罩组件——WebSocket 断开时 80ms 渐入半透明暗色遮罩覆盖面板、禁止所有 +1/-1 操作、显示"网络断开，正在重连..."文字 + loading 动画；重连成功后 350ms 渐隐消失
UX-DR9: MemberSidebar.vue 成员侧栏组件——标准模式可展开侧栏、紧凑模式悬浮窗替代，显示在线成员列表（绿/灰点状态指示）、房主可见踢出按钮（hover 显示）、新成员加入滑入动效
UX-DR10: LobbyLayout.vue 大厅布局组件——GitHub Dark 深色风格（bg-lobby #0d1117），左侧栏 30% 宽度（头像/ID/VIP 状态/剩余时长），右侧主区 70% 宽度（垂直居中双操作卡片）
UX-DR11: JoinRoomCard.vue 加入房间卡片——卡片背景 #161b22、悬浮 #1c2333，包含房号输入框（4-6 位数字）+ 密码输入框（4-8 位数字）+ 绿色加入按钮（#238636），内联校验（onBlur 触发）
UX-DR12: CreateRoomCard.vue 创建房间卡片——仅 VIP 用户渲染，设置房间密码输入框 + 创建按钮，非 VIP 不显示
UX-DR13: CdkInput.vue 卡密输入组件——嵌入大厅个人信息区，输入卡密 + 激活按钮，激活成功后 VIP 标识动态出现 + 时长显示
UX-DR14: VipBanner.vue VIP 过期警告横幅——PRD 指定精确色值（背景 #FFF2F0、边框 #FFCCC7、文字 #F5222D、font-weight 600），右侧"立即激活"按钮点击拉起 CDK 输入框
UX-DR15: AppToast.vue 全局 Toast 组件——三种类型（error #f44336 / success #238636 / info #58a6ff），屏幕上方居中，slideDown 进入 + fadeOut 消失，2.5s 自动消失，最多同时 3 条堆叠，通过 useToast() Composable 调用
UX-DR16: ConfirmDialog.vue 确认弹窗组件——居中 Modal + 警告文案 + 红色确认按钮 + 灰色取消文字链接，圆角 12px，支持 danger/primary 两种确认按钮类型，Escape 关闭
UX-DR17: LoginForm.vue + RegisterForm.vue + CaptchaImage.vue 登录注册组件——登录（账号+密码）、注册（账号+密码+图形验证码），表单标签上方左对齐 13px #b0b8c4，输入框 40px 高 #0d1117 背景 #30363d 边框，聚焦 #58a6ff，错误态 #f44336 + 下方 12px 红色提示
UX-DR18: 字体排版系统——使用系统字体栈（Microsoft YaHei 等），网格数字 20px/16px semibold + tabular-nums，列头 13px medium，日志 12px normal #8892a0，状态文字 12px，4px 基数间距系统
UX-DR19: 按钮层级体系——Primary（实心填充 #238636 正向 / #f44336 破坏性）、Secondary（描边 + 主题色文字）、Text（无边框灰色），标准 8px×16px 14px 6px 圆角，禁用态 opacity 0.5
UX-DR20: 无障碍实现——WCAG 2.1 AA 对比度（所有文字/背景组合已验证）、色盲友好（状态灯配合文字标签）、键盘操作（格子 role="button" + aria-label、Tab/Arrow 导航、Enter/Space +1、Shift+Enter -1）、prefers-reduced-motion 动效降级、屏幕阅读器 ARIA 属性（aria-live、role="alert" 等）
UX-DR21: 阈值变色系统——药品消耗达到警戒百分比时文字颜色自动渐变：常规态白色 #e0e0e0、50-79% 黄色警告 #ffc107、≥80% 红色危险 #f44336，让指挥一眼扫过即可识别高危目标
UX-DR22: 操作日志滚动组件——OperationLog 嵌入 ControlBar，保留最近 5 条记录，格式"[时间] 玩家A 对 目标3 记录 大还丹+1"，12px #8892a0 灰底精简样式，极限紧凑模式隐藏
UX-DR23: GridTargetRow.vue 目标行组件——显示敌方称呼（默认：一速/二速/物理/法系/化生），房主可内联编辑修改称呼/门派，修改结果通过 Socket.io 全房间实时同步
UX-DR24: UserProfilePanel.vue 个人信息栏——大厅左侧展示头像/用户名/VIP 状态及剩余有效时长/本地习惯配置入口
UX-DR25: 横纵统计数据展示——横向统计（每行最右侧，单个目标总消耗）+ 纵向统计（面板最底部，单类药品全局总消耗），标准模式完整显示，紧凑模式隐藏
UX-DR26: GridHeader.vue 药品列头组件——显示药品种类名称，默认万金油配置（大金/九转/五龙/蛇蝎/无魂/灵宝），支持自定义显隐
UX-DR27: 页面过渡与导航——极简二页导航（登录→大厅↔战斗面板），登录成功 router.replace 不可回退，加入/退出房间直接跳转，被踢/解散 Toast + 自动跳转
UX-DR28: Loading 与空状态——启动全屏 loading spinner #58a6ff + "正在连接服务器..."，进入房间 loading + "正在加入房间..."，按钮提交中 spinner + 禁用，成员列表空"等待队友加入..."

### FR Coverage Map

| FR | Epic | 描述 |
|----|------|------|
| FR-101 | Epic 2 | 账号+密码注册 + 图形验证码 |
| FR-102 | Epic 2 | 单 IP 日注册上限 10 次 |
| FR-103 | Epic 2 | 账号+密码登录 + Token 签发 |
| FR-104 | Epic 2 | 单会话 Token 唯一性 + 互踢 |
| FR-105 | Epic 2 | CDK 激活 VIP |
| FR-106 | Epic 2 | CDK 服务端验证 |
| FR-107 | Epic 2 | CDK 激活限流锁定 |
| FR-108 | Epic 2 | CDK 时长累加 |
| FR-109 | Epic 2 | VIP 到期降级 + 警告横幅 |
| FR-201 | Epic 3 | 创建房间 + 房号生成 |
| FR-202 | Epic 3 | 加入房间 + 密码验证 |
| FR-203 | Epic 3 | 房间 8 人上限 |
| FR-204 | Epic 3 | 复制房间信息到剪贴板 |
| FR-205 | Epic 3 | 网络状态指示灯 + 延迟显示 |
| FR-206 | Epic 3 | 成员侧栏 + 踢人 |
| FR-207 | Epic 3 | VIP 互踢连带解散房间 |
| FR-301 | Epic 5 | 5×N 网格面板展示 |
| FR-302 | Epic 5 | 房主修改敌方称呼 + 全房同步 |
| FR-303 | Epic 4 | 药品字典动态下发 |
| FR-304 | Epic 4 | 默认万金油模板 |
| FR-305 | Epic 4 | 模板本地/云端双轨保存 |
| FR-306 | Epic 5 | +1/-1 交互 + 撤销热区 |
| FR-307 | Epic 5 | 横纵消耗统计 |
| FR-308 | Epic 5 | 5 条操作滚动日志 |
| FR-309 | Epic 5 | 本地 .log 操作日志文件 |
| FR-401 | Epic 5 | WebSocket 实时广播 < 200ms |
| FR-402 | Epic 5 | 断线重连 + 数据快照恢复 |
| FR-403 | Epic 5 | Redis 房间数据 + 2h TTL |
| FR-404 | Epic 5 | Redis 持久化跨进程崩溃 |
| FR-501 | Epic 6 | 开启新局 + 防误触确认 |
| FR-502 | Epic 6 | SQLite 本地历史归档 |
| FR-601 | Epic 8 | 版本校验 + 强制更新 |
| FR-701 | Epic 7 | 管理员登录 |
| FR-702 | Epic 7 | 批量生成卡密 |
| FR-703 | Epic 7 | 卡密导出 Excel/文本 |
| FR-704 | Epic 7 | 卡密库查询 |
| FR-705 | Epic 7 | 批次作废卡密 |
| FR-706 | Epic 7 | 封停账号 + 强制解散房间 |
| FR-707 | Epic 7 | 运营看板 4 模块 |
| FR-708 | Epic 7 | 敏感操作审计日志 |

**覆盖率：30/30 FR 全部映射，零遗漏。**

## Epic List

### Epic 1: 基础设施与 Monorepo 工程化基建
开发者可以在统一的 pnpm Monorepo 中启动三端（client/server/admin）开发环境，共享类型定义和常量，Docker Compose 一键拉起 MySQL + Redis 依赖服务。Prisma schema 设计完成并完成首次 migrate，shared 包导出所有跨端共享类型。
**FRs covered:** 无直接 FR（纯基建，所有后续 Epic 前置条件）
**架构覆盖:** Monorepo 结构、Prisma schema + migrate、Docker Compose、shared 包类型导出、tsconfig 基础配置、Vitest 测试框架

### Epic 2: 账号鉴权与 CDK VIP 商业闭环
玩家可以注册账号、登录、输入卡密激活 VIP，形成完整的身份认证和付费激活链路。同一账号单设备登录互踢机制保障安全。VIP 到期时温和降级提醒，不中断当前战斗。
**FRs covered:** FR-101, FR-102, FR-103, FR-104, FR-105, FR-106, FR-107, FR-108, FR-109
**NFR 关联:** NFR-03（安全）
**UX 关联:** UX-DR14（VipBanner）, UX-DR17（LoginForm/RegisterForm/CaptchaImage）, UX-DR13（CdkInput）

### Epic 3: 房间大厅与 WebSocket 连接基建
VIP 队长可以创建房间并邀请队友；任意玩家可以输入房号+密码加入房间；房主可以管理成员（踢人）；所有人看到清晰的网络连接状态。Electron 窗口锁定最小宽度保证极限紧凑模式可用。Socket Events 事件名字典在 shared 包中定义完成。
**FRs covered:** FR-201, FR-202, FR-203, FR-204, FR-205, FR-206, FR-207
**UX 关联:** UX-DR2（Electron minWidth）, UX-DR6（StatusBar）, UX-DR9（MemberSidebar）, UX-DR10（LobbyLayout）, UX-DR11（JoinRoomCard）, UX-DR12（CreateRoomCard）, UX-DR15（AppToast）, UX-DR16（ConfirmDialog）, UX-DR19（按钮层级）, UX-DR24（UserProfilePanel）, UX-DR27（页面导航）, UX-DR28（Loading 状态）

### Epic 4: 数据字典配置与个性化模板同步
玩家进入房间前自动获取最新药品字典（零手动操作）；新手开箱即用默认"万金油配置"；老手可自定义药品/门派显隐；VIP 用户模板云端同步，换设备无感切换；免费用户模板本地缓存保留。
**FRs covered:** FR-303, FR-304, FR-305
**架构关联:** GET /api/drugs/dictionary, GET/PUT /api/users/drug-template
**UX 关联:** UX-DR26（GridHeader）

### Epic 5: 核心战术记药面板与实时同步
玩家在 5×N 网格上左键 +1 记药，全房间 < 200ms 毫秒级同步刷新；指挥一眼扫到高消耗目标（阈值变色）；断线时自动遮罩保护数据，重连后快照无损恢复；房主可修改敌方称呼全房间同步。这是产品的灵魂 Epic。
**FRs covered:** FR-301, FR-302, FR-306, FR-307, FR-308, FR-309, FR-401, FR-402, FR-403, FR-404
**NFR 关联:** NFR-01（性能）, NFR-02（可靠性）, NFR-05（WebSocket + Redis）
**UX 关联:** UX-DR1, UX-DR2, UX-DR3, UX-DR4, UX-DR5, UX-DR7, UX-DR8, UX-DR18, UX-DR20, UX-DR21, UX-DR22, UX-DR23, UX-DR25

### Epic 6: 赛局生命周期与历史对局归档
房主一键"开启新局"全房间数据归零（带防误触保护）；清零前自动将上一局数据存入本地 SQLite；玩家可查看本机历史对局记录。
**FRs covered:** FR-501, FR-502
**UX 关联:** UX-DR16（ConfirmDialog 复用）

### Epic 7: SaaS 管理后台体系
管理员可以批量生成/管理/作废卡密、封停违规账号、强制解散房间、查看运营数据看板、维护药品字典配置、查看审计日志。
**FRs covered:** FR-701, FR-702, FR-703, FR-704, FR-705, FR-706, FR-707, FR-708
**NFR 关联:** NFR-03（审计日志）

### Epic 8: PC 客户端打包与强制版本更新
玩家可以下载安装客户端；启动时自动校验版本，低于最低通行版本则强制引导更新，确保所有用户使用最新版本。
**FRs covered:** FR-601
**NFR 关联:** NFR-04（Windows 10+ 兼容性）, NFR-01（启动 < 3 秒）

### Epic 依赖关系

```
Epic 1（基建）
  ↓
Epic 2（鉴权） ──────────────────┐
  ↓                               ↓
Epic 3（房间+WS+Electron）   Epic 7（管理后台，可并行）
  ↓
Epic 4（字典+模板）
  ↓
Epic 5（面板+同步+断线重连）
  ↓
Epic 6（赛局+SQLite）
  ↓
Epic 8（打包+强更）
```

## Epic 1: 基础设施与 Monorepo 工程化基建

开发者可以在统一的 pnpm Monorepo 中启动三端（client/server/admin）开发环境，共享类型定义和常量，Docker Compose 一键拉起 MySQL + Redis 依赖服务。

### Story 1.1: Monorepo 脚手架与 Shared 包初始化

As a 开发者,
I want 在 pnpm Monorepo 中建立统一的工程骨架和 shared 共享包,
So that 三端（client/server/admin）可以从同一个代码仓库协作开发，共享类型定义。

**Acceptance Criteria:**

**Given** 一台全新开发环境
**When** 执行 `pnpm install` 后
**Then** pnpm-workspace.yaml 正确声明 `packages/*` 四个包（client/server/admin/shared）
**And** 根目录 tsconfig.base.json 定义基础编译选项（strict、ES2020、moduleResolution bundler）
**And** shared 包包含 `src/types/`、`src/constants/`、`src/utils/` 目录骨架和 `src/index.ts` 统一导出入口
**And** shared 包的 package.json 声明 `name: "@drug-tracker/shared"`，exports 字段正确配置
**And** 根目录 .gitignore 包含 node_modules、dist、.env、*.log 等标准忽略规则
**And** 根目录 package.json 配置 pnpm workspace 脚本（dev、build、lint）

### Story 1.2: Docker Compose 开发环境就绪

As a 开发者,
I want 一键启动 MySQL 和 Redis 本地开发服务,
So that 后端服务可以直接连接数据库和缓存，无需手动安装配置。

**Acceptance Criteria:**

**Given** 已安装 Docker 和 Docker Compose
**When** 在项目根目录执行 `docker compose up -d`
**Then** MySQL 8.0 容器启动并监听 3306 端口，使用 `.env` 中配置的 root 密码和数据库名
**And** Redis 7.x 容器启动并监听 6379 端口
**And** MySQL 数据卷持久化至 Docker named volume，容器重启数据不丢失
**And** 提供 `.env.example` 文件包含所有必需环境变量（DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME、REDIS_HOST、REDIS_PORT、JWT_SECRET 等）
**And** docker-compose.dev.yml 覆盖文件暴露调试端口
**And** 执行 `docker compose down` 后容器干净停止

### Story 1.3: 后端服务基础框架与 DB 连通性

As a 开发者,
I want 搭建 Express + Socket.io 后端骨架并验证 MySQL 和 Redis 连通性,
So that 后续业务功能可以直接在此框架上增量开发。

**Acceptance Criteria:**

**Given** Docker Compose 中 MySQL 和 Redis 已启动（Story 1.2）且 shared 包已就绪（Story 1.1）
**When** 在 `packages/server` 执行 `pnpm dev` 启动服务
**Then** Express 监听 3000 端口，`GET /api/health` 返回 `{ "status": "ok" }`
**And** 所有路由统一挂载在 `/api` 前缀下
**And** Socket.io 挂载于同一 HTTP Server，客户端可建立 WebSocket 连接
**And** Prisma Client 初始化成功，schema.prisma 包含一个连通性验证用的最小模型（如 `SystemStatus`），`prisma migrate dev` 执行成功
**And** ioredis 连接成功，`GET /api/health` 响应中包含 redis 连接状态
**And** 项目结构符合架构文档：`src/config/`、`src/middleware/`、`src/routes/`、`src/socket/`、`src/services/` 目录已建立
**And** 统一错误处理中间件 `errorHandler.ts` 骨架就位，捕获未处理异常返回 `{ code, error, message }` 格式
**And** tsconfig.json 继承根目录 tsconfig.base.json
**And** `@drug-tracker/shared` 可正常 import

### Story 1.4: Electron 客户端脚手架初始化

As a 开发者,
I want 用 electron-vite 初始化 PC 客户端并集成基础前端架构,
So that 后续可以在此基础上开发登录、大厅、记药面板等功能页面。

**Acceptance Criteria:**

**Given** Monorepo 和 shared 包已就绪（Story 1.1）
**When** 在 `packages/client` 执行 `pnpm dev` 启动开发模式
**Then** Electron 窗口启动并渲染 Vue 3 页面，HMR 热更新生效
**And** 项目基于 `create @quick-start/electron` vue-ts 模板，目录结构包含 `src/main/`、`src/preload/`、`src/renderer/`
**And** Vue Router 已配置，包含基础路由骨架（至少一个占位页面）
**And** Pinia 已安装并创建 4 个空 Store 文件骨架：`auth.ts`、`room.ts`、`drugGrid.ts`、`config.ts`
**And** `@drug-tracker/shared` 可在 renderer 中正常 import
**And** tsconfig.json 继承根目录 tsconfig.base.json
**And** Tailwind CSS 已集成并可正常使用（为 UX 设计令牌系统做准备）
**And** 主进程 BrowserWindow 配置包含 minWidth: 400 限制（UX-DR2 要求），窗口基础配置就绪
**And** electron-log 已配置，主进程和渲染进程的日志可静默写入本地文件系统（FR-309 前置准备）

### Story 1.5: Web 管理后台脚手架初始化

As a 开发者,
I want 基于 vue-element-plus-admin mini 分支初始化管理后台项目,
So that 后续可以在此基础上开发卡密管理、用户管控、运营看板等功能。

**Acceptance Criteria:**

**Given** Monorepo 和 shared 包已就绪（Story 1.1）
**When** 在 `packages/admin` 执行 `pnpm dev` 启动开发模式
**Then** 浏览器可访问管理后台页面，显示标准 SaaS 中后台布局（左侧导航 + 顶部栏 + 内容区）
**And** 项目基于 vue-element-plus-admin mini 分支，已清理与本项目无关的示例页面和代码
**And** 左侧导航菜单包含占位入口：数据看板、卡密车间、用户风控、药品字典、审计日志
**And** axios 实例已配置，baseURL 指向 `/api`，响应拦截器骨架就位（统一错误 Toast 提示）
**And** `@drug-tracker/shared` 可正常 import
**And** Dockerfile + nginx.conf 已就绪（生产部署用，SPA 静态托管 + history fallback）

### Story 1.6: Shared 包基础架构与常量对齐

As a 开发者,
I want shared 包导出通用类型定义和基础常量,
So that 三端从项目第一天起就使用统一的契约，避免重复定义和类型不一致。

**Acceptance Criteria:**

**Given** shared 包目录骨架已建立（Story 1.1）
**When** 任意端 import `@drug-tracker/shared` 时
**Then** 可导入通用 API 响应泛型 `ApiResponse<T>` 和 `ApiError` 类型
**And** 可导入 REST 错误码枚举 `ErrorCode`（含 `CDK_INVALID`、`ROOM_FULL`、`UNAUTHORIZED` 等已知错误码）
**And** 可导入 Socket.io 事件名常量对象 `SOCKET_EVENTS`，包含客户端→服务端（`drug:increment`、`room:join` 等）和服务端→客户端（`drug:updated`、`room:dissolved` 等）事件名
**And** 可导入业务常量 `MAX_ROOM_MEMBERS = 8`、`ROOM_TTL_SECONDS = 7200`、`CDK_MAX_ATTEMPTS = 5`、`CDK_LOCK_MINUTES = 30` 等
**And** 各业务类型文件（`types/user.ts`、`types/room.ts`、`types/drug.ts`、`types/cdk.ts`、`types/api.ts`）已创建，内容为空或仅包含骨架接口（具体字段留给各 Epic 填充）
**And** `src/index.ts` 统一 re-export 所有公开模块
**And** TypeScript 编译通过，无报错

## Epic 2: 账号鉴权与 CDK VIP 商业闭环

玩家可以注册账号、登录、输入卡密激活 VIP，形成完整的身份认证和付费激活链路。同一账号单设备登录互踢机制保障安全。VIP 到期时温和降级提醒，不中断当前战斗。

### Story 2.1: 用户注册（服务端 + Prisma User 模型）

As a 新玩家,
I want 用自定义账号和密码注册一个免费账号,
So that 我可以登录软件并加入队友的房间记药。

**Acceptance Criteria:**

**Given** 服务端已启动且 MySQL 可达
**When** Prisma migrate 执行后
**Then** 数据库生成 `users` 表，包含 id、username（唯一索引）、passwordHash、isVip、vipExpireAt、createdAt、updatedAt 等字段，命名遵循架构规范（Model PascalCase、字段 camelCase、@@map snake_case 复数）

**Given** 一个合法的注册请求 `POST /api/auth/register`（含 username、password、captchaId、captchaAnswer）
**When** 图形验证码答案与 Redis 中存储值匹配
**Then** 使用 bcryptjs（cost factor = 10）哈希密码并存入数据库，返回 `{ code: 201, data: { userId, username } }`
**And** Redis 中对应的 captcha key 立即删除（一次性使用）

**Given** 注册请求中验证码答案错误
**When** 调用 `POST /api/auth/register`
**Then** 返回 `{ code: 400, error: "CAPTCHA_INVALID", message: "验证码错误" }`

**Given** 用户名已存在
**When** 尝试注册相同用户名
**Then** 返回 `{ code: 409, error: "USERNAME_EXISTS", message: "该用户名已被注册" }`

**Given** 同一 IP 当日已注册 10 个账号（FR-102）
**When** 再次发起注册请求
**Then** 返回 `{ code: 429, error: "REGISTER_LIMIT", message: "今日注册次数已达上限，请明天再试" }`
**And** 限流计数器存储在 Redis，key 格式 `ratelimit:register:{ip}`，TTL 至当日 24:00

**Given** 客户端请求 `GET /api/auth/captcha`
**When** 服务端调用 svg-captcha 生成验证码
**Then** 返回 SVG 字符串和 captchaId，答案存入 Redis（TTL 60 秒）

### Story 2.2: 用户注册界面（客户端）

As a 新玩家,
I want 在客户端看到清晰的注册表单并完成注册,
So that 我可以快速创建账号开始使用软件。

**Acceptance Criteria:**

**Given** 用户在登录页点击"注册"切换到注册表单
**When** RegisterForm.vue 渲染完成
**Then** 显示账号输入框、密码输入框、图形验证码图片 + 验证码输入框 + 刷新按钮、注册按钮
**And** 表单样式遵循 UX-DR17：标签上方左对齐 13px #b0b8c4，输入框 40px 高 #0d1117 背景 #30363d 边框，聚焦 #58a6ff

**Given** 用户输入的账号格式不合法（非字母+数字组合）
**When** 输入框 onBlur 触发校验
**Then** 输入框边框变为 #f44336，下方显示 12px 红色提示文字

**Given** 用户点击验证码图片或刷新按钮
**When** CaptchaImage.vue 触发刷新
**Then** 重新调用 `GET /api/auth/captcha` 获取新验证码并更新显示

**Given** 用户填写完整且合法的注册信息并点击"注册"
**When** 请求 `POST /api/auth/register` 成功返回
**Then** 显示成功 Toast 提示，自动切换到登录表单

**Given** 注册请求返回任何错误（验证码错误、用户名已存在、限流）
**When** 客户端收到错误响应
**Then** 通过 Toast 显示服务端返回的 message 文本

### Story 2.3: 用户登录与 Token 签发（服务端）

As a 已注册玩家,
I want 用账号密码登录并获取访问凭证,
So that 我可以进入大厅并使用软件功能。

**Acceptance Criteria:**

**Given** 一个合法的登录请求 `POST /api/auth/login`（含 username、password）
**When** 用户名存在且密码 bcrypt 比对通过
**Then** 签发 JWT Token（有效期 24 小时，payload 含 userId、username、isVip）
**And** 在 Redis 写入 `user:{id}:session` 存储 `{ token, socketId: null }`（socketId 在 Socket 连接时回填）
**And** 返回 `{ code: 200, data: { token, user: { id, username, isVip, vipExpireAt } } }`

**Given** 用户名不存在或密码错误
**When** 调用 `POST /api/auth/login`
**Then** 返回 `{ code: 401, error: "LOGIN_FAILED", message: "账号或密码错误" }`（不区分具体原因，防止枚举攻击）

**Given** 该用户当前已有一个活跃 session（Redis 中 `user:{id}:session` 已存在旧 token）
**When** 新设备登录成功
**Then** Redis 覆写新 token，旧 token 立即失效（FR-104 服务端侧准备）

**Given** 请求任何需鉴权的 API 时携带过期或被覆写的 Token
**When** authMiddleware 校验 Token
**Then** 验证 Token 签名有效后，再与 Redis 中 `user:{id}:session` 的 token 值比对，不匹配则返回 `{ code: 401, error: "TOKEN_EXPIRED", message: "登录已过期，请重新登录" }`

### Story 2.4: 用户登录界面与路由守卫（客户端）

As a 已注册玩家,
I want 在客户端输入账号密码后快速进入大厅,
So that 我不需要每次重启软件都重新登录。

**Acceptance Criteria:**

**Given** 用户在登录页
**When** LoginForm.vue 渲染完成
**Then** 显示账号输入框、密码输入框、登录按钮、"去注册"链接
**And** 表单样式遵循 UX-DR17 规范

**Given** 用户填写正确的账号密码并点击"登录"
**When** `POST /api/auth/login` 返回成功
**Then** auth Store 保存 token 和 user 信息，token 同时持久化至 Electron 本地存储（关闭重开免登录）
**And** 使用 `router.replace` 跳转至大厅页（UX-DR27：不可回退至登录页）

**Given** 用户未登录（auth Store 无有效 token）
**When** 尝试访问任何需登录的路由
**Then** Vue Router 全局前置守卫拦截，重定向至登录页

**Given** 软件启动时本地存储中存在已保存的 token
**When** 应用初始化
**Then** auth Store 自动加载 token，本地解析 JWT payload（userId/username/isVip/exp）判断是否过期
**And** 未过期则直接放行进入大厅（零网络往返，极速启动），token 真实有效性由后续业务请求的 401 响应兜底
**And** 已过期则清理本地 token 停留在登录页

**Given** 登录请求返回错误
**When** 客户端收到 401 响应
**Then** Toast 显示"账号或密码错误"

### Story 2.5: 单会话互踢机制（服务端）

As a 玩家,
I want 我的账号同一时刻只能在一台设备登录,
So that 我的账号安全得到保障，不会被他人同时使用。

**Acceptance Criteria:**

**Given** 用户 A 已在设备 1 登录（Redis 中存在 `user:{id}:session`，含 token1 和 socketId1）
**When** 用户 A 在设备 2 成功登录
**Then** Redis `user:{id}:session` 被覆写为 token2，token1 立即失效
**And** 如果 socketId1 存在（Socket 已连接），服务端调用 `io.to(socketId1).emit('auth:force-logout', { message: '您的账号已在其他设备登录' })`，随后断开旧 Socket 连接
**And** 事件名遵循架构规范：服务端→客户端使用 `名词:动词过去式` 格式

**Given** 设备 1 的 Socket 尚未连接（socketId 为 null，仅持有 REST token）
**When** 设备 2 登录触发覆写
**Then** Redis 中 token 被替换，设备 1 下次发起任何 REST 请求时 authMiddleware 返回 401 TOKEN_EXPIRED

**Given** Socket 连接建立时（Epic 3 实现）
**When** 客户端携带 JWT 通过 socketAuth 中间件认证
**Then** 服务端将当前 socketId 回填至 Redis `user:{id}:session.socketId`

**注意：** 客户端侧的弹窗响应（监听 `auth:force-logout` → 弹窗提示 → 清理 Token → 退回登录页）将在 Epic 3 WebSocket 连接建立后集成实现。本 Story 聚焦服务端完整逻辑。

### Story 2.6: CDK 激活 VIP（服务端）

As a 免费用户,
I want 输入卡密激活 VIP 权限,
So that 我可以创建房间组织队友一起记药。

**Acceptance Criteria:**

**Given** 服务端已启动
**When** Prisma migrate 执行后
**Then** 数据库生成 `cdk_codes` 表，包含 id、code（唯一索引）、type（时长类型）、durationDays、batchId、status（unused/used/revoked）、activatedBy（关联 User）、activatedAt、createdAt 等字段

**Given** 一个合法的激活请求 `POST /api/auth/activate-cdk`（含 cdkCode，需 JWT 鉴权）
**When** CDK 在数据库中存在且状态为 `unused`
**Then** 将 CDK 状态标记为 `used`，关联当前用户 ID 和激活时间
**And** 用户 `vipExpireAt` 在当前值基础上累加 `durationDays` 天（FR-108：已有 5 天 + 月卡 30 天 = 35 天），若当前非 VIP 或已过期则从 now() 开始计算
**And** 用户 `isVip` 设为 true
**And** 返回 `{ code: 200, data: { isVip: true, vipExpireAt: "..." } }`

**Given** CDK 不存在或状态为 `used` 或 `revoked`
**When** 调用激活 API
**Then** 分别返回对应错误：`CDK_INVALID`（"该卡密不存在或已作废"）、`CDK_USED`（"该卡密已被使用"）
**And** 失败计数器 +1（Redis key `ratelimit:cdk:{userId}`）

**Given** 同一用户 1 小时内激活失败超过 5 次（FR-107）
**When** 再次调用激活 API
**Then** 返回 `{ code: 429, error: "CDK_LOCKED", message: "激活尝试过于频繁，请 30 分钟后再试" }`
**And** 锁定状态存入 Redis，TTL 30 分钟

**Given** CDK 验证全链路
**When** 审查代码
**Then** 所有验证逻辑 100% 在服务端完成（FR-106），客户端不包含任何 CDK 校验规则

### Story 2.7: CDK 激活界面与 VIP 状态展示（客户端）

As a 玩家,
I want 在客户端输入卡密激活 VIP 并清楚看到我的 VIP 状态,
So that 我知道自己的 VIP 是否有效以及还剩多少时间。

**Acceptance Criteria:**

**Given** 用户已登录
**When** CdkInput.vue 组件渲染（UX-DR13）
**Then** 显示卡密输入框 + "激活"按钮，嵌入个人信息区域

**Given** 用户输入卡密并点击"激活"
**When** `POST /api/auth/activate-cdk` 返回成功
**Then** auth Store 更新 isVip = true 和 vipExpireAt
**And** 界面展示"VIP"标识及剩余有效时长（如"VIP 剩余 28 天"）
**And** 成功 Toast 提示"VIP 激活成功"

**Given** 激活请求返回错误（卡密无效/已使用/被锁定）
**When** 客户端收到错误响应
**Then** Toast 显示服务端返回的 message 文本
**And** 输入框边框变为 #f44336 错误态

**Given** 当前用户 VIP 已过期（`vipExpireAt < now()`）
**When** VipBanner.vue 组件渲染（UX-DR14）
**Then** 显示全宽警告横幅：背景色 #FFF2F0、边框色 #FFCCC7、文字色 #F5222D、font-weight 600，内容"VIP 已过期，请续费"（注：虽为浅色横幅，但作为强警示元素，允许其在深色大厅背景下产生强对比冲突，遵循 PRD 强制要求）
**And** 右侧"立即激活"按钮点击后拉起 CdkInput 输入框

**Given** 当前用户 VIP 有效
**When** 检查 VipBanner 渲染条件
**Then** 横幅不渲染（v-if 控制）

**注意：** VipBanner.vue 和 CdkInput.vue 作为独立组件开发并在测试页面验收。实际嵌入大厅布局（LobbyLayout.vue）的集成工作留待 Epic 3。

## Epic 3: 房间大厅与 WebSocket 连接基建

VIP 队长可以创建房间并邀请队友；任意玩家可以输入房号+密码加入房间；房主可以管理成员（踢人）；所有人看到清晰的网络连接状态。

### Story 3.1: WebSocket 连接建立与认证

As a 已登录玩家,
I want 客户端自动建立 WebSocket 连接并完成身份认证,
So that 我可以接收实时消息（房间事件、互踢通知等）。

**Acceptance Criteria:**

**Given** 用户已登录且 auth Store 持有有效 JWT Token
**When** 客户端进入大厅页面
**Then** 自动通过 Socket.io-client 建立 WebSocket 连接，连接时 `auth` 参数携带 JWT Token

**Given** 客户端携带有效 JWT 发起 Socket 连接
**When** 服务端 socketAuth 中间件验证 Token
**Then** 验证 JWT 签名 + 与 Redis `user:{id}:session` 中的 token 比对
**And** 验证通过后将当前 socketId 回填至 Redis `user:{id}:session.socketId`
**And** 连接成功，Socket 实例绑定 `userId` 和 `username` 到 `socket.data`

**Given** 客户端携带无效或过期 JWT 发起 Socket 连接
**When** socketAuth 中间件验证失败
**Then** 拒绝连接，客户端收到认证错误，触发重新登录流程

**Given** 用户 A 已在设备 1 建立 Socket 连接（socketId1 已存入 Redis）
**When** 用户 A 在设备 2 登录成功并建立新 Socket 连接
**Then** 服务端向 socketId1 推送 `auth:force-logout` 事件（`{ message: '您的账号已在其他设备登录' }`）
**And** 服务端主动断开 socketId1 的连接

**Given** 客户端收到 `auth:force-logout` 事件（Epic 2 Story 2.5 遗留的客户端侧实现）
**When** 事件处理器执行
**Then** 弹出不可关闭的提示框"您的账号已在其他设备登录"
**And** 用户点击确定后清理 auth Store 和本地 Token，`router.replace` 退回登录页

**Given** 用户主动退出登录
**When** 触发登出操作
**Then** 客户端断开 Socket 连接，清理 auth Store 和本地 Token

### Story 3.2: 大厅布局与通用 UI 组件

As a 已登录玩家,
I want 进入一个信息清晰、操作便捷的大厅界面,
So that 我可以快速选择创建或加入房间。

**Acceptance Criteria:**

**Given** 用户登录成功跳转至大厅
**When** LobbyLayout.vue 渲染完成（UX-DR10）
**Then** 显示 GitHub Dark 深色风格大厅（背景 bg-lobby #0d1117）
**And** 左侧栏占宽 30%：显示 UserProfilePanel.vue（UX-DR24），包含头像/用户名/VIP 状态及剩余有效时长
**And** 左侧栏集成 CdkInput.vue（Epic 2 已开发）和 VipBanner.vue（Epic 2 已开发）
**And** 右侧主区占宽 70%：垂直居中展示"加入房间"和"创建房间"两个操作卡片占位区域

**Given** 大厅页面加载中
**When** 数据尚未就绪
**Then** 显示全屏 loading spinner（#58a6ff）+ 文字"正在连接服务器..."（UX-DR28）

**Given** AppToast.vue 全局 Toast 组件开发完成（UX-DR15）
**When** 任意位置调用 `useToast().show({ type, message })`
**Then** 屏幕上方居中显示 Toast（error #f44336 / success #238636 / info #58a6ff）
**And** slideDown 进入 + fadeOut 消失，2.5s 自动消失，最多同时 3 条堆叠

**Given** ConfirmDialog.vue 确认弹窗组件开发完成（UX-DR16）
**When** 调用确认弹窗
**Then** 居中 Modal + 警告文案 + 确认按钮（danger: #f44336 / primary: #238636）+ 灰色取消文字链接
**And** 圆角 12px，Escape 键可关闭

**Given** 按钮层级体系实现（UX-DR19）
**When** 各组件使用按钮
**Then** 支持 Primary（实心填充）、Secondary（描边）、Text（无边框灰色）三级按钮
**And** 标准尺寸 8px×16px padding、14px 字号、6px 圆角、禁用态 opacity 0.5

**Given** Electron 窗口配置完善
**When** 用户调整窗口大小
**Then** 窗口最小宽度锁定 400px（UX-DR2 已在 1.4 设置），窗口尺寸/位置变更后记忆存储，下次启动恢复
**And** 窗口标题栏和边框配置符合产品风格

**Given** 页面路由导航体系（UX-DR27）
**When** 在大厅和战斗面板之间切换
**Then** 加入房间成功 → 跳转战斗面板，退出房间 → 跳转大厅
**And** 被踢/解散时 Toast 提示 + 自动跳转大厅

### Story 3.3: 创建房间（服务端 + 客户端）

As a VIP 玩家,
I want 创建一个带密码的私密房间并邀请队友,
So that 我的队伍可以在专属房间里实时记药。

**Acceptance Criteria:**

**Given** VIP 用户点击"创建房间"
**When** 请求 `POST /api/rooms`（含 password，需 JWT 鉴权 + VIP 校验）
**Then** 服务端生成唯一数字房号（4-6 位），在 Redis 中仅创建 `room:{id}:meta`（Hash 结构，含 hostId、hostUsername、password、status: active、createdAt 等字段）
**And** 设置 `EXPIRE room:{id}:meta 7200`（2 小时 TTL）
**And** **严禁**预先初始化 `room:{id}:grid`，网格数据由后续 `HINCRBY` 操作按需自动创建
**And** 返回 `{ code: 201, data: { roomId, password } }`

**Given** 创建成功后
**When** 服务端处理完 REST 响应
**Then** 客户端通过 Socket.io `socket.emit('room:join', { roomId })` 加入 Socket Room
**And** 服务端将房主加入 Socket.io Room，广播 `room:member-joined` 给房间

**Given** 同一 VIP 账号已有一个活跃房间
**When** 尝试再次创建房间（FR-201）
**Then** 返回 `{ code: 409, error: "ROOM_EXISTS", message: "您已有一个进行中的房间" }`

**Given** 非 VIP 用户尝试创建房间
**When** 调用创建 API
**Then** 返回 `{ code: 403, error: "VIP_REQUIRED", message: "需要 VIP 权限才能创建房间" }`

**Given** CreateRoomCard.vue 渲染（UX-DR12）
**When** 当前用户为 VIP
**Then** 显示房间密码输入框（4-8 位数字）+ 创建按钮
**And** 非 VIP 用户不显示此卡片（v-if 控制）

**Given** 房间创建成功后界面展示
**When** 进入房间等待页面
**Then** 界面提供"复制房间信息"按钮（FR-204），点击自动生成标准文案存入剪贴板：`【记药辅助】房间已建好，房号: {房号}，密码: {密码}。软件下载地址: {下载链接}`
**And** 成功 Toast 提示"房间创建成功"

### Story 3.4: 加入房间（服务端 + 客户端）

As a 已登录玩家,
I want 输入房号和密码加入队友创建的房间,
So that 我可以与队友一起实时记药。

**Acceptance Criteria:**

**Given** 用户输入房号和密码
**When** 请求 `POST /api/rooms/join`（含 roomId、password，需 JWT 鉴权）
**Then** 服务端从 Redis `room:{roomId}:meta` 读取房间信息，验证密码匹配
**And** 验证通过后将成员信息写入 meta 的成员列表
**And** 同时刷新 `EXPIRE room:{roomId}:meta 7200`；若 Redis 中已存在 `room:{roomId}:grid`，则同步刷新 `EXPIRE room:{roomId}:grid 7200`，确保 meta 和 grid 的生命周期绝对绑定
**And** 返回 `{ code: 200, data: { roomId, hostUsername, members } }`

**Given** REST 验证通过后
**When** 客户端收到成功响应
**Then** 通过 Socket.io `socket.emit('room:join', { roomId })` 加入 Socket Room
**And** 服务端广播 `room:member-joined` 给房间内所有成员
**And** 客户端 `router.replace` 跳转至战斗面板页面
**And** 跳转时显示 loading + "正在加入房间..."（UX-DR28）

**Given** 密码错误
**When** 调用加入 API
**Then** 返回 `{ code: 401, error: "WRONG_PASSWORD", message: "密码不正确" }`

**Given** 房间人数已达 8 人（FR-203）
**When** 调用加入 API
**Then** 返回 `{ code: 403, error: "ROOM_FULL", message: "当前房间已满 8 人，无法加入" }`

**Given** 房号不存在（Redis 中无对应 key）
**When** 调用加入 API
**Then** 返回 `{ code: 404, error: "ROOM_NOT_FOUND", message: "房间不存在，请确认房号" }`

**Given** JoinRoomCard.vue 渲染（UX-DR11）
**When** 组件显示
**Then** 卡片背景 #161b22、悬浮 #1c2333，包含房号输入框（4-6 位数字）+ 密码输入框（4-8 位数字）+ 绿色加入按钮（#238636）
**And** 输入框 onBlur 触发内联格式校验

### Story 3.5: 网络状态指示与断线重连框架

As a 房间内的玩家,
I want 随时看到当前网络连接状态和延迟,
So that 我知道数据是否在实时同步，断线时不会误操作。

**Acceptance Criteria:**

**Given** 用户在战斗面板页面，WebSocket 连接正常
**When** StatusBar.vue 渲染（UX-DR6）
**Then** 标准模式 48px 高、紧凑模式（<800px）32px 高
**And** 显示绿色指示灯（#4caf50）+ 文字"实时同步中"
**And** 实时展示 WebSocket 连接延迟数值（ms），通过应用层自定义 Heartbeat 测量：客户端每 2 秒发送 `ping:latency`，服务端立即回复 `pong:latency`，客户端计算 RTT 并平滑渲染延迟数值（确保跳动感符合电竞直觉）
**And** 显示当前房间号 + 一键复制按钮
**And** 右侧显示"退出房间"入口

**Given** WebSocket 连接突然断开
**When** 检测到 disconnect 事件
**Then** 指示灯切换为红色闪烁（#f44336）+ 文字"网络断开，正在重连..."
**And** 延迟数值显示 `--`

**Given** useWebSocket composable 断线重连逻辑
**When** 连接断开
**Then** 自动启动指数退避重连策略（首次 1s、最大间隔 30s）
**And** 重连成功后指示灯恢复绿色，延迟数值恢复正常显示

**Given** 用户点击"退出房间"
**When** 确认退出
**Then** 客户端 `socket.emit('room:leave', { roomId })`
**And** 服务端将成员从 Socket Room 和 Redis meta 成员列表中移除
**And** 广播 `room:member-left` 给剩余成员
**And** 客户端跳转回大厅，room Store 清空

### Story 3.6: 房间成员管理与踢人

As a 房主,
I want 查看房间内所有成员并踢出捣乱者,
So that 我的房间保持干净有序的战斗环境。

**Acceptance Criteria:**

**Given** 用户在房间内
**When** MemberSidebar.vue 渲染（UX-DR9）
**Then** 标准模式（≥800px）显示为可展开侧栏，紧凑模式（<800px）显示为悬浮窗
**And** 显示在线成员列表，每个成员旁有绿色/灰色圆点指示在线状态
**And** 新成员加入时执行滑入动效

**Given** 当前用户是房主
**When** 鼠标悬浮到某个非房主成员上
**Then** 显示"踢出"按钮（hover 显示）
**And** 点击"踢出"弹出 ConfirmDialog 二次确认

**Given** 房主确认踢出某成员（FR-206）
**When** 执行踢人操作 `socket.emit('room:kick', { roomId, targetUserId })`
**Then** 服务端验证操作者为房主
**And** 将目标成员从 Socket Room 和 Redis meta 中移除
**And** 向被踢者推送 `room:kicked`（`{ message: '您已被房主移出房间' }`）
**And** 被踢者客户端弹出提示 + 跳转回大厅
**And** 被踢者的 userId 记录在 Redis `room:{id}:meta` 的 bannedUsers 中，本局无法再次加入该房间
**And** 向房间剩余成员广播 `room:member-left`

**Given** 仅服务端验证房主权限
**When** 非房主用户尝试发送 `room:kick` 事件
**Then** 服务端返回 `error:room`（`{ message: '无权操作' }`），不执行踢人

**Given** VIP 用户被其他设备互踢强制下线（FR-207）
**When** 该用户是某个房间的房主
**Then** 服务端同步解散该房间：删除 Redis `room:{id}:meta` 和 `room:{id}:grid`
**And** 向房间内所有成员推送 `room:dissolved`（`{ message: '房间已解散' }`）
**And** 所有成员客户端弹出 Toast 提示"房间已解散" + 自动跳转大厅

**Given** 房主主动退出房间
**When** 房主点击"退出房间"并确认
**Then** 触发与互踢解散相同的房间销毁流程：删除 Redis 数据 + 全员通知 + 跳转大厅

## Epic 4: 数据字典配置与个性化模板同步

玩家进入房间前自动获取最新药品字典（零手动操作）；新手开箱即用默认"万金油配置"；老手可自定义药品/门派显隐；VIP 用户模板云端同步，换设备无感切换；免费用户模板本地缓存保留。

### Story 4.1: 药品字典后台配置与 API 下发

As a 管理员,
I want 在管理后台维护药品/特技字典并通过 API 下发给客户端,
So that 我可以随时调整药品列表而无需发布客户端更新。

**Acceptance Criteria:**

**Given** 服务端已启动
**When** Prisma migrate 执行后
**Then** 数据库生成 `drug_configs` 表，包含 id、key（唯一标识，如 `dajin`）、name（显示名，如"大金"）、category（分类：恢复/控制/法宝等）、sortOrder（排序权重）、isActive（是否启用）、createdAt、updatedAt 等字段

**Given** 管理员在 DrugDictView.vue 页面操作
**When** 新增一条药品记录（填写 key、name、category、sortOrder）
**Then** 调用管理 API 写入数据库，列表实时刷新显示新增项
**And** 支持编辑已有药品的 name、category、sortOrder、isActive 状态
**And** 支持将药品标记为停用（isActive = false），但不物理删除（保留历史数据完整性）

**Given** 客户端或管理后台请求 `GET /api/drugs/dictionary`
**When** 服务端处理请求
**Then** 返回所有 `isActive = true` 的药品列表，按 sortOrder 升序排列
**And** 响应格式 `{ code: 200, data: { drugs: [{ key, name, category, sortOrder }] } }`

**Given** 数据库中已通过 seed.ts 初始化默认药品字典
**When** 首次部署完成
**Then** 默认药品包含：大金、九转、五龙、蛇蝎、无魂、灵宝、保心丹、定神、发瘟匣、惊魂铃、黑玉（参考 PRD 附录 A.2）

### Story 4.2: 客户端字典拉取与本地缓存

As a 玩家,
I want 客户端自动获取最新药品字典且断网时仍可使用,
So that 我无需手动操作即可看到最新的药品列表，离线时也不受影响。

**Acceptance Criteria:**

**Given** 用户登录成功进入大厅
**When** 客户端初始化
**Then** 静默调用 `GET /api/drugs/dictionary` 拉取最新字典
**And** 将字典数据写入 config Store 并持久化到 Electron 本地存储（localStorage 或 electron-store）

**Given** 用户即将进入房间（加入/创建房间成功后）
**When** 跳转至战斗面板前
**Then** 再次静默拉取最新字典（确保进房时数据最新），更新 config Store 和本地缓存

**Given** 进入战斗面板的路由导航守卫
**When** 路由跳转触发
**Then** 必须等待字典请求完成（或验证本地缓存有效）后才放行（resolve），确保面板渲染的第一帧列头数据就是就绪的
**And** 若网络请求超时（> 2 秒），立即降级使用本地缓存并放行，绝不允许长时间白屏等待

**Given** 字典 API 请求失败（网络异常或服务端不可达）
**When** 客户端检测到请求错误
**Then** 自动使用本地缓存的上一次有效字典数据
**And** 如果本地缓存也不存在（首次安装且无网络），使用客户端内置的硬编码兜底字典（万金油配置）

**Given** 字典拉取过程
**When** 全程执行
**Then** 无 loading 状态、无 Toast 提示、对用户完全透明（FR-303 要求"静默拉取"）

### Story 4.3: 默认万金油模板与自定义显隐

As a 玩家,
I want 开箱即用一套默认药品配置，同时可以自由调整显示的药品和目标列,
So that 新手零门槛开打，老手按自己习惯定制面板。

**Acceptance Criteria:**

**Given** 用户首次使用（无任何自定义模板）
**When** 进入战斗面板
**Then** 自动加载默认"万金油配置"模板：
- 目标栏（左侧 5 行）：一速、二速、物理、法系、化生
- 药品栏（上方列头）：大金、九转、五龙、蛇蝎、无魂、灵宝

**Given** GridHeader.vue 渲染药品列头（UX-DR26）
**When** 组件接收当前模板数据
**Then** 按模板中药品的顺序渲染列头名称
**And** 仅渲染模板中包含且当前字典中 `isActive = true` 的药品（模板与字典取交集，过滤掉已下架的药品，确保不渲染无效数据列）

**Given** 用户打开 DrugTemplateEditor.vue 模板编辑器
**When** 编辑界面渲染
**Then** 显示当前字典中所有可用药品列表（isActive = true），已选中的药品打勾
**And** 用户可勾选/取消勾选药品来增删显示列
**And** 用户可拖拽或上下箭头调整药品显示顺序
**And** 用户可编辑目标栏的 5 个称呼（仅影响本地默认值，房间内由房主实时同步覆盖）

**Given** 用户修改模板后点击"保存"
**When** 保存操作执行
**Then** config Store 更新当前模板，面板立即按新模板重新渲染
**And** 保存逻辑由 Story 4.4 接管（本 Story 仅关注 UI 交互和渲染）

### Story 4.4: 模板本地/云端双轨保存与同步

As a 玩家,
I want 我的药品模板配置被可靠地保存下来，VIP 换设备时自动同步,
So that 免费用户不丢失本地配置，VIP 用户跨设备无缝切换。

**Acceptance Criteria:**

**Given** 当前用户为免费用户
**When** 用户保存自定义模板
**Then** 模板数据序列化为 JSON 存入 Electron localStorage
**And** 下次启动应用时自动从 localStorage 加载

**Given** 当前用户为 VIP
**When** 用户保存自定义模板
**Then** 模板数据通过 `PUT /api/users/drug-template` 上传至云端（需 JWT 鉴权 + VIP 校验）
**And** 同时保存一份到 localStorage 作为本地缓存

**Given** VIP 用户登录成功
**When** 客户端初始化加载模板
**Then** 调用 `GET /api/users/drug-template` 拉取云端模板
**And** 云端有模板 → 以云端为准覆盖本地缓存并应用
**And** 云端无模板（返回 null/空）→ 使用本地缓存模板，若本地也无则使用默认万金油配置

**Given** 免费用户激活 CDK 首次成为 VIP（云端模板为空）
**When** VIP 状态变更后客户端检测到身份升级
**Then** 检查本地 localStorage 是否有已保存的模板
**And** 若本地有模板，自动执行一次 `PUT /api/users/drug-template` 将本地模板上传至云端，实现无缝升级迁移
**And** 若本地无模板，不执行任何操作（等用户自定义后再同步）

**Given** VIP 用户云端同步失败（网络异常）
**When** `PUT` 请求失败
**Then** 模板仍保存在 localStorage 不丢失
**And** 下次保存时重试上传（无显式报错，静默处理）

**Given** 服务端 `PUT /api/users/drug-template` 接口
**When** 接收合法的模板 JSON
**Then** 将模板数据存入 User 记录的 drugTemplate 字段（JSON 类型），Prisma migrate 需为 User 模型新增此字段
**And** 仅 VIP 用户可访问此端点，非 VIP 返回 `{ code: 403, error: "VIP_REQUIRED" }`

## Epic 5: 核心战术记药面板与实时同步

玩家在 5×N 网格上左键 +1 记药，全房间 <200ms 毫秒级同步刷新；指挥一眼扫到高消耗目标（阈值变色）；断线时自动遮罩保护数据，重连后快照无损恢复；房主可修改敌方称呼全房间同步。这是产品的灵魂 Epic。

### Story 5.1: Tailwind 设计令牌与战斗面板布局骨架

As a 开发者,
I want 在 Tailwind 中配置完整的设计令牌系统并搭建战斗面板三段布局,
So that 后续所有战斗面板组件可以直接使用语义化的颜色、间距和动效类名，无需硬编码魔法数字。

**Acceptance Criteria:**

**Given** tailwind.config.js 配置完成
**When** 任意组件使用 Tailwind 类名
**Then** 可使用战术板色板：`bg-tactical`(#1a1a2e)、`bg-cell`(#16213e)、`bg-cell-hover`(#0f3460)、`bg-cell-flash`(#e94560) 等 12 个战术色
**And** 可使用大厅色板：`bg-lobby`(#0d1117)、`bg-card`(#161b22) 等 8 个大厅色
**And** 可使用间距令牌：`cell-size`(64px)、`cell-size-compact`(48px) 等 6 个间距值
**And** 可使用动效令牌：`duration-flash`(150ms)、`duration-sync`(250ms) 等 4 个时长

**Given** 字体排版系统配置完成（UX-DR18）
**When** 各组件渲染文字
**Then** 使用系统字体栈（Microsoft YaHei 等），网格数字 20px/16px semibold + tabular-nums，列头 13px medium，日志 12px normal #8892a0，4px 基数间距系统

**Given** 战斗面板页面骨架搭建完成
**When** 用户进入房间
**Then** 页面呈三段布局：顶部 StatusBar 区域（48px/32px）+ 中部网格主体区（核心高占比）+ 底部 ControlBar 区域（64px）
**And** 标准模式（≥800px）完整展示三段
**And** 紧凑模式（400-799px）：StatusBar 缩至 32px、ControlBar 隐藏、背景半透明 rgba(26,26,46,0.95)（UX-DR2）

### Story 5.2: 记药网格渲染与横纵统计

As a 房间内的玩家,
I want 看到清晰的 5×N 记药网格和实时消耗统计,
So that 我可以一目了然地掌握敌方所有目标的药品消耗情况。

**Acceptance Criteria:**

**Given** 用户进入房间且 drugGrid Store 已从服务端快照初始化（首次进入时 grid 为空，所有值为 0）
**When** DrugGrid.vue 渲染（UX-DR4）
**Then** 呈现 5 目标 × N 药品的响应式自适应网格
**And** 左侧固定目标列（80px 宽）显示敌方称呼（默认：一速/二速/物理/法系/化生）
**And** 上方固定药品列头（GridHeader.vue，UX-DR26）显示药品名称（来自用户模板与字典交集）
**And** 中部数据区在药品列过多时支持横向滚动，目标行过多时支持纵向滚动
**And** 固定列和固定列头在滚动时保持锚定不动

**Given** GridTargetRow.vue 渲染目标行（UX-DR23）
**When** 每行数据展示
**Then** 左侧显示目标称呼，右侧依次渲染该目标每种药品的计数格子

**Given** drugGrid Pinia Store 数据结构
**When** Store 初始化
**Then** 以 `{ [targetIndex:drugKey]: number }` 扁平结构存储网格数据
**And** 通过 computed 精准订阅单格数据，实现局部渲染（避免整网格重绘）

**Given** 横纵统计数据展示（FR-307，UX-DR25）
**When** 网格数据变化
**Then** 每行最右侧实时显示该目标的总消耗（横向统计）
**And** 面板最底部实时显示每种药品的全局总消耗（纵向统计）
**And** 标准模式完整显示统计，紧凑模式隐藏统计区域

### Story 5.3: 网格单元格交互与动效系统

As a 房间内的玩家,
I want 通过左键 +1、Shift+左键 -1 快速记录药品消耗，并通过动效和颜色变化获得清晰反馈,
So that 我可以在紧张的 PK 中快速、准确地操作，同时一眼识别高危目标。

**Acceptance Criteria:**

**Given** GridCell.vue 渲染（UX-DR3）
**When** 格子处于默认状态
**Then** 显示当前计数数字（tabular-nums 等宽渲染），背景 bg-cell(#16213e)
**And** 支持 6 种视觉状态：default / hover / self-flash / sync-pulse / warn / danger / disabled

**Given** 用户鼠标左键点击某格子
**When** 触发 +1 操作
**Then** 立即播放 150ms 亮色闪烁动效（bg-cell-flash #e94560）作为操作反馈（UX-DR5：前台意识确认感）
**And** 同时发送 `socket.emit('drug:increment', { roomId, targetIndex, drugKey, delta: +1 })`
**And** 数字**不做本地乐观更新**，等待服务端广播 `drug:updated` 后才更新显示值（服务端权威模式）

**Given** 用户 Shift+左键点击某格子
**When** 触发 -1 操作
**Then** 播放暗色反馈动效
**And** 发送 `drug:increment` delta: -1
**And** 若服务端计算后值为 0，不允许低于 0

**Given** 格子右下角 16×16 隐藏减号热区
**When** 鼠标悬浮该格子
**Then** 热区透明度从 0 变为 1.0，背景色变为浅灰
**And** 点击该热区触发 -1 操作

**Given** 收到队友的 `drug:updated` 广播（非自己的操作）
**When** drugGrid Store 更新某格数据
**Then** 播放 250ms 柔和暗色微闪动效（背景微亮 10%）——与自己操作的 150ms 亮色闪烁形成认知分离（UX-DR5：潜意识边缘感知）

**Given** 阈值变色系统（UX-DR21）
**When** 某格数字相对于药品总量达到警戒百分比
**Then** 常规态文字白色 #e0e0e0、50-79% 黄色警告 #ffc107、≥80% 红色危险 #f44336
**And** 让指挥一眼扫过即可识别高危目标

**Given** 用户开启了 prefers-reduced-motion
**When** 任何动效触发
**Then** 降级为即时变色，无动画过渡（UX-DR5）

### Story 5.4: 实时同步引擎（服务端 HINCRBY + 广播）

As a 房间内的玩家,
I want 我的每次记药操作在 200ms 内同步到全房间所有人的屏幕上,
So that 团队所有人看到的数据始终一致，指挥决策零信息差。

**Acceptance Criteria:**

**Given** 客户端发送 `drug:increment` 事件（含 roomId、targetIndex、drugKey、delta、operatorUsername）
**When** 服务端 drugHandler 接收事件
**Then** 执行 `HINCRBY room:{roomId}:grid target{index}:{drugKey} {delta}`（Redis 原子递增）
**And** 若 HINCRBY 结果 < 0，执行 `HSET` 将该字段重置为 0（保证值不低于 0）
**And** 刷新 `EXPIRE room:{roomId}:grid 7200` 和 `EXPIRE room:{roomId}:meta 7200`（meta + grid 双 TTL 联动保活）

**Given** Redis HINCRBY 执行成功
**When** 服务端准备广播
**Then** 向房间内所有成员（含操作者）广播 `drug:updated`（含 targetIndex、drugKey、newValue、operatorUsername、timestamp）
**And** 端到端延迟（客户端发出 → 全房间收到广播）< 200ms（NFR-01 P95）

**Given** 客户端收到 `drug:updated` 广播
**When** drugGrid Store 处理更新
**Then** 直接以服务端返回的 `newValue` 覆写对应格子的值（服务端权威，无乐观更新冲突）
**And** 触发对应格子的动效（自己操作 → self-flash / 队友操作 → sync-pulse）

**Given** 同步策略为"服务端权威模式"
**When** 审查代码
**Then** 客户端**不做任何本地乐观更新**，所有数字变更严格等待服务端广播确认后才渲染
**And** 客户端发送 `drug:increment` 后仅播放闪烁动效作为操作反馈，数字不变
**And** 此策略消除了所有并发乱序和数据幻觉问题

**Given** Redis 持久化配置（FR-404）
**When** WebSocket 服务进程崩溃重启
**Then** Redis 中的 room:*:grid 和 room:*:meta 数据完好无损
**And** 客户端自动重连后通过快照恢复（Story 5.5）获取一致数据

### Story 5.5: 断线遮罩与快照恢复

As a 房间内的玩家,
I want 断线时被保护不会误操作，重连后数据自动恢复到最新状态,
So that 网络波动不会导致我的面板数据错乱或丢失。

**Acceptance Criteria:**

**Given** WebSocket 连接突然断开
**When** 客户端检测到 disconnect 事件
**Then** NetworkOverlay.vue（UX-DR8）以 80ms 渐入覆盖整个战斗面板
**And** 遮罩为半透明暗色，显示"网络断开，正在重连..."文字 + loading 动画
**And** 禁止所有 +1/-1 操作（格子点击事件被拦截，GridCell 进入 disabled 状态）

**Given** 断线重连成功（useWebSocket 自动重连策略触发）
**When** Socket 重新连接并通过 socketAuth 认证
**Then** 客户端立即发送 `room:rejoin`（含 roomId）重新加入 Socket Room
**And** 在发送 `room:rejoin` 到成功接收快照（HGETALL 响应）期间，客户端设置 `isSyncing = true` 锁
**And** 在 `isSyncing = true` 期间，收到的任何 `drug:updated` 广播暂存至缓冲队列，不直接写入 Store

**Given** 服务端处理 `room:rejoin`
**When** 执行 `HGETALL room:{roomId}:grid`
**Then** 将完整数据快照返回给客户端

**Given** 客户端收到完整数据快照
**When** drugGrid Store 处理快照
**Then** 以快照数据全量替换本地 Store（确保数据 100% 一致，FR-402）
**And** 释放 `isSyncing` 锁，清空缓冲队列（快照已是最新全量数据，缓冲的增量无需重放）
**And** NetworkOverlay.vue 以 350ms 渐隐消失
**And** 所有格子恢复可操作状态
**And** StatusBar 指示灯恢复绿色

**Given** 用户开启了 prefers-reduced-motion
**When** 遮罩显示/消失
**Then** 无渐入渐出动画，即时显示/隐藏

### Story 5.6: 房主修改敌方称呼与实时同步

As a 房主,
I want 修改敌方 5 个目标的称呼和门派，并实时同步给所有队友,
So that 全队看到的敌方阵容信息保持一致。

**Acceptance Criteria:**

**Given** 当前用户是房主
**When** 点击 GridTargetRow.vue 中某个目标称呼
**Then** 称呼文字变为内联可编辑输入框，自动聚焦
**And** 用户可输入新的称呼/门派名（如将"一速"改为"狮驼-飞机"）

**Given** 房主完成编辑（blur 或 Enter 确认）
**When** 新称呼与旧称呼不同
**Then** 发送 `socket.emit('target:update', { roomId, targetIndex, newName })`
**And** 服务端更新 Redis `room:{roomId}:meta` 中对应目标的称呼
**And** 刷新 meta + grid 双 TTL
**And** 广播 `target:updated`（含 targetIndex、newName）给房间所有成员

**Given** 非房主成员收到 `target:updated` 广播
**When** drugGrid Store 或 room Store 更新目标称呼
**Then** GridTargetRow.vue 对应目标行的称呼文字实时更新，无需刷新页面

**Given** 当前用户不是房主
**When** 查看 GridTargetRow.vue
**Then** 目标称呼为只读纯文字显示，无法点击编辑

### Story 5.7: 操作日志、控制栏与本地日志文件

As a 房间内的玩家,
I want 看到最近的操作记录并在本地保留完整的操作日志文件,
So that 我可以快速回溯刚才发生了什么，赛后也能复盘每一步操作。

**Acceptance Criteria:**

**Given** ControlBar.vue 渲染（UX-DR7）
**When** 标准模式（≥800px）
**Then** 底部控制栏 64px 高，左侧显示 OperationLog 滚动日志区域，右侧显示红色"开启新局"警示按钮（本 Story 仅渲染按钮外观，功能在 Epic 6 实现，当前点击弹出"功能即将上线"提示）

**Given** 紧凑模式（<800px）
**When** 检查 ControlBar 可见性
**Then** ControlBar 整体 `v-if` 隐藏（UX-DR7）

**Given** OperationLog 组件渲染（UX-DR22）
**When** 房间内发生任何记药操作（收到 `drug:updated` 广播）
**Then** 日志区域新增一条记录，格式：`[HH:MM:SS] 玩家A 对 目标3 记录 大还丹+1`
**And** 始终保留最近 5 条记录，超出自动滚动淘汰旧记录（FR-308）
**And** 样式：12px 字号 #8892a0 灰底精简

**Given** 任何记药操作发生（本地发起或收到广播）
**When** electron-log 写入
**Then** 按天生成本地 `.log` 文件（FR-309），记录格式包含：时间戳、操作人、动作（+1/-1）、目标、药品
**And** 日志文件静默写入，用户无感知

### Story 5.8: 无障碍与键盘操作支持

As a 有无障碍需求的玩家,
I want 通过键盘操作记药面板并获得屏幕阅读器友好的体验,
So that 我不依赖鼠标也能完整使用所有功能。

**Acceptance Criteria:**

**Given** 战斗面板所有格子
**When** DOM 渲染完成
**Then** 每个 GridCell 设置 `role="button"` + `aria-label`（如"目标一速 药品大金 当前值3"）
**And** aria-label 随数值变化动态更新

**Given** 用户使用键盘操作
**When** 按 Tab 键
**Then** 焦点按行优先顺序在格子间依次流转
**And** 按 Arrow 键（上/下/左/右）在网格内方向性移动焦点
**And** 焦点所在格子显示明确的视觉聚焦环

**Given** 焦点在某个格子上
**When** 按 Enter 或 Space
**Then** 触发 +1 操作（等同鼠标左键）
**And** 按 Shift+Enter 触发 -1 操作（等同 Shift+左键）

**Given** 操作日志区域
**When** 新日志产生
**Then** 日志容器设置 `aria-live="polite"`，屏幕阅读器自动播报新增条目

**Given** 网络状态变化
**When** 断线或重连
**Then** 状态变更文字设置 `role="alert"`，屏幕阅读器立即播报

**Given** 色盲友好设计
**When** 网络状态指示灯显示
**Then** 绿灯配合文字"实时同步中"、红灯配合文字"网络断开"，不单纯依赖颜色传达信息

**Given** prefers-reduced-motion 全局降级
**When** 系统辅助功能启用减少动态效果
**Then** 所有 flash/pulse/fade 动效降级为即时状态切换（覆盖 5.1~5.7 所有动效场景）

## Epic 6: 赛局生命周期与历史对局归档

房主一键"开启新局"全房间数据归零（带防误触保护）；清零前自动将上一局数据存入本地 SQLite；玩家可查看本机历史对局记录。

### Story 6.1: 开启新局与全房间数据归零

As a 房主,
I want 一键清空当前房间的所有记药数据开始新的一局,
So that 每局 PK 结束后可以快速重置，无需退出房间重建。

**Acceptance Criteria:**

**Given** 当前用户是房主，ControlBar 底部显示红色"开启新局"按钮
**When** 房主点击"开启新局"
**Then** 弹出 ConfirmDialog（UX-DR16 复用）：警告文案"确认清空所有记药数据？此操作不可撤销。"，红色确认按钮 + 灰色取消链接

**Given** 房主在确认弹窗中点击"确认"
**When** 客户端发送 `socket.emit('round:reset', { roomId })`
**Then** 服务端验证操作者为房主
**And** 服务端先执行 `HGETALL room:{roomId}:grid` 获取当前快照（用于客户端归档，Story 6.2）
**And** 将快照通过 `round:snapshot` 事件发送给房间所有成员
**And** 然后执行 `DEL room:{roomId}:grid` 清空网格数据
**And** 刷新 `EXPIRE room:{roomId}:meta 7200`
**And** 广播 `drug:cleared` 给房间所有成员

**Given** 客户端收到 `drug:cleared` 广播
**When** drugGrid Store 处理清零
**Then** 本地 Store 全部归零，网格面板所有格子显示 0
**And** OperationLog 清空，统计数据归零
**And** Toast 提示"新局已开始"

**Given** 非房主用户点击"开启新局"按钮
**When** 检查权限
**Then** 按钮对非房主不可用（disabled 状态 + opacity 0.5），或仅对房主渲染

### Story 6.2: 本地 SQLite 历史归档与查看

As a 玩家,
I want 每局结束的数据自动保存到本地，以后可以随时查看历史对局,
So that 我可以赛后复盘，分析对手的用药规律。

**Acceptance Criteria:**

**Given** 客户端收到 `round:snapshot` 事件（Story 6.1 中清零前服务端下发）
**When** Electron 主进程通过 better-sqlite3 处理归档
**Then** 将快照数据序列化并写入本地 SQLite 数据库，包含字段：id（自增）、roomId、timestamp、gridData（JSON）、targetNames（JSON）、drugNames（JSON）
**And** 写入操作在主进程执行，不阻塞渲染进程

**Given** 用户在客户端导航至"历史记录"页面
**When** HistoryList.vue 渲染
**Then** 显示本机所有历史对局列表，按时间倒序排列
**And** 每条记录显示：对局时间、房间号、目标阵容概要
**And** 点击某条记录可展开查看该局完整的 5×N 网格数据快照（只读展示）

**Given** 历史记录纯本地存储
**When** 审查数据流
**Then** 所有历史数据仅存在于客户端本地 SQLite，零服务端压力（FR-502）
**And** 换设备后历史记录不迁移（符合 PRD 设计）

## Epic 7: SaaS 管理后台体系

管理员可以批量生成/管理/作废卡密、封停违规账号、强制解散房间、查看运营数据看板、维护药品字典配置、查看审计日志。

### Story 7.1: 管理员登录认证

As a 管理员,
I want 通过独立的 Web 后台使用管理员账号密码登录,
So that 我可以进入管理后台执行运营管理操作。

**Acceptance Criteria:**

**Given** 服务端已启动
**When** Prisma migrate 执行后
**Then** 数据库生成 `admins` 表，包含 id、username（唯一索引）、passwordHash、createdAt 等字段
**And** seed.ts 中预置一个默认超级管理员账号

**Given** 管理员在管理后台登录页输入账号密码
**When** 请求 `POST /api/admin/auth/login`
**Then** 验证通过后签发 Admin JWT（与用户 JWT 隔离，payload 含 adminId、role: 'admin'）
**And** 返回 `{ code: 200, data: { token, admin: { id, username } } }`

**Given** 管理员 JWT 无效或过期
**When** 访问任何 `/api/admin/*` 接口
**Then** 返回 `{ code: 401, error: "ADMIN_UNAUTHORIZED" }`

**Given** 管理后台前端
**When** 未登录状态访问任何管理页面
**Then** Vue Router 路由守卫拦截，重定向至管理员登录页

### Story 7.2: 卡密批量生成与加密格式

As a 管理员,
I want 批量生成指定数量和时长的卡密，卡密格式使用加密规则,
So that 我可以安全地生产卡密用于销售分发。

**Acceptance Criteria:**

**Given** 管理员在 CdkGenerateView.vue 页面
**When** 填写生成参数（数量、时长类型：1天/30天/90天）并点击"生成"
**Then** 调用 `POST /api/admin/cdk-codes/generate`（含 count、durationType）
**And** 服务端使用加密规则生成卡密（非简单随机字符串，格式如 `CDK-XXXX-XXXX-XXXX`，含校验位）
**And** 所有卡密以同一 batchId 标识本次批次
**And** 批量写入数据库，status 初始为 `unused`
**And** 返回生成结果（含 batchId、生成数量、卡密列表预览）

**Given** 生成完成后
**When** 页面展示结果
**Then** 显示本次生成的 batchId、数量、时长类型
**And** 提供"复制全部卡密"按钮（一键复制到剪贴板）

### Story 7.3: 卡密管理：查询、导出与批次作废

As a 管理员,
I want 查询所有卡密状态、导出为文件、必要时按批次一键作废,
So that 我可以全面掌控卡密流通情况，应对泄露等紧急场景。

**Acceptance Criteria:**

**Given** 管理员在 CdkListView.vue 页面
**When** 页面加载
**Then** 显示分页数据表格，列包含：卡密码（脱敏显示）、状态（未使用/已使用/已作废）、时长类型、批次号、激活账号（已使用时显示）、激活时间、到期时间
**And** 支持按状态筛选（unused/used/revoked）、按批次号搜索、按卡密码搜索（FR-704）

**Given** 管理员点击"导出"按钮（FR-703）
**When** 选择导出格式（Excel 或文本）
**Then** 将当前筛选条件下的卡密列表导出为对应格式文件并触发浏览器下载
**And** Excel 格式包含完整列信息，文本格式每行一个卡密码

**Given** 管理员选择某个批次并点击"批次作废"（FR-705）
**When** 确认弹窗确认后
**Then** 调用 `PUT /api/admin/cdk-codes/revoke-batch`（含 batchId）
**And** 服务端将该批次所有 status = `unused` 的卡密标记为 `revoked`
**And** 已使用的卡密不受影响
**And** 操作记录写入审计日志（Story 7.6）

### Story 7.4: 用户管控与房间强制解散

As a 管理员,
I want 封停违规用户的 VIP 权限并强制解散其房间,
So that 我可以及时处理违规行为，维护平台秩序。

**Acceptance Criteria:**

**Given** 管理员在 UserListView.vue 页面
**When** 页面加载
**Then** 显示用户分页列表，列包含：用户名、VIP 状态、VIP 到期时间、注册时间、最后登录时间
**And** 支持按用户名搜索

**Given** 管理员点击某用户的"封停 VIP"按钮（FR-706）
**When** 确认弹窗确认后
**Then** 调用 `PUT /api/admin/users/{userId}/ban-vip`
**And** 服务端将该用户 isVip 设为 false、vipExpireAt 设为 null
**And** 操作记录写入审计日志

**Given** 管理员在 RoomListView.vue 页面查看当前在线房间
**When** 页面加载
**Then** 显示所有活跃房间列表，列包含：房间号、房主用户名、当前人数、创建时间

**Given** 管理员点击某房间的"强制解散"按钮（FR-706）
**When** 确认弹窗确认后
**Then** 调用 `POST /api/admin/rooms/{roomId}/dissolve`
**And** 服务端删除 Redis `room:{id}:meta` 和 `room:{id}:grid`
**And** 通过 Socket.io 向房间所有成员推送 `room:dissolved`（`{ message: '房间已被管理员解散' }`）
**And** 操作记录写入审计日志

### Story 7.5: 运营数据看板

As a 管理员,
I want 在一个看板上看到实时运营数据和关键业务指标,
So that 我可以快速掌握平台运营状况并及时发现异常。

**Acceptance Criteria:**

**Given** 管理员进入 DashboardView.vue
**When** 页面加载
**Then** 显示四个核心模块（FR-707）：

**模块 1 - 实时监控：**
**And** 显示当前在线并发人数（通过 Socket.io 连接数统计）
**And** 显示当前进行中的房间数（Redis 中活跃 room:*:meta 数量）

**模块 2 - 转化与留存：**
**And** 显示日活跃用户数（DAU）
**And** 显示本周新注册免费账号数
**And** 显示卡密核销率（已使用/总生成）

**模块 3 - 营收预警：**
**And** 显示即将到期（3 天内）的 VIP 账号列表（用户名 + 到期时间）

**模块 4 - 风控审计：**
**And** 显示异常高频登录日志（同一账号 10 分钟内多 IP 切换的记录）

**Given** 看板数据
**When** 管理员查看
**Then** 实时监控模块数据自动刷新（轮询或 WebSocket 推送），其余模块页面加载时查询

### Story 7.6: 审计日志系统

As a 管理员,
I want 所有敏感操作都被自动记录，我可以随时查看审计日志,
So that 平台运营有完整的操作追溯能力。

**Acceptance Criteria:**

**Given** 服务端已启动
**When** Prisma migrate 执行后
**Then** 数据库生成 `audit_logs` 表，包含 id、operatorId（关联 Admin）、operatorName、action（操作类型枚举：BAN_VIP / DISSOLVE_ROOM / GENERATE_CDK / REVOKE_CDK_BATCH 等）、targetType（User/Room/CdkBatch）、targetId、detail（JSON 补充信息）、createdAt

**Given** 管理后台执行任何敏感操作（封停、解散房间、批量生成卡密、批次作废）
**When** 操作执行成功后
**Then** 服务端自动写入一条审计日志记录（FR-708），包含操作时间、操作人、操作对象、操作类型
**And** 日志写入不影响主操作的响应时间（异步写入或同事务内轻量插入）

**Given** 管理员在 AuditLogView.vue 页面
**When** 页面加载
**Then** 显示审计日志分页列表，列包含：操作时间、操作人、操作类型、操作对象、详情
**And** 支持按操作类型筛选、按时间范围筛选、按操作人搜索

## Epic 8: PC 客户端打包与强制版本更新

玩家可以下载安装客户端；启动时自动校验版本，低于最低通行版本则强制引导更新，确保所有用户使用最新版本。

### Story 8.1: 版本校验 API 与客户端强制更新

As a 玩家,
I want 客户端启动时自动校验版本，过低时引导我下载最新版,
So that 我始终使用最新版本，避免因版本不兼容导致功能异常。

**Acceptance Criteria:**

**Given** 客户端启动
**When** 应用初始化的第一步
**Then** 调用 `GET /api/version`（无需鉴权）

**Given** 服务端 `GET /api/version` 接口
**When** 处理请求
**Then** 返回 `{ code: 200, data: { minVersion: "1.0.0", latestVersion: "1.2.0", downloadUrl: "https://..." } }`
**And** `minVersion` 和 `downloadUrl` 通过环境变量或数据库配置，可在不重启服务的情况下更新

**Given** 客户端版本 >= minVersion
**When** 版本校验通过
**Then** 静默放行，继续正常启动流程（登录/自动进大厅）
**And** 整个校验过程对用户无感知

**Given** 客户端版本 < minVersion（FR-601）
**When** 版本校验不通过
**Then** 锁死进入大厅按钮（disabled）
**And** 弹出不可关闭的提示框："检测到核心逻辑升级，请点击下载最新版本"
**And** 点击后调用 Electron shell.openExternal 在系统浏览器中打开 downloadUrl

**Given** 版本校验 API 不可达（网络异常）
**When** 请求超时
**Then** 允许用户继续使用（不阻断启动），后续业务请求中再触发校验

### Story 8.2: Electron 打包与安装包构建

As a 开发者,
I want 将客户端打包为 Windows 安装包，用户可以下载安装使用,
So that 产品可以正式分发给终端用户。

**Acceptance Criteria:**

**Given** electron-builder 配置完成（electron-builder.yml）
**When** 执行打包命令
**Then** 生成 Windows NSIS 安装包（.exe），支持 Windows 10 及以上（NFR-04）
**And** 安装包包含正确的应用图标、产品名称"云端同步记药器"、版本号

**Given** 打包构建时
**When** 环境变量注入
**Then** 生产环境的 API Base URL（如 `https://api.yourdomain.com`）正确注入到构建产物中，确保打包后的客户端连接线上服务器而非 localhost
**And** WebSocket 连接地址同步使用生产环境地址

**Given** 用户下载并运行安装包
**When** 安装完成并启动应用
**Then** 应用正常启动，窗口显示正确的产品名称和图标
**And** 客户端启动到可操作状态 < 3 秒（NFR-01，含版本校验 + 字典拉取）

**Given** 构建产物验证
**When** 在全新 Windows 10 环境测试
**Then** 安装包可正常安装、启动、登录、进入大厅
**And** 无缺失 DLL、无白屏、无权限报错
