// 执行档位路由：纯本地、确定性、零模型调用。
// 设计原则：误把「构建」判成「会话」= 什么都不生成（功能失败）；
//           误把「会话」判成「构建」= 只是慢一点（可接受）。
// 因此 chat 只对「整句明确非构建」的高精度信号生效，任何含糊一律回退到构建路径。

export const profiles = ['auto', 'fast', 'deep'] as const;
export type Profile = typeof profiles[number];
// chat 不暴露给用户，只由 auto 档自动识别。
export type Tier = 'chat' | 'fast' | 'deep';

// 明确的问候 / 致谢 / 道别 / 能力询问：整句匹配，只允许语气词与标点后缀。
const CHAT_PATTERNS: RegExp[] = [
  /^(你好|您好|hi|hello|hey|嗨|哈喽|哈啰|喂|在吗|在么|在不在|早上好|中午好|下午好|晚上好|早啊|好久不见)(\s+\w+)?[呀呢啊吗嘛哦啦噢哈\s~～，,。.!！?？]*$/i,
  /^(谢谢|多谢|感谢|thanks|thank\s*you|thx|3q|好的|好嘞|收到|明白|了解|ok|okay|嗯+|哦|哈哈+|赞|棒|厉害|不错|可以)[呀呢啊吗嘛哦啦噢哈\s~～，,。.!！?？]*$/i,
  /^(再见|拜拜|bye|goodbye|回见|先走了|下次聊|晚安)[呀呢啊吗嘛哦啦噢哈\s~～，,。.!！?？]*$/i,
  /^(你能做什么|你能干嘛|你会做什么|你会什么|你是谁|你叫什么|你是什么|你是干嘛的|怎么用|怎么使用|如何使用|有什么功能|有哪些功能|能做什么|支持什么|介绍(一下|下)?你自己|what\s+can\s+you\s+do|who\s+are\s+you|help)[呀呢啊吗嘛哦啦噢哈\s~～，,。.!！?？]*$/i,
];

// 新建/复杂应用信号：命中即 deep（即使有已保存版本）。
const NEW_APP = /(做一个|做一|做个|做款|做套|新建|创建|生成|搭建|从零|全新|重新做|另做|再做一个|实现一|写一个|开发一|build|create|generate|make\s+an?\b)/i;
// 针对已有应用的小改动信号：只用于 fast/deep 的取舍，判错代价低（两者都会成功构建）。
const EDIT = /(改|换|调|删|去掉|移除|加|添|颜色|字号|字体|对齐|间距|圆角|标题|按钮|背景|主题|边框|宽度|高度|居中|小一点|大一点|把)/;

function isClearlyChat(text: string): boolean {
  return text.length <= 40 && CHAT_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * 把用户档位解析成具体执行路径。
 * - 手动 fast/deep：用户明确要构建，跳过 chat 拦截，尊重意图。
 * - auto：高精度 chat 拦截（含糊回退构建），再按复杂度分 fast/deep。
 * - hasVersion：项目是否已有已保存版本；首次构建一律 deep。
 */
export function resolveTier(prompt: string, hasVersion: boolean, profile: Profile = 'auto'): Tier {
  if (profile === 'fast') return 'fast';
  if (profile === 'deep') return 'deep';
  const text = prompt.trim();
  if (isClearlyChat(text)) return 'chat';
  // 其余一律走构建（宁可漏拦会话，不可错拦构建）。
  if (!hasVersion) return 'deep';
  if (NEW_APP.test(text)) return 'deep';
  if (text.length > 80) return 'deep';
  if ((text.match(/[、,，;；]|并且|以及|同时|还要|另外/g) || []).length >= 3) return 'deep';
  if (EDIT.test(text)) return 'fast';
  return 'deep';
}
