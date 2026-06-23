/**
 * 配置模块
 * 
 * 静态基础配置（config）+ 动态用户配置（configManager）
 * user-config.json 持久化到 data/ 目录，前端Settings页写入
 */
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const USER_CONFIG_PATH = path.join(dataDir, 'user-config.json');

// 读取用户配置
function readUserConfig() {
  try {
    if (fs.existsSync(USER_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(USER_CONFIG_PATH, 'utf-8'));
    }
  } catch (e) {
    console.warn('[配置] 用户配置读取失败:', e.message);
  }
  return {};
}

// 当前用户配置（内存中）
let userConfig = readUserConfig();

// ==================== 静态基础配置 ====================

export const config = {
  rootDir: __dirname,
  dataDir,

  llm: {
    apiKey: process.env.LLM_API_KEY || '',
    baseUrl: process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1',
    model: process.env.LLM_MODEL || 'deepseek-chat',
  },

  xiaohongshu: {
    appId: process.env.XHS_APP_ID || '',
    appSecret: process.env.XHS_APP_SECRET || '',
  },

  douyin: {
    appId: process.env.DY_APP_ID || '',
    appSecret: process.env.DY_APP_SECRET || '',
  },

  ali1688: {
    cookie: process.env.ALI1688_COOKIE || '',
  },

  markup: {
    xiaohongshu: 1.5,
    douyin: 1.3,
  },

  platformFeeRate: 0.05,

  bannedKeywords: [
    '最', '第一', '首选', '全网', '绝对', '百分百',
    '正品', '保真', '无效退款', '国家级',
    '顶级', '极致', '永久', '唯一', '100%',
  ],
};

// ==================== 动态配置管理器 ====================

// 字段映射：前端表单字段 -> 实际配置路径
const FIELD_MAP = {
  ai_api_key: 'ai_api_key',
  ai_base_url: 'ai_base_url',
  ai_model: 'ai_model',
  xhs_app_id: 'xhs_app_id',
  xhs_app_secret: 'xhs_app_secret',
  xhs_access_token: 'xhs_access_token',
  dy_app_id: 'dy_app_id',
  dy_app_secret: 'dy_app_secret',
  dy_access_token: 'dy_access_token',
  ali_cookie: 'ali1688_cookie',
  ali1688_cookie: 'ali1688_cookie',
  markup_xiaohongshu: 'markup_xiaohongshu',
  markup_douyin: 'markup_douyin',
  platform_fee: 'platform_fee',
  banned_words: 'banned_words',
};

export const configManager = {
  /**
   * 获取用户配置值
   */
  get(key) {
    // 先从用户配置取，再从环境变量，最后用默认值
    const mapped = FIELD_MAP[key] || key;
    const val = userConfig[mapped];
    if (val !== undefined && val !== null && val !== '') return val;

    // 环境变量回退
    const envMap = {
      ali1688_cookie: 'ALI1688_COOKIE',
      ai_api_key: 'LLM_API_KEY',
      ai_base_url: 'LLM_BASE_URL',
      ai_model: 'LLM_MODEL',
      xhs_app_id: 'XHS_APP_ID',
      xhs_app_secret: 'XHS_APP_SECRET',
      dy_app_id: 'DY_APP_ID',
      dy_app_secret: 'DY_APP_SECRET',
    };
    const envKey = envMap[mapped];
    if (envKey && process.env[envKey]) return process.env[envKey];

    return '';
  },

  /**
   * 获取所有配置（给前端用）
   */
  getAll() {
    return {
      ai_api_key: this.get('ai_api_key'),
      ai_base_url: this.get('ai_base_url') || 'https://api.deepseek.com/v1',
      ai_model: this.get('ai_model') || 'deepseek-chat',
      xhs_app_id: this.get('xhs_app_id'),
      xhs_app_secret: this.get('xhs_app_secret'),
      xhs_access_token: this.get('xhs_access_token'),
      dy_app_id: this.get('dy_app_id'),
      dy_app_secret: this.get('dy_app_secret'),
      dy_access_token: this.get('dy_access_token'),
      ali_cookie: this.get('ali1688_cookie'),
      markup_xiaohongshu: this.get('markup_xiaohongshu') || config.markup.xiaohongshu,
      markup_douyin: this.get('markup_douyin') || config.markup.douyin,
      platform_fee: this.get('platform_fee') || config.platformFeeRate * 100,
      banned_words: this.get('banned_words') || config.bannedKeywords,
    };
  },

  /**
   * 设置用户配置值（保存到文件）
   */
  set(key, value) {
    const mapped = FIELD_MAP[key] || key;
    userConfig[mapped] = value;
    this._save();
  },

  /**
   * 批量设置配置
   */
  setAll(values) {
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== null && value !== '') {
        const mapped = FIELD_MAP[key] || key;
        userConfig[mapped] = value;
      }
    }
    this._save();
  },

  /**
   * 持久化配置到文件
   */
  _save() {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(USER_CONFIG_PATH, JSON.stringify(userConfig, null, 2), 'utf-8');
    console.log('[配置] 已保存到', USER_CONFIG_PATH);
  },
};
