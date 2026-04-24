这份说明书将是你作为“超级技术总监（Tech Lead）”驾驭这套“双脑架构”的标准操作程序（SOP）。

当你准备开启一个新的开发阶段（比如开启全新的 Epic 4），并且彻底关闭了之前的对话窗口后，请严格按照以下**五个阶段**进行操作。

你可以直接将以下代码块中的内容**复制并作为提示词（Prompt）**使用。

------

# 🧠 BMad V6 双脑协同标准操作说明书 (SOP)

## 阶段一：大脑冷启动（初始化 Gemini）

**目标：** 让全新的 Gemini 窗口瞬间恢复项目的宏观上帝视角，且不被无用历史记录干扰。

**操作：** 在全新的 Gemini 窗口中，一次性发送以下文件组合与系统指令：

**上传文件：**

1. `architecture.md` (全量)
2. `epics.md` (全量，或仅裁剪出当前要做的 Epic 切片以极致节省 Token)
3. 最新的 `sprint-status.yaml`
4. /bmad-create-story 的工作流文件

**输入提示词：**

Plaintext

```
你现在是本项目的 BMad 宏观架构师与 Scrum Master (Context Engine)。
我们将采用“双脑非对称架构”进行开发。你负责输出带有严格“强类型契约”和“防灾补丁”的微指令（Micro-Spec）Story 文档，我将交由本地的 Claude Code 进行纯机械执行。

请读取我上传的架构基建、Epic 需求和当前 Sprint 状态，回复“就绪”，等待我传入本地代码骨架快照。
```

## 阶段二：反向同步（从 Claude 获取本地骨架）

**目标：** 解决“大脑代码致盲”问题，提取本地已有的复用资产。

**操作：** 在你的 VS Code 终端里，唤醒 Claude Code CLI，输入以下同步指令：

**输入给 Claude Code：**

Plaintext

```
Scan the `packages/shared/src` and `packages/server/src/utils` directories. Generate a concise Markdown list of all exported types, constants, and utility functions with brief 1-line descriptions. Do not output implementation details, only the signatures.
```

## 阶段三：请求生成终极 Story (在 Gemini 中)

**目标：** 将 Claude 吐出的本地骨架喂给 Gemini，并要求其生成具有防并发、强契约的 Story 文件。

**操作：** 将阶段二中 Claude 生成的 Markdown 列表复制，连同你的任务目标一起发给已经“就绪”的 Gemini。

**输入给 Gemini：**

Plaintext

```
这是本地核心库的最新导出快照（骨架）：
[此处粘贴 Claude 生成的 Markdown 列表]

现在，请为我生成下一个处于 backlog 状态的 Story 文件：Story X.Y。

【🚨 核心架构铁律，必须在 Dev Notes 中强制 Claude 遵守】：
1. Redis 强一致性：凡是修改 meta.members 数组的操作，必须提供包含 `redisClient.watch` 和 `multi/exec` 的乐观锁代码骨架！
2. 状态防孤岛：凡是离开、踢出、解散房间，必须提醒清理 `user:{userId}:activeRoom` 反向映射锁！
3. UI 强契约：如果涉及前端组件，必须在 Dev Notes 提供基于 Tailwind v4 的精确响应式 Class 骨架，禁止其自由发挥。

请根据以上原则，输出武装到牙齿的 Story 文档。
```

## 阶段四：物理派发（保存文件）

**操作：**

将 Gemini 输出的完整 Markdown 文本，保存为本地文件。

路径通常位于：`_bmad-output/implementation-artifacts/[story-id]-[story-name].md`

## 阶段五：无情执行（激活 Claude Code）

**目标：** 给本地 Worker 下达死命令，启动防沉迷与止损机制。

**操作：** 在终端中，让 Claude Code 瞄准你刚保存的 Story 文件，并附带“加固版启动咒语”。

**输入给 Claude Code：**

Plaintext

```
/bmad-dev-story [story-id] 

CRITICAL DIRECTIVES FOR DEV AGENT:
1. Read the Story file carefully. You MUST implement the specific solutions detailed in the "SM 强制执行补丁" (Dev Notes) exactly as written.
2. NO HALLUCINATIONS: Use existing utilities and types where applicable.
3. STOP-LOSS PROTOCOL: If your tests fail, or you encounter a build error, you are allowed a MAXIMUM of 2 automatic retries. If it fails a 3rd time, STOP IMMEDIATELY. Do not guess. Print a concise summary of the error.
```

------

### 🔄 异常处理分支（Feedback Loop）

- **如果 Claude 一次性跑通所有测试：**

  恭喜！进入下一个 Story。将本地 `sprint-status.yaml` 状态更新，回到 **阶段三**。

- **如果触发了 3 次重试的 STOP-LOSS（止损熔断）：**

  将 Claude 最后总结的那段报错摘要（Error Summary）直接复制。

  **回到 Gemini 输入：**

  *“Claude 在执行 Story X.Y 时触发熔断，报错如下：[粘贴报错]。请进行降维诊断，直接给出修复补丁或修改 Story 的指令。”*

这份说明书确保了每次任务的流转都有明确的上下文边界和防灾兜底。随时可以按照这个 SOP 开启我们下一轮的工程实战！需要我为你准备下一个 Story 的微指令吗？