/**
 * 设置/配置路由
 * 使用 configManager 统一的读写逻辑
 */
import { Router } from 'express';
import { config, configManager } from '../config.js';

export const configRoutes = Router();

// GET / - 获取当前配置（隐藏敏感字段）
configRoutes.get('/', (req, res) => {
  const all = configManager.getAll();
  res.json({
    ...all,
    // 隐藏敏感字段的实际值
    ai_api_key: all.ai_api_key ? '***已配置***' : '',
    xhs_app_id: all.xhs_app_id ? '***已配置***' : '',
    xhs_app_secret: all.xhs_app_secret ? '***已配置***' : '',
    xhs_access_token: all.xhs_access_token ? '***已配置***' : '',
    dy_app_id: all.dy_app_id ? '***已配置***' : '',
    dy_app_secret: all.dy_app_secret ? '***已配置***' : '',
    dy_access_token: all.dy_access_token ? '***已配置***' : '',
    ali_cookie: all.ali_cookie || '',
  });
});

// PUT / - 保存配置
configRoutes.put('/', (req, res) => {
  configManager.setAll(req.body);
  res.json({
    success: true,
    message: '配置已保存',
  });
});

// GET /fetch-cookie - 从Firefox自动获取Cookie
configRoutes.get('/fetch-cookie', async (req, res) => {
  try {
    const { Ali1688Crawler } = await import('../modules/ali1688_crawler.js');
    const crawler = new Ali1688Crawler();
    const cookie = await crawler._getActiveCookie();
    if (cookie) {
      res.json({
        success: true,
        cookie,
        has_tk: cookie.includes('_m_h5_tk'),
        length: cookie.length,
        message: '已从Firefox获取Cookie',
      });
    } else {
      res.json({
        success: false,
        cookie: null,
        message: '无法从Firefox获取Cookie，请手动复制',
      });
    }
  } catch (e) {
    res.status(500).json({
      success: false,
      message: '获取Cookie失败: ' + e.message,
    });
  }
});
