/**
 * Cloudflare Pages Function：AI 入口
 * POST /api/ai/run  ->  ai/ai-backend.js
 *
 * 环境变量（Pages Dashboard -> Settings -> Environment variables）：
 *   LLM_API_KEY   （必填）LLM 的 Key，如智谱 GLM-4-Flash
 *   LLM_BASE_URL  （可选）默认 https://open.bigmodel.cn/api/paas/v4
 *   LLM_MODEL     （可选）默认 glm-4-flash
 *   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY （必填）身份验证、配额与熔断
 */
import { handleAiRun } from '../../../ai/ai-backend.js';
import {
  gateAiRequest, logAiResult, internalErrorResponse, MAX_IMAGE_REQUEST_BYTES,
} from '../../../ai/shared/gate.js';
import { validateRunPayload, runPayloadHasImage } from '../../../ai/shared/request.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const start = Date.now();
  try {
    const gate = await gateAiRequest(request, env, {
      endpoint: 'run',
      maxBytes: MAX_IMAGE_REQUEST_BYTES,
      validate: validateRunPayload,
      kindOf: (payload) => ({ kind: runPayloadHasImage(payload) ? 'image' : 'chat2d' }),
    });
    if (!gate.ok) return gate.response;
    const res = await handleAiRun(request, env, gate.ctx);
    logAiResult(gate.ctx, res, start);
    return res;
  } catch {
    return internalErrorResponse();
  }
}
