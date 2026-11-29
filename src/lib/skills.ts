import {z} from 'zod';
export const skillIds=['frontend-design','react-composition','baseline-ui','accessibility','ponytail'] as const;
export type BuiltinSkillId=typeof skillIds[number];
export type SkillId=BuiltinSkillId|`imported:${string}`;
export interface SkillItem {id:SkillId;name:string;description:string;source:string;reviewed:boolean;}
export const skillSelectionSchema=z.array(z.union([z.enum(skillIds),z.string().regex(/^imported:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/).transform(id=>id as SkillId)])).max(15).refine(ids=>new Set(ids).size===ids.length,'Skills 不能重复');
export const skillCatalog=[
 {id:'frontend-design',name:'Frontend Design',description:'确定布局、色彩与产品气质，避免千篇一律的大卡片。',source:'Anthropic'},
 {id:'react-composition',name:'React Composition',description:'按组件、业务逻辑和类型拆分，保持入口清晰。',source:'Vercel'},
 {id:'baseline-ui',name:'Baseline UI',description:'统一间距与层级，完善工具栏、状态和移动端布局。',source:'ibelick'},
 {id:'accessibility',name:'Accessibility',description:'语义、表单标签、键盘焦点与可访问交互。',source:'ibelick'},
 {id:'ponytail',name:'双马尾 · Ponytail',description:'最小完整实现，复用现有能力，避免过度设计与无用依赖。',source:'DietrichGebert'},
] satisfies {id:SkillId;name:string;description:string;source:string}[];
export interface SkillSnapshot {
 id:SkillId; name:string; content:string; adapterSha256:string;
 source:{repository:string;revision:string;path:string;license:string;skillSha256:string};
}