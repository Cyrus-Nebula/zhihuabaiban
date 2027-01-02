/**
 * Cloudflare Pages Function：「生成模型」入口
 * POST /api/ai/generate  ->  ai/generate-backend.js
 *
 * 环境变量：
 *   LLM_API_KEY          （必填）与作图链路共用的智谱 Key
 *   GENERATION_BASE_URL  （可选）只覆盖生成端点前缀
 *   LLM_BASE_URL         （可选）默认 https://open.bigmodel.cn/api/paas/v4
 *   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY （必填）登录校验、配额、熔断与视频任务归属
 *
 * 与 /api/ai/run、/api/ai/board 相互独立，任一改动不影响另外两条链路。
 */
import { handleGenerate } from '../../../ai/generate-backend.js';
import {
  DEFAULT_GENERATION_MODEL, findGenerationModel, resolveGenerationModel,
} from '../../../ai/models.js';
import {
  gateAiRequest, logAiResult, internalErrorResponse, MAX_GENERATE_REQUEST_BYTES,
} from '../../../ai/shared/gate.js';
import { validateGeneratePayload } from '../../../ai/shared/request.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const start = Date.now();
  try {
    const gate = await gateAiRequest(request, env, {
      endpoint: 'generate',
      maxBytes: MAX_GENERATE_REQUEST_BYTES,
      validate: validateGeneratePayload,
      kindOf: (payload) => {
        const action = payload.action === 'query' ? 'query' : 'create';
        const modelId = resolveGenerationModel(payload.model) || DEFAULT_GENERATION_MODEL;
        const model = findGenerationModel(modelId);
        const isVideo = !!(model && model.async);
        return {
          kind: isVideo ? 'video' : 'image',
          // 查询异步任务只做鉴权 + IP/全局限流，不重复扣用户每日创建额度
          chargeUser: action !== 'query',
        };
      },
    });
    if (!gate.ok) return gate.response;
    const res = await handleGenerate(request, env, gate.ctx);
    logAiResult(gate.ctx, res, start);
    return res;
  } catch {
    return internalErrorResponse();
  }
}
