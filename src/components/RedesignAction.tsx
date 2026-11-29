'use client';
import {useId,useRef} from 'react';
import {ArrowUp,WandSparkles,X} from 'lucide-react';
import {redesignBrief} from '../lib/app-design';

export function RedesignAction({disabled,onConfirm}:{disabled:boolean;onConfirm:(prompt:string)=>void}) {
 const dialog=useRef<HTMLDialogElement>(null),title=useId();
 return <><button className="redesign-action" type="button" aria-label="重新设计当前应用" aria-haspopup="dialog" title="保留功能与数据，重新设计布局并创建新版本" disabled={disabled} onClick={()=>dialog.current?.showModal()}><WandSparkles size={14}/><span>重设计</span></button>
  <dialog ref={dialog} className="redesign-dialog" aria-labelledby={title}><header><h2 id={title}>重新设计当前应用</h2><form method="dialog"><button type="submit" autoFocus aria-label="关闭重设计确认"><X size={18}/></button></form></header><p>重新规划信息层级、布局与操作方式，不只是换个颜色。</p><ul><li>保留已有功能、数据契约和用户记录</li><li>任务内容优先，新增表单按需展开，减少重复空态和嵌套卡片</li><li>沿用当前深浅色方向，兼顾键盘操作与手机布局</li></ul><p className="redesign-cost">将调用你当前选择的真实模型、消耗 API 额度，并在验证通过后保存新版本。旧版本保留，可在「版本」中恢复。</p><footer><button className="outline-button" type="button" onClick={()=>dialog.current?.close()}>取消</button><button className="primary-button" type="button" disabled={disabled} onClick={()=>{dialog.current?.close();onConfirm(redesignBrief);}}>开始重设计 <ArrowUp size={14}/></button></footer></dialog>
 </>;
}
