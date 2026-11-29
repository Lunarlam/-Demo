import {Blocks, Globe2, Plug, Sparkles, type LucideIcon} from 'lucide-react';

/** Real brand marks downloaded into public/connectors, so the UI never fetches a third-party CDN. */
const brands: Record<string, string> = {
  github: '/connectors/github.svg',
  'bocha-search': '/connectors/bocha-search.png',
  'baidu-maps': '/connectors/baidu-maps.png',
  tushare: '/connectors/tushare.png',
  itjuzi: '/connectors/itjuzi.png',
  dnb: '/connectors/dnb.png',
  ofdh: '/connectors/ofdh.png',
};

const abstract: Record<string, {icon: LucideIcon; color: string}> = {
  'cqq-skills': {icon: Sparkles, color: '#b59bf4'},
  'connector-workshop': {icon: Blocks, color: '#b8a5ed'},
  custom: {icon: Plug, color: '#b4bac7'},
};

export function ConnectorIcon({id, compact = false}: {id: string; compact?: boolean}) {
  const brand = brands[id];
  const {icon: Icon, color} = abstract[id] || {icon: Globe2, color: '#b4bac7'};
  return <span className={'cx-service-icon' + (compact ? ' compact' : '')} style={{color}} aria-hidden="true">
    {brand ? <img className="cx-brand-img" src={brand} alt="" draggable={false}/> : <Icon size={compact ? 15 : 25} strokeWidth={1.8}/>}
  </span>;
}
