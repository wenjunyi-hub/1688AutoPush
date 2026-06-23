/**
 * 数据库 - SQLite (better-sqlite3)
 */
import Database from 'better-sqlite3';
import path from 'path';
import { config } from './config.js';

const dbPath = path.join(config.dataDir, 'publisher.db');
let db;

export function getDb() {
  if (!db) {
    db = new Database(dbPath, {});
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initTables();
  }
  return db;
}

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ali_product_id TEXT UNIQUE,
      ali_title TEXT,
      ali_price REAL,
      ali_images TEXT,         -- JSON array
      ali_detail TEXT,
      ali_sku TEXT,            -- JSON
      ali_specs TEXT,          -- JSON 规格列表 [{name, value}]
      ali_url TEXT,
      ali_seller TEXT,
      ali_shop_name TEXT,      -- 店铺名称
      ali_shop_url TEXT,       -- 店铺链接
      ali_shop_score REAL,     -- 店铺评分
      ali_sales TEXT,          -- 销量/成交数
      ali_ship_from TEXT,      -- 发货地
      ali_min_order INTEGER,   -- 起批量
      ali_source TEXT,         -- 采集来源: 'playwright' | 'mock'
      status TEXT DEFAULT 'pending',
      target_platform TEXT DEFAULT 'both',
      ai_title TEXT,
      ai_description TEXT,
      ai_images TEXT,          -- JSON array
      ai_tags TEXT,            -- JSON array
      ai_notes TEXT,           -- JSON
      published_platform TEXT,
      published_id TEXT,
      publish_time TEXT,
      cost_price REAL,
      sell_price REAL,
      expected_profit_rate REAL,
      markdown_rate REAL DEFAULT 1.5,
      category_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS publish_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      platform TEXT,
      status TEXT DEFAULT 'pending',
      error_message TEXT,
      result TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS platform_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT,
      name TEXT,
      config TEXT,             -- JSON
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
    
    CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
    CREATE INDEX IF NOT EXISTS idx_products_platform ON products(target_platform);
    CREATE INDEX IF NOT EXISTS idx_tasks_product ON publish_tasks(product_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON publish_tasks(status);
  `);
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
