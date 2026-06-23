/**
 * 1688 Auto Publisher - 后端服务 (Node.js)
 * 从1688选品，自动上架到小红书/抖音
 */
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

import { productRoutes } from './routes/products.js';
import { platformRoutes } from './routes/platforms.js';
import { aiRoutes } from './routes/ai.js';
import { previewRoutes } from './routes/preview.js';
import { taskRoutes } from './routes/tasks.js';
import { configRoutes } from './routes/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 8000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 静态文件 - 图片上传目录
const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(path.join(dataDir, 'images'), { recursive: true });
fs.mkdirSync(path.join(dataDir, 'exports'), { recursive: true });
fs.mkdirSync(path.join(dataDir, 'mock-images'), { recursive: true });
app.use('/data', express.static(dataDir));
app.use('/mock-images', express.static(path.join(dataDir, 'mock-images')));

// 路由
app.use('/api/products', productRoutes);
app.use('/api/platforms', platformRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/preview', previewRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/config', configRoutes);

// 健康检查
app.get('/', (req, res) => {
  res.json({
    name: '1688 Auto Publisher',
    version: '1.0.0',
    status: 'running',
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: '服务运行正常',
    timestamp: new Date().toISOString(),
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

// 启动
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ 1688 Auto Publisher 后端已启动`);
  console.log(`🌐 API: http://localhost:${PORT}`);
  console.log(`📖 前端: http://localhost:3000`);
});
