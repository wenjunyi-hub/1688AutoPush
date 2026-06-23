/**
 * 预览路由
 */
import { Router } from 'express';
import { getDb } from '../db.js';
import { config, configManager } from '../config.js';

export const previewRoutes = Router();

// GET /product/:id - 预览商品在平台上的效果
previewRoutes.get('/product/:id', (req, res) => {
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: '商品不存在' });
  }
  
  const platform = req.query.platform || 'xiaohongshu';
  const costPrice = product.cost_price || product.ali_price || 0;
  const defaultRate = platform === 'xiaohongshu'
    ? parseFloat(configManager.get('markup_xiaohongshu') || config.markup.xiaohongshu)
    : parseFloat(configManager.get('markup_douyin') || config.markup.douyin);
  const markdown = product.markdown_rate || defaultRate || 1.5;
  const sellPrice = product.sell_price || Math.round(costPrice * markdown * 100) / 100;
  const profitRate = sellPrice > 0 ? Math.round((sellPrice - costPrice) / sellPrice * 100 * 10) / 10 : 0;
  
  const preview = {
    product_id: product.id,
    platform,
    cost_price: costPrice,
    sell_price: sellPrice,
    markdown_rate: markdown,
    profit_rate: profitRate,
  };
  
  if (platform === 'xiaohongshu') {
    preview.title = product.ai_title || product.ali_title || '';
    preview.description = product.ai_description || '';
    preview.tags = safeParse(product.ai_tags) || [];
    preview.images = (safeParse(product.ai_images) || safeParse(product.ali_images) || []).slice(0, 6);
    preview.style = '种草风';
    preview.note_format = {
      cover_image: (safeParse(product.ai_images) || safeParse(product.ali_images) || [null])[0],
      title: product.ai_title || product.ali_title || '',
      body: (product.ai_description || '').substring(0, 200),
      tags: (safeParse(product.ai_tags) || []).slice(0, 5),
      price_display: `¥${sellPrice}`,
    };
  } else if (platform === 'douyin') {
    const notes = safeParse(product.ai_notes) || {};
    preview.title = product.ai_title || product.ali_title || '';
    preview.description = product.ai_description || '';
    preview.tags = safeParse(product.ai_tags) || [];
    preview.images = (safeParse(product.ai_images) || safeParse(product.ali_images) || []).slice(0, 9);
    preview.style = '带货风';
    preview.script_format = {
      title: notes.title || '',
      opening: notes['开场'] || '',
      selling_points: notes['卖点'] || '',
      closing: notes['促单'] || '',
    };
  }
  
  res.json({ success: true, preview });
});

// POST /financial - 财务预览
previewRoutes.post('/financial', (req, res) => {
  const costPrice = parseFloat(req.body.cost_price || 0);
  const markdownRate = parseFloat(req.body.markdown_rate || 1.5);
  const platformFeeRate = parseFloat(req.body.platform_fee_rate || 0.05);
  const shippingCost = parseFloat(req.body.shipping_cost || 5);
  
  const sellPrice = Math.round(costPrice * markdownRate * 100) / 100;
  const platformFee = Math.round(sellPrice * platformFeeRate * 100) / 100;
  const totalCost = Math.round((costPrice + platformFee + shippingCost) * 100) / 100;
  const profit = Math.round((sellPrice - totalCost) * 100) / 100;
  const profitRate = sellPrice > 0 ? Math.round(profit / sellPrice * 100 * 10) / 10 : 0;
  
  res.json({
    success: true,
    financial: {
      cost_price: costPrice,
      markdown_rate: markdownRate,
      sell_price: sellPrice,
      platform_fee_rate: platformFeeRate,
      platform_fee: platformFee,
      shipping_cost: shippingCost,
      total_cost: totalCost,
      profit,
      profit_rate: profitRate,
    },
  });
});

function safeParse(str) {
  if (!str) return null;
  try { return JSON.parse(str); } catch { return str; }
}
