# Forma runtime adapter — Fixing Accessibility
本文件基于上游 SKILL.md 的适配摘要，仅本文件进入上下文。

- 交互使用原生 button、a、input、select、textarea；列表用 ul/ol，数据表有 th。每个输入都有可见 label，图标按钮有 aria-label，装饰SVG aria-hidden。
- 所有操作可用键盘，保持 :focus-visible 清晰且有对比；不使用正值 tabindex，不删焦点环，不把 div 当按钮。
- 展开按钮标注 aria-expanded/aria-controls；优先 details/summary，非必要不手造复杂菜单。
- 必填使用 required，校验错误关联 aria-describedby/aria-invalid；重要错误用 role=alert或aria-live，加载有 status或aria-busy。禁用动作旁解释原因。
- 如确需弹窗，用原生 dialog.showModal()、标题关联、初始焦点、form method=dialog关闭；让浏览器处理焦点约束、Escape与返回焦点，不使用alert/confirm/prompt。
- 文本与背景有足够对比，状态不只靠颜色；点击区域尽量不小于44px，移动屏幕可读。
- 图片alt表达内容或为空；不自动有声播放；尊重prefers-reduced-motion。无图片资源时不创建坏链图片。
- 仅对当前应用作有必要的修正，不声称经过WCAG认证或真实辅助技术测试。
