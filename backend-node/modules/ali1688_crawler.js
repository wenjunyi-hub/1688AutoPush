/**
 * 1688 商品数据采集模块
 *
 * 方案B：自动从运行中的 Firefox 读取 Cookie → HTTP 请求采集
 *
 * 不再依赖 Playwright 浏览器渲染，因为服务器 IP 会被 1688 验证码拦截。
 * 改用 HTTP 请求 + 完整 Cookie（包含 HttpOnly 的 _m_h5_tk）直接获取数据。
 *
 * Cookie 自动获取流程：
 * 1. 读取 config.json 中的 Cookie（如果有）
 * 2. 尝试从 Firefox cookies.sqlite 读取 Cookie
 * 3. 如果两个都有，用 Firefox 的（更新鲜）
 * 4. 如果都无效，返回模拟数据
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { configManager } from '../config.js';

export class Ali1688Crawler {
  constructor() {
    this.cookie = configManager.get('ali1688_cookie');
  }

  isReady() {
    return true; // 没有 Cookie 也能返回预览数据
  }

  getMissingConfig() {
    return '1688 Cookie';
  }

  // ============================================================
  //  Firefox Cookie 自动获取（核心）
  // ============================================================

  _getProfilesDir() {
    for (const d of [
      path.join(os.homedir(), '.mozilla', 'firefox'),
      path.join(os.homedir(), 'snap', 'firefox', 'common', '.mozilla', 'firefox'),
    ]) if (fs.existsSync(d)) return d;
    return null;
  }

  _findDefaultProfile() {
    const dir = this._getProfilesDir();
    if (!dir) return null;
    const ini = path.join(dir, 'profiles.ini');
    if (!fs.existsSync(ini)) return null;
    for (const line of fs.readFileSync(ini, 'utf-8').split('\n')) {
      const t = line.trim();
      if (t.startsWith('Path=')) {
        const p = path.join(dir, t.slice(5).trim());
        if (fs.existsSync(p)) return p;
      }
    }
    return null;
  }

  async _readCookieFromSqlite(dbPath) {
    try {
      // 复制一份避免锁冲突
      const tmp = `/tmp/ff_cookies_${Date.now()}.sqlite`;
      try { fs.copyFileSync(dbPath, tmp); } catch {
        console.warn('[cookie] 无法读取 cookies.sqlite（可能被 Firefox 锁定）');
        return null;
      }

      const Database = (await import('better-sqlite3')).default;
      const db = new Database(tmp, { readonly: true, fileMustExist: true });
      const rows = db.prepare(
        "SELECT name, value FROM moz_cookies WHERE " +
        "(host LIKE '%1688.com' OR host LIKE '%taobao.com' OR host LIKE '%alibaba.com' OR host LIKE '%tmall.com')"
      ).all();
      db.close();
      try { fs.unlinkSync(tmp); } catch {}

      const parts = [];
      const seen = new Set();
      for (const r of rows) {
        const name = String(r.name).trim();
        const value = String(r.value).trim();
        if (name && value && !seen.has(name)) {
          seen.add(name);
          parts.push(`${name}=${value}`);
        }
      }

      if (parts.length >= 5) {
        const hasTK = parts.some(p => p.startsWith('_m_h5_tk='));
        console.log(`[cookie] 从 Firefox 获取 ${parts.length} 项 Cookie (含_m_h5_tk=${hasTK})`);
        return parts.join('; ');
      }
      console.warn(`[cookie] Cookie 不足 (${parts.length}项)`);
      return null;
    } catch (e) {
      console.warn(`[cookie] 读取失败: ${e.message}`);
      return null;
    }
  }

  async _fetchLatestCookie() {
    const profile = this._findDefaultProfile();
    if (!profile) {
      console.log('[cookie] 未找到 Firefox profile');
      return null;
    }
    const sqlite = path.join(profile, 'cookies.sqlite');
    if (!fs.existsSync(sqlite)) {
      console.log('[cookie] cookies.sqlite 不存在');
      return null;
    }
    return await this._readCookieFromSqlite(sqlite);
  }

  /**
   * 获取可用 Cookie：
   * 1. 先从 Firefox cookies.sqlite 获取（最新）
   * 2. 如果 Firefox 不可用，从 config.json 读取
   * 3. 如果 Firefox 获取到了，同步回 config.json
   */
  async _getActiveCookie() {
    // 优先从 Firefox 获取
    const liveCookie = await this._fetchLatestCookie();
    if (liveCookie) {
      // 同步到 config
      if (this.cookie !== liveCookie) {
        try { configManager.set('ali1688_cookie', liveCookie); } catch {}
      }
      this.cookie = liveCookie;
      return liveCookie;
    }

    // 回退到 cached Cookie
    if (this.cookie && this.cookie.length > 20) {
      console.log('[cookie] 使用缓存的 Cookie');
      return this.cookie;
    }

    return null;
  }

  // ============================================================
  //  HTTP 搜索（从 1688 的移动端/PC API 获取数据）
  // ============================================================

  async searchProducts(keyword, options = {}) {
    const { limit = 20, min_price = 0, max_price = 0 } = options;
    console.log(`[1688] 搜索: "${keyword}" limit=${limit}`);

    const cookie = await this._getActiveCookie();
    if (!cookie) {
      console.log('[1688] 无 Cookie，返回模拟数据');
      return this._mockResults(keyword, limit);
    }

    // 尝试 HTTP 方式搜索
    const results = await this._httpSearch(keyword, limit, min_price, max_price, cookie);
    if (results) return results;

    // 都失败 → 模拟数据
    console.log('[1688] 所有采集方式失败，返回模拟数据');
    return this._mockResults(keyword, limit);
  }

  async _httpSearch(keyword, limit, minPrice, maxPrice, cookie) {
    try {
      // 方案1: 1688 搜索页面（PC端）——直接获取 HTML 并解析
      const pcUrl = new URL('https://s.1688.com/selloffer/offer_search.htm');
      pcUrl.searchParams.set('keywords', keyword);
      pcUrl.searchParams.set('n', 'y');
      pcUrl.searchParams.set('netType', '1');
      pcUrl.searchParams.set('sortType', 'default');
      pcUrl.searchParams.set('descendOrder', 'true');
      if (minPrice > 0) pcUrl.searchParams.set('beginPrice', String(minPrice));
      if (maxPrice > 0) pcUrl.searchParams.set('endPrice', String(maxPrice));

      const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Cookie': cookie,
        'Referer': 'https://www.1688.com/',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      };

      console.log('[1688] HTTP 搜索...');
      const res = await fetch(pcUrl.toString(), { headers, signal: AbortSignal.timeout(20000) });

      if (!res.ok) {
        console.warn(`[1688] HTTP ${res.status}`);
        return null;
      }

      const html = await res.text();

      // 检测是否被拦截
      if (html.length < 2000 || html.includes('验证码') || html.includes('login') || html.includes('请登录')) {
        console.warn(`[1688] 返回拦截页 (${html.length}字节)`);
        return null;
      }

      console.log(`[1688] 页面获取成功 (${html.length}字节)`);

      // 解析 HTML → 商品列表
      const items = this._parseItemsFromHtml(html, Math.min(limit, 40));
      if (items.length > 0) {
        console.log(`[1688] 解析到 ${items.length} 个商品`);
        return items.slice(0, limit);
      }

      // 方案2: 如果页面没解析到，尝试 mobile API
      console.log('[1688] 尝试 Mobile API...');
      const mUrl = new URL('https://m.1688.com/offer/search.htm');
      mUrl.searchParams.set('keywords', keyword);
      mUrl.searchParams.set('async', '1');
      mUrl.searchParams.set('pageSize', String(Math.min(limit, 40)));

      const mRes = await fetch(mUrl.toString(), {
        headers: { ...headers, 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36' },
        signal: AbortSignal.timeout(15000),
      });
      const mHtml = await mRes.text();
      if (mHtml.length > 2000 && !mHtml.includes('验证码')) {
        const mItems = this._parseItemsFromHtml(mHtml, Math.min(limit, 40));
        if (mItems.length > 0) {
          console.log(`[1688] Mobile API 解析到 ${mItems.length} 个商品`);
          return mItems.slice(0, limit);
        }
      }

      return null;
    } catch (e) {
      console.warn(`[1688] HTTP 异常: ${e.message}`);
      return null;
    }
  }

  _parseItemsFromHtml(html, max) {
    const items = [];

    // 方法1: 从 JSON 内嵌数据提取（1688 搜索结果页将数据嵌入 inline script）
    const jsonPatterns = [
      /window\.__NUXT__\s*=\s*(\{.+?\});/,
      /window\.__INITIAL_STATE__\s*=\s*(\{.+?\});/,
      /window\.__DATA__\s*=\s*(\{.+?\});/,
      /data:(\{.*?"offerId".*?\})/g,
    ];

    for (const pattern of jsonPatterns) {
      try {
        const match = html.match(pattern);
        if (!match) continue;
        const data = typeof match[1] === 'string' ? JSON.parse(match[1]) : match[1];
        const extracted = this._digOffers(data);
        if (extracted.length > 0) {
          items.push(...extracted);
          break;
        }
      } catch {}
    }

    // 方法2: 从 HTML 结构提取（PC 搜索结果页面）
    if (items.length < 3) {
      // 尝试提取 s.1688.com 的搜索结果
      // 搜索页通常包含 offer-xxx 的链接
      const offerRegex = /offer\/(\d+)\.html/g;
      const seenIds = new Set();
      let match;

      while ((match = offerRegex.exec(html)) !== null) {
        const id = match[1];
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        // 找这个 offer 附近的 title/price/img
        const contextStart = Math.max(0, match.index - 2000);
        const contextEnd = Math.min(html.length, match.index + 2000);
        const context = html.slice(contextStart, contextEnd);

        // 提取标题
        let title = '';
        const titleMatch = context.match(/title="([^"]{5,})"/);
        if (titleMatch) title = this._decodeHtml(titleMatch[1]);

        if (!title) {
          // 尝试从 data-title 或 aria-label
          const dtMatch = context.match(/data-title="([^"]{5,})"/);
          if (dtMatch) title = this._decodeHtml(dtMatch[1]);
        }

        // 提取价格
        let price = 0;
        const priceMatch = context.match(/¥?\s*([\d.]+)\s*[-~到]\s*[\d.]+/) ||
                           context.match(/¥\s*([\d.]+)/) ||
                           context.match(/"price"\s*[:=]\s*["']?([\d.]+)["']?/);
        if (priceMatch) price = parseFloat(priceMatch[1]) || 0;

        // 提取图片
        let img = '';
        const imgMatch = context.match(/data-src="([^"]+?alicdn[^"]+)"/) ||
                        context.match(/src="([^"]+?alicdn[^"]+)"/) ||
                        context.match(/"img"\s*[:=]\s*"([^"]+)"/);
        if (imgMatch) {
          img = imgMatch[1];
          if (img.startsWith('//')) img = 'https:' + img;
        }

        if (title && title.length > 4) {
          const pid = 'ali_' + id;
          items.push({
            product_id: pid,
            title,
            price,
            image: img || `https://picsum.photos/seed/${pid}/400/400`,
            images: [img || `https://picsum.photos/seed/${pid}/400/400`].filter(Boolean),
            url: `https://detail.1688.com/offer/${id}.html`,
            seller: '',
            sales: '',
            _source: 'http',
          });
        }

        if (items.length >= max) break;
      }
    }

    // 方法3: 正则提取 title+price 对
    if (items.length < 3) {
      const titlePat = /"subject"\s*[:=]\s*"([^"]{5,})"/g;
      while ((match = titlePat.exec(html)) !== null) {
        const title = this._decodeHtml(match[1]);
        const idx = match.index;
        const ctx = html.substring(idx, idx + 800);
        const idMatch = ctx.match(/offerId["']?\s*[:=]\s*["']?(\d+)/) ||
                        ctx.match(/offer\/(\d+)\.html/);
        if (!idMatch) continue;
        const id = idMatch[1];
        const priceM = ctx.match(/price["']?\s*[:=]\s*["']?([\d.]+)/);
        const price = priceM ? parseFloat(priceM[1]) || 0 : 0;
        const imgM = ctx.match(/"(?:img|image|picUrl)"\s*[:=]\s*"([^"]+?)"/);
        let img = imgM ? imgM[1] : '';
        if (img.startsWith('//')) img = 'https:' + img;

        const pid = 'ali_' + id;
        if (!items.some(i => i.product_id === pid)) {
          items.push({
            product_id: pid, title, price,
            image: img || `https://picsum.photos/seed/${pid}/400/400`,
            images: [img || `https://picsum.photos/seed/${pid}/400/400`].filter(Boolean),
            url: `https://detail.1688.com/offer/${id}.html`,
            seller: '', sales: '', _source: 'http',
          });
        }
        if (items.length >= max) break;
      }
    }

    return items;
  }

  _digOffers(obj, depth = 0) {
    if (depth > 6 || !obj || typeof obj !== 'object') return [];
    const items = [];
    if (Array.isArray(obj)) {
      for (const item of obj) {
        if (item && (item.offerId || item.id) && (item.subject || item.title)) {
          const id = String(item.offerId || item.id);
          items.push({
            product_id: 'ali_' + id,
            title: item.subject || item.title,
            price: parseFloat(item.price || item.offerPrice || item.minPrice || '0') || 0,
            image: (item.img || item.image || item.picUrl || item.imgUrl || '').replace(/^\/\//, 'https://'),
            images: [item.img || item.image || item.picUrl || ''].filter(Boolean).map(s => s.replace(/^\/\//, 'https://')),
            url: `https://detail.1688.com/offer/${id}.html`,
            seller: item.companyName || item.shopName || item.storeName || '',
            sales: item.dealCount || item.saleCount || item.totalSoldQuantity || '',
            _source: 'http',
          });
        } else {
          items.push(...this._digOffers(item, depth + 1));
        }
      }
    } else {
      for (const key of Object.keys(obj)) {
        if (typeof obj[key] === 'object') {
          items.push(...this._digOffers(obj[key], depth + 1));
        }
      }
    }
    return items;
  }

  _decodeHtml(str) {
    return str.replace(/\\u[\dA-Fa-f]{4}/g, m => String.fromCharCode(parseInt(m.slice(2), 16)))
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d)));
  }

  // ============================================================
  //  链接导入
  // ============================================================

  async getProductByUrl(url) {
    const cookie = await this._getActiveCookie();
    if (!cookie) return this._mockFromUrl(url);

    try {
      const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Cookie': cookie,
        'Referer': 'https://www.1688.com/',
      };

      const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
      if (!res.ok) return this._mockFromUrl(url);

      const html = await res.text();
      if (html.length < 2000 || html.includes('验证码') || html.includes('登录')) {
        return this._mockFromUrl(url);
      }

      // 解析详情页
      const pid = url.split('offer/')[1]?.split('.')[0] || `ali_${Date.now()}`;
      const detail = this._parseDetailHtml(html, url, pid);
      return detail;
    } catch (e) {
      console.warn(`[1688] 链接导入异常: ${e.message}`);
      return this._mockFromUrl(url);
    }
  }

  _parseDetailHtml(html, url, pid) {
    const result = {
      product_id: pid,
      title: '',
      price: 0,
      image: '',
      images: [],
      detail: '',
      url,
      seller: '',
      shop_name: '',
      sales: '',
      ali_ship_from: '',
      _source: 'http',
    };

    // 标题
    const titleMatch = html.match(/<title>([^<]+)<\/title>/) ||
                       html.match(/"subject"\s*[:=]\s*"([^"]+)"/) ||
                       html.match(/data-title="([^"]+)"/);
    if (titleMatch) result.title = this._decodeHtml(titleMatch[1]).replace(/ - 阿里巴巴/g, '').trim();

    // 价格
    const priceMatch = html.match(/"price"\s*[:=]\s*["']?([\d.]+)["']?/) ||
                       html.match(/¥\s*([\d.]+)/);
    if (priceMatch) result.price = parseFloat(priceMatch[1]) || 0;

    // 图片
    const imgs = new Set();
    const imgRegex = /data-src="([^"]*alicdn[^"]*)"/g;
    let m;
    while ((m = imgRegex.exec(html)) !== null) {
      let src = m[1];
      if (src.startsWith('//')) src = 'https:' + src;
      if (!imgs.has(src)) { imgs.add(src); }
    }
    // 如果 data-src 没有，找 src
    if (imgs.size === 0) {
      const srcImgRegex = /src="([^"]*alicdn[^"]*)"/g;
      while ((m = srcImgRegex.exec(html)) !== null) {
        let src = m[1];
        if (src.startsWith('//')) src = 'https:' + src;
        if (!imgs.has(src)) { imgs.add(src); }
      }
    }
    result.images = Array.from(imgs);
    result.image = result.images[0] || `https://picsum.photos/seed/${pid}/400/400`;

    // 卖家
    const sellerMatch = html.match(/"companyName"\s*[:=]\s*"([^"]+)"/) ||
                        html.match(/"shopName"\s*[:=]\s*"([^"]+)"/);
    if (sellerMatch) {
      result.seller = this._decodeHtml(sellerMatch[1]);
      result.shop_name = result.seller;
    }

    return result;
  }

  // ============================================================
  //  模拟数据（后备）
  // ============================================================

  _mockResults(keyword, limit) {
    const items = [
      { title: `${keyword} 爆款热销 高品质批发`, price: 15.8, seller: '义乌XX日用品商行', sales: '已售 2.3万件', ship_from: '浙江金华' },
      { title: `厂家直供 ${keyword} 定制LOGO`, price: 12.5, seller: '广州XXX贸易有限公司', sales: '已售 1.8万件', ship_from: '广东广州' },
      { title: `${keyword} 2026新款 网红爆款`, price: 9.9, seller: '义乌市XX电子商务商行', sales: '已售 5.6万件', ship_from: '浙江义乌' },
      { title: `高颜值 ${keyword} 轻奢风`, price: 22.0, seller: '深圳市XX科技有限公司', sales: '已售 8900件', ship_from: '广东深圳' },
      { title: `${keyword} 超值套装 批发价`, price: 18.5, seller: '温州市XX商贸有限公司', sales: '已售 1.2万件', ship_from: '浙江温州' },
      { title: `${keyword} 大容量多功能`, price: 25.0, seller: '东莞市XX电子有限公司', sales: '已售 6500件', ship_from: '广东东莞' },
      { title: `${keyword} ins风 送礼首选`, price: 19.9, seller: '杭州XX网络科技有限公司', sales: '已售 1.1万件', ship_from: '浙江杭州' },
      { title: `${keyword} 套装组合 批发包邮`, price: 28.0, seller: '金华市XX日用品厂', sales: '已售 7800件', ship_from: '浙江金华' },
      { title: `高端 ${keyword} 商务送礼`, price: 35.0, seller: 'XX品牌官方旗舰店', sales: '已售 4200件', ship_from: '上海' },
    ];
    return items.slice(0, limit).map((item, i) => {
      const pid = `mock_${keyword.replace(/\s+/g, '_')}_${i + 1}`;
      return {
        product_id: pid,
        title: item.title,
        price: item.price,
        image: `https://picsum.photos/seed/${pid}/400/400`,
        images: [`https://picsum.photos/seed/${pid}/400/400`],
        url: `https://detail.1688.com/offer/${pid}.html`,
        seller: item.seller,
        sales: item.sales,
        ali_ship_from: item.ship_from,
        detail: `一款优质的${keyword}商品，来自${item.seller}。品质保证，价格实惠，支持批发。`,
        shop_name: item.seller,
        _source: 'mock',
        _mock_note: '预览数据（未登录 1688 或 Cookie 过期）',
      };
    });
  }

  _mockFromUrl(url) {
    const pid = url.split('offer/')[1]?.split('.')[0] || `mock_${Date.now()}`;
    return {
      product_id: pid,
      title: `1688商品 - ${pid.slice(0, 12)}`,
      price: 19.9,
      image: `https://picsum.photos/seed/${pid}/400/400`,
      images: [`https://picsum.photos/seed/${pid}/400/400`],
      detail: '来自1688的商品（预览数据）',
      url,
      seller: '1688商家',
      shop_name: '1688商家',
      sales: '已售 1000+件',
      ali_ship_from: '浙江',
      _source: 'mock',
      _mock_note: '预览数据（未登录 1688 或 Cookie 过期）',
    };
  }
}
