/**
 * Cloudflare Pages Function：路线B（自建画板）AI 入口
 * POST /api/ai/board  ->  ai/board-backend.js
 *
 * 环境变量同 /api/ai/run（LLM_API_KEY 必填，LLM_BASE_URL / LLM_MODEL 可选；
 * SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 用于登录校验、配额与熔断）。
 */
import { handleBoardAi, resolveBoardMode } from '../../../ai/board-backend.js';
import {
  gateAiRequest, logAiResult, internalErrorResponse, MAX_IMAGE_REQUEST_BYTES,
} from '../../../ai/shared/gate.js';
import { validateBoardPayload } from '../../../ai/shared/request.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const start = Date.now();
  try {
    const gate = await gateAiRequest(request, env, {
      endpoint: 'board',
      maxBytes: MAX_IMAGE_REQUEST_BYTES,
      validate: validateBoardPayload,
      kindOf: (payload) => {
        if (typeof payload.image === 'string' && payload.image) return { kind: 'image' };
        const mode = resolveBoardMode(payload, String(payload.message || '').trim());
        return { kind: mode === '3d' ? 'chat3d' : 'chat2d' };
      },
    });
    if (!gate.ok) return gate.response;
    const res = await handleBoardAi(request, env, gate.ctx);
    logAiResult(gate.ctx, res, start);
    return res;
  } catch {
    return internalErrorResponse();
  }
}
