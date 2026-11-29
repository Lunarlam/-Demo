import {z} from 'zod';
export const modelSourceSchema=z.enum(['builtin','custom']);
export type ModelSource=z.infer<typeof modelSourceSchema>;
export const modelConfigSchema=z.object({
 source:modelSourceSchema,
 baseURL:z.string().trim().max(500).optional(),
 model:z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9_.:/-]+$/).optional(),
 protocol:z.enum(['chat','responses']).optional(),
 reasoning:z.enum(['none','low','high']).optional(),
 vision:z.boolean().optional(),
 apiKey:z.string().trim().min(1).max(4096).regex(/^[!-~]+$/).optional(),
}).strict();
export type ModelConfigInput=z.infer<typeof modelConfigSchema>;
export interface ModelStatus {
 modelConfigured:boolean;
 model:string|null;
 source:ModelSource;
 vision?:boolean;
 builtin:{configured:boolean;model:string|null;protocol:'chat'|'responses';reasoning?:'none'|'low'|'high';vision?:boolean};
 custom:{configured:boolean;model:string|null;baseURL:string;protocol:'chat'|'responses';reasoning?:'none'|'low'|'high';vision?:boolean;hasKey:boolean};
}
