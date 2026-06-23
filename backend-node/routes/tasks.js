/**
 * 任务管理路由
 */
import { Router } from 'express';
import { getDb } from '../db.js';

export const taskRoutes = Router();

// GET / - 任务列表
taskRoutes.get('/', (req, res) => {
  const db = getDb();
  const { status, platform, page = 1, page_size = 20 } = req.query;
  
  let sql = 'SELECT * FROM publish_tasks WHERE 1=1';
  const params = [];
  
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (platform) {
    sql += ' AND platform = ?';
    params.push(platform);
  }
  
  sql += ' ORDER BY created_at DESC';
  
  const offset = (parseInt(page) - 1) * parseInt(page_size);
  sql += ' LIMIT ? OFFSET ?';
  params.push(parseInt(page_size), offset);
  
  const rows = db.prepare(sql).all(...params);
  
  const items = rows.map(r => ({
    ...r,
    result: r.result ? safeParse(r.result) : null,
  }));
  
  res.json({ items });
});

// GET /stats - 任务统计
taskRoutes.get('/stats', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM publish_tasks').all();
  
  const stats = {
    total: rows.length,
    pending: 0,
    running: 0,
    success: 0,
    failed: 0,
    by_platform: {},
  };
  
  for (const t of rows) {
    const platform = t.platform || 'unknown';
    if (!stats.by_platform[platform]) {
      stats.by_platform[platform] = { total: 0, success: 0, failed: 0 };
    }
    stats.by_platform[platform].total += 1;
    
    if (t.status === 'success') {
      stats.success++;
      stats.by_platform[platform].success++;
    } else if (t.status === 'failed') {
      stats.failed++;
      stats.by_platform[platform].failed++;
    } else if (t.status === 'running') {
      stats.running++;
    } else {
      stats.pending++;
    }
  }
  
  res.json(stats);
});

function safeParse(str) {
  if (!str) return null;
  try { return JSON.parse(str); } catch { return str; }
}
