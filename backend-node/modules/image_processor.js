/**
 * 图片处理模块
 * 下载、去水印、尺寸调整、背景替换
 */
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import sharp from 'sharp';
import { config } from '../config.js';

export class ImageProcessor {
  constructor() {
    this.imageDir = path.join(config.dataDir, 'images');
    fs.mkdirSync(this.imageDir, { recursive: true });
  }
  
  /**
   * 批量处理图片
   */
  async processImages(imageUrls, productId) {
    const results = [];
    
    for (let i = 0; i < imageUrls.length; i++) {
      try {
        const url = imageUrls[i];
        if (!url) continue;
        
        // 下载
        const localPath = await this._downloadImage(url, productId, i);
        if (!localPath) continue;
        
        // 处理
        const processedPath = await this._processImage(localPath, productId, i);
        results.push(processedPath);
      } catch (e) {
        console.warn(`[图片] 处理失败 #${i}:`, e.message);
      }
    }
    
    return results;
  }
  
  /**
   * 下载图片
   */
  async _downloadImage(url, productId, idx) {
    const ext = path.extname(url).split('?')[0] || '.jpg';
    const filename = `${productId}_${idx}${ext}`;
    const filepath = path.join(this.imageDir, filename);
    
    try {
      const resp = await axios({
        method: 'get',
        url,
        responseType: 'arraybuffer',
        timeout: 30000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://www.1688.com/',
        },
      });
      
      fs.writeFileSync(filepath, resp.data);
      console.log(`[图片] 已下载: ${filename}`);
      return filepath;
    } catch (e) {
      console.warn(`[图片] 下载失败: ${url.substring(0, 50)}`, e.message);
      return null;
    }
  }
  
  /**
   * 处理单张图片
   */
  async _processImage(inputPath, productId, idx) {
    const ext = path.extname(inputPath);
    const outputName = `${productId}_${idx}_processed${ext}`;
    const outputPath = path.join(this.imageDir, outputName);
    
    try {
      const metadata = await sharp(inputPath).metadata();
      let pipeline = sharp(inputPath);
      
      // 转换为RGB
      if (metadata.alpha) {
        pipeline = pipeline.flatten({ background: { r: 255, g: 255, b: 255 } });
      }
      
      // 调整尺寸 - 适配3:4或1:1
      const { width, height } = metadata;
      if (width && height) {
        const ratio = width / height;
        let resizeOpts = {};
        
        if (Math.abs(ratio - 0.75) < 0.15) {
          // 接近3:4，裁切到标准3:4
          resizeOpts = { width: 750, height: 1000, fit: 'cover' };
        } else if (Math.abs(ratio - 1) < 0.15) {
          // 接近1:1
          resizeOpts = { width: 800, height: 800, fit: 'cover' };
        } else if (ratio > 1) {
          // 横图 -> 1:1
          const size = Math.min(width, height, 800);
          resizeOpts = { width: size, height: size, fit: 'cover' };
        } else {
          // 竖图 -> 3:4
          const targetH = Math.min(height, 1000);
          resizeOpts = { width: Math.round(targetH * 0.75), height: targetH, fit: 'cover' };
        }
        
        pipeline = pipeline.resize(resizeOpts);
      }
      
      await pipeline.jpeg({ quality: 92 }).toFile(outputPath);
      console.log(`[图片] 已处理: ${outputName}`);
      
      return outputPath;
    } catch (e) {
      console.warn(`[图片] 处理失败: ${inputPath}`, e.message);
      return inputPath;
    }
  }
  
  /**
   * 生成白底图
   */
  async generateWhiteBg(inputPath) {
    const ext = path.extname(inputPath);
    const outputPath = inputPath.replace(ext, '_white' + ext);
    
    try {
      const { dominant } = await sharp(inputPath).stats();
      // 如果背景接近白色，强化为纯白
      if (dominant.r > 200 && dominant.g > 200 && dominant.b > 200) {
        await sharp(inputPath)
          .flatten({ background: { r: 255, g: 255, b: 255 } })
          .jpeg({ quality: 92 })
          .toFile(outputPath);
        return outputPath;
      }
    } catch (e) {
      console.warn('[图片] 白底生成失败:', e.message);
    }
    
    return inputPath;
  }
}
