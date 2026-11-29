# Forma — AI 应用构建器

## 从一句话，到一个能用的应用

文档版本 03　｜　2026 年 11 月 30 日　｜　适用范围：ROOT 全栈岗位笔试评审

> 这份说明交代三件事：做了什么、为什么这么做、做到哪一步。在线实例与源码已经交付，链接在第 1 节；技术细节和本地运行方式另见仓库 `README.md`。题面要求笔试内容不对外传播，本文不含原题全文、密钥或业务数据。

## 1 概述与交付入口

题目要的是一个能打开、能用的 Demo。实现时按一条链路来组织：需求进去，经过模型的规划与写码，产出可运行的应用；用户填的数据留在服务端；生成过程在时间线上可查。界面没有照着 Atoms 做。

Forma 是独立实现的 AI 应用构建器。描述需求后，Agent 以显式的 Thought → Action → Observation 循环规划数据契约、编写 React 代码、查看工具回执，经过 TypeScript 检查和打包，再把可交互应用放进隔离预览。业务记录落在数据库里，之后的代码迭代和版本恢复都不会把它们清掉。

评审可以直接打开 **https://175.178.245.103/** 体验：不必注册、没有访问口令，也不需要自己填 API Key。内置模型由部署方承担（DeepSeek `deepseek-flash`）。题目同时要求公开可访问和无需注册，早期版本加过一层 HTTP 基础认证来防止陌生人消耗小额模型额度，后来去掉了。现在靠应用层的全局 200 次/UTC 日、单会话 40 次/UTC 日调用预算控制消耗。源码在 **https://github.com/Lunarlam/-Demo**，仓库为 public。

## 2 一次完整的体验

建议按这个顺序看，一分多钟能走完。

打开链接后，点开输入框下方的模型菜单就能看到内置 `deepseek-flash` 已选中，不用进设置（图 1、图 2）。输入「做一个极简待办清单，支持新增、勾选完成和删除」并发送，左侧会逐步展开一条编号时间线：每一步先有一句用户可见的行动理由（Thought），接着是 Agent 要做的动作（Action，比如 plan、read_files、write_files、build_preview）和平台返回的观察（Observation）；右侧则从草稿长成可交互预览。等状态变成「已完成」，在预览里新增几条记录、勾选完成，刷新页面，记录仍在；切到「代码」能看生成的 React / TypeScript 文件，到「版本」能看到已保存的版本（图 3、图 4）。再补一句「加一个清空已完成按钮」，会生成新版本，而刚才录入的记录不会丢。

图 1　首页：打开即用，档位与内置模型都在输入区
![首页](docs/screenshots/home.png)

图 2　模型菜单：内置模型已选中，无需填写 API Key
![内置模型](docs/screenshots/model.png)

图 3　生成后的工作区：ReAct 时间线、可交互预览与版本入口
![工作区](docs/screenshots/workspace.png)

图 4　生成应用的界面：待办清单，含两组记录与完成状态
![生成应用](docs/screenshots/app.png)

题目要求里的「真实交互、数据持久化、无需注册、在线链接、延展能力」，大致都落在这一条路径上：交互发生在生成的应用里，不是首页的装饰动画；记录存在服务端 SQLite，刷新、继续生成、恢复版本都还在；版本恢复是我额外做的一层延展，它只换代码、不回滚数据。

## 3 产品形态与运行链路

系统分成四层。Web 负责首页、工作区和 API；常驻 Worker 从持久化队列里取任务，因此关掉浏览器不会让生成中断；Agent 生产路径是显式 ReAct 循环，每次模型调用只执行一个带用户可见理由的动作，平台执行后把观察追加回对话，直到 commit；最下面的数据层把会话、任务、事件、代码版本和业务记录放在一起，用 SQLite 落盘。LangGraph 的 Planner → Builder → Verifier → Commit 路径保留为兼容模式，主要用于自动化回归对照。

| 模块 | 做什么 | 为什么这样放 |
| --- | --- | --- |
| Web（Next.js） | 首页、工作区、SSE 事件流、API | 模型密钥只留在服务端，浏览器拿不到 |
| Worker（常驻进程） | 消费任务队列、驱动 Agent | 任务有租约、心跳和 fence，浏览器关闭不影响执行 |
| Agent（ReAct 单循环 + OpenAI SDK） | 每次一个 react_step：行动理由、动作、参数；平台执行并回传观察 | 固定动作表、最多 16 步，工具只读写虚拟项目的 TS/TSX/CSS，不给 shell、SQL 和装包能力 |
| 预览与数据 | 不透明来源 iframe + 专用 MessagePort；SQLite 持久化 | 生成应用不能直接联网或访问宿主，业务记录与代码版本分开存 |

几个自己比较在意的机制：动作表里必须先 plan 定数据契约、写入后必须 build_preview、只有最新构建通过才允许 commit，否则一次「加个按钮」可能把用户数据弄丢；`observe_runtime` 能读取最近的运行态观察（预览是否载入、可见文本、交互节点数）作为下一步决策的参考，这些观察按不可信数据处理。Skills 和附件在任务创建时做不可变快照，后面改目录不会影响已经排队的任务。时间线展示的是模型真实给出的行动理由、工具回执和运行态观察，不另外编造解释。版本恢复只切代码，历史版本只读，写入靠 revision 检查并发冲突。意图路由在任务创建时把「自动 / 快速 / 深度」解析成 chat、fast、deep 三条执行路径并随 Run 做不可变快照：明显的问候或致谢走一次轻量模型回复，不准备工作区、不调用工具、不产生版本；小改动走 6 步、关闭深度思考、不读历史运行态观察；新建或复杂需求走完整 16 步。路由是本地确定性启发式，不额外调用模型。

## 4 Agent 是怎么跑的

任务入口是 `executeRun(job)`，先按 `mode` 分：`demo` 走固定样例，`model` 走 LangGraph 的 `StateGraph`，生产 UI 固定用 `react`。`react` 再按 `tier` 分：`chat` 交给 `runChat`，`fast` / `deep` 交给 `runReAct`。档位由 `src/lib/routing.ts` 的 `resolveTier(prompt, hasVersion, profile)` 决定，是一组本地正则与关键词规则，零模型调用；用户在界面上选的「自动 / 快速 / 深度」和解析结果一起在 `createRun` 的事务里写进 `run_tier` 表，Worker 之后只认这份快照，改界面选项不会影响已排队的任务。没有版本的项目一律按 `deep` 处理。

`chat` 只发一轮 `{system, prompt}`，不注入工作区上下文、不准备虚拟文件、不调用工具、不编译、不建版本，写一条助手回复到 `messages` 表就结束。`fast` 给 6 步、把思考强度覆写成 `none`、动作表里去掉 `observe_runtime`，提示词要求复用现有文件、一步到位。`deep` 给 16 步、保留用户配置的思考强度、允许读取运行态观察。两种档位的输出预算也不同：fast 在 DeepSeek 下 16384 tokens，deep 开思考时 65536。单次任务的模型调用上限由 `reserveModelCall` 卡住，`react` 是 32 次（16 步 × 每步最多一次截断扩容重试），`model` 是 24 次。

ReAct 循环只有一个工具 `react_step`，参数固定为 `thought`、`action`、`action_input`、`final`。`thought` 是一句给用户看的行动理由；`action` 从九个动作里选：`load_skill`、`plan`、`list_files`、`read_files`、`write_files`、`delete_files`、`build_preview`、`observe_runtime`、`commit`；`action_input` 是动作的参数。平台执行动作后，把结果作为一条 `tool` 消息追加回对话，并发四类事件进时间线：`react.thought`、`react.action`、`tool.started` / `tool.completed`、`react.observation`；commit 成功时额外写 `react.final`、`version.created`、`run.status`。每步只处理一个工具调用，带 `tool_calls` 的助手消息后面一定紧跟对应的工具回执，包括参数解析失败的分支。

规划参数的约束放在工具定义里。`plan` 的结构（`title`、`summary`、`checks`、`contract`）、`contract` 的嵌套形式（集合名 → 字段名 → `{type, required, default?}`）、集合名与字段名规则（小写字母开头、最长 40 字符、不能用 `id` / `revision`）、最多 8 个集合 / 每集合 20 字段，都写进了 `react_step.parameters` 和 system prompt，附一个最小合法示例。运行时仍用 `planSchema.strict()` 和 `contractSchema` 再校验一次，`compatibleContract` 会拒绝删集合、改字段类型或收紧已有字段。参数不合规时，失败回执不再塞整段 Zod 错误，而是压成「哪个字段错 / 期望什么 / 一个可照抄的示例」，模型下一步就能改对。commit 之前必须已经 plan 过、并且在最新文件上通过 `build_preview`，否则动作直接被拒。

工具只操作虚拟项目里的文件：`validateFiles` 限制总文件数 12 个、单文件 100000 字符，源码里只允许依赖 `react`、`@app/data` 和相对路径，禁止 `localStorage`、`fetch`、动态 import 和任意 npm 包。`buildPreview` 用 TypeScript 编译器做语义检查，再用 esbuild 打包成 js / css，产出 `{types, build, business: 'not_tested'}` 的校验报告；业务验收没做自动化，所以报告里明确写着 `not_tested`，验收步骤留给体验路径里的人去点。

模型调用统一走 `model-client.ts`。它按配置区分 Chat Completions 和 Responses 两种协议，处理流式增量、tool call 拼接、usage 统计和输出截断重试，把上游 HTTP 错误分成鉴权、模型不存在、限流、参数不支持几类。内置模型开了轻量思考，DeepSeek 在这种模式下不接受强制具名 `tool_choice`，适配层会改成 `auto`，并要求历史轮次完整回传 `reasoning_content`；这两处是上线时按接口实际返回修掉的。自配模型的密钥在服务端用 AES-256-GCM 加密，浏览器拿不到明文。

预览由 `Preview` 组件渲染一个 `src="/runner"` 的不透明来源 iframe。runner 的 CSP 是 `sandbox allow-scripts allow-forms` 加 `default-src 'none'`，脚本只能来自内联 bootstrap 的 SHA-256 和 blob，禁止联网。宿主通过 `MessageChannel` 把打包后的 js / css 传给 iframe，应用里的 `@app/data` 调用经同一个 port 回到宿主 API；iframe 内的 `ready` / `error` 和可见文本摘要、交互节点数会作为 `runtime.observation` 写回事件表，供 `observe_runtime` 读取。

## 5 数据怎么存

Web 和 Worker 共用同一个 SQLite 文件（路径由 `DATABASE_PATH` 指定，线上挂在持久卷）。所有状态都在这一个库里，没有引入第二个存储。

表按用途分成几组。`sessions` 存会话 id 与 token 的 SHA-256、过期时间；`workspaces`、`project_folders`、`project_locations` 存空间和文件夹归属；`projects` 存标题、当前 head 版本与当前数据契约。任务和过程在 `runs`（prompt、mode、status、base、fence、lease、cancel、calls、seq、files、plan、error）、`run_events`（按 `run_id + seq` 主键，存事件类型和 payload）、`messages`（对话消息）、`run_tier`（档位快照）、`run_skill_snapshots`、`run_attachment_snapshots`、`run_model_settings`。产物在 `versions`（parent、run_id、files、artifact、contract、report）。业务数据在 `app_records`。配置类还有 `model_settings`、`imported_skills`、`attachments`、`model_probes`。

隔离靠 `owner` 字段：`projects.owner` 外键指向 `sessions.id`，所有查询都带 owner 条件，跨会话读不到别人的项目。当前是匿名浏览器会话，Cookie 里是 `builder_session` token，服务端只存它的哈希；清掉 Cookie 就找不回原来的项目，这是已知的边界。

任务的并发控制写在 `runs` 表里：Worker 取任务时 `fence + 1` 并给 `lease` 加 30 秒，之后每 5 秒按 fence 续租；用户点取消写 `cancel = 1`，下一次心跳就停。`checkpoint()` 把当前虚拟文件和 plan 写回 `runs.files` / `runs.plan`，写之前也校验 fence，避免旧 Worker 覆盖新状态。SSE 端点按 `seq` 增量推事件并带心跳，断线后带 cursor 重连就能补上漏掉的部分。`run_events` 同时是时间线的数据来源。

草稿和版本分开：`runs.files` 是任务进行中的草稿，`versions.files` 是提交后的快照。一次 commit 会往 `versions` 插一行（含 artifact、contract、校验报告），再把 `projects.head` 指过去。历史版本只读；「恢复」不是删除新版本，而是用旧版本的文件再插一行新版本并改 head，所以恢复只换代码，不动 `app_records`。

生成应用的数据走 `app_records(id, project_id, collection, data, revision, created)`，`data` 是 JSON。字段和集合由 `contract` 声明，`validateData` 按它校验写入：未声明的字段直接拒绝，类型、必填、默认值、字符串长度都在这里卡住。应用代码里 `import {appData} from "@app/data"` 这个虚拟模块提供 `list / create / update / remove`，调用经 iframe 的 MessagePort 到宿主的 `/api/projects/:id/data`；`update` 和 `remove` 必须带上记录的 `revision`，SQL 里带 `AND revision=?`，不匹配就返回 409「记录已变化，请刷新后重试」。单项目最多 500 条记录，列表最多返回 500 条。

密钥分两处。内置模型的 API Key 只放在服务器权限 0600 的运行环境文件里，不进源码、镜像或浏览器。用户自配的模型连接存在 `model_settings.cipher`，用 AES-256-GCM 加密，密钥文件单独存放且权限 0600，加密时把 owner 作为 AAD；每个任务在创建时再快照一份到 `run_model_settings.cipher`（AAD 是 run id），任务完成后置为 NULL。调用预算按 `runs.calls` 求和统计，条件是 `created` 不早于 UTC 当日零点；线上全局 200 次/日、内置单会话 40 次/日，失败请求也计入。

## 6 几个关键取舍

每个版本都要先过 TypeScript 语义检查和 esbuild 打包，通过才保存。这会多花几十秒。模型偶尔写出不完整代码时，界面明确显示失败和重试，而不是展示一个刷新后报错的页面。编译通过不等于业务验收通过，所以校验报告里仍保留 `business: not_tested`，把验收步骤写在体验路径里，让人去点。

存储用单机 SQLite。评审要的是一个能打开、能复现的东西，单机数据库加持久卷就够了，引入 PostgreSQL 会多出部署和备份的组件。代价是它不适合多机共享和无持久卷的 Serverless。

编排用固定动作表的单循环。ReAct 让每一步都显式、可回放，动作范围、步数和工具权限都能卡住；多 Agent 并行演示起来更热闹，失败时很难说清是哪一步走偏。早期版本用的 LangGraph 分段图没有删掉，留作回归测试对照，也方便比较两种编排在同一种需求上的表现。

上线前踩过两个接口兼容问题，都补在适配层。内置模型开了轻量思考，而思考模式不接受「强制指定某个函数」的工具选择；适配层会在这种情况下改成自动选择工具，ReAct 侧再限制单步只处理一个动作。另一个是模型一轮返回多个工具调用时，历史里只回了一个工具回执会被接口判为不合法，于是每一步只保留一个动作，并保证带工具调用的消息后面一定紧跟对应回执。这两处都不是产品功能，少了它们，线上第一次迭代就会直接失败。

部署链路按这台机器的实际带宽改过。最初的链路是 GitHub Actions 构建镜像推到 GHCR、服务器拉镜像更新。实测这台服务器从 GHCR 拉层只有约 34 KB/s，一个镜像要拖很久；而源码包只有 246 KB。于是改成：push 到 main 后，Actions 仍做类型检查、93 项测试、构建和镜像归档，服务器每两分钟比对一次 commit，有变化就拉同一份源码在本地构建镜像、重建 Web 和 Worker，健康检查通过才记录 SHA，失败自动回到上一版镜像。跨境拉取偶发挂起，远端检查也加了重试和更长的超时。

内置模型费用。让每人自己填 Key 最省事，但评委点开就得先去找密钥。我用了自己一个额度很小的测试 Key，配上日调用上限，评审打开链接就能用。访问入口没有设口令，任何人都能触发模型调用，所以预算上限留在服务端。密钥只存在服务器权限 0600 的运行环境文件里，不进源码、镜像或浏览器。ReAct 每步都要调用一次模型，所以预算从最初的 30 次/日、12 次/会话调到 80 次/日、25 次/会话，公开访问后又调到 200 次/日、40 次/会话。单次生成最多 16 步，预算被测试或陌生人用完时，评审当天也会打不开，这个上限要按实际访问量调整。

规划参数的结构写进工具定义和提示词，运行时校验保留作第二道防线。早期 ReAct 把 `action_input` 声明成自由对象，`plan` 的字段结构只存在于服务端 `planSchema.strict()` 里，模型只能猜：把 `contract` 写成数组、自己加 `dataSource/fields`、键名不合规，失败回执又把一整坨 `ZodError.message` 灌回去，弱模型于是写探针文件试探 SDK 结构，把步数和当天额度耗光。现在工具参数里带嵌套结构、键名规则和最小合法示例，失败回执改成「哪个字段错 / 期望什么 / 一个可照抄的示例」。没有拆成「一个动作一个工具」，是为了维持 DeepSeek 思考模式下强制具名 `tool_choice` 的兼容与既有事件时间线。非 strict 的 function parameters 终究是提示性约束，动态键名的 `contract` 也用不了 strict structured outputs，所以不宣称「生成时绝不会违规」，只把代价压到一步就能改对。

问候走轻量回复。一句问候原本也会走完整的 plan → 写文件 → 构建 → 提交，用掉十几次模型调用。现在按输入强弱分档：路由不调用模型，结果随 Run 快照固定；拿不准的时候回退到完整构建，避免把真实需求当成闲聊。

## 7 做到哪一步

已经能用的：真实模型生成、显式 Thought/Action/Observation 时间线与动作回执、可交互预览、业务数据持久化和刷新保持；继续对话迭代、草稿与版本分离、版本历史与恢复；运行态观察回灌、工具记录、模型用量、SSE 断线重放与取消；源码查看、桌面与手机预览、空间与文件夹；内置/自配模型（Chat / Responses、思考强度、显式视觉输入）、Skills 目录与按需加载、图片与文档附件、连接器配置界面；意图路由分档（问候轻量回复 / 小改动快速 / 复杂新建深度）、plan 约束前移到工具定义；线上 HTTPS、私有模型配置、调用预算、GitHub 源码推送与自动部署。自配密钥在服务端用 AES-256-GCM 加密保存，不回传浏览器。

还没有的，也说清楚：没有账号体系，项目按匿名浏览器会话隔离，清掉 Cookie 就找不回来；没有为每个生成应用发布独立公网链接，也没有应用内导出；不支持任意 npm 依赖、自定义后端、登录和支付，生成源码有文件数上限；扫描 PDF 的 OCR、SVG、ZIP 和文档内嵌图片还没处理，上传的图片是参考图，不会自动变成应用里的静态资源；预览沙箱是 iframe + CSP 的隔离，不是 CPU/内存级的恶意代码沙箱，也没有做完远程 MCP 权限与公开多租户的完整安全审计。日调用次数限制是次数，不是金额硬上限。

事件流能还原单次生成里发生了什么，但还没有跨请求的统一 Trace ID、埋点和集中日志；Anthropic、Ollama 这类需要公网 HTTPS 兼容网关，不等于原生协议或直接连本机服务。

## 8 验证情况

本机 `pnpm typecheck` 通过、93 项单元测试全过；最近一次代码提交 `0db7534` 的 GitHub Actions `CI + Image #9` 为 `success`，远端依次完成冻结锁文件安装、类型检查、93 项测试、生产构建与镜像构建。本地另跑了新增的档位选择器浏览器用例：默认「自动」、可切到「快速/深度」、刷新后 sessionStorage 保留，且 `profile` 随项目与任务两次请求下发，通过。

线上真实供应商（`deepseek-flash`）在部署生效后跑了三条路径，合计 22 次模型调用，全部 `completed`：问候「你好」走 chat，1 次调用、无工具/无工作区/无版本、只写一条助手回复；「极简待办清单」走 deep，16 次调用、plan 有 1 次参数不合规，靠回灌的可操作示例在下一步改对，没有写探针文件耗尽步数，最终 1 个已保存版本；在同一项目上「把页面标题改成蓝色」走 fast，5 次调用、不读运行态观察、新增版本且原数据未清。另用 demo 项目零模型费用复验数据层：创建一条记录、列表读回 1 条、重新拉取项目后版本仍在，SSE 端点返回 `text/event-stream` 且首块即含 `data:`。自动部署也用真实 push 验证：服务器在数分钟内比对到新 commit 并重建 Web 与 Worker，线上接口从拒绝 `profile` 变为接受，数据库、既有版本和密钥都没动。仓库里只有无密钥的 `.env.example`，`.env*`、数据库和测试产物都被排除。图 1–4 是 11 月 30 日在当前线上实例截取的，图 4 里已有四条真实写入的业务记录。

需要说清的是：历史浏览器 18 项回归没有在最新版全部重跑——在临时生产实例上跑了开头若干项（可见的前 4 项 3 通过 1 失败），失败项「任务 CRUD」从错误详情看是模型名 mock 被本地真实模型配置覆盖，属于测试夹具问题；在原有 3100 本地环境的旧版本上同样未通过，佐证不是本次改动引入的回归，因此没有作为上线门槛。线上真实生成也只覆盖待办清单、计数器这类代表性需求，不代表任意一句需求生成的应用都经过业务和视觉验收。

## 9 如果继续做

目前线上能看的只有容器日志和单条运行的时间线。一次生成会经过前端、API、Worker 和几次模型调用，这几段之间没有一个共同的编号；有人报「生成到一半停了」，我只能按时间和提示词去猜是哪一次。项目也绑在匿名浏览器会话上，清掉 Cookie 就找不到对应的操作记录。所以下面这几项先从身份和日志做起。

**登录与会话恢复**：把匿名 Cookie 换成可恢复的用户身份，之后才有 user id 可以做追溯和权限。**全链路 Trace ID**：前端埋点时带上，贯穿 API、Worker、每次模型调用和 `run_events`，报障时按编号就能还原整条链路。有了编号再把结构化事件和腾讯云 CLS 集中日志接上，偶发错误才检索得到。同期把代表性需求的业务/视觉验收清单和一次完整安全审计做完。

Trace ID 打通后接 **Langfuse**，把每次生成的 prompt、工具调用、token、耗时和失败原因记下来，成本和质量才有数据可看。同一阶段做**连接器 OAuth2**：现在连接器只能自己填 token，接了登录和密钥托管才能授权第三方、自动刷新并收住 scope。另外补备份恢复演练、队列监控和金额级费用上限。

**告警和通知**放在这些数据之后。容器层盯 Web / Worker 健康检查失败、异常重启、OOM、镜像构建失败和自动部署回滚；模型层盯接口 4xx/5xx、429 限流、当日预算触顶、单次任务步数或调用数异常、输出截断率、生成延迟与 token 成本突增、工具循环失败率。规则分级：P0 立即推送，P1 按小时汇总，恢复后再补一条，避免一次故障刷屏。通道用企业微信机器人 webhook，只发「哪条规则、哪个 trace、影响什么、去哪里看」；日志留在 CLS，完整轨迹留在 Langfuse，群消息里不放原始数据。值班轮换和复盘再往后排。

**对外提供 MCP 服务**最后做。把项目、生成、版本能力开放给外部 Agent 之前，得先有身份、配额和审计，否则权限边界不好收；真做的时候先只开放只读工具和限流，写操作以后再说。拆独立生成/解析进程、加硬资源配额、评估数据库扩容，都等有真实负载再定。生成应用独立发布、源码导出、元素选择编辑目前都还没做。

## 10 结语

没有照着 Atoms 的界面做这个 Demo。时间主要花在让链接打开就能用：不用注册、不用填密钥，输入一句话能拿到能点、能存数据、能看代码、能回溯版本的应用。每一步怎么发生的、哪里还没做完，都写在前面几节。

---

说明：开发过程使用 AI 编码助手，实现与取舍由本人审查并负责；本文不虚构开发时长、账单或评审结果。本地复现见 `README.md`（Node.js 24+、pnpm，Web 与 Worker 共用同一 SQLite）。题面要求笔试内容不对外传播，笔试副本仅定向发送给对接 HR；在线 Demo 与 GitHub 仓库可访问，仓库不含原题全文、密钥或 HR 联系方式。
