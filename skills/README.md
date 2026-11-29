# Forma Skills

五个 GitHub 文档型 Skills：frontend-design（Anthropic，Apache-2.0）、react-composition（Vercel，MIT）、baseline-ui 与 accessibility（ibelick/ui-skills，MIT）、ponytail（DietrichGebert，MIT；界面名“双马尾 · Ponytail”）。各目录 SOURCE.json 记录固定提交、上游路径和原文 SHA-256。原文保持不变，ADAPTER.md 明确标注为本平台适配摘要。

运行时仅加载经过审查的 ADAPTER.md，不执行 Skills 脚本，不在线下载安装依赖。固定React/CSS运行环境不支持上游 Tailwind、motion、第三方组件库或外部字体要求；这些已显式适配，不是把上游全文直接拼进提示词。

## 安全审计（2026-11-29）

- 审计范围：四个目录的全部原文、Vercel AGENTS.md/规则/元数据及许可；不含下载仓库的无关根目录开发工具。
- P0：0；P1：0。按文档型 Skills 的供应链执行边界评为 P2，静态审查评分100/100，不代表未来上游版本或生成应用经过完整安全审计。
- 命令执行、静默执行、敏感路径/凭证访问、文件删除/系统写入、提权、全局安装：均无命中。
- 网络引用：frontend-design/LICENSE.txt:4 的 Apache 许可；react-composition/metadata.json:7–9、AGENTS.md:944–946 的 React 官方文档；rules/_template.md:24 的占位示例链接；baseline-ui/SKILL.md:33 的 Base UI 文档。均为文字参考，不会自动访问，不带动态参数。
- 没有可执行程序、Base64载荷、混淆代码、外传机制。所有文件为Markdown、JSON、文本许可。
- name/description 正常，license非恶意占位；Vercel规则模板中的Rule Title Here是文档写作模板，不是Skills入口元数据。
- 描述与正文一致。baseline-ui 的技术栈偏好与平台不兼容已在ADAPTER.md明确剔除；无库迁移、安装或外部资源权限扩张。
- 使用建议：仅将固定本地适配指引作为设计与工程参考，系统安全规则、用户功能要求与工具白名单优先。升级前重做审查和哈希；不要把凭据写入 Skills。

五个 ADAPTER.md 是有界、人工审查后的内容，不静默截短。Ponytail 固定修订的审查细节见 ponytail/REVIEW.md；仅保留最小完整实现的工程原则，不启用上游会话模式、hooks、安装和分级命令。

新任务保存目录、来源、内容哈希、全文及指定项。默认只向模型提供目录元数据，由 Planner/Builder 通过 load_skill 按需读取；用户点选的项直接指定加载。升级或新增导入不改变已创建任务，旧版快照保持原选择。用户导入的 SKILL.md 单独按会话保存且标记未审查，不属于上述内置审计结论；正文作为低信任任务/工具数据，不放进系统规则。
