import {z} from 'zod';
export const maxAttachmentBytes=2*1024*1024;
export const attachmentSelectionSchema=z.array(z.string().uuid()).max(4).refine(ids=>new Set(ids).size===ids.length,'附件不能重复');
export const attachmentAccept='.png,.jpg,.jpeg,.webp,.pdf,.docx,.txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.css,.html,.py,.sql,.yaml,.yml';
export interface AttachmentItem {id:string;name:string;kind:'text'|'image';mime:string;bytes:number;characters:number;}
export interface AttachmentSnapshot extends AttachmentItem {content:string;}
