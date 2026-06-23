/**
 * 商品管理路由
 */
import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { Ali1688Crawler } from '../modules/ali1688_crawler.js';
import { ImageProcessor } from '../modules/image_processor.js';
import { AIProcessor } from '../modules/ai_processor.js';
import { downloadImages } from '../modules/image_downloader.js';
import { Publisher } from '../modules/publisher.js';

export const productRoutes = Router();
const crawler = new Ali1688Crawler();
const imageProc = new ImageProcessor();
const aiProc = new AIProcessor();

// 检查各模块就绪状态的路由
productRoutes.get('/ready-status', (req, res) => {
  res.json({
    crawler: crawler.isReady(),
    ai: aiProc.isReady(),
    xiaohongshu: new Publisher().isXiaohongshuReady(),
    douyin: new Publisher().isDouyinReady(),
  });
});

// GET / - 商品列表
productRoutes.get('/', (req, res) => {
  const db = getDb();
  const { status, platform, search, page = 1, page_size = 20 } = req.query;
  
  let sql = 'SELECT * FROM products WHERE 1=1';
  let countSql = 'SELECT COUNT(*) as total FROM products WHERE 1=1';
  const params = [];
  
  if (status) {
    sql += ' AND status = ?';
    countSql += ' AND status = ?';
    params.push(status);
  }
  if (platform) {
    sql += ' AND target_platform = ?';
    countSql += ' AND target_platform = ?';
    params.push(platform);
  }
  if (req.query.ali_source) {
    sql += ' AND ali_source = ?';
    countSql += ' AND ali_source = ?';
    params.push(req.query.ali_source);
  }
  if (search) {
    sql += ' AND (ali_title LIKE ? OR ai_title LIKE ?)';
    countSql += ' AND (ali_title LIKE ? OR ai_title LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like);
  }
  
  sql += ' ORDER BY updated_at DESC';
  
  // 计算总数
  const totalRow = db.prepare(countSql).get(...params);
  const total = totalRow?.total || 0;
  
  // 分页
  const offset = (parseInt(page) - 1) * parseInt(page_size);
  sql += ` LIMIT ? OFFSET ?`;
  params.push(parseInt(page_size), offset);
  
  const rows = db.prepare(sql).all(...params);
  
  // 解析JSON字段
  const items = rows.map(row => ({
    ...row,
    ali_images: safeJsonParse(row.ali_images),
    ali_specs: safeJsonParse(row.ali_specs),
    ai_images: safeJsonParse(row.ai_images),
    ai_tags: safeJsonParse(row.ai_tags),
    ai_notes: safeJsonParse(row.ai_notes),
  }));
  
  res.json({ total, page: parseInt(page), page_size: parseInt(page_size), items });
});

// GET /:id - 商品详情
productRoutes.get('/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: '商品不存在' });
  }
  
  res.json({
    ...row,
    ali_images: safeJsonParse(row.ali_images),
    ali_specs: safeJsonParse(row.ali_specs),
    ai_images: safeJsonParse(row.ai_images),
    ai_tags: safeJsonParse(row.ai_tags),
    ai_notes: safeJsonParse(row.ai_notes),
  });
});

// ---------- SSE Helper ----------
/**
 * 发送SSE事件
 */
function sendSSE(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * 插入商品到数据库（公共方法）
 */
function insertProduct(item, url) {
  const db = getDb();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO products 
    (ali_product_id, ali_title, ali_price, ali_images, ali_detail, ali_url, ali_seller, ali_shop_name, ali_shop_url, ali_shop_score, ali_sales, ali_ship_from, ali_min_order, ali_specs, ali_source, cost_price, sell_price, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `);

  const images = item.images || (item.image ? [item.image] : []);
  const imageData = JSON.stringify(images.filter(Boolean));
  const sellPrice = (item.price || 0) * 1.5;

  const result = insertStmt.run(
    String(item.product_id || ''),
    item.title || '',
    item.price || 0,
    imageData,
    item.detail || '',
    url || item.url || '',
    item.seller || '',
    item.shop_name || item.seller || '',
    item.seller_url || '',
    item.shop_score || null,
    item.sales || '',
    item.ali_ship_from || '',
    item.ali_min_order || 0,
    JSON.stringify(item.ali_specs || null),
    item._source || 'playwright',
    item.price || 0,
    Math.round(sellPrice * 100) / 100,
  );
  return result.changes > 0;
}

// ---------- 搜索（仅搜索不导入）----------
productRoutes.post('/search', async (req, res) => {
  const { keyword, limit = 20, min_price = 0, max_price = 0 } = req.body;

  if (!keyword) {
    return res.status(400).json({ error: '请提供搜索关键词' });
  }

  if (!crawler.isReady()) {
    return res.status(400).json({
      error: '❌ 1688 Cookie 未配置',
      detail: '请在 Settings 页面填入1688 Cookie才能使用商品导入功能。',
      missingConfig: 'ali1688_cookie',
    });
  }

  try {
    const results = await crawler.searchProducts(keyword, {
      limit: Math.min(limit, 100), min_price, max_price
    });
    res.json({ success: true, total: results.length, items: results });
  } catch (e) {
    res.status(500).json({ error: '1688采集失败: ' + e.message });
  }
});

// ---------- 导入选中的商品（流式进度）----------
productRoutes.post('/import-selected', async (req, res) => {
  const { items } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: '请选择要导入的商品' });
  }

  if (!crawler.isReady()) {
    return res.status(400).json({
      error: '❌ 1688 Cookie 未配置',
      missingConfig: 'ali1688_cookie',
    });
  }

  const total = items.length;
  const logs = [];
  let importedCount = 0;
  let failedCount = 0;

  // SSE 流式响应
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  sendSSE(res, 'start', { total, message: `开始导入 ${total} 个商品...` });

  for (let i = 0; i < total; i++) {
    const item = items[i];
    const title = item.title || item.ali_title || `商品 #${i + 1}`;

    sendSSE(res, 'progress', {
      current: i + 1,
      total,
      percent: Math.round(((i) / total) * 100),
      message: `[${i + 1}/${total}] 正在导入: ${title.substring(0, 40)}...`,
    });

    try {
      // 图片下载
      const images = item.images || (item.image ? [item.image] : []);
      if (images.length > 0) {
        sendSSE(res, 'log', {
          level: 'info',
          message: `[${i + 1}/${total}] 下载图片 (${images.length}张) → ${item.product_id || '未知'}`,
        });
        const localImgs = await downloadImages(images, String(item.product_id || 'item_' + i));
        const processedImgs = localImgs.map((local, idx) => local || images[idx] || images[0]).filter(Boolean);
        item.images = processedImgs.length > 0 ? processedImgs : images;
      }

      const ok = insertProduct(item, item.url || '');
      if (ok) {
        importedCount++;
        logs.push({ level: 'success', message: `✔ 已导入: ${title.substring(0, 50)}` });
        sendSSE(res, 'log', { level: 'success', message: `✔ 成功导入: ${title.substring(0, 50)}` });
      } else {
        failedCount++;
        logs.push({ level: 'warn', message: `⚠ 跳过（重复）: ${title.substring(0, 50)}` });
        sendSSE(res, 'log', { level: 'warn', message: `⚠ 跳过（已存在）: ${title.substring(0, 50)}` });
      }
    } catch (e) {
      failedCount++;
      logs.push({ level: 'error', message: `✖ 失败: ${title.substring(0, 50)} - ${e.message}` });
      sendSSE(res, 'log', { level: 'error', message: `✖ 导入失败: ${title.substring(0, 50)} - ${e.message}` });
    }
  }

  sendSSE(res, 'complete', {
    total,
    imported: importedCount,
    failed: failedCount,
    message: `导入完成：成功 ${importedCount} 个，失败 ${failedCount} 个`,
    logs,
  });

  res.end();
});

// ---------- 按链接导入（流式进度）----------
productRoutes.post('/import', async (req, res) => {
  const { keyword, urls = [], limit = 20, min_price = 0, max_price = 0 } = req.body;

  if (!keyword && urls.length === 0) {
    return res.status(400).json({ error: '请提供搜索关键词或1688链接' });
  }

  if (!crawler.isReady()) {
    return res.status(400).json({
      error: '❌ 1688 Cookie 未配置',
      detail: '请在 Settings 页面填入1688 Cookie才能使用商品导入功能。',
      missingConfig: 'ali1688_cookie',
    });
  }

  // SSE 流式响应
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const logs = [];
  let importedCount = 0;
  let failedCount = 0;

  if (urls.length > 0) {
    // ---------- 链接导入 ----------
    const validUrls = urls.filter(u => u.trim()).slice(0, 20);
    sendSSE(res, 'start', { total: validUrls.length, message: `开始导入 ${validUrls.length} 个链接...` });

    for (let i = 0; i < validUrls.length; i++) {
      const url = validUrls[i].trim();
      sendSSE(res, 'progress', {
        current: i + 1,
        total: validUrls.length,
        percent: Math.round((i / validUrls.length) * 100),
        message: `[${i + 1}/${validUrls.length}] 正在采集: ${url.substring(0, 60)}...`,
      });

      try {
        sendSSE(res, 'log', { level: 'info', message: `[${i + 1}/${validUrls.length}] 访问详情页...` });
        const detail = await crawler.getProductByUrl(url);
        if (!detail) {
          failedCount++;
          sendSSE(res, 'log', { level: 'warn', message: `⚠ 未获取到商品信息: ${url.substring(0, 60)}` });
          continue;
        }

        // 图片下载
        const images = detail.images || [];
        if (images.length > 0) {
          sendSSE(res, 'log', { level: 'info', message: `  下载图片 (${images.length}张)` });
          const localImgs = await downloadImages(images, String(detail.product_id || 'url_' + i));
          const finalImgs = localImgs.map((local, idx) => local || images[idx] || images[0]).filter(Boolean);
          detail.images = finalImgs.length > 0 ? finalImgs : images;
        }

        const ok = insertProduct(detail, url);
        if (ok) {
          importedCount++;
          sendSSE(res, 'log', { level: 'success', message: `✔ 已导入: ${(detail.title || '').substring(0, 50)}` });
        } else {
          failedCount++;
          sendSSE(res, 'log', { level: 'warn', message: `⚠ 跳过（重复）: ${(detail.title || '').substring(0, 50)}` });
        }
      } catch (e) {
        failedCount++;
        sendSSE(res, 'log', { level: 'error', message: `✖ 采集失败: ${url.substring(0, 50)} - ${e.message}` });
      }
    }
  } else if (keyword) {
    // ---------- 关键词搜索+直接导入（向后兼容） ----------
    sendSSE(res, 'start', { total: 0, message: `正在搜索「${keyword}」...` });

    let results;
    try {
      results = await crawler.searchProducts(keyword, {
        limit: Math.min(limit, 100), min_price, max_price
      });
    } catch (e) {
      sendSSE(res, 'log', { level: 'error', message: '1688采集失败: ' + e.message });
      sendSSE(res, 'complete', { total: 0, imported: 0, failed: 0, message: '采集失败', logs });
      res.end();
      return;
    }

    sendSSE(res, 'log', { level: 'info', message: `搜索到 ${results.length} 个商品，开始导入...` });
    sendSSE(res, 'progress', { current: 0, total: results.length, percent: 0, message: `共 ${results.length} 个商品，开始导入` });

    for (let i = 0; i < results.length; i++) {
      const item = results[i];
      const title = item.title || `商品 #${i + 1}`;
      sendSSE(res, 'progress', {
        current: i + 1,
        total: results.length,
        percent: Math.round((i / results.length) * 100),
        message: `[${i + 1}/${results.length}] 导入: ${title.substring(0, 40)}...`,
      });

      try {
        const images = item.images || (item.image ? [item.image] : []);
        if (images.length > 0) {
          sendSSE(res, 'log', { level: 'info', message: `[${i + 1}/${results.length}] 下载图片 (${images.length}张)` });
          const localImgs = await downloadImages(images, String(item.product_id || 'item_' + i));
          const finalImgs = localImgs.map((local, idx) => local || images[idx] || images[0]).filter(Boolean);
          item.images = finalImgs.length > 0 ? finalImgs : images;
        }

        const ok = insertProduct(item, item.url || '');
        if (ok) {
          importedCount++;
          sendSSE(res, 'log', { level: 'success', message: `✔ 已导入: ${title.substring(0, 50)}` });
        } else {
          failedCount++;
          sendSSE(res, 'log', { level: 'warn', message: `⚠ 跳过（重复）: ${title.substring(0, 50)}` });
        }
      } catch (e) {
        failedCount++;
        sendSSE(res, 'log', { level: 'error', message: `✖ 失败: ${title.substring(0, 50)} - ${e.message}` });
      }
    }
  }

  sendSSE(res, 'complete', {
    total: importedCount + failedCount,
    imported: importedCount,
    failed: failedCount,
    message: `导入完成：成功 ${importedCount} 个，失败 ${failedCount} 个`,
    logs,
  });

  res.end();
});

// PUT /:id - 更新商品
productRoutes.put('/:id', (req, res) => {
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: '商品不存在' });
  }
  
  const updates = [];
  const params = [];
  const allowedFields = ['ai_title', 'ai_description', 'ai_tags', 'ai_images', 'sell_price', 'cost_price', 'markdown_rate', 'status', 'target_platform', 'category_id'];
  
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      if (['ai_tags', 'ai_images'].includes(field)) {
        updates.push(`${field} = ?`);
        params.push(JSON.stringify(req.body[field]));
      } else {
        updates.push(`${field} = ?`);
        params.push(req.body[field]);
      }
    }
  }
  
  if (req.body.sell_price && (product.cost_price || req.body.cost_price)) {
    const cost = req.body.cost_price || product.cost_price;
    const profit = ((req.body.sell_price - cost) / req.body.sell_price * 100);
    updates.push('expected_profit_rate = ?');
    params.push(Math.round(profit * 10) / 10);
  }
  
  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    db.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`).run(...params, req.params.id);
  }
  
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  res.json({
    success: true,
    product: {
      ...updated,
      ali_images: safeJsonParse(updated.ali_images),
      ali_specs: safeJsonParse(updated.ali_specs),
      ai_images: safeJsonParse(updated.ai_images),
      ai_tags: safeJsonParse(updated.ai_tags),
      ai_notes: safeJsonParse(updated.ai_notes),
    },
  });
});

// DELETE /:id - 删除商品
productRoutes.delete('/:id', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: '商品不存在' });
  }
  res.json({ success: true, message: '已删除' });
});

// POST /batch-delete - 批量删除
productRoutes.post('/batch-delete', (req, res) => {
  const db = getDb();
  const { ids = [] } = req.body;
  if (ids.length === 0) {
    return res.status(400).json({ error: '请选择要删除的商品' });
  }
  
  const placeholders = ids.map(() => '?').join(',');
  const result = db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).run(...ids);
  
  res.json({ success: true, deleted: result.changes });
});

// POST /batch-process-ai - 批量AI处理
productRoutes.post('/batch-process-ai', async (req, res) => {
  const db = getDb();
  const { ids = [] } = req.body;
  if (ids.length === 0) {
    return res.status(400).json({ error: '请选择商品' });
  }
  
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM products WHERE id IN (${placeholders})`).all(...ids);
  
  let processed = 0;
  const errors = [];
  
  for (const product of rows) {
    try {
      const platform = product.target_platform || 'xiaohongshu';
      const prodData = {
        ali_title: product.ali_title,
        ali_detail: product.ali_detail,
        ali_price: product.ali_price,
      };
      
      const aiTitle = await aiProc.optimizeTitle(product.ali_title || '', platform);
      const aiDesc = await aiProc.generateDescription(prodData, platform);
      const aiTags = await aiProc.generateTags(prodData, platform);
      const aiNotes = await aiProc.generateNote(prodData, platform);
      
      db.prepare(`
        UPDATE products SET 
          ai_title = ?, ai_description = ?, ai_tags = ?, ai_notes = ?,
          status = 'ai_processed', updated_at = datetime('now')
        WHERE id = ?
      `).run(
        aiTitle,
        aiDesc,
        JSON.stringify(aiTags),
        JSON.stringify(aiNotes),
        product.id,
      );
      
      processed++;
    } catch (e) {
      errors.push({ id: product.id, error: e.message });
    }
  }
  
  res.json({
    success: true,
    processed,
    errors,
    message: `AI处理完成，成功 ${processed} 个，失败 ${errors.length} 个`,
  });
});

function safeJsonParse(str) {
  if (!str) return null;
  try { return JSON.parse(str); } catch { return str; }
}
