/**
 * 平台管理路由
 */
import { Router } from 'express';
import { getDb } from '../db.js';
import { config, configManager } from '../config.js';
import { Publisher } from '../modules/publisher.js';

export const platformRoutes = Router();
const publisher = new Publisher();

// GET /configs - 获取平台配置列表
platformRoutes.get('/configs', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM platform_configs').all();
  
  res.json({
    items: rows.map(r => ({
      id: r.id,
      platform: r.platform,
      name: r.name,
      is_active: !!r.is_active,
      created_at: r.created_at,
    })),
  });
});

// POST /configs - 保存平台配置
platformRoutes.post('/configs', (req, res) => {
  const db = getDb();
  const { platform, name = '', config: platformConfig = {}, is_active = true } = req.body;
  
  const existing = db.prepare(
    'SELECT id FROM platform_configs WHERE platform = ? AND name = ?'
  ).get(platform, name);
  
  if (existing) {
    db.prepare('UPDATE platform_configs SET config = ?, is_active = ? WHERE id = ?')
      .run(JSON.stringify(platformConfig), is_active ? 1 : 0, existing.id);
  } else {
    db.prepare('INSERT INTO platform_configs (platform, name, config, is_active) VALUES (?, ?, ?, ?)')
      .run(platform, name, JSON.stringify(platformConfig), is_active ? 1 : 0);
  }
  
  res.json({ success: true, message: `${platform} 配置已保存` });
});

// POST /publish/:productId - 发布商品
platformRoutes.post('/publish/:productId', async (req, res) => {
  const db = getDb();
  const productId = parseInt(req.params.productId);
  const { platform = 'xiaohongshu' } = req.body;
  
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) {
    return res.status(404).json({ error: '商品不存在' });
  }
  
  // 记录任务
  const taskResult = db.prepare(
    'INSERT INTO publish_tasks (product_id, platform, status) VALUES (?, ?, ?)'
  ).run(productId, platform, 'running');
  
  try {
    // 模拟发布
    const publishData = {
      ai_title: product.ai_title || product.ali_title,
      ai_description: product.ai_description || '',
      ai_images: safeParse(product.ai_images) || safeParse(product.ali_images) || [],
      sell_price: product.sell_price || (product.cost_price || 0) * 1.5,
      ai_tags: safeParse(product.ai_tags) || [],
      ai_notes: safeParse(product.ai_notes) || {},
      category_id: product.category_id || '',
    };
    
    // 调用发布器
    const result = await publisher.publish(publishData, platform);
    
    if (result.success) {
      db.prepare(`
        UPDATE products SET 
          status = 'published', published_platform = ?, published_id = ?,
          publish_time = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(platform, result.published_id, productId);
      
      db.prepare('UPDATE publish_tasks SET status = ?, result = ?, completed_at = datetime(\'now\') WHERE id = ?')
        .run('success', JSON.stringify(result), taskResult.lastInsertRowid);
    } else {
      db.prepare('UPDATE products SET status = \'failed\' WHERE id = ?').run(productId);
      db.prepare('UPDATE publish_tasks SET status = ?, error_message = ?, completed_at = datetime(\'now\') WHERE id = ?')
        .run('failed', result.message, taskResult.lastInsertRowid);
    }
    
    res.json(result);
  } catch (e) {
    db.prepare('UPDATE products SET status = \'failed\' WHERE id = ?').run(productId);
    db.prepare('UPDATE publish_tasks SET status = ?, error_message = ?, completed_at = datetime(\'now\') WHERE id = ?')
      .run('failed', e.message, taskResult.lastInsertRowid);
    
    res.status(500).json({ success: false, error: e.message });
  }
});

// GET /status - 平台状态
platformRoutes.get('/status', (req, res) => {
  const xhsConfigured = !!configManager.get('xhs_app_id');
  const dyConfigured = !!configManager.get('dy_app_id');
  
  res.json({
    platforms: [
      {
        name: '小红书',
        key: 'xiaohongshu',
        configured: xhsConfigured,
        markup: config.markup.xiaohongshu,
        methods: xhsConfigured ? ['api'] : ['mock'],
      },
      {
        name: '抖音',
        key: 'douyin',
        configured: dyConfigured,
        markup: config.markup.douyin,
        methods: dyConfigured ? ['api'] : ['mock'],
      },
    ],
    mockMode: !xhsConfigured && !dyConfigured,
  });
});

function safeParse(str) {
  if (!str) return null;
  try { return JSON.parse(str); } catch { return str; }
}


