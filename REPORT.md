# Forma — AI 应用构建器

在线实例：https://175.178.245.103/　｜　源码：https://github.com/Lunarlam/-Demo（public）

本地复现见仓库 `README.md`：Node.js 24+、pnpm，Web 与 Worker 共用同一个 SQLite 文件（`DATABASE_PATH`）。

## 1 系统范围

用户输入需求后，Agent 先定数据契约，再写 React / TypeScript 代码，经过类型检查和打包后放进隔离预览；用户在生成的应用里录入的数据落在服务端 SQLite，后续迭代和版本恢复不清空这些记录。生成过程按 `run_events.seq` 记录，可以在时间线上逐步回放。

### 系统边界与依赖

| 类别 | 内容 |
| --- | --- |
| 自研 | 意图路由、ReAct 单循环与固定动作表、plan 契约校验、虚拟文件构建校验、预览沙箱与 MessagePort 数据通道、任务队列（租约 / fence / 心跳）、版本与草稿分离、SSE 事件流、档位快照 |
| 第三方运行时 | Next.js 16.4.6 / React 19.3.1、OpenAI SDK（Chat Completions 与 Responses 协议）、LangGraph（兼容路径）、esbuild、TypeScript 编译器、zod |
| 数据层 | Node.js 24 内置 `node:sqlite`（`DatabaseSync`）；WAL、`foreign_keys=ON`、`busy_timeout=5000` |
| 附件解析 | 独立 Worker 进程内加载 sharp（图片元数据）、pdf-parse（PDF）、mammoth（DOCX）、yauzl（ZIP 容器），限制 128 MB 堆 |
| 测试 | Node 内置 test runner + tsx、Playwright（本机 Chrome） |
| 明确不做 | 账号体系、独立公网发布生成应用、应用内导出、任意 npm 依赖、自定义后端、登录与支付 |

### 三种生成模式

| mode | 用途 | 是否调用模型 |
| --- | --- | --- |
| `react` | 生产路径，界面固定使用 | 是 |
| `demo` | 固定样例模板，用于浏览器回归与零费用数据层验证 | 否 |
| `model` | LangGraph 的 Planner → Builder → Verifier → Commit 兼容路径，用于回归对照 | 是 |

线上入口触发的是 `react`；`demo` 只在自动化测试和离线复现中使用。

## 2 一次生成的操作路径

打开链接，输入框下方已选中内置 `deepseek-flash`，不需要注册、访问口令或自填 API Key（图 1、图 2）。输入「做一个极简待办清单，支持新增、勾选完成和删除」并发送，左侧按步展开 Thought（行动理由）、Action（如 plan / read_files / write_files / build_preview）和 Observation（工具回执），右侧从草稿变成可交互预览。状态变为「已完成」后，在预览里新增记录、勾选完成，刷新页面记录仍在；「代码」可查看生成的 TS/TSX 文件，「版本」列出已保存版本（图 3、图 4）。再补一句「加一个清空已完成按钮」会生成新版本，已有记录不丢。

图 1　首页：档位与内置模型都在输入区
![首页](docs/screenshots/home.png)

图 2　模型菜单：内置模型已选中
![内置模型](docs/screenshots/model.png)

图 3　生成后的工作区：ReAct 时间线、预览与版本入口
![工作区](docs/screenshots/workspace.png)

图 4　生成应用：待办清单，含两组记录与完成状态
![生成应用](docs/screenshots/app.png)

交互发生在生成的应用内；记录存服务端 SQLite，刷新、继续生成、恢复版本后仍在；版本恢复只换代码、不回滚 `app_records`。

## 3 架构分层

| 模块 | 职责 | 边界 |
| --- | --- | --- |
| Web（Next.js） | 首页、工作区、SSE 事件流、API | 模型密钥只在服务端，浏览器拿不到明文 |
| Worker（常驻进程） | 消费持久化队列、驱动 Agent | 租约 30 秒、每 5 秒心跳、fence 递增；关掉浏览器不中断生成 |
| Agent（ReAct 单循环） | 每次模型调用执行一个带行动理由的动作，平台回传观察 | 固定九动作表、deep 最多 16 步；工具只读写虚拟项目的 TS/TSX/CSS，无 shell、SQL、装包能力 |
| 预览与数据 | 不透明来源 iframe + 专用 MessagePort；SQLite 持久化 | 生成应用不能联网或访问宿主；业务记录与代码版本分开存 |

约束条目：必须先 `plan` 定数据契约，写入后必须 `build_preview`，只有最新构建通过才允许 `commit`；`observe_runtime` 读取的预览载入状态、可见文本与交互节点数按不可信数据处理；Skills 与附件在任务创建时做不可变快照；时间线展示模型真实给出的理由、工具回执与运行态观察，不生成额外解释；历史版本只读，写入靠 `revision` 检查并发冲突。

意图路由（`src/lib/routing.ts`）在任务创建时把「自动 / 快速 / 深度」解析为 chat / fast / deep 并写入 `run_tier` 快照：问候或致谢走一次轻量回复（不准备工作区、不调用工具、不产生版本），小改动走 6 步且关闭深度思考，新建或复杂需求走完整 16 步。路由为本地正则与关键词规则，零模型调用；无法判定意图时回退到完整构建。

## 4 Agent 结构

图 5　Agent 结构与执行边界
![Agent 结构与执行边界](docs/screenshots/agent-architecture.png)

图中 01–06 为一次任务的执行顺序，按调用链组织；右侧虚线框为进程外部组件。本节正文按组件职责展开，其中模型适配层与预览沙箱分别对应右侧的 Provider 与预览沙箱两框。

**入口与快照。** `executeRun(job)` 按 `mode` 分发，生产 UI 固定为 `react`。档位由 `resolveTier(prompt, hasVersion, profile)` 决定，与用户所选档位一起在 `createRun` 的事务里写入 `run_tier`；Worker 只认这份快照，之后改界面选项不影响已排队任务。没有 head 版本的项目一律按 `deep` 处理。

**执行路径。** `chat` 只发一轮 `{system, prompt}`，不注入工作区上下文、不准备虚拟文件、不调用工具、不编译、不建版本，写一条助手回复到 `messages` 后结束。`fast` 给 6 步、思考强度覆写为 `none`、动作表移除 `observe_runtime`，提示词要求复用现有文件。`deep` 给 16 步、保留用户配置的思考强度、允许读取运行态观察。输出预算：chat 1024 tokens；fast 8192（DeepSeek 16384）；deep 16384（开思考时 65536）。单次任务调用上限由 `reserveModelCall` 控制，`react` 为 32（16 步 × 每步最多一次截断扩容重试），`model` 为 24。

**单循环与工具定义。** 循环只有一个工具 `react_step`，参数固定为 `thought`、`action`、`action_input`、`final`。九个动作为 `load_skill`、`plan`、`list_files`、`read_files`、`write_files`、`delete_files`、`build_preview`、`observe_runtime`、`commit`。平台执行动作后把结果作为一条 `tool` 消息追加回对话，并写入时间线事件：`react.thought`、`react.action`、`tool.started` / `tool.completed`、`react.observation`；commit 成功时额外写 `react.final`、`version.created`、`run.status`。每步只处理一个工具调用，带 `tool_calls` 的助手消息后一定紧跟对应回执，包括参数解析失败的分支。

**参数约束与校验。** `plan` 的结构（`title`、`summary`、`checks`、`contract`）、`contract` 的嵌套形式（集合名 → 字段名 → `{type, required, default?}`）、键名规则（小写字母开头、最长 40 字符、禁用 `id` / `revision`）、最多 8 个集合 / 每集合 20 字段，都写进 `react_step.parameters` 和 system prompt，并附最小合法示例。运行时仍由 `planSchema.strict()` 与 `contractSchema` 二次校验，`compatibleContract` 拒绝删集合、改字段类型或收紧已有字段。参数不合规时，失败回执改为「哪个字段错 / 期望什么 / 一个可照抄的示例」，而非整段 Zod 错误文本。非 strict 的 function parameters 是提示性约束，动态键名的 `contract` 无法用 strict structured outputs 表达，生成时仍可能违规。线上 deep 路径实测出现过 1 次 plan 参数不合规，经回灌示例在下一步改对，未写探针文件、未耗尽步数。

**虚拟文件与构建。** `validateFiles` 限制总文件数 12、单文件 100000 字符；源码只允许依赖 `react`、`@app/data` 和相对路径，禁止 `localStorage`、`fetch`、动态 import 与任意 npm 包。`buildPreview` 用 TypeScript 编译器做语义检查，再用 esbuild 打包成 js / css，产出 `{types, build, business: 'not_tested'}`。业务验收没有自动化，校验报告明确标注 `not_tested`，验收步骤留给第 2 节的操作路径人工执行。

**模型适配层。** `model-client.ts` 区分 Chat Completions 与 Responses 协议，处理流式增量、tool call 拼接、usage 统计与输出截断重试，把上游 HTTP 错误分成鉴权、模型不存在、限流、参数不支持几类。内置模型开启轻量思考时，DeepSeek 不接受强制具名 `tool_choice`，适配层改为 `auto` 并要求完整回传 `reasoning_content`；这两处按接口实际返回修掉。自配模型密钥在服务端用 AES-256-GCM 加密，浏览器拿不到明文。

**预览与回执。** `Preview` 渲染 `src="/runner"` 的不透明来源 iframe，CSP 为 `sandbox allow-scripts allow-forms` 加 `default-src 'none'`，脚本仅来自内联 bootstrap 的 SHA-256 与 blob，禁止联网。宿主通过 `MessageChannel` 把打包后的 js / css 传入，应用内 `@app/data` 调用经同一 port 回到宿主 API；iframe 的 `ready` / `error` 与可见文本摘要、交互节点数作为 `runtime.observation` 写回事件表。

## 5 数据怎么存

Web 与 Worker 共用同一个 SQLite 文件（路径由 `DATABASE_PATH` 指定，线上挂在持久卷），没有引入第二个存储。

表按用途分组：`sessions`（会话 id 与 token 的 SHA-256、过期时间）；`workspaces`、`project_folders`、`project_locations`（空间与文件夹归属）；`projects`（标题、当前 head 版本、当前数据契约）；`runs`（prompt、mode、status、base、fence、lease、cancel、calls、seq、files、plan、error）；`run_events`（`run_id + seq` 主键，事件类型与 payload）；`messages`、`run_tier`、`run_skill_snapshots`、`run_attachment_snapshots`、`run_model_settings`；`versions`（parent、run_id、files、artifact、contract、report）；`app_records`；配置类 `model_settings`、`imported_skills`、`attachments`、`model_probes`。

隔离靠 `owner` 字段：`projects.owner` 外键指向 `sessions.id`，所有查询带 owner 条件。当前是匿名浏览器会话，Cookie 为 `builder_session` token，服务端只存其哈希；清掉 Cookie 无法找回原项目。

并发控制写在 `runs`：Worker 取任务时 `fence + 1` 并给 `lease` 加 30 秒，之后每 5 秒按 fence 续租；用户点取消写 `cancel = 1`，下一次心跳停止。`checkpoint()` 把当前虚拟文件与 plan 写回 `runs.files` / `runs.plan` 前也校验 fence，避免旧 Worker 覆盖新状态。SSE 按 `seq` 增量推事件并带心跳，断线后带 cursor 重连补漏；`run_events` 同时是时间线数据源。

草稿与版本分开：`runs.files` 是进行中的草稿，`versions.files` 是提交后的快照。一次 commit 往 `versions` 插一行（含 artifact、contract、校验报告），再把 `projects.head` 指过去；历史版本只读。「恢复」用旧版本文件再插一行新版本并改 head，所以只换代码、不动 `app_records`。

生成应用的数据走 `app_records(id, project_id, collection, data, revision, created)`，`data` 为 JSON。字段和集合由 `contract` 声明，`validateData` 按它校验写入：未声明字段直接拒绝，类型、必填、默认值、字符串长度在这里卡住。应用代码通过虚拟模块 `@app/data` 的 `list / create / update / remove` 调用，经 iframe MessagePort 到宿主 `/api/projects/:id/data`；`update` 与 `remove` 必须带记录 `revision`，SQL 带 `AND revision=?`，不匹配返回 409。单项目最多 500 条记录，列表最多返回 500 条。

密钥分两处：内置模型 API Key 只放在服务器权限 0600 的运行环境文件，不进源码、镜像或浏览器；用户自配连接存在 `model_settings.cipher`，AES-256-GCM 加密，密钥文件单独存放且权限 0600，加密时以 owner 为 AAD，每个任务创建时再快照到 `run_model_settings.cipher`（AAD 为 run id），任务完成后置 NULL。调用预算按 `runs.calls` 求和，条件为 `created` 不早于 UTC 当日零点；线上全局 200 次/日、内置单会话 40 次/日，失败请求也计入。

## 6 关键取舍

**先构建再保存。** 每个版本先过 TypeScript 语义检查和 esbuild 打包，通过才写入 `versions`。每次生成多一轮编译；模型写出不完整代码时界面显示失败与重试，不展示刷新后才报错的页面。编译通过不等于业务验收通过，校验报告保留 `business: not_tested`。

**单机 SQLite。** 单机数据库加持久卷满足单机部署，引入 PostgreSQL 会多出部署与备份组件。不适用于多机共享和无持久卷的 Serverless；Web 与 Worker 必须指向同一个绝对路径。

**固定动作表的单循环。** ReAct 让每步显式、可回放，动作范围、步数、工具权限都能约束；失败时能定位到具体一步。LangGraph 分段图保留作回归对照。

**接口兼容修补。** 内置模型轻量思考不接受强制具名 `tool_choice`，适配层改为 `auto`，ReAct 侧限制单步一个动作；模型一轮返回多个工具调用时，历史只回一个回执会被判不合法，因此每步只保留一个动作并保证回执紧随。这两处属于适配层修补；缺失时线上首次迭代会失败。

**部署链路。** 最初用 GitHub Actions 构建镜像推 GHCR、服务器拉取更新；实测这台服务器从 GHCR 拉层约 34 KB/s，而源码包 246 KB。改为：push 到 main 后 Actions 做类型检查、93 项测试、构建与镜像归档，服务器每两分钟比对 commit，有变化就拉同一份源码在本地构建镜像、重建 Web 与 Worker，健康检查通过才记录 SHA，失败回退上一版镜像。跨境拉取偶发挂起，远端检查加了重试与更长超时。

**模型费用与公开入口。** 内置模型费用由部署方承担，打开链接即可使用，无需自填 Key。访问入口不设口令，任何人都能触发调用，因此预算上限留在服务端。密钥只存在服务器权限 0600 的运行环境文件。ReAct 每步一次模型调用，预算从 30 次/日、12 次/会话调到 80 次/日、25 次/会话，公开访问后调到 200 次/日、40 次/会话。上限按次数而非金额，且会话可重建，这是已知的刷量风险（见第 7 节）。

**问候分档。** 一句问候原本也走完整的 plan → 写文件 → 构建 → 提交，约需十几次模型调用。现在按输入强弱分档，路由不调用模型、结果随 Run 快照固定，无法判定意图时回退完整构建。

## 7 完成度与已知限制

已实现：真实模型生成、Thought/Action/Observation 时间线与动作回执、可交互预览、业务数据持久化与刷新保持；继续对话迭代、草稿与版本分离、版本历史与恢复；运行态观察回灌、模型用量、SSE 断线重放与取消；源码查看、桌面与手机预览、空间与文件夹；内置/自配模型（Chat / Responses、思考强度、显式视觉输入）、Skills 按需加载、图片与文档附件、连接器配置界面；意图路由分档、plan 约束前移到工具定义；线上 HTTPS、私有模型配置、调用预算、GitHub 源码推送与自动部署。

未实现：账号体系（项目按匿名会话隔离，清 Cookie 找不回）；生成应用独立公网链接与应用内导出；任意 npm 依赖、自定义后端、登录与支付；扫描 PDF 的 OCR、SVG、ZIP 与文档内嵌图片；跨请求统一 Trace ID、埋点与集中日志；Anthropic / Ollama 原生协议（需公网 HTTPS 兼容网关）。

安全边界：预览沙箱是 iframe + CSP 的隔离，不是 CPU / 内存级的恶意代码沙箱。CSP 为 `sandbox allow-scripts allow-forms` + `default-src 'none'`，禁止联网，脚本仅来自内联 bootstrap 的 SHA-256 与 blob；生成代码无法直接访问宿主 DOM 或 Cookie，但同源 MessagePort 通道的能力范围、模型产出代码在 iframe 内的行为上限，没有做完完整的恶意代码审计。远程 MCP 权限与公开多租户场景同样未审计。

费用与容量边界：日调用上限是次数，不是金额硬上限；访问入口不设口令且会话可重建，存在被反复触发耗尽当日预算的风险。单次生成最多 16 步，预算耗尽后入口不可用。

未测量：单次生成端到端耗时与 token 成本分布、并发用户下的 SQLite 写竞争与队列积压、自动部署回滚时的 schema 兼容性、金额级费用上限。

## 8 验证情况

| 项目 | 范围 | 结果 |
| --- | --- | --- |
| `pnpm typecheck` | 全量 TS | 通过 |
| `pnpm test` | 93 项单元/协议测试，临时独立 SQLite + 模拟 provider | 93/93 通过 |
| `pnpm build` | Next.js 生产构建 | 通过 |
| GitHub Actions `CI + Image #9`（`0db7534`） | 冻结锁文件安装、类型检查、93 项测试、构建、镜像归档 | `success`，约 2 分 35 秒 |
| 浏览器 E2E | 18 项，最新构建 + 专用独立 SQLite/Worker 实例（1 worker，本机 Chrome） | 最近一轮 16/18 通过；余下 `navigation:8`、`redesign:4` 单独复跑 2/2 通过 |
| 自动部署 | 真实 push 后服务器比对 commit、重建 Web 与 Worker | 数分钟内生效；线上接口由拒绝 `profile` 变为接受，数据库、既有版本、密钥未动 |

线上真实供应商（`deepseek-flash`）在部署生效后跑三条路径，合计 22 次模型调用，全部 `completed`：问候「你好」走 chat，1 次调用、无工具 / 无工作区 / 无版本、只写一条助手回复；「极简待办清单」走 deep，16 次调用、plan 有 1 次参数不合规，经回灌示例在下一步改对，未写探针文件耗尽步数，最终 1 个已保存版本；同一项目上「把页面标题改成蓝色」走 fast，5 次调用、不读运行态观察、新增版本且原数据未清。另用 demo 项目零模型费用复验数据层：创建一条记录、列表读回 1 条、重新拉取项目后版本仍在，SSE 端点返回 `text/event-stream` 且首块即含 `data:`。

验证边界：

- E2E 18 项在 4 轮完整补跑中失败项不固定，均为历史用例的异步 / 超时脆弱（已修复「任务 CRUD」夹具并加固三处超时）；18 项均至少通过 1 次，单次运行未达到 18/18 全绿。E2E 依赖本机 Chrome，存在 flaky。
- 线上真实生成只覆盖待办清单、计数器这类代表性需求，不代表任意一句需求生成的应用都经过业务与视觉验收。
- 93 项单测使用模拟 provider 与临时数据库，不能替代线上真实模型主流程；两类结论不可互相替代。
- 图 1–4 为 11 月 30 日在当前线上实例截取；仓库公开文件不含密钥，`.env*`、数据库与测试产物由 `.gitignore` 排除。

## 9 后续

1. **登录与会话恢复**：把匿名 Cookie 换成可恢复身份，之后才有 user id 用于追溯与权限控制。
2. **全链路 Trace ID**：贯穿前端、API、Worker、模型调用与 `run_events`，报障可按编号还原；在此之上接结构化事件与集中日志。
3. **代表性需求的业务 / 视觉验收清单**，以及一次完整安全审计（含 iframe 通道与公开多租户）。
4. **Langfuse**：记录每次生成的 prompt、工具调用、token、耗时与失败原因，用于统计生成成本与质量。
5. **连接器 OAuth2**：接登录与密钥托管后收住 scope 并自动刷新。
6. **金额级费用上限、备份恢复演练、队列监控**：避免演示之外的意外。
7. **告警与通知**：容器层盯健康检查失败、异常重启、OOM、镜像构建失败与自动部署回滚；模型层盯 4xx/5xx、429、预算触顶、步数或调用数异常、截断率、延迟与成本突增。规则分级，通道用企业微信机器人 webhook，只发规则、trace 与影响面，原始数据留在日志与 Langfuse。
8. **对外 MCP 服务**：先具备身份、配额与审计，再只开放只读工具与限流，写操作后置。拆独立生成 / 解析进程、硬资源配额、数据库扩容按真实负载再定。

生成应用独立发布、源码导出、元素选择编辑尚未实现，排在以上各项之后。
