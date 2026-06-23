<template>
  <div class="products-page">
    <h2 class="page-title">
      <el-icon :size="22"><Goods /></el-icon>
      商品管理
      <el-tag v-if="total > 0" type="info" size="small" style="margin-left: 8px;">共 {{ total }} 件</el-tag>
    </h2>

    <!-- 过滤 & 操作栏 -->
    <el-card shadow="hover" style="margin-bottom: 16px;">
      <el-row :gutter="12" align="middle">
        <el-col :span="3">
          <el-select v-model="filterStatus" placeholder="状态" clearable @change="loadProducts">
            <el-option label="全部状态" value="" />
            <el-option label="待处理" value="pending" />
            <el-option label="AI已处理" value="ai_processed" />
            <el-option label="已审核" value="reviewed" />
            <el-option label="已发布" value="published" />
            <el-option label="失败" value="failed" />
          </el-select>
        </el-col>
        <el-col :span="3">
          <el-select v-model="filterPlatform" placeholder="平台" clearable @change="loadProducts">
            <el-option label="全部平台" value="" />
            <el-option label="小红书" value="xiaohongshu" />
            <el-option label="抖音" value="douyin" />
          </el-select>
        </el-col>
        <el-col :span="3">
          <el-select v-model="filterSource" placeholder="来源" clearable @change="loadProducts">
            <el-option label="全部来源" value="" />
            <el-option label="Playwright真实采集" value="playwright" />
            <el-option label="模拟数据" value="mock" />
          </el-select>
        </el-col>
        <el-col :span="7">
          <el-input v-model="searchText" placeholder="搜索商品标题..." clearable @change="loadProducts">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </el-col>
        <el-col :span="8" style="text-align: right;">
          <el-button type="primary" @click="$router.push('/import')" icon="Download">导入商品</el-button>
          <el-button type="success" @click="batchAI" icon="MagicStick" :disabled="selected.length === 0">AI处理</el-button>
          <el-button type="danger" @click="batchDelete" icon="Delete" :disabled="selected.length === 0">删除</el-button>
        </el-col>
      </el-row>
    </el-card>

    <!-- 商品卡片列表 -->
    <div v-loading="loading">
      <div v-if="filteredProducts.length === 0 && !loading" class="empty-state">
        <el-empty description="暂无商品，去导入1688商品吧" />
      </div>

      <div class="product-card-list" v-else>
        <el-card
          v-for="product in filteredProducts"
          :key="product.id"
          :class="['product-card', { selected: selectedIds.has(product.id) }]"
          shadow="hover"
          @click="toggleSelect(product)"
        >
          <div class="card-checkbox" @click.stop="toggleSelect(product)">
            <el-checkbox :checked="selectedIds.has(product.id)" />
          </div>

          <!-- 主要内容区域 -->
          <div class="card-main">
            <!-- 图片列 -->
            <div class="card-images" @click.stop="openDetail(product)">
              <el-image
                :src="product.ali_images?.[0]"
                fit="cover"
                class="main-image"
              >
                <template #error>
                  <div class="img-placeholder"><el-icon :size="24"><Picture /></el-icon></div>
                </template>
              </el-image>
              <div class="image-strip" v-if="(product.ali_images?.length || 0) > 1">
                <el-image
                  v-for="(img, i) in product.ali_images?.slice(1, 4)"
                  :key="i"
                  :src="img"
                  fit="cover"
                  class="thumb-image"
                >
                  <template #error><div class="img-placeholder-sm"><el-icon><Picture /></el-icon></div></template>
                </el-image>
              </div>
            </div>

            <!-- 信息列 -->
            <div class="card-info" @click.stop="openDetail(product)">
              <!-- 标题行：来源标签 + 标题 -->
              <div class="info-header">
                <el-tag
                  :type="product.ali_source === 'playwright' ? 'success' : 'warning'"
                  size="mini"
                  class="source-tag"
                >
                  {{ product.ali_source === 'playwright' ? '1688真实' : '模拟' }}
                </el-tag>
                <div class="product-title">{{ product.ai_title || product.ali_title }}</div>
              </div>

              <!-- 价格 & 利润 -->
              <div class="price-row">
                <span class="cost-label">1688价 <strong>¥{{ product.ali_price?.toFixed(2) || '?' }}</strong></span>
                <span class="sell-label">售价 <strong style="color:#f56c6c;">¥{{ product.sell_price?.toFixed(2) || '?' }}</strong></span>
                <span class="profit-label" v-if="product.cost_price && product.sell_price">
                  利润 <strong :style="{ color: (product.sell_price - product.cost_price) > 0 ? '#67c23a' : '#f56c6c' }">
                    ¥{{ (product.sell_price - product.cost_price).toFixed(2) }}
                  </strong>
                  ({{ profitRate(product) }}%)
                </span>
              </div>

              <!-- 1688信息行 -->
              <div class="meta-row">
                <span class="meta-item" v-if="product.ali_seller" :title="product.ali_seller">
                  <el-icon size="12"><User /></el-icon> {{ product.ali_seller }}
                </span>
                <span class="meta-item" v-if="product.ali_sales">
                  <el-icon size="12"><ShoppingCart /></el-icon> {{ product.ali_sales }}
                </span>
                <span class="meta-item" v-if="product.ali_ship_from">
                  <el-icon size="12"><Location /></el-icon> {{ product.ali_ship_from }}
                </span>
                <span class="meta-item" v-if="product.ali_shop_score">
                  ⭐ {{ product.ali_shop_score?.toFixed(1) }}
                </span>
                <span class="meta-item" v-if="product.ali_min_order > 0">
                  起{{ product.ali_min_order }}件
                </span>
              </div>

              <!-- 1688链接明文 -->
              <div class="url-row" v-if="product.ali_url">
                <el-icon size="12"><Link /></el-icon>
                <a :href="product.ali_url" target="_blank" class="url-link" @click.stop>
                  {{ product.ali_url?.includes('mock_') ? '[模拟链接] ' + product.ali_url : product.ali_url }}
                </a>
              </div>

              <!-- 规格快照 -->
              <div class="specs-row" v-if="product.ali_specs?.length">
                <el-tag
                  v-for="spec in product.ali_specs?.slice(0, 3)"
                  :key="spec.name"
                  size="mini"
                  effect="plain"
                >
                  {{ spec.name }}: {{ spec.values?.slice(0, 3).join('/') }}
                </el-tag>
              </div>

              <!-- AI已处理的信息 -->
              <div class="ai-badges" v-if="product.status === 'ai_processed' || product.status === 'published'">
                <el-tag size="mini" type="primary" v-if="product.ai_tags?.length">
                  🏷️ {{ product.ai_tags?.slice(0, 3).join(' · ') }}
                </el-tag>
              </div>
            </div>

            <!-- 状态 & 操作列 -->
            <div class="card-actions">
              <el-tag :type="statusInfo(product.status)?.type" effect="dark" size="small">
                {{ statusInfo(product.status)?.text }}
              </el-tag>

              <div class="action-buttons">
                <el-button size="small" text type="primary" @click.stop="openDetail(product)">
                  <el-icon size="14"><View /></el-icon> 详情
                </el-button>
                <el-button
                  v-if="product.status === 'pending'"
                  size="small" text type="primary"
                  @click.stop="doAI(product)"
                >
                  <el-icon size="14"><MagicStick /></el-icon> AI
                </el-button>
                <el-button
                  v-if="product.status === 'ai_processed' || product.status === 'reviewed'"
                  size="small" text type="success"
                  @click.stop="$router.push(`/publish?product_id=${product.id}`)"
                >
                  <el-icon size="14"><Promotion /></el-icon> 发布
                </el-button>
                <el-button
                  v-if="product.ali_url"
                  size="small" text
                  :type="product.ali_url?.includes('mock_') ? 'info' : 'warning'"
                  @click.stop="openUrl(product.ali_url)"
                >
                  <el-icon size="14"><Link /></el-icon>
                  {{ product.ali_url?.includes('mock_') ? '模拟' : '1688' }}
                </el-button>
              </div>
            </div>
          </div>
        </el-card>
      </div>

      <!-- 分页 -->
      <div class="pagination-wrap" v-if="total > pageSize">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="loadProducts"
        />
      </div>
    </div>

    <!-- ========== 详情弹窗 ========== -->
    <el-dialog v-model="detailVisible" :title="'商品详情 #' + (d?.id || '')" width="860px" top="3vh" class="detail-dialog">
      <template v-if="d">
        <el-tabs v-model="detailTab">
          <!-- Tab 1: 1688原始信息 -->
          <el-tab-pane label="📦 1688信息" name="ali">
            <el-row :gutter="16">
              <!-- 图片墙 -->
              <el-col :span="12">
                <div class="detail-gallery">
                  <el-image
                    :src="currentImage"
                    fit="contain"
                    class="detail-main-img"
                  >
                    <template #error><div class="img-placeholder-lg">无图片</div></template>
                  </el-image>
                  <div class="detail-thumbs" v-if="allImages.length > 1">
                    <div
                      v-for="(img, i) in allImages"
                      :key="i"
                      :class="['thumb-item', { active: currentImage === img }]"
                      @click="currentImage = img"
                    >
                      <el-image :src="img" fit="cover" />
                    </div>
                  </div>
                </div>
              </el-col>

              <el-col :span="12">
                <el-descriptions :column="1" border size="small">
                  <el-descriptions-item label="1688标题">{{ d.ali_title || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="1688商品ID">{{ d.ali_product_id || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="1688价格">
                    <span style="color:#f56c6c; font-size:16px; font-weight:600;">¥{{ d.ali_price?.toFixed(2) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="供应商">
                    <div class="seller-info">
                      <span>{{ d.ali_seller }}</span>
                      <el-tag size="mini" v-if="d.ali_shop_score">⭐ {{ d.ali_shop_score?.toFixed(1) }}</el-tag>
                    </div>
                  </el-descriptions-item>
                  <el-descriptions-item label="销量">{{ d.ali_sales || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="发货地">{{ d.ali_ship_from || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="起批量">{{ d.ali_min_order > 0 ? d.ali_min_order + '件起批' : '-' }}</el-descriptions-item>
                  <el-descriptions-item label="采集来源">
                    <el-tag :type="d.ali_source === 'playwright' ? 'success' : 'warning'" size="small">
                      {{ d.ali_source === 'playwright' ? 'Playwright 真实采集' : '模拟数据' }}
                    </el-tag>
                  </el-descriptions-item>
                  <el-descriptions-item label="1688链接" v-if="d.ali_url">
                    <div style="display:flex;align-items:center;gap:6px;max-width:320px;">
                      <el-link type="primary" :href="d.ali_url" target="_blank" :underline="false" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        {{ d.ali_url }}
                      </el-link>
                      <el-tag v-if="d.ali_url?.includes('mock_')" size="mini" type="warning">模拟</el-tag>
                      <el-tag v-else size="mini" type="success">真实</el-tag>
                    </div>
                  </el-descriptions-item>
                </el-descriptions>

                <!-- 规格表 -->
                <div v-if="d.ali_specs?.length" style="margin-top: 12px;">
                  <div class="detail-section-title">规格参数</div>
                  <el-table :data="d.ali_specs" size="small" border>
                    <el-table-column prop="name" label="规格名称" width="100" />
                    <el-table-column label="可选值">
                      <template #default="{ row }">
                        <el-tag v-for="v in row.values" :key="v" size="mini" style="margin: 2px;">{{ v }}</el-tag>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>
              </el-col>
            </el-row>

            <!-- 商品描述 -->
            <div v-if="d.ali_detail" style="margin-top: 16px;">
              <div class="detail-section-title">商品描述</div>
              <div class="detail-desc">{{ d.ali_detail }}</div>
            </div>
          </el-tab-pane>

          <!-- Tab 2: AI处理结果 -->
          <el-tab-pane label="🤖 AI内容" name="ai">
            <el-descriptions :column="1" border size="small">
              <el-descriptions-item label="AI优化标题">{{ d.ai_title || '未处理' }}</el-descriptions-item>
              <el-descriptions-item label="AI生成描述">
                <div v-if="d.ai_description" class="ai-description">{{ d.ai_description }}</div>
                <span v-else>未处理</span>
              </el-descriptions-item>
              <el-descriptions-item label="AI推荐标签" v-if="d.ai_tags?.length">
                <el-tag v-for="tag in d.ai_tags" :key="tag" size="small" style="margin: 2px;">{{ tag }}</el-tag>
              </el-descriptions-item>
            </el-descriptions>

            <!-- 笔记/脚本 -->
            <div v-if="d.ai_notes" style="margin-top: 16px;">
              <div class="detail-section-title">📝 笔记/脚本</div>
              <div class="note-preview">
                <div v-for="(val, key) in d.ai_notes" :key="key">
                  <strong v-if="key !== 'raw'">{{ key }}：</strong>{{ val }}
                </div>
              </div>
            </div>
          </el-tab-pane>

          <!-- Tab 3: 发布详情 -->
          <el-tab-pane label="🚀 发布信息" name="publish">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="状态">
                <el-tag :type="statusInfo(d.status)?.type">{{ statusInfo(d.status)?.text }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="目标平台">
                <el-tag v-if="d.target_platform === 'xiaohongshu'" type="danger" size="small">小红书</el-tag>
                <el-tag v-else-if="d.target_platform === 'douyin'" type="success" size="small">抖音</el-tag>
                <el-tag v-else-if="d.target_platform === 'both'" type="info" size="small">小红书+抖音</el-tag>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="成本价">¥{{ (d.cost_price || 0)?.toFixed(2) }}</el-descriptions-item>
              <el-descriptions-item label="售价">¥{{ (d.sell_price || 0)?.toFixed(2) }}</el-descriptions-item>
              <el-descriptions-item label="加价倍率">{{ d.markdown_rate || 1.5 }}x</el-descriptions-item>
              <el-descriptions-item label="预期利润率">
                <span :style="{ color: expectedProfit(d) > 20 ? '#67c23a' : expectedProfit(d) > 10 ? '#e6a23c' : '#f56c6c' }">
                  {{ expectedProfit(d) }}%
                </span>
              </el-descriptions-item>
              <el-descriptions-item label="发布时间">{{ d.publish_time ? formatTime(d.publish_time) : '-' }}</el-descriptions-item>
              <el-descriptions-item label="发布平台ID">{{ d.published_id || '-' }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ d.created_at ? formatTime(d.created_at) : '-' }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ d.updated_at ? formatTime(d.updated_at) : '-' }}</el-descriptions-item>
            </el-descriptions>

            <div style="margin-top: 16px; display: flex; gap: 8px; justify-content: flex-end;">
              <el-button type="primary" @click="$router.push(`/publish?product_id=${d.id}`)" v-if="d.status !== 'published'">
                去发布
              </el-button>
              <el-button @click="editProduct(d)">编辑商品</el-button>
              <el-button type="danger" @click="deleteOne(d)">删除</el-button>
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { get, post, del } from '../api/request'

// === 列表状态 ===
const products = ref([])
const loading = ref(false)
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(24)
const selected = ref([])

const filterStatus = ref('')
const filterPlatform = ref('')
const filterSource = ref('')
const searchText = ref('')

// === 详情弹窗 ===
const detailVisible = ref(false)
const d = ref(null)
const detailTab = ref('ali')
const currentImage = ref('')

// === 计算 ===
const selectedIds = computed(() => new Set(selected.value))

const filteredProducts = computed(() => {
  return products.value
})

function profitRate(p) {
  if (!p.sell_price || !p.cost_price || p.sell_price <= 0) return 0
  return ((p.sell_price - p.cost_price) / p.sell_price * 100).toFixed(1)
}

function expectedProfit(p) {
  if (!p.sell_price || !p.cost_price) return 0
  return ((p.sell_price - p.cost_price) / p.sell_price * 100).toFixed(1)
}

const allImages = computed(() => {
  return d.value?.ali_images || d.value?.ai_images || []
})

function statusInfo(s) {
  const map = {
    pending: { text: '待处理', type: 'info' },
    draft: { text: '草稿', type: 'warning' },
    ai_processed: { text: 'AI已处理', type: 'primary' },
    reviewed: { text: '已审核', type: 'success' },
    published: { text: '已发布', type: 'success' },
    failed: { text: '失败', type: 'danger' },
  }
  return map[s] || { text: s || '未知', type: 'info' }
}

function formatTime(t) {
  if (!t) return '-'
  return new Date(t).toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit'
  })
}

// === 数据加载 ===
async function loadProducts() {
  loading.value = true
  try {
    const params = {
      page: currentPage.value,
      page_size: pageSize.value,
    }
    if (filterStatus.value) params.status = filterStatus.value
    if (filterPlatform.value) params.platform = filterPlatform.value
    if (filterSource.value) params.ali_source = filterSource.value
    if (searchText.value) params.search = searchText.value

    const res = await get('/api/products/', params)
    products.value = (res.items || []).map(p => ({
      ...p,
      ali_images: Array.isArray(p.ali_images) ? p.ali_images : (p.ali_images ? [p.ali_images] : []),
    }))
    total.value = res.total || 0
  } catch (e) {
    ElMessage.error('加载失败: ' + (e.message || '网络错误'))
  } finally {
    loading.value = false
  }
}

function toggleSelect(product) {
  const idx = selected.value.indexOf(product.id)
  if (idx >= 0) {
    selected.value.splice(idx, 1)
  } else {
    selected.value.push(product.id)
  }
}

// === 操作 ===
async function doAI(product) {
  try {
    await post('/api/products/batch-process-ai', { ids: [product.id] })
    ElMessage.success(`「${(product.ai_title || product.ali_title).substring(0, 20)}」AI处理完成`)
    await loadProducts()
  } catch (e) {
    ElMessage.error('AI处理失败: ' + (e.message || ''))
  }
}

async function batchAI() {
  if (selected.value.length === 0) return
  try {
    await post('/api/products/batch-process-ai', { ids: selected.value })
    ElMessage.success(`AI批量处理完成，共 ${selected.value.length} 个`)
    selected.value = []
    await loadProducts()
  } catch (e) {
    ElMessage.error('批量AI处理失败: ' + (e.message || ''))
  }
}

async function batchDelete() {
  if (selected.value.length === 0) return
  try {
    await ElMessageBox.confirm(
      `确定永久删除 ${selected.value.length} 个商品？此操作不可恢复。`,
      '确认批量删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await post('/api/products/batch-delete', { ids: selected.value })
    ElMessage.success(`已删除 ${selected.value.length} 个商品`)
    selected.value = []
    await loadProducts()
  } catch { /* cancelled */ }
}

async function deleteOne(product) {
  try {
    await ElMessageBox.confirm(`确定删除「${(product.ai_title || product.ali_title).substring(0, 20)}」？`, '确认删除', { type: 'warning' })
    await del(`/api/products/${product.id}`)
    ElMessage.success('已删除')
    detailVisible.value = false
    await loadProducts()
  } catch { /* cancelled */ }
}

function openDetail(product) {
  d.value = product
  currentImage.value = product.ali_images?.[0] || ''
  detailTab.value = 'ali'
  detailVisible.value = true
}

function openUrl(url) {
  window.open(url, '_blank')
}

function editProduct(product) {
  ElMessage.info('编辑功能即将上线，在Publish页面可以编辑标题和描述')
}

onMounted(loadProducts)
</script>

<style scoped>
.page-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 20px;
}

/* === 卡片列表 === */
.product-card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.product-card {
  cursor: default;
  transition: all 0.2s;
  border: 2px solid transparent;
}
.product-card:hover {
  border-color: #409eff40;
}
.product-card.selected {
  border-color: #409eff;
  background: #ecf5ff;
}

.card-main {
  display: flex;
  gap: 16px;
}

/* 左侧图片 */
.card-images {
  flex-shrink: 0;
  cursor: pointer;
}
.main-image {
  width: 120px;
  height: 120px;
  border-radius: 6px;
  display: block;
}
.image-strip {
  display: flex;
  gap: 4px;
  margin-top: 4px;
}
.thumb-image {
  width: 36px;
  height: 36px;
  border-radius: 3px;
}
.img-placeholder, .img-placeholder-sm {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f5f5;
  color: #bbb;
  border-radius: inherit;
}
.img-placeholder { height: 120px; }
.img-placeholder-sm { height: 36px; }

/* 中间信息 */
.card-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}
.info-header {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.source-tag {
  flex-shrink: 0;
  margin-top: 1px;
}
.product-title {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.price-row {
  display: flex;
  gap: 16px;
  margin-top: 6px;
  font-size: 13px;
}
.cost-label { color: #909399; }
.sell-label { color: #f56c6c; }
.profit-label { color: #67c23a; }

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}
.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.url-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}
.url-link {
  color: #409eff;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 380px;
}
.url-link:hover {
  text-decoration: underline;
  color: #66b1ff;
}

.specs-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.ai-badges {
  margin-top: 4px;
}

/* 右侧操作 */
.card-actions {
  flex-shrink: 0;
  width: 100px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.action-buttons {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* === 详情弹窗 === */
.detail-gallery {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.detail-main-img {
  width: 100%;
  height: 320px;
  border-radius: 6px;
  background: #fafafa;
}
.detail-thumbs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.thumb-item {
  width: 56px;
  height: 56px;
  border: 2px solid transparent;
  border-radius: 4px;
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.15s;
}
.thumb-item.active {
  border-color: #409eff;
}
.thumb-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail-section-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 8px;
  color: #303133;
  border-left: 3px solid #409eff;
  padding-left: 8px;
}

.detail-desc {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  background: #f9f9f9;
  padding: 12px;
  border-radius: 6px;
  max-height: 300px;
  overflow-y: auto;
}

.ai-description {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  max-height: 300px;
  overflow-y: auto;
}

.note-preview {
  font-size: 13px;
  line-height: 1.8;
  white-space: pre-wrap;
  background: #f9f9f9;
  padding: 12px;
  border-radius: 6px;
}

.seller-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pagination-wrap {
  margin-top: 20px;
  display: flex;
  justify-content: center;
}

.empty-state {
  padding: 60px 0;
}
</style>
