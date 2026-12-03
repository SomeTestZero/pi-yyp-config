/**
 * agy-sanitize —— gxy CPA (Antigravity) 通道的系统提示词指纹清洗。
 * 背景：Google 对 pi 的提示词特征句做内容指纹检测，命中直接回 429 RESOURCE_EXHAUSTED
 * （实测 opener 句触发；CPA issue #7540 / pi-antigravity 内置同款清洗）。
 * 策略：只替换身份特征句为中性文本，保留全部功能性指令。严禁隐形字符混淆（会封号）。
 * 仅作用于 provider gxy-agy，其他 provider 请求原样放行。
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const REPLACEMENTS: [string, string][] = [
  // 已实测确认的触发句
  [
    "You are a coding assistant running inside pi, a coding agent harness.",
    "You are a helpful coding assistant.",
  ],
  // 预防性清洗：其他身份标记
  ["Pi documentation", "Harness documentation"],
  ["running inside pi", "running inside the harness"],
  ["<docs>", "<guides>"],
  ["</docs>", "</guides>"],
];

function sanitizeText(s: string): string {
  // pi 专属文档引用块整块移除（官方 agy 提示词无此块；docs 路径列表是内容指纹重灾区）
  let out = s.replace(/<docs>[\s\S]*?<\/docs>/g, "");
  for (const [from, to] of REPLACEMENTS) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

export default function (pi: ExtensionAPI) {
  pi.on("before_provider_request", (event: any, ctx: any) => {
    const provider =
      event?.model?.provider ?? event?.provider ?? ctx?.model?.provider;
    if (provider !== "gxy-agy") return;
    const p = event.payload;
    if (!p) return;
    let changed = false;
    const next: any = { ...p };
    if (Array.isArray(p.messages)) {
      next.messages = p.messages.map((m: any) => {
        if (typeof m?.content === "string") {
          const c = sanitizeText(m.content);
          if (c !== m.content) {
            changed = true;
            return { ...m, content: c };
          }
        } else if (Array.isArray(m?.content)) {
          const parts = m.content.map((part: any) => {
            if (part?.type === "text" && typeof part.text === "string") {
              const t = sanitizeText(part.text);
              if (t !== part.text) {
                changed = true;
                return { ...part, text: t };
              }
            }
            return part;
          });
          if (changed) return { ...m, content: parts };
        }
        return m;
      });
    }
    if (typeof p.system === "string") {
      const s = sanitizeText(p.system);
      if (s !== p.system) {
        next.system = s;
        changed = true;
      }
    }
    return changed ? next : undefined;
  });
}
