/**
 * AI 内容处理引擎
 * 纯真实模式 — 必须配置 LLM API Key 才能使用
 *
 * 支持：DeepSeek / OpenAI (GPT) / Kimi / 通义千问
 */
import { configManager } from '../config.js';

export class AIProcessor {
  constructor() {
    this.apiKey = configManager.get('ai_api_key');
    this.apiUrl = configManager.get('ai_base_url') ? (configManager.get('ai_base_url') + '/chat/completions') : 'https://api.deepseek.com/v1/chat/completions';
    this.model = configManager.get('ai_model') || 'deepseek-chat';
  }

  /**
   * 检查是否配置了AI
   */
  isReady() {
    return !!this.apiKey;
  }

  getMissingConfig() {
    return 'AI API Key（ai_api_key）';
  }

  /**
   * AI批量处理商品内容
   */
  async batchProcess(products) {
    if (!this.apiKey) {
      throw new Error(
        '❌ AI API Key 未配置，无法进行内容处理。\n' +
        '请在 Settings 页面填写 AI API Key。\n' +
        '推荐：DeepSeek（https://platform.deepseek.com），5元够用很久。'
      );
    }

    const results = [];
    for (const product of products) {
      try {
        const result = await this._processSingle(product);
        results.push(result);
      } catch (e) {
        console.error(`[AI] 处理失败: ${product.id}`, e.message);
        results.push({
          id: product.id,
          error: e.message,
        });
      }
    }
    return results;
  }

  /**
   * 处理单个商品
   */
  async _processSingle(product) {
    const title = product.ali_title || '';
    const detail = product.ali_detail || '';
    const price = product.ali_price || 0;

    // 构建AI prompt
    const prompt = this._buildPrompt({ title, detail, price });

    // 调用LLM
    const llmResult = await this._callLLM(prompt);

    // 解析结果
    return this._parseResult(llmResult, product);
  }

  /**
   * 构建Prompt
   */
  _buildPrompt({ title, detail, price }) {
    return `你是一个专业的电商内容创作助手。请根据以下1688商品信息，生成适合小红书和抖音发布的种草内容。

## 原始商品信息
- 标题：${title || '（无标题）'}
- 描述：${detail || '（无描述）'}
- 价格：¥${price}

## 请输出以下内容（JSON格式）

{
  "optimized_title": "优化后的商品标题（适合社交电商，30字以内，包含emoji）",
  "description": "种草文案（150字以内，小红书风格，带emoji，突出卖点、性价比、使用场景）",
  "tags": ["标签1", "标签2", "标签3", "标签4", "标签5"],
  "notes": {
    "xiaohongshu": "小红书笔记脚本（开头吸引眼球+产品介绍+价格优势+购买引导，200字以内）",
    "douyin": "抖音短视频脚本（前3秒钩子+产品展示+卖点+行动号召，150字以内）"
  }
}

请直接输出JSON，不要包含其他内容。`;
  }

  /**
   * 调用LLM API
   */
  async _callLLM(prompt) {
    const body = {
      model: this.model || 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content: '你是一个专业的电商内容创作专家，擅长将1688商品信息转化为小红书种草文案和抖音短视频脚本。输出严格的JSON格式。',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 2000,
    };

    const response = await fetch(this.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`LLM API 请求失败 (${response.status}): ${errText.substring(0, 200)}`);
    }

    const data = await response.json();

    // 兼容不同API格式
    let content = '';
    if (data.choices?.[0]?.message?.content) {
      content = data.choices[0].message.content;
    } else if (data.response) {
      content = data.response;
    } else {
      throw new Error('LLM API 返回格式不兼容');
    }

    return content;
  }

  /**
   * 解析LLM返回的JSON
   */
  _parseResult(content, product) {
    // 尝试直接解析
    try {
      // 清理可能的markdown代码块
      let clean = content;
      if (clean.includes('```json')) {
        clean = clean.split('```json')[1].split('```')[0].trim();
      } else if (clean.includes('```')) {
        clean = clean.split('```')[1]?.split('```')[0]?.trim() || clean;
      }

      const parsed = JSON.parse(clean);

      return {
        id: product.id,
        ai_title: parsed.optimized_title || product.ali_title || '',
        ai_description: parsed.description || '',
        ai_tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 12) : [],
        ai_notes: parsed.notes || {},
      };
    } catch (e) {
      // JSON解析失败，提取关键字段
      return {
        id: product.id,
        ai_title: product.ali_title || '',
        ai_description: content.substring(0, 500),
        ai_tags: [],
        ai_notes: { raw: content },
      };
    }
  }
}
