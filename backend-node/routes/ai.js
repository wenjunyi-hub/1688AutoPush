/**
 * AI处理路由（独立调用）
 */
import { Router } from 'express';
import { AIProcessor } from '../modules/ai_processor.js';
import { config, configManager } from '../config.js';

export const aiRoutes = Router();
const aiProc = new AIProcessor();

// POST /optimize-title
aiRoutes.post('/optimize-title', async (req, res) => {
  const { title = '', platform = 'xiaohongshu', keywords = [] } = req.body;
  if (!title) return res.status(400).json({ error: '请输入标题' });
  
  const result = await aiProc.optimizeTitle(title, platform, keywords);
  res.json({ success: true, original: title, optimized: result });
});

// POST /generate-description
aiRoutes.post('/generate-description', async (req, res) => {
  const { title = '', detail = '', platform = 'xiaohongshu' } = req.body;
  if (!title) return res.status(400).json({ error: '请输入商品标题' });
  
  const result = await aiProc.generateDescription({ ali_title: title, ali_detail: detail }, platform);
  res.json({ success: true, description: result });
});

// POST /generate-tags
aiRoutes.post('/generate-tags', async (req, res) => {
  const { title = '', platform = 'xiaohongshu' } = req.body;
  if (!title) return res.status(400).json({ error: '请输入商品标题' });
  
  const result = await aiProc.generateTags({ ali_title: title }, platform);
  res.json({ success: true, tags: result });
});

// POST /generate-note
aiRoutes.post('/generate-note', async (req, res) => {
  const { title = '', detail = '', platform = 'xiaohongshu' } = req.body;
  if (!title) return res.status(400).json({ error: '请输入商品标题' });
  
  const result = await aiProc.generateNote({ ali_title: title, ali_detail: detail }, platform);
  res.json({ success: true, note: result });
});

// POST /check-compliance
aiRoutes.post('/check-compliance', (req, res) => {
  const { text = '' } = req.body;
  if (!text) return res.status(400).json({ error: '请输入要检测的文字' });
  
  const bannedFound = [];
  const bannedWords = configManager.get('banned_words') || config.bannedKeywords;
  for (const word of bannedWords) {
    if (text.includes(word)) {
      const positions = [];
      let idx = text.indexOf(word);
      while (idx !== -1) {
        positions.push(idx);
        idx = text.indexOf(word, idx + 1);
      }
      bannedFound.push({ word, positions });
    }
  }
  
  res.json({
    success: true,
    compliant: bannedFound.length === 0,
    banned_words: bannedFound,
    suggestion: bannedFound.length > 0
      ? `发现 ${bannedFound.length} 个违禁词，请修改`
      : '内容合规',
  });
});
