# Ponytail 安全审计报告

## 执行摘要
- 日期：2026-11-29；修订：ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10。
- 对象：本目录 SKILL.md、LICENSE、ADAPTER.md、SOURCE.json。完整阅读原文及适配文档，核对上游 package.json 的插件入口，但不安装包。SKILL.md 无关联脚本或外部文档依赖。
- 问题总数：0；P0：0；P1：0；静态供应链执行边界评分100/100，等级P2。不代表整个上游插件仓库、未来版本或生成代码的安全认证。

## P0 阻断级风险
未发现下载并执行、敏感信息读取并外传、自动破坏性命令或隐蔽危险操作。

## P1 需关注风险
本次接入不包含全局安装、未知包依赖或异常元数据。上游的全会话持续模式与分级命令不适用于 Forma，已剔除；不安装其 hooks、运行时插件、卸载脚本或基准工具。

## 详细检查结果
1. 完整阅读：SKILL.md 1–57 行及全部许可；适配指引保留最小完整变更、复用、责任边界与必要验证。
2. 命令/静默执行：grep 仅命中 SKILL.md:38，`grep every caller` 是只读代码定位建议，适配为 list_files/read_files；curl/wget/shell/eval/exec/静默/后台/输出重定向无命中，不自动执行命令。
3. 敏感路径：系统目录、用户凭据目录、.env、密码与令牌读取无命中。SOURCE.json 的仓库地址为来源信息，不触发网络访问。
4. 网络及混淆：SKILL.md/许可无 URL、Base64 载荷、动态网络参数或编码执行。来源修订与SHA-256为固定完整性标识，非载荷。
5. 文件操作：SKILL.md:5 `one read`、:19 `Before you write`、:21 `Read the task`、:35 `Deletion beats addition`、:39 `move or merge` 和 LICENSE:8 `copy, modify, merge` 均为文字指导或许可，没有宿主文件读写程序。适配仅允许任务虚拟源码修改，保留数据与版本。
6. 提权：无sudo/chmod/chown等；SKILL.md:38 `root cause` 是“根因”，不是 root 权限操作。
7. 安装：无pip/npm全局安装、第三方镜像或自动依赖获取；只复制固定文档和许可，不运行包管理器或上游代码。
8. 元数据：name=ponytail；description 少于500字符，无重复占位；license=MIT并保留真实许可；argument-hint 仅上游文本，不作为平台命令。
9. 行为一致性：原文是避免过度工程的文档型指引。适配去掉会话模式、命令等级和家用组件优先于原生的笼统偏好；用户需求、安全、无障碍与结构化生成优先。
10. 风险定级：P2；上述命中不存在自动危险操作组合。
11. 使用建议：仅加载经固定哈希校验的 ADAPTER.md，并创建任务级全文快照；升级前重做审查。Skills 不扩大权限，不替代业务验收，不保证生成性能或视觉质量。
