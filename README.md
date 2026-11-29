# Forma / 基础 AI 应用构建器

一个可本地运行的 Atoms-like 原型：首页输入需求，进入左侧对话、右侧预览的工作区，查看代码和版本，并保存应用业务数据。采用原创名称与视觉，不包含原始笔试文档或 Atoms 私有代码。

交付说明见 [REPORT.md](REPORT.md)：在线地址、GitHub 链接、实现思路、验证范围、完成程度与后续优先级。线上实例与源码均已交付。

## 本地启动

要求 **Node.js 24+、pnpm**。不需要 Docker 或外部数据库。

在本目录运行：

```sh
pnpm install
```

Web（终端一）：

```sh
pnpm dev --port 3100
```

Worker（终端二）：

```sh
pnpm worker
```

访问 **http://127.0.0.1:3100**。Web 和 Worker 必须从同一项目目录启动，并指向同一个 SQLite 文件。停止时在各终端按 Ctrl+C。

### 首页示例与测试夹具

当前页面只发送真实模型请求，首页“任务看板”“轻量记账”等按钮仅填入需求，不会直接生成预置模板。需要运营者内置或用户自行配置模型。

后端保留不收费的 demo 模式供自动化测试使用：模板不是 AI 自由生成，但仍经过 LangGraph、类型检查、打包、版本提交和数据库 CRUD。浏览器回归明确将测试请求设为 demo，避免消耗真实 API 额度。

### 真实模型模式

支持两种来源，调用都由服务端完成；会产生实际 API 费用。

**运营者内置模型**：复制 .env.example 为 .env.local，填写 OPENAI_API_KEY、OPENAI_MODEL；兼容网关填写 OPENAI_BASE_URL。OPENAI_PROTOCOL 必须显式选择 chat 或 responses；OPENAI_REASONING_EFFORT 可选 none、low、high。更改环境配置后重启 Web 和 Worker。不使用 CodeBuddy 会话权限充当应用 API 密钥。

**用户自行配置**：点击首页或工作区的“模型设置”，在模型菜单中选择“配置自定义模型”（已配置时为“编辑自定义模型”），打开原生配置弹窗。提供 DeepSeek、OpenAI、Anthropic、Ollama、OpenRouter、LiteLLM、自定义接口七种预设，填写模型名、协议、思考强度与 API Key。Anthropic 需 Chat/Responses 兼容网关；Ollama 需公网 HTTPS 兼容网关，不支持直接连接本机服务或原生协议。预设仅辅助填写，当前保存一套自配连接；LiteLLM/自定义需自行填写公网地址。Base URL 是 API 根路径（通常结尾为 /v1），不是 /chat/completions 或 /responses。先“测试连接”，再“保存并使用”。测试会验证真实 function tool calling，生成还要求规划阶段 JSON 输出。

- 保存的密钥不回传浏览器；再次打开留空会保留，输入新值会替换。
- 改变 API Base URL 必须重新输入密钥，防止旧密钥误发到另一接口。
- 可删除自配密钥或切回内置模型。设置按当前匿名会话隔离，清除 Cookie 后失去访问权限。
- 每个 Run 固定创建时的模型配置，后续更改不会影响已经排队/执行的任务。
- 自配密钥经服务端代理调用，以 AES-256-GCM 加密保存到 SQLite；本地加密主密钥为 .data/model-secrets.key，权限 0600。不是 OS Keychain 或托管密钥服务。完成、失败和取消任务会清除 Run 级密文；会话设置保留至用户删除。
- 自配接口只接受公网 HTTPS 标准端口。逐次 DNS 校验并固定连接 IP，禁止私网和重定向，保持 TLS 证书校验。
- 默认内置全局 80 次/UTC 日、每会话 30 次/UTC 日（线上演示实例通过环境变量覆盖为全局 200 次、每会话 40 次）；自配每会话 80 次/UTC 日。单 Run 模型调用上限：兼容（`model`）路径 24 次、ReAct（`react`）路径 32 次（16 步 × 每步最多 2 次截断扩容重试），与步数上限自洽，避免生成尚未 commit 就撞到预算；兼容路径另限最多60次工具尝试、两次修复。连接测试另有限额（每20秒一次、每来源每会话10次/UTC 日、内置全局40次/UTC 日）。失败请求同样计入预算。

内置默认使用 DeepSeek 官方 deepseek-v4-pro、chat 协议和 high 深度思考。DeepSeek 请求使用 max_tokens 并保留完整 reasoning_content 工具历史；连接探测采用 auto 工具选择。其他供应商只有显式开启时才发送思考参数，需要对应接口支持；none 不保证关闭所有供应商的默认思考。

DeepSeek 单次输出预算：关闭思考时规划 8,192、构建 32,768 tokens；开启时规划 16,384、构建 65,536 tokens。截断时不执行残缺工具参数，最多扩容重试一次，上限 131,072；失败及重试都计入调用预算。规划 JSON 或契约未通过时最多修正一次，并保留诊断；不截短或绕过契约校验。Builder 保留8轮限制，最后一轮当前草稿已经 build_preview 通过时可交独立 Verifier 再次验证，不要求额外一次模型请求只为调用 finish；预览后再改文件则旧结果失效。

单次输出限制、每日调用次数和账户余额是三种不同限制；调用次数不是金额上限，请同时查看供应商控制台余额。

### 构建档位与意图路由

输入栏提供「自动 / 快速 / 深度」三个档位（默认自动，按标签页记住）。**引擎字段 `mode` 仍是 `demo|model|react` 不变**；档位是独立的用户选择，服务端在创建 Run 时把它解析成不可变 `tier` 快照（`run_tier` 表），与 Skills/附件/模型配置的按 Run 快照一致，Worker 重启后按同一快照执行。缺快照的旧 Run 回退 `deep`，行为不变。

| tier | 触发 | 模型调用 | 步数 | 思考 | 上下文 | 行为 |
|---|---|---|---|---|---|---|
| `chat` | 仅「自动」档，且整句明确为问候/致谢/道别/能力询问 | 1 次，约 1k tokens | 0 | 强制关闭 | 一句 system | 不注册工具、不准备虚拟工作区、不载入 Skills/附件/历史观察、不编译、不提交版本，只写一条助手回复 |
| `fast` | 手动选「快速」，或自动档下针对已有版本的小改动 | 收紧预算 | 6 | 强制关闭 | 当前文件+契约，不读历史观察、不含 observe_runtime | 复用 ReAct，尽量一步到位 |
| `deep` | 手动选「深度」，或自动档下新建/复杂需求、首次构建 | 完整预算 | 16 | 沿用模型配置 | 全量（现状） | 完整 ReAct，可用 observe_runtime |

**路由器是纯本地确定性启发式（`src/lib/routing.ts`），零额外模型调用**：不额外消耗预算、不依赖 `modelConfigured` 判定、不给真构建增加一次往返。判断代价不对称——误把「构建」判成「会话」会什么都不生成，误把「会话」判成「构建」只是慢一点，所以 `chat` 只对「整句明确非构建」的高精度信号生效：任何含构建动词、混合句、含糊输入一律回退构建。`fast`/`deep` 判错代价低（两者都会成功构建），用长度、功能点数量、新建词、改动词粗分即可。手动档明确要构建，跳过 chat 拦截。首次构建（无已保存版本）一律 `deep`。

这样「你好」只产生一次轻量回复，不再准备虚拟工作区、深度思考或走 16 步 ReAct；用户仍能通过档位显式控制构建强度。真实供应商下的 chat/fast 主流程以线上运行记录为准，模拟协议测试不冒充线上验收。

工作流程采用编号执行时间线：直接显示读取/写入的文件路径、工具名称、阶段/模型/工具耗时，以及含排队时间的总用时；任务结束后计时冻结。参数和结果按需展开，点击文件可切换到代码面板。显示载荷脱敏且限长，实际工具执行数据不被截短；旧记录没有保存的详情会明确提示，不补造历史信息或内部思维链。

Chat Completions 生成使用流式响应，界面仅展示接收字符数与输出阶段；完整工具参数和思考历史留在服务端，响应完成并校验后才执行工具。进度事件约每三秒最多一次、每次请求最多80条，不额外调用模型。Responses 仍使用完整响应。

新模型任务先保存明确标注的 App.tsx / styles.css 初始模板；模型成功写入完整文件后，右侧草稿自动刷新，而非逐 token 显示未验证代码。失败的首轮草稿在刷新后仍可查看；已保存版本与未提交草稿分开，切换预览/代码不重建已保存应用。代码面板提供行号和文件数量。首页项目卡片展示实际已保存应用的隔离只读预览，进入视口后才加载，未生成或加载失败时明确提示。

不要提交环境文件、数据库、加密主密钥或浏览器状态。

## Skills 与生成代码结构

首页和工作区输入栏提供可搜索的 Skills 目录，包含 Frontend Design、React Composition、Baseline UI、Accessibility、双马尾 · Ponytail 五个内置文档型 Skill。默认不指定、只提供目录元数据，Agent 通过 load_skill 按需读取正文。点选后在输入栏显示可移除标签，指定项在任务开始时加载；“恢复自动”回到按需模式。选择保存在当前浏览器标签页，旧版默认全选不会自动沿用。

- 本地资源位于 skills/，保留固定 GitHub 修订、来源与许可信息；具体来源见 skills/README.md。运行时使用完整审阅版 ADAPTER.md，进行 ID 白名单、长度和哈希校验，不执行上游脚本或安装依赖。
- 创建 Run 时事务性保存当时可用目录、指引全文及指定项。未指定时只把名称/描述提供给模型，通过受限 load_skill 读取固定正文；指定时仅加载指定项。Planner 和 Builder 均支持按需加载，时间线记录实际读取。后续导入或修改不影响已有任务；旧版快照保持原语义。API 省略 skills 为自动，显式 [] 为不加载。
- “导入技能”支持上传或粘贴带 name/description 前置元数据的 SKILL.md（最多12,000字符、每匿名会话最多10个、相同文档去重）。只导入当前文档，不获取关联脚本/资源、不从仓库执行安装；内容标记未审查，全文不进入系统规则，仍受工具/依赖与数据权限限制。清除会话 Cookie 后无法访问导入内容，勿上传密钥或敏感文档。
- App.tsx 负责入口与页面组装；CRUD 应用按实际职责拆分 components/、hooks/、types/、lib/，不为凑文件数创建空模块。代码面板显示目录层级。仍限制最多12个 .ts/.tsx/.css 文件，仅允许 React、@app/data 和相对模块导入。
- 首页三个示例需求更明确；非付费 demo 夹具的任务板和账本分别使用6个、7个文件，并有持久化、加载、错误、空态与移动布局。demo 模板固定，不会因选择 Skills 重新设计；模型模式才在指定或按需读取后将相应 Skill 正文交给模型。
- 不会自动重写已有项目；新生成或明确迭代才应用新指导。Skills 不扩大工具权限，也不保证任意模型生成结果达到视觉或业务验收标准。

## 输入栏附件

首页与工作区支持上传参考附件：静态 PNG/JPEG/WebP 图片、PDF、DOCX，以及 UTF-8 文本、Markdown、JSON、CSV 和常用源码。每次任务最多4个、单文件2MB；每会话最多20个、合计20MB。上传后显示解析状态和文件名，可在发送前移除；已发送附件元数据随消息刷新保留。附件只属于当前任务，不自动沿用到下一轮。移除是取消当前引用，不删除已保存的任务快照。

- 文档提取正文作为低信任需求参考，不执行脚本、不转换成应用代码文件。每份正文最多20,000字符、单次合计40,000字符，超过限制明确拒绝，不静默截短。PDF最多30页，扫描版不提供OCR；暂不支持旧版DOC、ZIP、可执行程序或SVG。DOCX只提取文字，不取嵌入图片、外部资源或宏。
- 图片经格式校验、去元数据并缩放至2048像素内，转换为PNG参考图，不自动成为生成应用的静态资源。只有模型和网关确实支持视觉时，才在自定义模型设置启用“支持图片输入”；内置模型对应 OPENAI_VISION_ENABLED=true。默认为关闭，纯文本模型带图片的请求会在生成前被拒绝，不假装已看图。Chat和Responses均保留图片输入。
- 附件按匿名会话保存到SQLite，任务创建时固定正文/图片快照；后来上传或修改不改变旧任务。模型生成时会将所引用资料发送到选定供应商，可能增加token与费用；上传和本地解析本身不调用模型。不要上传密钥、私有配置、个人敏感资料或无权分享的文档。原文件名不用于宿主路径，不提供公开原文件下载；浏览器接口只返回文件元数据。
- 解析在独立Worker线程中限制V8堆、10秒超时；DOCX限制解压总量和条目数，图片限制输入像素。线程的V8限制不是整个进程/原生库的硬内存沙箱，本版仍不应直接开放为无保护的匿名上传服务。

## 测试

```sh
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

浏览器测试使用已启动的 Web + Worker，默认地址 http://127.0.0.1:3100。需要本机 Chrome，业务示例通过请求夹具显式使用 demo 模式，模型设置使用假密钥，不需要真实模型调用。测试会创建项目、业务记录和会话配置，不删除现有项目。推荐通过 E2E_BASE_URL 和共同的 DATABASE_PATH 使用专用本地实例，避免污染日常数据库。

核心与模型测试使用独立临时数据库及本地模拟提供者，覆盖 Chat/Responses 协议、工具历史、修复提交、加密配置和真实 Worker 进程的失败、排队取消、请求中取消与任务密钥清理。浏览器测试覆盖任务 CRUD、刷新保留、代码切换不丢输入、修改/恢复版本、历史只读、记账统计、移动布局、状态加载期间选择示例、供应商预设、协议与思考强度、键盘展开工具详情、配置保存/删除、密钥不回传、跨会话隔离、本机地址拒绝、原生对话框 Esc 与焦点恢复、revision 冲突、SSE 游标重放及取消。

### 验证记录（注明版本范围）

#### 浏览器 E2E 补跑与夹具修复（2026-11-30）

- 在最新构建上完整补跑 18 项浏览器 E2E：`E2E_BASE_URL` 指向 3200 的专用实例（独立 SQLite + 独立 Worker，1 worker），不污染日常 3100 与业务库。
- 修复「任务 CRUD」夹具：`ModelSettings` 显示的是自身 `/api/model-settings` 返回的 `status.model`，而夹具原先只 mock `/api/status`，断言因此拿到本机真实模型名 `deepseek-v4-pro`；改为两个端点都由自包含 `ModelStatus`(`delayedModel`) 覆盖，不再 `route.fetch()` 真实接口，并保留「status 延迟加载期间选择示例」的原意。
- 加固三处时序/超时：任务 CRUD 版本切换后 `toHaveCSS` 等待 60 秒；`navigation:8`、`redesign:4` 用例超时设为 300 秒（分别有多次整页加载、16 个断点 × 折叠状态的布局断言）。
- 结果：4 轮全套失败项各不相同，均为历史用例的异步/超时脆弱，与本轮改动无关；最近一轮 16/18 通过，余下 2 项（`navigation:8`、`redesign:4`）单独复跑 2/2 通过，18 项都通过过，但**单次运行 18/18 全绿未取得**，E2E 依赖本机 Chrome、存在 flaky，不冒充已完成的质量保证。
- 基础验证 `pnpm typecheck`、93 项单测、`pnpm build` 均通过；专用临时服务已停止，日常 3100 与业务库未改动。

#### plan 约束前移到工具定义（2026-11-29）

- 修复一类反复出现的 ReAct 失败：`react_step` 原先把 `action_input` 声明成自由对象，而 `plan` 结构只存在于服务端 `planSchema.strict()` 的运行时校验里，模型只能猜，于是把 `contract` 写成数组、添加 `dataSource/fields` 等额外键、键名不合规，反复失败并回灌一整坨 `ZodError.message`，弱模型转而写 SDK 探针文件试探结构，耗尽步数与额度。
- 现在把 `action_input`、`plan`、`contract`（集合名→字段名→`{type,required,default?}` 的嵌套对象）、键名规则和一个最小合法示例写进工具参数与 system prompt；失败回执改为「哪个字段错 / 期望什么 / 一个最小合法示例」，运行时 `strict()` 校验保留为防线。保留单 `react_step` 具名工具（不改成一动作一工具），以维持 DeepSeek 思考模式下的强制 `tool_choice` 兼容与既有事件/时间线。
- 新增协议测试：验证工具定义含完整结构、非法规划回灌可操作示例后模型第二步即用合法 plan 成功；全量 `pnpm test`、`pnpm typecheck`、`pnpm build` 通过。
- 诚实边界：OpenAI/DeepSeek 非 strict 模式的 function parameters 是提示性约束（strict structured outputs 不支持动态键名 `contract`），无法 100% 保证生成时绝不违规；本修复把错误压到极低，并让偶发错误一步即可改对。线上 deep 路径实测出现过 1 次 plan 参数不合规，靠回灌示例在下一步改对，未写探针文件、未耗尽步数，最终完成并保存版本——这正是该边界的真实表现，详见 REPORT 第 6 节。

#### 构建档位与意图路由（2026-11-29）

- 新增纯函数路由 38 项单测（问候/致谢/能力询问/混合句/小改动/复杂新建/手动档覆盖/首次构建），以及 chat/fast/档位快照 3 项协议集成测试：chat 单次调用、无工具/无工作区/无版本、写助手回复并清密钥；fast 6 步、关闭思考、不读历史观察、仍能提交版本。全量 `pnpm test` 93 项、`pnpm typecheck` 与 `pnpm build` 通过，GitHub Actions `CI + Image #9`（`0db7534`）为 `success`。
- 档位选择器浏览器用例已在最新构建上通过（默认自动、切换快速/深度、刷新保留、`profile` 随项目与任务请求下发）；线上真实供应商下 chat / fast / deep 三条路径已实测通过，合计 22 次真实模型调用，详见 REPORT 第 6 节。路由为确定性启发式，不额外新增模型请求。

#### ReAct 循环预算收敛与运行态观察去重（2026-11-29）

- 51 项核心/模型/导航/附件测试通过（含新增「运行态观察去重与终态门控」「ReAct 单任务上限 32 / 普通 24」两例）；`pnpm typecheck` 与 `pnpm build` 均通过。改动仅为参数/边界与文档，未新增依赖、未改 Agent 主流程、未调用真实模型。
- 本轮未重跑浏览器 E2E；观察上报的去重与终态门控由上述定向单测覆盖。真实供应商下 ReAct 主流程的验收以 REPORT / 线上运行记录为准，不以模拟协议测试冒充线上验收。

#### 最新附件与按需 Skills 版本（2026-11-29）

- 45项完整核心/模型/导航/附件测试通过；随后类型检查与附件/Skills定向测试通过。干净副本冻结锁文件安装、生产构建和类型检查通过。
- Skills目录/指定标签/导入场景与附件上传/移除/消息刷新/390px场景分别定向通过；生产接口确认图片、DOCX与PDF可解析。本轮未重跑所有浏览器场景，不沿用历史全量结果作为最新版本全量验收。
- 日常3100已更新至 .next-attachments-release-20261129-144636，原数据库一致性备份后1179条既有行逐行校验保持一致。Chrome只读冒烟确认五項Skills、上传按钮、标签、导入、焦点与手机布局，未调用付费模型。临时测试服务均已停止。
- 237个候选发布文件未匹配已知本地模型密钥；API追踪含15份内置Skill运行资源和附件解析脚本。图片能力为显式配置，未实测真实视觉模型；上传文档及新Skills使用模拟模型验收。

#### 此前版本的验证记录


- TypeScript 检查通过。
- 2026-11-29：33 项核心与模型测试全部通过，覆盖 Skills 全文进入 Planner/Builder 请求、选择快照与幂等去重、旧任务迁移，以及流式工具参数/思考历史、修复、预算、加密和实际 Worker 取消/密钥清理。
- 独立实例的9组 Chrome 端到端测试全部通过（7组应用/工作区、2组连接器），覆盖 Skills 原生弹窗/固定选择/请求校验/源码目录、桌面与390px移动端、实时草稿、真实只读缩略图、模型设置与焦点恢复、CRUD、版本恢复、权限和SSE。保留业务、隔离与禁止缩略图写入的断言；完整 CRUD 场景总预算为240秒。六张任务板/账本/深色任务板桌面及手机截图已人工检查。
- 上述9组中的2组连接器界面回归通过（模拟接口），仅验证弹窗、搜索、设置位置和移动布局，不代表远程MCP权限或传输已审计。
- Next.js 隔离生产构建通过；1,012 条终态 SSE 事件全量重放与从游标500恢复的512条事件均通过，未在首批500条提前关闭。
- 本轮流式/执行时间线改动使用本地模拟提供者和独立 SQLite 验证，没有新增付费模型请求；下方真实 DeepSeek 验证为此前版本的证据，不代表本轮 Skills、结构化生成或新流式传输已实测官方服务。
- 2026-11-28：DeepSeek 官方 deepseek-flash 真实工具连接测试通过；通过页面和实际 Worker 完成阅读清单生成、主标题迭代与两个版本保存。浏览器验证新增图书、标记已读、刷新保留、迭代不丢原记录，以及删除后刷新仍删除；未发现页面运行错误。连接测试 1 次，生成和迭代各 5 次，共 11 次真实 API 请求。
- DeepSeek 官方 deepseek-v4-pro + high 真实工具连接成功。以“我想要做一个个人网站”为需求，通过实际 Worker 完成生成与版本提交：4 次模型调用、53,655 tokens（其中记录的推理 tokens 为 6,930），没有截断。浏览器验证页面加载、展开工具参数/结果、思考调用用量、刷新、项目/联系锚点导航与手机预览无横向溢出，未发现页面运行错误。人物、履历、作品和联系方式是生成的示例内容，需要自行替换。
- 实测前两次生成分别暴露规划校验失败、末轮 build_preview 已通过却缺少 finish 的问题，失败记录及草稿未覆盖；已增加有界规划修正和独立 Verifier 完成判定。此次升级验证合计 16 次真实 API 请求（包含连接探测及失败任务），未查询实际费用或余额；不会继续进行付费批量测试。
- 本轮发布检查扫描297个源码/候选文件与1,466条日常及测试持久化记录，未发现已知本地模型密钥；两库终态 Run 密文均为0，.env.local 与加密主密钥权限均为0600。发布候选 API 追踪包含全部12份 Skill 运行资源。扫描仅覆盖已知密钥与当时产物，提交或再次发布前仍应重跑。
- 此前日常 http://127.0.0.1:3100 切换到 .next-skills-release-20261129，Web 与 Worker 显式共用原日常数据库。发布前已做一致性 SQLite 备份；发布后37个项目、48个版本、13条业务记录及既有任务/消息/事件逐行哈希保持一致。只读 Chrome 冒烟通过 Skills/七供应商弹窗、Esc焦点恢复与390px布局，未发送写入或付费请求；匿名冒烟会话新增，不修改已有记录。临时3102服务已停止，旧构建、数据库与测试证据保留。
- 真实业务验证仅覆盖阅读清单、个人展示网站与线上待办清单案例，不代表任意生成应用都已验收；通用构建报告仍保留 business: not_tested。线上主流程与自动部署已验证，未做完整恶意代码安全审计。

## 技术结构

- UI：Next.js App Router + React，双栏工作区、Preview / Code / Version、手机预览。
- Agent（生产路径）：显式 ReAct 循环。每次模型调用必须输出一个 `react_step`，包含用户可见的 Thought、Action 和参数；平台执行动作后把 Observation 追加回模型消息，并持久化 `react.thought / react.action / react.observation / react.final` 事件。模型可动态选择 plan、load_skill、read/write/delete_files、build_preview、observe_runtime、commit，最多 16 步。
- 兼容模式：`model` 保留 LangGraph `StateGraph` 的 Planner → Builder → Verifier → Commit；`demo` 使用固定样例。生产 UI 默认创建 `react` 模式，不使用 `createReactAgent`、多 Agent 或 shell 执行器。
- 基础工具：只操作虚拟源码，不提供 shell、SQL 或安装依赖；固定 React 依赖、数据 SDK 与路径/容量/依赖白名单。可选 MCP 连接器属于另一层远程权限边界，不能据此宣称所有工具均无网络或写入能力；本轮未完成连接器权限审计。
- 编译：TypeScript 语义检查 + esbuild，固定 React 依赖与数据 SDK。
- 数据：Node 内置 SQLite；默认 .data/builder.sqlite，DATABASE_PATH 可指定路径；WAL、短事务、匿名会话、乐观 revision。
- Worker：独立进程、持久化队列、30 秒租约、5 秒心跳和 fence；浏览器关闭不取消任务。
- SSE：数据库事件序号、Last-Event-ID 重放。终态任务会持续排空每批500条的事件后才关闭流，刷新也可读取完整快照。

## 数据与版本语义

业务表：sessions、projects、runs、messages、run_events、versions、app_records；run_skill_snapshots 保存不可变目录/Skill 全文与加载模式，runs.skill_ids 保存指定 ID，imported_skills 按会话保存导入文档；attachments 保存会话附件，run_attachment_snapshots 保存任务参考资料快照。模型表：model_settings（会话配置）、run_model_settings（任务配置快照）、model_probes（连接测试预算）。

业务记录与代码版本分开。修改代码和恢复版本不清空记录；历史预览只显示该版本契约中的字段，只有当前版本能写入。兼容性校验拒绝删除既有集合/字段、字段改型和不兼容的必填约束。

清除浏览器会话 Cookie 会失去匿名项目访问权限。本版没有账号登录或会话恢复功能。

## 安全边界与已知限制

- iframe 为不透明来源，仅 allow-scripts allow-forms，**不允许 allow-same-origin、弹窗或顶层导航**。
- allow-forms 仅用于触发表单交互；Runner CSP 的 form-action 'none' 禁止浏览器原生提交，connect-src 'none' 禁止直接联网。
- 预览通过每个 iframe 专用 MessagePort 请求平台 CRUD；服务端再次检查会话归属、版本、契约和 revision。源码/产物不包含模型或数据库凭据。
- 运行态观察由 Runner 通过同一 MessagePort 回报 ready/error、可见文本摘要和交互节点数，经 `/api/runs/:id/observe` 校验会话、项目归属和版本后写入 `run_events`；ReAct 的 `observe_runtime` 动作读取这些观察作为后续决策上下文。观察是对**已保存版本**的历史反馈，不是当前草稿的实时状态：仅在任务运行中上报（前端只对 active run 传 `runId`），已结束任务不再写入，且内容与上一条完全相同的观察不重复写入，避免空闲反复刷新预览时堆积事件、推进事件序号。
- iframe/CSP **不是 CPU/内存隔离**，也不是经过完整审计的 hostile-code 多租户沙箱。不要直接把此基础版开放为匿名公共服务。
- 类型与构建通过不代表任意模型生成应用的业务验收通过；报告保留 business: not_tested。当前没有自动截图、DOM 驱动或业务测试工具，业务功能仍由用户按 plan.checks 在预览中验收。
- Stop 每500ms检查取消状态，并向模型 HTTP 请求传递 AbortSignal；也在工具/提交边界检查取消与租约。TypeScript/esbuild 编译没有进程级强制终止。任务时限10分钟，不是 CPU/内存配额。
- Worker 重启从已保存草稿重新运行图，不是 LangGraph checkpointer 的节点精确恢复。
- SQLite 适合当前单机原型；不支持多主机共享本地文件或无持久磁盘的 Serverless 部署。
- 尚未实现公开发布、GitHub 导出、账号体系、PostgreSQL 迁移、元素选择编辑或 Atoms 登录态 REA 调研。

## 本地生产构建

先停止开发 Web，再运行：

```sh
pnpm build
env APP_ORIGIN=http://127.0.0.1:3100 pnpm start --port 3100
```

另一个终端仍需运行 `pnpm worker`。

生产模式必须设置固定 APP_ORIGIN；公开部署还需 HTTPS、持久卷与独立 Worker。本节命令用于本地复现；实际线上部署与自动更新方式见 REPORT.md。

## 受控在线部署建议

本项目需要**长期运行的Web与Worker、同一份持久化SQLite以及HTTPS反向代理**。推荐先用一台云服务器部署演示实例；不要求使用Atoms部署服务。只有平台同时支持常驻Worker和共享持久化存储时，才考虑托管平台。不要仅把Web放到没有持久卷的Serverless环境。

### 部署顺序

1. 准备Linux服务器、域名/HTTPS入口和运行服务的普通用户；仅对外开放HTTPS及必要管理端口。Web仍绑定127.0.0.1。
2. 传入审核后的源码或拉取已交付仓库，在服务器执行 `pnpm install --frozen-lockfile`、`pnpm build`。首次启动前确认Node.js 24+；依赖包含图片和文档解析库，不依赖本机Python或Word。
3. 在服务器私有环境文件中配置模型、精确的公网 `APP_ORIGIN`、Web/Worker共用的绝对 `DATABASE_PATH`、调用预算。配置文件权限0600；不要把模型密钥写进浏览器、NEXT_PUBLIC变量、源码、Git或启动日志。图片能力只有模型及接口实际支持时才启用。
4. 使用systemd或Docker Compose管理两个独立常驻服务，重启后自动启动；两者使用同一个服务用户/可读写持久目录。不要用浏览器请求充当Worker。生产服务本地命令仍为 `pnpm start --port 3100` 与 `pnpm worker`；部署管理器须为两者加载私有环境配置。
5. 将反向代理指向Web，配置HTTPS、SSE不缓冲、合理读取超时和上传上限。示例Nginx location设置（放在你实际的HTTPS server块中，域名与证书自行配置）：

```nginx
location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_read_timeout 650s;
    client_max_body_size 3m;
}
```

6. 对演示入口提供访问保护和速率/费用控制，确保评审知道如何进入、无需注册。不要把长期有效访问凭据放进公开报告。单纯按会话限额不足以抵御反复创建新会话；公开开放前需额外保护。
7. 保持数据库及加密主密钥在同一受保护的持久目录，设置一致性SQLite备份并验证恢复；更新代码不能清空业务库。不要向服务器搬运开发者电脑上的私有业务数据。
8. 用新的评审会话验证：线上地址可达、生成/预览/CRUD、刷新后保留记录、SSE不被代理缓冲、Worker重启、文档上传、错误提示。实际模型验收会产生费用，需要单独授权；模拟测试不能替代线上真实主流程验证。

### 源码与结果提交

- 提交源码、依赖锁文件、README、REPORT与Skills许可；排除 `.env.local`、`.data`、`.next*`、测试产物/浏览器状态和原始任务文档。
- 推送前检查实际暂存文件及敏感信息，按要求保证仓库可供评审访问。不要直接执行 `git add .` 后不审查就推送。
- 部署成功后，把实际在线地址、GitHub链接及简要说明写入REPORT及提交文档的副本；检查访问权限后发送副本链接。
- 线上实例已部署、GitHub 源码已推送；实际链接与验证结果见 REPORT.md。

## Git 与凭据

本地仓库分支为 main，origin 使用 SSH：git@github.com:Lunarlam/-Demo.git。源码已推送、仓库为 public；push 到 main 会触发 GitHub Actions 与服务器自动部署，详见 REPORT.md。

.gitignore 排除 .env.local、.data/（包括数据库和加密主密钥）、浏览器状态与测试产物，仅允许无密钥的 .env.example。可提交文件和客户端构建产物已检查真实本地配置值匹配；每次提交或发布前仍需重新检查。不要将原始笔试文档或参考项目私有配置加入仓库。

## 代码入口

- src/components/Builder.tsx：首页与工作区。
- src/components/ModelSettings.tsx：供应商、协议、思考和私有连接设置。
- src/components/Skills.tsx、src/server/skills.ts：选择入口、审阅资源校验与 Run 全文快照。
- src/components/SourceFiles.tsx：源码目录导航。
- src/components/Activity.tsx：模型、工具、规划与验证可视化。
- src/agent/orchestrator.ts：Agent 图、受控工具和版本提交。
- src/preview/build.ts：虚拟源码编译。
- src/preview/runner.ts、src/components/Preview.tsx：隔离 Runner 与数据桥。
- src/server/db.ts：数据表、事务、Run 与租约。
- src/app/api/[...path]/route.ts：项目、版本、数据与 SSE API。
- src/worker.ts：任务消费进程。

此前的完整搭建计划描述长期目标；本基础版使用 SQLite 和 OpenAI SDK 直接工具循环，是有意缩小的第一阶段，不等同于完整计划全部实现。