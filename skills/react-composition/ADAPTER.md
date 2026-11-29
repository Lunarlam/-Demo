# Forma runtime adapter — React Composition Patterns
本文件是基于上游 SKILL.md、AGENTS.md 与 rules 的适配摘要，仅本文件进入上下文。

- App.tsx 是入口与页面装配，不是所有业务实现的容器。按职责组织 components/、hooks/、lib/、types/；仅在确有职责时创建文件。
- 将独立区域（表单、任务列表、统计摘要、过滤栏）拆为具名组件，使用明确类型 props。页面组合组件，组件不复制业务状态。
- 共享的数据读写放在一个业务 hook 中，组件接收数据与动作；仅服务一个局部输入的状态仍留在组件内。
- 简单应用优先 props 与 children，不为两三个组件引入 Context、通用依赖注入层或组件工厂。只有多个远隔区域实际共享状态时才使用 Provider。
- 避免用多个 boolean props 形成复杂模式组合；实际存在不同结构时使用清晰的组件变体。用 children 组合静态结构，只有确需向子组件提供数据时才使用 render props。
- 派生值直接从数据计算，不用 useEffect 同步派生状态；保留必要的数据加载 Effect、取消/存活检查与错误处理。
- 类型与纯格式化函数放 types/ 与 lib/，不要重复声明，不要创建仅转发的空组件或 barrel 文件凑数量。
- 使用当前项目 React API，ref 可作为 prop；不引入 React Native、Zustand 或其他依赖。useContext 仍可用，不把上游偏好误当弃用规则。
- 典型 CRUD 应用建议 5–9 个有职责的文件；极简单页面可更少。总文件硬限制仍12个；保留业务数据与版本兼容。
