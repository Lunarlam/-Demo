import type {ReactNode} from 'react';
import type {TemplatePreviewKind} from '../lib/templates';

const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif";

function Frame({kind, label, bg, border, children}: {kind: TemplatePreviewKind; label: string; bg: string; border: string; children: ReactNode}) {
  return <svg viewBox="0 0 800 500" width="800" height="500" role="img" aria-label={label} className="template-preview-art" data-template-preview={kind} preserveAspectRatio="xMidYMid slice">
    <title>{label}</title>
    <defs><clipPath id={`clip-${kind}`}><rect width="800" height="500" rx="18"/></clipPath></defs>
    <rect width="800" height="500" rx="18" fill={bg}/>
    <g clipPath={`url(#clip-${kind})`} fontFamily={FONT}>{children}</g>
    <rect x=".5" y=".5" width="799" height="499" rx="17.5" fill="none" stroke={border} strokeWidth="1"/>
  </svg>;
}

function TailAdminPreview({label}: {label: string}) {
  const nav = ['概览', '订单', '客户', '分析', '设置'];
  const kpis = [['总销售额', '¥128,430', '+12.5%'], ['新增订单', '1,284', '+8.2%'], ['活跃客户', '842', '+5.1%'], ['完成率', '92.4%', '+2.4%']];
  const bars = [48, 72, 58, 88, 66, 96, 78];
  const customers = [['林澈', '¥12,480'], ['许安', '¥9,230'], ['周岚', '¥7,860'], ['陈屿', '¥6,410']];
  return <Frame kind="tailadmin" label={label} bg="#F7F8FC" border="#E6E9F2">
    <defs><linearGradient id="ta-bar" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="#7592FF"/><stop offset="100%" stopColor="#465FFF"/></linearGradient></defs>
    <rect x="0" y="0" width="168" height="500" fill="#FFFFFF"/>
    <line x1="168" y1="0" x2="168" y2="500" stroke="#E9ECF3"/>
    <circle cx="28" cy="32" r="11" fill="#465FFF"/><text x="48" y="38" fontSize="17" fontWeight="700" fill="#1F2430">forma.</text>
    {nav.map((item, i) => <g key={item}><rect x="14" y="70" transform={`translate(0 ${i * 44})`} width="140" height="34" rx="8" fill={i === 0 ? '#EEF2FF' : 'transparent'}/><circle cx="31" cy="87" transform={`translate(0 ${i * 44})`} r="5" fill={i === 0 ? '#465FFF' : '#B9C0D0'}/><text x="50" y="92" transform={`translate(0 ${i * 44})`} fontSize="13" fontWeight={i === 0 ? 650 : 450} fill={i === 0 ? '#3448C5' : '#727A8C'}>{item}</text></g>)}
    <rect x="168" y="0" width="632" height="60" fill="#FFFFFF"/><line x1="168" y1="60" x2="800" y2="60" stroke="#E9ECF3"/>
    <rect x="194" y="16" width="250" height="28" rx="14" fill="#F7F8FC" stroke="#E9ECF3"/><circle cx="212" cy="30" r="5" fill="none" stroke="#98A1B3" strokeWidth="2"/><line x1="216" y1="34" x2="220" y2="38" stroke="#98A1B3" strokeWidth="2"/><text x="230" y="34" fontSize="12" fill="#98A1B3">搜索订单、客户…</text>
    <circle cx="760" cy="30" r="15" fill="#DDE3FF"/><text x="760" y="35" textAnchor="middle" fontSize="12" fontWeight="700" fill="#465FFF">F</text>
    <text x="194" y="96" fontSize="24" fontWeight="650" fill="#1F2430">数据概览</text><text x="194" y="120" fontSize="12" fill="#8A92A6">2026 年 11 月 · 最近 30 天</text>
    {kpis.map(([name, value, delta], i) => <g key={name}><rect x={194 + i * 148} y="140" width="138" height="74" rx="12" fill="#FFFFFF" stroke="#E9ECF3"/><text x={208 + i * 148} y="164" fontSize="11" fill="#8A92A6">{name}</text><text x={208 + i * 148} y="190" fontSize="17" fontWeight="700" fill="#252B3B">{value}</text><text x={208 + i * 148} y="207" fontSize="10" fontWeight="600" fill="#16A34A">{delta}</text></g>)}
    <rect x="194" y="230" width="374" height="240" rx="14" fill="#FFFFFF" stroke="#E9ECF3"/><text x="216" y="260" fontSize="15" fontWeight="650" fill="#252B3B">月度销售趋势</text><text x="216" y="280" fontSize="11" fill="#8A92A6">仅展示已有示例数据</text>
    <rect x="500" y="246" width="48" height="22" rx="11" fill="#F1F3F9"/><text x="524" y="261" textAnchor="middle" fontSize="10" fill="#6B7385">30 天</text>
    {[300, 335, 370, 405].map(y => <line key={y} x1="216" y1={y} x2="546" y2={y} stroke="#EEF1F6"/>)}
    {bars.map((height, i) => <g key={i}><rect x={220 + i * 48} y={405 - height} width="24" height={height} rx="6" fill="url(#ta-bar)"/><text x={232 + i * 48} y="430" textAnchor="middle" fontSize="10" fill="#98A1B3">{i + 5}月</text></g>)}
    <rect x="584" y="230" width="192" height="240" rx="14" fill="#FFFFFF" stroke="#E9ECF3"/><text x="604" y="260" fontSize="15" fontWeight="650" fill="#252B3B">最近订单</text>
    {customers.map(([name, amount], i) => <g key={name}><circle cx="616" cy={292 + i * 44} r="13" fill={i % 2 ? '#E8F4EE' : '#EEF2FF'}/><text x="616" y={296 + i * 44} textAnchor="middle" fontSize="10" fontWeight="700" fill={i % 2 ? '#16835B' : '#465FFF'}>{name[0]}</text><text x="638" y="290" transform={`translate(0 ${i * 44})`} fontSize="12" fontWeight="600" fill="#252B3B">{name}</text><text x="638" y="306" transform={`translate(0 ${i * 44})`} fontSize="10" fill="#8A92A6">已完成 · 刚刚</text><text x="758" y="298" transform={`translate(0 ${i * 44})`} textAnchor="end" fontSize="11" fontWeight="650" fill="#465FFF">{amount}</text>{i < 3 && <line x1="604" y1={318 + i * 44} x2="756" y2={318 + i * 44} stroke="#F0F2F6"/>}</g>)}
  </Frame>;
}

function FlowbitePreview({label}: {label: string}) {
  const nav = ['概览', '销售', '客户', '产品', '报表'];
  const customers = [['Neil Sims', '¥3,320'], ['Bonnie Green', '¥2,840'], ['Michael Gough', '¥2,105'], ['Leslie Livingston', '¥1,760']];
  const metrics = [['新增产品', '2,340'], ['用户', '4,208'], ['转化率', '18.6%']];
  return <Frame kind="flowbite" label={label} bg="#F9FAFB" border="#E5E7EB">
    <defs><linearGradient id="fb-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7E3AF2" stopOpacity=".20"/><stop offset="100%" stopColor="#7E3AF2" stopOpacity="0"/></linearGradient></defs>
    <rect x="0" y="0" width="168" height="500" fill="#111827"/>
    <rect x="18" y="22" width="18" height="18" rx="5" fill="#7E3AF2"/><text x="46" y="36" fontSize="16" fontWeight="700" fill="#FFFFFF">工作台</text>
    {nav.map((item, i) => <g key={item}><rect x="12" y="66" transform={`translate(0 ${i * 44})`} width="144" height="34" rx="7" fill={i === 0 ? '#1F2937' : 'transparent'}/><circle cx="30" cy="83" transform={`translate(0 ${i * 44})`} r="5" fill={i === 0 ? '#A78BFA' : '#6B7280'}/><text x="48" y="88" transform={`translate(0 ${i * 44})`} fontSize="13" fill={i === 0 ? '#F3F4F6' : '#9CA3AF'}>{item}</text></g>)}
    <rect x="168" y="0" width="632" height="58" fill="#FFFFFF"/><line x1="168" y1="58" x2="800" y2="58" stroke="#E5E7EB"/><text x="190" y="35" fontSize="12" fill="#6B7280">工作台 / 销售概览</text><rect x="650" y="14" width="128" height="30" rx="15" fill="#F3F4F6"/><text x="714" y="34" textAnchor="middle" fontSize="11" fill="#6B7280">最近 7 天</text>
    <text x="190" y="90" fontSize="23" fontWeight="650" fill="#111827">销售概览</text>
    <rect x="190" y="112" width="360" height="220" rx="12" fill="#FFFFFF" stroke="#E5E7EB"/><text x="212" y="140" fontSize="12" fill="#6B7280">本周销售额</text><text x="212" y="173" fontSize="27" fontWeight="700" fill="#111827">¥45,385</text><rect x="392" y="150" width="72" height="25" rx="12" fill="#ECFDF3"/><text x="428" y="167" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16A34A">↑ 12.5%</text>
    <path d="M212 282 C248 266 270 292 300 250 S350 230 380 242 S430 210 460 225 S510 195 530 205 L530 294 L212 294 Z" fill="url(#fb-area)"/><path d="M212 282 C248 266 270 292 300 250 S350 230 380 242 S430 210 460 225 S510 195 530 205" fill="none" stroke="#7E3AF2" strokeWidth="4" strokeLinecap="round"/><circle cx="530" cy="205" r="6" fill="#FFFFFF" stroke="#7E3AF2" strokeWidth="3"/><line x1="212" y1="306" x2="530" y2="306" stroke="#E5E7EB"/><text x="212" y="326" fontSize="10" fill="#9CA3AF">9月16日</text><text x="530" y="326" textAnchor="end" fontSize="10" fill="#9CA3AF">9月22日</text>
    <rect x="566" y="112" width="214" height="220" rx="12" fill="#FFFFFF" stroke="#E5E7EB"/><text x="586" y="140" fontSize="14" fontWeight="650" fill="#111827">热门客户</text><rect x="586" y="154" width="174" height="28" rx="7" fill="#F3F4F6"/><rect x="588" y="156" width="84" height="24" rx="6" fill="#FFFFFF"/><text x="630" y="172" textAnchor="middle" fontSize="10" fontWeight="650" fill="#7E3AF2">客户</text><text x="718" y="172" textAnchor="middle" fontSize="10" fill="#9CA3AF">商品</text>
    {customers.map(([name, amount], i) => <g key={name}><circle cx="600" cy={208 + i * 29} r="10" fill={i % 2 ? '#E0E7FF' : '#F3E8FF'}/><text x="600" y={212 + i * 29} textAnchor="middle" fontSize="9" fontWeight="700" fill="#6D28D9">{name[0]}</text><text x="618" y={212 + i * 29} fontSize="11" fontWeight="550" fill="#374151">{name}</text><text x="762" y={212 + i * 29} textAnchor="end" fontSize="11" fontWeight="650" fill="#111827">{amount}</text>{i < 3 && <line x1="586" y1={226 + i * 29} x2="762" y2={226 + i * 29} stroke="#F3F4F6"/>}</g>)}
    {metrics.map(([name, value], i) => <g key={name}><rect x={190 + i * 196} y="352" width="180" height="110" rx="12" fill="#FFFFFF" stroke="#E5E7EB"/><text x={210 + i * 196} y="380" fontSize="11" fill="#6B7280">{name}</text><text x={210 + i * 196} y="414" fontSize="24" fontWeight="700" fill="#111827">{value}</text><text x={210 + i * 196} y="440" fontSize="10" fill="#16A34A">较上月 ↑ 3.4%</text></g>)}
  </Frame>;
}

function PortfolioPreview({label}: {label: string}) {
  const projects = [['品牌识别', '#D9C7B8'], ['移动应用', '#C7D5D0'], ['编辑排版', '#E3D3BA'], ['数据叙事', '#CAC6DE']];
  return <Frame kind="portfolio" label={label} bg="#FAFAF9" border="#E7E5E4">
    <defs><linearGradient id="pf-cover" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2F3B45"/><stop offset="100%" stopColor="#A8835D"/></linearGradient></defs>
    <rect x="0" y="0" width="800" height="64" fill="#FFFFFF"/><line x1="0" y1="64" x2="800" y2="64" stroke="#E7E5E4"/><circle cx="42" cy="32" r="13" fill="#292524"/><text x="66" y="37" fontSize="14" fontWeight="700" letterSpacing="2" fill="#292524">STUDIO</text>
    {['作品', '关于', '随笔', '联系'].map((item, i) => <text key={item} x={560 + i * 58} y="37" fontSize="12" fill={i === 0 ? '#292524' : '#78716C'} fontWeight={i === 0 ? 650 : 450}>{item}</text>)}
    <rect x="72" y="92" width="240" height="360" rx="10" fill="#FFFFFF" stroke="#E7E5E4"/>
    <rect x="84" y="104" width="216" height="180" rx="7" fill="url(#pf-cover)"/><circle cx="192" cy="190" r="54" fill="#FFFFFF" opacity=".10"/><path d="M132 252 C168 196 206 226 258 162" fill="none" stroke="#F5F5F4" strokeWidth="8" opacity=".65" strokeLinecap="round"/><circle cx="258" cy="162" r="12" fill="#F5F5F4" opacity=".85"/>
    <text x="192" y="322" textAnchor="middle" fontSize="23" fontWeight="700" fill="#1C1917">Alex Andrew</text><text x="192" y="348" textAnchor="middle" fontSize="13" fill="#78716C">独立设计师 & 创意指导</text>
    {[0, 1, 2].map(i => <g key={i}><circle cx={158 + i * 34} cy="384" r="15" fill="#F5F5F4" stroke="#E7E5E4"/><circle cx={158 + i * 34} cy="384" r="4" fill="#A8A29E"/></g>)}
    <line x1="100" y1="414" x2="284" y2="414" stroke="#E7E5E4"/><text x="192" y="437" textAnchor="middle" fontSize="10" fill="#A8A29E">AVAILABLE FOR SELECT PROJECTS</text>
    <text x="344" y="124" fontSize="25" fontWeight="650" fill="#1C1917">Selected Work</text><text x="344" y="150" fontSize="12" fill="#78716C">以留白、秩序和细节组织每一件作品。</text>
    {['全部', '品牌', '数字产品', '排版'].map((item, i) => <g key={item}><rect x={344 + i * 76} y="166" width={i === 0 ? 50 : 62} height="26" rx="13" fill={i === 0 ? '#292524' : '#F5F5F4'} stroke={i === 0 ? '#292524' : '#E7E5E4'}/><text x={344 + i * 76 + (i === 0 ? 25 : 31)} y="183" textAnchor="middle" fontSize="10" fill={i === 0 ? '#FFFFFF' : '#78716C'}>{item}</text></g>)}
    {projects.map(([name, color], i) => {
      const x = 344 + (i % 2) * 200, y = 208 + Math.floor(i / 2) * 128;
      return <g key={name}><rect x={x} y={y} width="184" height="112" rx="8" fill="#FFFFFF" stroke="#E7E5E4"/><rect x={x + 8} y={y + 8} width="168" height="60" rx="5" fill={color}/><circle cx={x + 54} cy={y + 38} r="18" fill="#FFFFFF" opacity=".40"/><rect x={x + 90} y={y + 24} width="58" height="28" rx="4" fill="#FFFFFF" opacity=".35"/><text x={x + 10} y={y + 88} fontSize="12" fontWeight="650" fill="#292524">{name}</text><text x={x + 10} y={y + 103} fontSize="9" fill="#A8A29E">2026 · Case study</text></g>;
    })}
  </Frame>;
}

function TasksPreview({label}: {label: string}) {
  const tasks = [['整理季度目标与关键结果', '重要', '今天'], ['审阅新版组件规范', '普通', '今天'], ['完善客户访谈提纲', '重要', '明天'], ['检查移动端空状态', '普通', '周五'], ['归档上周设计决策', '普通', '已完成']];
  return <Frame kind="tasks" label={label} bg="#F6F5F2" border="#E3E1DC">
    <rect x="0" y="0" width="180" height="500" fill="#FFFFFF"/><line x1="180" y1="0" x2="180" y2="500" stroke="#E5E3DE"/><circle cx="28" cy="31" r="10" fill="#5264D9"/><text x="48" y="36" fontSize="16" fontWeight="700" fill="#232529">forma.</text>
    {['我的任务', '项目', '收件箱', '日历'].map((item, i) => <g key={item}><rect x="14" y="68" transform={`translate(0 ${i * 42})`} width="150" height="32" rx="7" fill={i === 0 ? '#EEF0FB' : 'transparent'}/><text x="30" y="89" transform={`translate(0 ${i * 42})`} fontSize="12" fontWeight={i === 0 ? 650 : 450} fill={i === 0 ? '#4654B8' : '#7B7D84'}>{item}</text></g>)}
    <rect x="180" y="0" width="620" height="64" fill="#FFFFFF"/><line x1="180" y1="64" x2="800" y2="64" stroke="#E5E3DE"/><text x="210" y="38" fontSize="12" fill="#7B7D84">个人空间 / 任务</text><circle cx="750" cy="32" r="14" fill="#E9EAF5"/><text x="750" y="36" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5264D9">F</text>
    <text x="210" y="102" fontSize="24" fontWeight="650" fill="#232529">我的任务</text><text x="210" y="126" fontSize="12" fill="#7B7D84">少一点分心，让下一步更清晰。</text><rect x="660" y="82" width="110" height="36" rx="7" fill="#5264D9"/><text x="715" y="105" textAnchor="middle" fontSize="12" fontWeight="650" fill="#FFFFFF">新建任务</text>
    <text x="210" y="158" fontSize="11" fill="#7B7D84">全部 5 · 进行中 4 · 已完成 1</text>
    <rect x="210" y="176" width="204" height="34" rx="7" fill="#EDECE8"/><rect x="214" y="180" width="64" height="26" rx="5" fill="#FFFFFF"/><text x="246" y="197" textAnchor="middle" fontSize="11" fontWeight="650" fill="#232529">全部</text><text x="310" y="197" textAnchor="middle" fontSize="11" fill="#7B7D84">待办</text><text x="376" y="197" textAnchor="middle" fontSize="11" fill="#7B7D84">已完成</text><rect x="640" y="176" width="130" height="34" rx="7" fill="#FFFFFF" stroke="#DDDCD7"/><text x="658" y="198" fontSize="11" fill="#7B7D84">优先级：全部</text>
    {tasks.map(([title, priority, date], i) => <g key={title}><circle cx="224" cy={244 + i * 52} r="9" fill={i === 4 ? '#5264D9' : '#FFFFFF'} stroke={i === 4 ? '#5264D9' : '#C9C8C3'} strokeWidth="2"/>{i === 4 && <path d={`M220 ${244 + i * 52} l3 3 l6 -7`} fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>}<text x="246" y={249 + i * 52} fontSize="13" fill={i === 4 ? '#8A8C91' : '#232529'} textDecoration={i === 4 ? 'line-through' : undefined}>{title}</text><rect x="610" y={232 + i * 52} width={priority === '重要' ? 52 : 48} height="24" rx="5" fill={priority === '重要' ? '#F5E9E5' : '#EFEEEA'}/><text x={610 + (priority === '重要' ? 26 : 24)} y={248 + i * 52} textAnchor="middle" fontSize="10" fill={priority === '重要' ? '#B45E42' : '#7B7D84'}>{priority}</text><text x="770" y={249 + i * 52} textAnchor="end" fontSize="10" fill="#9A9CA1">{date}</text><line x1="210" y1={274 + i * 52} x2="770" y2={274 + i * 52} stroke="#E5E3DE"/></g>)}
  </Frame>;
}

function LedgerPreview({label}: {label: string}) {
  const rows = [['早餐', '餐饮', '¥ 24.00'], ['地铁通勤', '交通', '¥ 6.00'], ['设计书籍', '学习', '¥ 88.00'], ['周末咖啡', '餐饮', '¥ 36.00'], ['云端订阅', '软件', '¥ 45.00']];
  return <Frame kind="ledger" label={label} bg="#F7F5EF" border="#E8E3D7">
    <rect x="80" y="46" width="640" height="410" rx="18" fill="#FFFEFB" stroke="#E8E3D7"/><text x="112" y="88" fontSize="12" fontWeight="650" letterSpacing="2" fill="#8E8A7E">PERSONAL LEDGER</text><text x="112" y="124" fontSize="28" fontWeight="650" fill="#262721">轻量记账</text><text x="112" y="150" fontSize="12" fill="#8E8A7E">记下每一笔，让开销一目了然。</text><text x="688" y="92" textAnchor="end" fontSize="10" fill="#9A9689">2026 / 11</text><text x="688" y="126" textAnchor="end" fontSize="29" fontWeight="700" fill="#219578">¥ 2,486.50</text><text x="688" y="148" textAnchor="end" fontSize="10" fill="#9A9689">本月总支出</text>
    <line x1="112" y1="170" x2="688" y2="170" stroke="#E8E3D7"/>
    <rect x="112" y="190" width="280" height="44" rx="7" fill="#F7F5EF" stroke="#E3DFD3"/><text x="128" y="217" fontSize="11" fill="#8E8A7E">明天想记录什么支出？</text><rect x="406" y="190" width="150" height="44" rx="7" fill="#F7F5EF" stroke="#E3DFD3"/><text x="422" y="217" fontSize="11" fill="#8E8A7E">¥ 0.00</text><rect x="570" y="190" width="118" height="44" rx="7" fill="#219578"/><text x="629" y="217" textAnchor="middle" fontSize="12" fontWeight="650" fill="#FFFFFF">记一笔</text>
    <text x="112" y="264" fontSize="11" fontWeight="650" fill="#8E8A7E">支出记录</text><text x="688" y="264" textAnchor="end" fontSize="10" fill="#9A9689">金额</text><line x1="112" y1="276" x2="688" y2="276" stroke="#E8E3D7"/>
    {rows.map(([name, category, amount], i) => <g key={name}><text x="112" y={304 + i * 38} fontSize="13" fill="#262721">{name}</text><rect x="220" y={288 + i * 38} width="56" height="22" rx="4" fill="#F0EFE8"/><text x="248" y={303 + i * 38} textAnchor="middle" fontSize="10" fill="#8E8A7E">{category}</text><text x="688" y={304 + i * 38} textAnchor="end" fontSize="13" fontWeight="650" fill="#262721">{amount}</text><line x1="112" y1={318 + i * 38} x2="688" y2={318 + i * 38} stroke="#EFECE3"/></g>)}
  </Frame>;
}

function DarkTasksPreview({label}: {label: string}) {
  const columns = [
    {name: '待办', count: 3, cards: [['梳理设计评审意见', '重要'], ['调整空状态文案', '普通'], ['检查键盘焦点', '普通']]},
    {name: '进行中', count: 2, cards: [['实现任务筛选', '重要'], ['整理组件 token', '普通']]},
    {name: '已完成', count: 2, cards: [['完成信息层级', '普通'], ['修复窄屏溢出', '重要']]},
  ];
  return <Frame kind="tasks-dark" label={label} bg="#141618" border="#2A2E31">
    <rect x="0" y="0" width="176" height="500" fill="#1C1F22"/><line x1="176" y1="0" x2="176" y2="500" stroke="#2A2E31"/><circle cx="28" cy="31" r="10" fill="#88C5AC"/><text x="48" y="36" fontSize="16" fontWeight="700" fill="#ECEEF0">forma.</text>
    {['今天', '收件箱', '项目', '归档'].map((item, i) => <g key={item}><rect x="14" y="68" transform={`translate(0 ${i * 42})`} width="148" height="32" rx="7" fill={i === 0 ? '#26332D' : 'transparent'}/><text x="30" y="89" transform={`translate(0 ${i * 42})`} fontSize="12" fontWeight={i === 0 ? 650 : 450} fill={i === 0 ? '#A9D9C2' : '#979CA3'}>{item}</text></g>)}
    <rect x="176" y="0" width="624" height="62" fill="#1A1D20"/><line x1="176" y1="62" x2="800" y2="62" stroke="#2A2E31"/><text x="204" y="37" fontSize="12" fill="#979CA3">个人空间 / 今天</text><circle cx="754" cy="31" r="14" fill="#2B3B34"/><text x="754" y="35" textAnchor="middle" fontSize="10" fontWeight="700" fill="#A9D9C2">F</text>
    <text x="204" y="102" fontSize="24" fontWeight="650" fill="#ECEEF0">今天</text><text x="204" y="126" fontSize="12" fill="#979CA3">把注意力留给真正重要的下一步。</text><rect x="660" y="84" width="110" height="36" rx="7" fill="#88C5AC"/><text x="715" y="107" textAnchor="middle" fontSize="12" fontWeight="700" fill="#14231C">新建任务</text>
    {columns.map((column, col) => <g key={column.name}><rect x={204 + col * 196} y="156" width="180" height="310" rx="12" fill="#1C1F22" stroke="#2A2E31"/><circle cx={222 + col * 196} cy="180" r="4" fill={col === 0 ? '#88C5AC' : col === 1 ? '#D5B77A' : '#7E8790'}/><text x={236 + col * 196} y="185" fontSize="12" fontWeight="650" fill="#ECEEF0">{column.name}</text><text x={366 + col * 196} y="185" textAnchor="end" fontSize="10" fill="#979CA3">{column.count}</text>{column.cards.map(([title, priority], row) => <g key={title}><rect x={216 + col * 196} y={204 + row * 86} width="156" height="74" rx="8" fill="#202326" stroke="#303438"/><text x={230 + col * 196} y={230 + row * 86} fontSize="11" fontWeight="600" fill="#ECEEF0">{title}</text><rect x={230 + col * 196} y={244 + row * 86} width={priority === '重要' ? 46 : 42} height="20" rx="4" fill={priority === '重要' ? '#46372A' : '#2A2E31'}/><text x={230 + col * 196 + (priority === '重要' ? 23 : 21)} y={258 + row * 86} textAnchor="middle" fontSize="9" fill={priority === '重要' ? '#E2B98C' : '#A7ADB4'}>{priority}</text><circle cx={356 + col * 196} cy={254 + row * 86} r="8" fill={col === 2 ? '#88C5AC' : '#303438'}/>{col === 2 && <path d={`M352 ${col * 0 + 254 + row * 86} l3 3 l6 -7`} fill="none" stroke="#14231C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>}</g>)}</g>)}
  </Frame>;
}

function SignupPreview({label}: {label: string}) {
  return <Frame kind="signup" label={label} bg="#F8FAFC" border="#E2E8F0">
    <rect x="0" y="0" width="800" height="58" fill="#FFFFFF"/><line x1="0" y1="58" x2="800" y2="58" stroke="#E2E8F0"/><rect x="36" y="18" width="20" height="20" rx="5" fill="#2563EB"/><text x="66" y="34" fontSize="15" fontWeight="700" fill="#0F172A">Forma Events</text>
    {['活动', '议程', '关于'].map((item, i) => <text key={item} x={560 + i * 70} y="34" fontSize="11" fill={i === 0 ? '#2563EB' : '#64748B'}>{item}</text>)}
    <rect x="64" y="84" width="672" height="350" rx="18" fill="#FFFFFF" stroke="#E2E8F0"/>
    <path d="M82 84h224a18 18 0 0 1 18 18v314a18 18 0 0 1-18 18H82a18 18 0 0 1-18-18V102a18 18 0 0 1 18-18Z" fill="#EEF4FF"/>
    <text x="94" y="132" fontSize="11" fontWeight="700" letterSpacing="2" fill="#2563EB">DESIGN MEETUP</text><text x="94" y="174" fontSize="24" fontWeight="700" fill="#0F172A">设计系统开放日</text><text x="94" y="204" fontSize="12" fill="#475569">从组件规范到产品体验</text>
    <rect x="94" y="238" width="188" height="44" rx="8" fill="#FFFFFF" stroke="#DBEAFE"/><text x="110" y="257" fontSize="11" fontWeight="650" fill="#1E3A8A">2026.12.06 · 14:00</text><text x="110" y="274" fontSize="10" fill="#64748B">线上直播 · 免费参加</text>
    <circle cx="120" cy="342" r="22" fill="#DBEAFE"/><text x="120" y="347" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1D4ED8">40</text><text x="152" y="340" fontSize="12" fontWeight="650" fill="#0F172A">位设计同行</text><text x="152" y="358" fontSize="10" fill="#64748B">已确认参加</text>
    <text x="360" y="132" fontSize="19" fontWeight="700" fill="#0F172A">报名信息</text><text x="360" y="156" fontSize="11" fill="#64748B">填写后即可获得入场链接。</text>
    <text x="360" y="186" fontSize="11" fontWeight="600" fill="#334155">姓名</text><rect x="360" y="196" width="330" height="40" rx="7" fill="#F8FAFC" stroke="#CBD5E1"/><text x="376" y="221" fontSize="12" fill="#0F172A">林澈</text>
    <text x="360" y="258" fontSize="11" fontWeight="600" fill="#334155">邮箱</text><rect x="360" y="268" width="330" height="40" rx="7" fill="#F8FAFC" stroke="#CBD5E1"/><text x="376" y="293" fontSize="12" fill="#0F172A">lin@example.com</text>
    <text x="360" y="330" fontSize="11" fontWeight="600" fill="#334155">场次</text><rect x="360" y="340" width="330" height="40" rx="7" fill="#F8FAFC" stroke="#CBD5E1"/><text x="376" y="365" fontSize="12" fill="#0F172A">下午场 · 组件与协作</text>
    <rect x="360" y="394" width="330" height="30" rx="7" fill="#ECFDF3"/><text x="376" y="414" fontSize="10" fontWeight="600" fill="#15803D">提交后将显示确认信息与入场链接</text>
  </Frame>;
}

function HabitsPreview({label}: {label: string}) {
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  const habits = ['阅读', '运动', '写作', '早睡'];
  return <Frame kind="habits" label={label} bg="#F7F6F1" border="#E5E1D7">
    <rect x="0" y="0" width="800" height="58" fill="#FFFFFF"/><line x1="0" y1="58" x2="800" y2="58" stroke="#E5E1D7"/><circle cx="36" cy="29" r="11" fill="#2F855A"/><text x="56" y="34" fontSize="15" fontWeight="700" fill="#243027">forma.</text><text x="680" y="34" fontSize="11" fill="#7B7D74">本周 · 11 月</text>
    <text x="72" y="102" fontSize="24" fontWeight="650" fill="#243027">习惯打卡</text><text x="72" y="128" fontSize="12" fill="#7B7D74">把坚持变成看得见的连续。</text><rect x="650" y="86" width="78" height="34" rx="7" fill="#2F855A"/><text x="689" y="108" textAnchor="middle" fontSize="11" fontWeight="650" fill="#FFFFFF">新增习惯</text>
    <rect x="72" y="152" width="656" height="300" rx="14" fill="#FFFFFF" stroke="#E5E1D7"/>
    <text x="96" y="190" fontSize="11" fontWeight="650" fill="#7B7D74">本周习惯</text>{days.map((day, i) => <text key={day} x={300 + i * 66} y="190" textAnchor="middle" fontSize="10" fill="#7B7D74">{day}</text>)}
    <line x1="96" y1="204" x2="704" y2="204" stroke="#EDEAE1"/>
    {habits.map((habit, row) => <g key={habit}><text x="96" y={244 + row * 56} fontSize="13" fontWeight="600" fill="#243027">{habit}</text>{days.map((day, col) => {
      const checked = (row + col) % 3 !== 1;
      return <g key={day}><circle cx={300 + col * 66} cy={238 + row * 56} r="13" fill={checked ? '#DCF3E5' : '#F3F2EE'} stroke={checked ? '#8CCFA9' : '#E4E1D9'}/>{checked && <path d={`M${294 + col * 66} ${238 + row * 56} l4 4 l8 -9`} fill="none" stroke="#2F855A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>}</g>;
    })}<line x1="96" y1={270 + row * 56} x2="704" y2={270 + row * 56} stroke="#F0EEE7"/></g>)}
    <line x1="96" y1="402" x2="704" y2="402" stroke="#EDEAE1"/><text x="96" y="430" fontSize="11" fill="#7B7D74">当前连续</text><text x="176" y="430" fontSize="15" fontWeight="700" fill="#2F855A">12 天</text><text x="280" y="430" fontSize="11" fill="#7B7D74">本周完成率</text><text x="376" y="430" fontSize="15" fontWeight="700" fill="#243027">76%</text><text x="704" y="430" textAnchor="end" fontSize="10" fill="#9A988F">数据自动保存</text>
  </Frame>;
}

function GamePreview({label}: {label: string}) {
  const values = [2, 0, 4, 8, 0, 16, 2, 0, 4, 32, 8, 2, 0, 2, 64, 4];
  const palette: Record<number, string> = {2: '#EEE4DA', 4: '#EDE0C8', 8: '#F2B179', 16: '#F59563', 32: '#F67C5F', 64: '#F65E3B', 128: '#EDCF72'};
  return <Frame kind="game" label={label} bg="#181A1D" border="#30343A">
    <rect x="0" y="0" width="800" height="58" fill="#1E2125"/><line x1="0" y1="58" x2="800" y2="58" stroke="#30343A"/><text x="48" y="37" fontSize="21" fontWeight="700" fill="#F3F0E7">2048</text><text x="136" y="36" fontSize="11" fill="#8B8F94">合并数字，冲向 2048</text>
    <rect x="560" y="12" width="92" height="36" rx="7" fill="#2A2E33"/><text x="606" y="27" textAnchor="middle" fontSize="9" fill="#9BA0A6">分数</text><text x="606" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="#F3F0E7">1,284</text><rect x="664" y="12" width="92" height="36" rx="7" fill="#2A2E33"/><text x="710" y="27" textAnchor="middle" fontSize="9" fill="#9BA0A6">最佳</text><text x="710" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="#E9B872">4,096</text>
    <text x="400" y="92" textAnchor="middle" fontSize="12" fill="#9BA0A6">方向键或滑动移动方块</text>
    <rect x="220" y="110" width="360" height="360" rx="12" fill="#25282D"/>
    {values.map((value, i) => {
      const row = Math.floor(i / 4), col = i % 4, x = 232 + col * 84, y = 122 + row * 84;
      return <g key={i}><rect x={x} y={y} width="76" height="76" rx="8" fill={value ? palette[value] : '#30343A'}/>{value > 0 && <text x={x + 38} y={y + 47} textAnchor="middle" fontSize={value >= 64 ? 18 : 20} fontWeight="700" fill={value <= 4 ? '#776E65' : '#FFFFFF'}>{value}</text>}</g>;
    })}
    <text x="400" y="490" textAnchor="middle" fontSize="10" fill="#74797F">重新开始 · 胜利与失败状态 · 键盘与触控可用</text>
  </Frame>;
}

export function TemplatePreview({kind, label}: {kind: TemplatePreviewKind; label: string}) {
  switch (kind) {
    case 'tailadmin': return <TailAdminPreview label={label}/>;
    case 'flowbite': return <FlowbitePreview label={label}/>;
    case 'portfolio': return <PortfolioPreview label={label}/>;
    case 'tasks': return <TasksPreview label={label}/>;
    case 'ledger': return <LedgerPreview label={label}/>;
    case 'tasks-dark': return <DarkTasksPreview label={label}/>;
    case 'signup': return <SignupPreview label={label}/>;
    case 'habits': return <HabitsPreview label={label}/>;
    case 'game': return <GamePreview label={label}/>;
  }
}
