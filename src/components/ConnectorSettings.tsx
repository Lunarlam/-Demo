'use client';
import {useEffect, useId, useRef, useState} from 'react';
import {ArrowLeft, ArrowUpRight, Check, ChevronRight, Eye, EyeOff, LoaderCircle, Search, ShieldCheck, Unplug, X} from 'lucide-react';
import {api} from '../lib/api';
import {connectors, type ConnectorStatus, type ConnectorTestResult} from '../lib/connectors';
import {ConnectorIcon} from './ConnectorIcon';
import './connector-settings.css';

const credentials: Record<string, {url: string; label: string}> = {
  github: {url: 'https://github.com/settings/personal-access-tokens', label: '创建 GitHub Personal Access Token'},
  'bocha-search': {url: 'https://open.bochaai.com', label: '前往博查获取 API Key'},
  'baidu-maps': {url: 'https://lbsyun.baidu.com/apiconsole/key', label: '前往百度地图创建 AK'},
  tushare: {url: 'https://tushare.pro', label: '前往 Tushare 获取 Token'},
  itjuzi: {url: 'https://www.itjuzi.com', label: '前往 IT桔子获取访问凭证'},
  dnb: {url: 'https://developer.dnb.com', label: '查看邓白氏 API 访问说明'},
  ofdh: {url: 'https://www.ofdh.cn', label: '前往 OFD 文档转换获取密钥'},
};

export function ConnectorSettings({disabled = false}: {disabled?: boolean}) {
  const dialog = useRef<HTMLDialogElement>(null), searchRef = useRef<HTMLInputElement>(null), backRef = useRef<HTMLButtonElement>(null);
  const titleId = useId(), tokenId = useId(), urlId = useId();
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [connector, setConnector] = useState<string | null>(null);
  const [query, setQuery] = useState(''), [configuredOnly, setConfiguredOnly] = useState(false);
  const [token, setToken] = useState(''), [customUrl, setCustomUrl] = useState(''), [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [result, setResult] = useState('');
  const [tools, setTools] = useState<ConnectorTestResult['tools']>([]);

  useEffect(() => {let live = true; void api<ConnectorStatus>('connectors').then(s => {if (live) setStatus(s);}).catch(() => {}); return () => {live = false;};}, []);
  useEffect(() => {if (dialog.current?.open) (connector ? backRef.current : searchRef.current)?.focus();}, [connector]);
  const resetFeedback = () => {setError(''); setResult(''); setTools([]);};
  const openDialog = () => {
    setConnector(null); setQuery(''); setConfiguredOnly(false); setToken(''); setCustomUrl(''); setShowToken(false); resetFeedback();
    dialog.current?.showModal();
    searchRef.current?.focus();
    void api<ConnectorStatus>('connectors').then(setStatus).catch(e => setError(e.message));
  };
  const select = (id: string | null) => {setConnector(id); setToken(''); setCustomUrl(''); setShowToken(false); resetFeedback();};
  const selected = connectors.find(c => c.id === connector);
  const isSaved = !!selected && status?.connector === selected.id && status.configured;
  const matching = connectors.filter(c => (!configuredOnly || c.id === status?.connector) && (c.name + ' ' + c.description + ' ' + c.id).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const visible = [...matching].sort((a, b) => Number(b.id === status?.connector) - Number(a.id === status?.connector) || Number(a.id === 'connector-workshop') - Number(b.id === 'connector-workshop'));
  const allIcons = connectors.filter(c => c.id !== 'custom').map(c => c.id);
  const flowIds = status?.configured && status.connector ? [status.connector, ...allIcons.filter(id => id !== status.connector)] : allIcons;

  const act = async (action: 'save' | 'test' | 'clear') => {
    if (!selected) return;
    setBusy(action); resetFeedback();
    try {
      if (action === 'clear') {
        setStatus(await api<ConnectorStatus>('connectors/clear', {})); setToken(''); setResult('已移除此连接器的配置与密钥。');
      } else {
        const input = {connector: selected.id, token, customUrl};
        const r = await api<ConnectorTestResult>('connectors/test', input);
        setTools(r.tools);
        if (action === 'save') {
          setStatus(await api<ConnectorStatus>('connectors', input)); setToken(''); setShowToken(false);
          setResult('连接验证通过，配置已保存。');
        } else setResult('连接验证通过 · ' + r.server + ' · 发现 ' + r.tools.length + ' 个工具');
      }
    } catch (e) {setError(e instanceof Error ? e.message : '操作失败');}
    finally {setBusy('');}
  };

  return <>
    <button type="button" className="connector-trigger" aria-label="连接器设置" aria-haspopup="dialog" disabled={disabled || !!busy} onClick={openDialog}>
      <span>连接工具</span><span className="cx-flow" aria-hidden="true"><span className="cx-flow-track">{[0, 1].map(copy => <span className="cx-flow-set" key={copy}>{flowIds.map(id => <ConnectorIcon key={copy + id} id={id} compact/>)}</span>)}</span></span>{status?.configured && <span className="cx-dot" aria-hidden="true"/>}
    </button>
    <dialog ref={dialog} className={'cx-dialog' + (selected ? ' cx-detail-dialog' : '')} aria-labelledby={titleId} onClose={() => {setToken(''); setShowToken(false); if (dialog.current) dialog.current.returnValue = '';}}>
      <header className="cx-header">
        <div>{selected && <button ref={backRef} type="button" className="cx-back" disabled={!!busy} onClick={() => select(null)}><ArrowLeft size={15}/>返回连接器</button>}<h1 id={titleId}>{selected ? '配置 ' + selected.name : '连接器'}</h1><p>{selected ? '使用你自己的凭证，连接所需的工具和数据。' : '连接你的工具，为构建提供更多上下文。'}</p></div>
        <form method="dialog"><button type="submit" className="cx-close" aria-label="关闭连接器设置"><X size={21}/></button></form>
      </header>
      {!selected ? <>
        <div className="cx-catalog-controls"><label className="cx-search"><Search size={18}/><input ref={searchRef} type="search" aria-label="搜索连接器" placeholder="搜索连接器" value={query} autoFocus onChange={e => setQuery(e.target.value)}/></label><div className="cx-filters" role="group" aria-label="连接器筛选"><button type="button" aria-pressed={!configuredOnly} onClick={() => setConfiguredOnly(false)}>全部连接器 <span>{connectors.length}</span></button><button type="button" aria-pressed={configuredOnly} onClick={() => setConfiguredOnly(true)}>已配置 <span>{status?.configured ? 1 : 0}</span></button></div></div>
        <div className="cx-catalog"><div className="cx-grid">{visible.map(c => <button type="button" key={c.id} className="cx-card" aria-label={'配置 ' + c.name} onClick={() => select(c.id)}>
          <ConnectorIcon id={c.id}/><span className="cx-card-copy"><span className="cx-card-title"><b>{c.name}</b>{status?.configured && status.connector === c.id && <span className="cx-badge"><Check size={11}/>已配置</span>}</span><span className="cx-card-description">{c.description}</span></span><ChevronRight size={15} className="cx-card-arrow"/>
        </button>)}</div>{!visible.length && <div className="cx-empty"><Search size={26}/><h2>{configuredOnly && !query ? '还没有配置连接器' : '没有找到匹配的连接器'}</h2><p>{configuredOnly && !query ? '从全部连接器中选择一个，填写 Token 即可。' : '试试其他名称，或添加自定义 MCP。'}</p><button type="button" onClick={() => {setQuery(''); setConfiguredOnly(false);}}>查看全部连接器</button></div>}</div>
        <footer className="cx-catalog-footer"><ShieldCheck size={14}/><span>可选能力 · 不连接也能构建应用 · 当前支持保存一个连接器</span></footer>
        {error && <p className="cx-error cx-catalog-error" role="alert">{error}</p>}
      </> : <form className="cx-body" autoComplete="off" onSubmit={e => {e.preventDefault(); void act('save');}}>
        <div className="cx-service-summary"><ConnectorIcon id={selected.id}/><div><strong>{selected.name}</strong><p>{selected.description}</p></div><span className="cx-protocol">MCP</span></div>
        <details className="cx-permissions"><summary><ShieldCheck size={15}/>权限与数据说明</summary><p>连接器可访问此 Token 授权的数据，远程工具可能读取或修改资源。请使用最小权限凭证，不要提供不必要的写入权限。</p></details>
        {selected.id === 'custom' && <div className="cx-field"><label htmlFor={urlId}>MCP 端点 URL{!isSaved && <span className="cx-required"> *</span>}</label><input id={urlId} type="url" required={!isSaved} maxLength={500} value={customUrl} placeholder={isSaved ? '留空保留已保存的端点' : 'https://your-mcp.example.com/mcp'} disabled={!!busy} spellCheck={false} onChange={e => {setCustomUrl(e.target.value); resetFeedback();}}/><small>仅公网 HTTPS 标准端口，不含查询参数或凭据。</small></div>}
        {selected.auth !== 'none' ? <div className="cx-field"><label htmlFor={tokenId}>{selected.auth === 'query' ? 'API Key / Token' : 'Bearer Token'}{!isSaved && <span className="cx-required"> *</span>}</label><div className="cx-secret-input"><input id={tokenId} type={showToken ? 'text' : 'password'} required={!isSaved || !status?.hasToken} autoComplete="new-password" value={token} maxLength={4096} placeholder={isSaved ? '已保存密钥；留空保留，输入则替换' : selected.note || '粘贴你从服务商获取的 Token'} disabled={!!busy} spellCheck={false} onChange={e => {setToken(e.target.value); resetFeedback();}}/><button type="button" aria-label={showToken ? '隐藏 Token' : '显示 Token'} aria-pressed={showToken} onClick={() => setShowToken(v => !v)}>{showToken ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>{credentials[selected.id] && <a className="cx-credential-link" href={credentials[selected.id].url} target="_blank" rel="noopener noreferrer">{credentials[selected.id].label}<ArrowUpRight size={13}/></a>}{isSaved && <small>已保存的密钥不会回显。更换服务时需要重新填写。</small>}</div> : <p className="cx-free-note"><Check size={15}/>此服务无需 Token，验证连接后即可保存。</p>}
        <p className="cx-note"><ShieldCheck size={15}/><span>Token 经服务端加密保存，按浏览器会话隔离；不会回传到浏览器。关闭此窗口会清空尚未保存的 Token。</span></p>
        {tools.length > 0 && <details className="cx-tools" open><summary>已发现 {tools.length} 个工具</summary><ul>{tools.map(t => <li key={t.name}><code>{t.name}</code><span>{t.description}</span></li>)}</ul></details>}
        <div className="cx-feedback" aria-live="polite">{error && <p className="cx-error" role="alert">{error}</p>}{result && <p className="cx-success"><Check size={14}/>{result}</p>}{busy && <p className="cx-busy"><LoaderCircle className="spin" size={14}/>{busy === 'clear' ? '正在移除配置…' : '正在验证 MCP 连接…'}</p>}</div>
        <footer className="cx-footer">{isSaved && <button type="button" className="cx-clear" disabled={!!busy} onClick={() => void act('clear')}><Unplug size={14}/>移除连接</button>}<div><button type="button" className="outline-button" disabled={!!busy} onClick={() => void act('test')}>测试连接</button><button type="submit" className="primary-button" disabled={!!busy}>{busy === 'save' ? '连接中…' : '连接并保存'}</button></div></footer>
      </form>}
    </dialog>
  </>;
}
