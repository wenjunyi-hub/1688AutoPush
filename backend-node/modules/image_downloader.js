/**
 * 图片下载 & 本地存储模块
 * 将远程图片下载到本地 data/images/ 目录
 * 支持重试和并发
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import https from 'https';
import http from 'http';
import { URL } from 'url';

const IMAGES_DIR = path.join(process.cwd(), 'data', 'images');

fs.mkdirSync(IMAGES_DIR, { recursive: true });

// 域名→子目录映射
const DOMAIN_MAP = {
  'alicdn.com': '1688',
  'cbu01.alicdn.com': '1688',
  'gd3.alicdn.com': '1688',
  'gd4.alicdn.com': '1688',
  'img.alicdn.com': '1688',
  'taobaocdn.com': '1688',
  'mmbiz.qpic.cn': 'weixin',
  'pexels.com': 'pexels',
};

function detectSource(urlStr) {
  try {
    const hostname = new URL(urlStr).hostname;
    for (const [domain, source] of Object.entries(DOMAIN_MAP)) {
      if (hostname.includes(domain)) return source;
    }
    return 'web';
  } catch {
    return 'unknown';
  }
}

/**
 * 单张图片下载（带重试）
 */
function downloadSingle(urlStr, filepath, retries = 2) {
  return new Promise((resolve) => {
    if (!urlStr || urlStr.startsWith('/data/') || urlStr.startsWith('data:')) {
      return resolve(false);
    }

    const proto = urlStr.startsWith('https') ? https : http;

    const opts = {
      timeout: 20000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.1688.com/',
        'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
      },
    };

    const doRequest = (attempt) => {
      proto.get(urlStr, opts, (res) => {
        // 重定向
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const redirectUrl = res.headers.location.startsWith('http')
            ? res.headers.location
            : new URL(res.headers.location, urlStr).href;
          // 对新URL重新下载到同一个filepath
          return downloadSingle(redirectUrl, filepath, 0).then(resolve);
        }

        if (res.statusCode !== 200) {
          if (attempt < retries) {
            setTimeout(() => doRequest(attempt + 1), 1000);
            return;
          }
          return resolve(false);
        }

        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          if (buffer.length < 200) return resolve(false);
          try {
            fs.writeFileSync(filepath, buffer);
            resolve(true);
          } catch {
            resolve(false);
          }
        });
      }).on('error', () => {
        if (attempt < retries) {
          setTimeout(() => doRequest(attempt + 1), 1500);
        } else {
          resolve(false);
        }
      }).on('timeout', function () {
        this.destroy();
        if (attempt < retries) {
          setTimeout(() => doRequest(attempt + 1), 1500);
        } else {
          resolve(false);
        }
      });
    };

    doRequest(0);
  });
}

/**
 * 下载单张图片
 * @returns {Promise<string|null>} 本地路径 或 null
 */
export function downloadImage(urlStr, productId, index = 0) {
  return new Promise((resolve) => {
    if (!urlStr || urlStr.startsWith('/data/') || urlStr.startsWith('data:')) {
      return resolve(urlStr?.startsWith('/data/') ? urlStr : null);
    }

    const source = detectSource(urlStr);

    let ext = '.jpg';
    try {
      const pathname = new URL(urlStr).pathname;
      const parsed = path.extname(pathname).split('?')[0];
      if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(parsed)) {
        ext = parsed;
      }
    } catch {}

    const hash = crypto.createHash('md5').update(urlStr).digest('hex').slice(0, 12);
    const filename = `${productId}_${index}_${hash}${ext}`;
    const subDir = path.join(IMAGES_DIR, source);
    fs.mkdirSync(subDir, { recursive: true });
    const filepath = path.join(subDir, filename);
    const localPath = `/data/images/${source}/${filename}`;

    if (fs.existsSync(filepath)) {
      return resolve(localPath);
    }

    downloadSingle(urlStr, filepath).then((ok) => {
      if (ok) {
        const size = fs.statSync(filepath).size;
        console.log(`[Image] 已下载: ${filename} (${(size / 1024).toFixed(1)}KB)`);
        resolve(localPath);
      } else {
        resolve(null);
      }
    });
  });
}

/**
 * 批量下载商品图片（并行下载，最多3并发）
 */
export async function downloadImages(urls, productId) {
  if (!urls || urls.length === 0) return [];
  const results = [];

  // 分批并发（每批3张）
  const CONCURRENCY = 3;
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map((url, bi) => downloadImage(url, productId, i + bi))
    );
    results.push(...batchResults);
  }

  return results;
}
