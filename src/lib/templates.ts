import {taskBoardBrief, taskBoardDarkBrief} from './app-design';

export type TemplatePreviewKind = 'tailadmin' | 'flowbite' | 'portfolio' | 'tasks' | 'ledger' | 'tasks-dark' | 'signup' | 'habits' | 'game';

export interface Template {
  id: string;
  title: string;
  desc: string;
  tag: string;
  source: string;
  sourceUrl?: string;
  prompt: string;
  preview: TemplatePreviewKind;
}

const ledgerBrief = '做一个轻量记账应用，支持添加支出、总额统计、删除，数据刷新后保留。设计像简洁账本：暖白底、墨色文字、少量绿色强调，总支出清晰、金额右对齐且等宽数字，录入和记录列表为主，不生成无数据图表或巨大统计卡。完善状态、表单标签与手机布局，组件、数据逻辑与类型按职责组织。';

const dashboardBrief = '做一个数据工作台，参考 TailAdmin 免费版的信息层级，但不使用品牌名或外部依赖。包含左侧导航、顶部搜索、四个关键指标、蓝色柱状趋势图、最近订单列表。采用浅灰底 #F7F8FC、白色表面 #FFFFFF、正文 #252B3B、次要文字 #8A92A6、蓝色强调 #465FFF；正文14px，内容最大宽度1180px，卡片16px圆角与细边框。趋势图用内联SVG，只在有示例数据时绘制。订单通过 @app/data 持久化，提供简洁的新增订单表单。移动端侧栏折叠、指标卡两列、订单列表可横向滚动。完善空状态、加载、错误、键盘焦点及320/390px布局，组件与数据逻辑按职责拆分。';

const customerBrief = '做一个客户销售工作台，参考 Flowbite Admin Dashboard 的销售概览布局，但不使用品牌名或外部依赖。包含主销售趋势卡、热门客户列表、三个关键指标卡和时间范围筛选。采用浅灰底 #F9FAFB、白色表面、墨色正文 #111827、蓝紫强调 #7E3AF2；主卡占两列宽，右侧为客户列表，底部为紧凑指标行。趋势图用内联SVG，金额使用等宽数字，列表头像用彩色首字母而不是外链图片。客户与销售记录通过 @app/data 持久化，并提供新增客户表单。移动端单列、图表自适应、列表不溢出。完善空状态、加载、错误、键盘焦点及320/390px布局，组件与数据逻辑按职责拆分。';

const portfolioBrief = '做一个个人作品集页面，参考 Creative Tim David AI profile-card 的白底细边框卡片结构，但不使用品牌名、外链图片或外部依赖。左侧为个人资料卡：几何色块头像、姓名、职位、三个图标链接；右侧为作品网格、分类筛选与详情展开。采用暖白底 #FAFAF9、白色卡片 #FFFFFF、石色边框 #E7E5E4、墨色文字 #292524、单一赭色强调 #B45309；标题22px、正文14px，留白充足，圆角8px。作品分类与详情使用本地状态，示例作品可作为源码内静态数据，不引入CMS或登录。完善空状态、键盘焦点和手机布局，组件、数据与类型按职责组织。';

export const templates: Template[] = [
  {
    id: 'tailadmin-dashboard',
    title: 'TailAdmin 数据工作台',
    desc: '侧栏、指标卡与蓝色趋势图的经典信息层级',
    tag: '仪表盘 · 开源参考',
    source: 'TailAdmin 免费版 · MIT',
    sourceUrl: 'https://github.com/TailAdmin/free-react-tailwind-admin-dashboard',
    prompt: dashboardBrief,
    preview: 'tailadmin',
  },
  {
    id: 'flowbite-customers',
    title: 'Flowbite 客户工作台',
    desc: '销售总览、客户列表和紧凑指标的轻量后台',
    tag: '客户 · 开源参考',
    source: 'Flowbite Admin · MIT',
    sourceUrl: 'https://github.com/themesberg/flowbite-admin-dashboard',
    prompt: customerBrief,
    preview: 'flowbite',
  },
  {
    id: 'david-ai-portfolio',
    title: 'David AI 个人名片',
    desc: '暖白底、细边框资料卡与克制作品网格',
    tag: '作品集 · 开源参考',
    source: 'Creative Tim · MIT',
    sourceUrl: 'https://github.com/creativetimofficial/david-ai',
    prompt: portfolioBrief,
    preview: 'portfolio',
  },
  {
    id: 'linear-tasks',
    title: 'Linear 风格任务看板',
    desc: '暖白工作台，让每个目标都有下一步',
    tag: '看板 · Forma 内置',
    source: 'Forma 内置 · 任务工具',
    prompt: taskBoardBrief,
    preview: 'tasks',
  },
  {
    id: 'light-ledger',
    title: '轻量记账',
    desc: '给日常支出一个清晰、安静的家',
    tag: '账本 · Forma 内置',
    source: 'Forma 内置 · 表单统计',
    prompt: ledgerBrief,
    preview: 'ledger',
  },
  {
    id: 'dark-tasks',
    title: '深色任务板',
    desc: '在炭灰界面中安排今天，薄荷色只用于关键操作',
    tag: '深色 · Forma 内置',
    source: 'Forma 内置 · 深色看板',
    prompt: taskBoardDarkBrief,
    preview: 'tasks-dark',
  },
];

export const templateCredits = [
  {name: 'TailAdmin Free React Dashboard', copyright: 'Copyright (c) 2023 TailAdmin', url: 'https://github.com/TailAdmin/free-react-tailwind-admin-dashboard/blob/main/LICENSE.md'},
  {name: 'Flowbite Admin Dashboard', copyright: 'Copyright (c) 2023 Bergside Inc.', url: 'https://github.com/themesberg/flowbite-admin-dashboard/blob/main/LICENSE'},
  {name: 'David AI by Creative Tim', copyright: 'Copyright (c) 2020-2025 Creative Tim', url: 'https://github.com/creativetimofficial/david-ai/blob/main/LICENSE.md'},
];

export const templateLicenseText = `MIT License

Copyright (c) 2023 TailAdmin
Copyright (c) 2023 Bergside Inc.
Copyright (c) 2020-2025 Creative Tim (https://www.creative-tim.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
