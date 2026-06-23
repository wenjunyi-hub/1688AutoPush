/**
 * 多端自动发布引擎
 * 纯真实模式 — 必须配置开放平台API凭证才能发布
 *
 * 小红书：开放平台 API
 * 抖音：开放平台 API
 */
import { configManager } from '../config.js';

export class Publisher {
  constructor() {
    // 小红书配置
    this.xhsAppId = configManager.get('xhs_app_id');
    this.xhsAppSecret = configManager.get('xhs_app_secret');
    this.xhsAccessToken = configManager.get('xhs_access_token');

    // 抖音配置
    this.douyinAppId = configManager.get('dy_app_id');
    this.douyinAppSecret = configManager.get('dy_app_secret');
    this.douyinAccessToken = configManager.get('dy_access_token');
  }

  /**
   * 发布到指定平台
   */
  async publish(product, platform) {
    if (platform === 'xiaohongshu') {
      return this.publishToXiaohongshu(product);
    } else if (platform === 'douyin') {
      return this.publishToDouyin(product);
    } else if (platform === 'both') {
      const xhsResult = await this.publishToXiaohongshu(product);
      const dyResult = await this.publishToDouyin(product);
      return {
        success: xhsResult.success && dyResult.success,
        results: { xiaohongshu: xhsResult, douyin: dyResult },
      };
    }
    throw new Error(`未知平台: ${platform}`);
  }

  // ==================== 小红书 ====================

  isXiaohongshuReady() {
    return !!(this.xhsAppId && this.xhsAppSecret && this.xhsAccessToken);
  }

  getMissingPlatformConfig(platform) {
    if (platform === 'xiaohongshu') {
      return '小红书 App ID / App Secret / Access Token';
    }
    if (platform === 'douyin') {
      return '抖音 App ID / App Secret / Access Token';
    }
    return '平台凭证';
  }

  async publishToXiaohongshu(product) {
    if (!this.isXiaohongshuReady()) {
      throw new Error(
        '❌ 小红书 API 凭证未配置，无法发布。\n' +
        '请在 Settings 页填写小红书开放平台的 App ID、App Secret 和 Access Token。'
      );
    }

    console.log(`[小红书] 真实发布: ${(product.ai_title || product.ali_title || '').substring(0, 30)}`);

    // 小红书开放平台 API
    const apiUrl = 'https://openapi.xiaohongshu.com/api/note/publish';
    const title = product.ai_title || product.ali_title || '商品分享';
    const content = product.ai_description || product.ai_notes?.xiaohongshu || '';
    const tags = (product.ai_tags || []).slice(0, 5);

    const body = {
      access_token: this.xhsAccessToken,
      title: title,
      content: content,
      image_urls: product.ali_images || [],
      tags: tags,
      source: '1688_auto_publisher',
    };

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.xhsAccessToken}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errData = await response.text();
      throw new Error(`小红书发布失败 (${response.status}): ${errData.substring(0, 200)}`);
    }

    const data = await response.json();
    return {
      success: true,
      platform: 'xiaohongshu',
      note_id: data.note_id || data.data?.note_id || '',
      message: `小红书发布成功！笔记ID: ${data.note_id || data.data?.note_id || ''}`,
      raw: data,
    };
  }

  // ==================== 抖音 ====================

  isDouyinReady() {
    return !!(this.douyinAppId && this.douyinAppSecret && this.douyinAccessToken);
  }

  async publishToDouyin(product) {
    if (!this.isDouyinReady()) {
      throw new Error(
        '❌ 抖音 API 凭证未配置，无法发布。\n' +
        '请在 Settings 页填写抖音开放平台的 App ID、App Secret 和 Access Token。'
      );
    }

    console.log(`[抖音] 真实发布: ${(product.ai_title || product.ali_title || '').substring(0, 30)}`);

    // 抖音开放平台 API
    const apiUrl = 'https://open.douyin.com/api/douyin/v1/product/publish';
    const title = product.ai_title || product.ali_title || '商品分享';
    const content = product.ai_description || product.ai_notes?.douyin || '';
    const tags = (product.ai_tags || []).slice(0, 5);

    const body = {
      access_token: this.douyinAccessToken,
      title: title,
      content: content,
      image_urls: product.ali_images || [],
      tags: tags,
      source: '1688_auto_publisher',
    };

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.douyinAccessToken}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errData = await response.text();
      throw new Error(`抖音发布失败 (${response.status}): ${errData.substring(0, 200)}`);
    }

    const data = await response.json();
    return {
      success: true,
      platform: 'douyin',
      item_id: data.item_id || data.data?.item_id || '',
      message: `抖音发布成功！商品ID: ${data.item_id || data.data?.item_id || ''}`,
      raw: data,
    };
  }
}
