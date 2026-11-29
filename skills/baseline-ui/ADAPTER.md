# Forma runtime adapter — Baseline UI
本文件基于上游 SKILL.md；上游 Tailwind、motion、cn 和第三方组件库要求不适用于 Forma 的固定依赖，改用原生HTML、React与普通CSS。仅本文件进入上下文。

- 以内容层次、间距、排版改善界面，不用大量卡片和装饰遮盖信息。每个视图最多一个主要强调色；用户明确要求的色调优先。
- 定义统一 CSS tokens，4/8px节奏、紧凑工具栏、相同操作一致尺寸；统计数字用 font-variant-numeric: tabular-nums。
- 标题可用 text-wrap: balance，正文正常可读。不要用大范围字距或全大写英文装饰小工具。
- button/input/select/label 使用原生语义，图标按钮有名字；不重建键盘与焦点管理。无需装 Radix、Base UI、Tailwind 或 motion。
- 加载、空状态、错误、提交中和禁用状态明确；错误在发生操作旁显示。空状态只突出一个清晰动作，允许用户粘贴输入。
- 390px移动端表单、列表和工具栏重排；需要视口高度时用 min-height:100dvh；固定操作区考虑 env(safe-area-inset-bottom)。
- 不默认加动画、渐变和发光；若用户要求动画，优先 transform/opacity、约150–200ms并尊重 prefers-reduced-motion，不做大面积 blur 动画。
- 避免布局溢出、无意义阴影、每块同样大圆角；使用边框、表面与留白表达真实层级。
