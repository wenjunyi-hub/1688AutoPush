<template>
  <div class="import-page">
    <h2 class="page-title">
      <el-icon :size="22"><Download /></el-icon>
      从1688导入商品
    </h2>

    <!-- 进度日志面板（关键词搜索+链接导入共用） -->
    <div v-if="logPanelVisible" class="log-panel" :class="{ 'log-panel-minimized': logMinimized }">
      <!-- 标题栏（可点击折叠） -->
      <div class="log-panel-header" @click="logMinimized = !logMinimized">
        <div class="log-panel-header-left">
          <el-icon :size="18" v-if="importingActive" class="rotating" color="#409eff"><Loading /></el-icon>
          <el-icon :size="18" v-else color="#67c23a"><CircleCheck /></el-icon>
          <span class="log-panel-title">{{ logPanelTitle }}</span>
          <el-tag v-if="importStats.total > 0" size="small" :type="importStats.failed > 0 ? 'warning' : 'success'" effect="plain">
            {{ importStats.imported + importStats.failed }} / {{ importStats.total }}
          </el-tag>
        </div>
        <div class="log-panel-header-right">
          <el-button text size="small" @click.stop="logMinimized = !logMinimized">
            <el-icon><component :is="logMinimized ? 'ArrowUp' : 'ArrowDown'" /></el-icon>
          </el-button>
          <el-button text size="small" @click.stop="closeLogPanel" :disabled="importingActive">
            <el-icon><Close /></el-icon>
          </el-button>
        </div>
      </div>

      <!-- 主体内容（折叠时不显示） -->
      <div v-show="!logMinimized" class="log-panel-body">
        <!-- 进度条 -->
        <div class="progress-section" v-if="importingActive || importStats.total > 0">
          <el-progress
            :percentage="importProgress"
            :stroke-width="14"
            :status="importError ? 'exception' : (importProgress >= 100 && !importingActive ? 'success' : undefined)"
          >
            <span class="progress-text">{{ importProgress }}%</span>
          </el-progress>
          <div class="progress-status" v-if="currentStatusText">{{ currentStatusText }}</div>
        </div>

        <!-- 日志列表 -->
        <div class="log-list" ref="logContainer">
          <div v-for="(log, i) in logs" :key="i" class="log-item" :class="'log-' + log.level">
            <span class="log-icon">
              <el-icon v-if="log.level === 'success'" color="#67c23a" :size="14"><CircleCheck /></el-icon>
              <el-icon v-else-if="log.level === 'warn'" color="#e6a23c" :size="14"><Warning /></el-icon>
              <el-icon v-else-if="log.level === 'error'" color="#f56c6c" :size="14"><CircleClose /></el-icon>
              <el-icon v-else color="#409eff" :size="14"><InfoFilled /></el-icon>
            </span>
            <span class="log-msg">{{ log.message }}</span>
          </div>
          <div v-if="logs.length === 0 && !importingActive" class="log-empty">暂无日志</div>
        </div>
      </div>
    </div>

    <el-card shadow="hover">
      <el-tabs v-model="activeTab" @tab-change="handleTabChange">
        <!-- Tab 1: 关键词搜索（先搜后选，精准导入） -->
        <el-tab-pane label="关键词搜索" name="search">
          <el-form :model="searchForm" label-width="100px">
            <el-form-item label="搜索关键词" required>
              <el-input
                v-model="searchForm.keyword"
                placeholder="例如：手机壳 女装 蓝牙耳机..."
                clearable
                size="large"
                @keyup.enter="doSearch"
              >
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
              </el-input>
            </el-form-item>

            <el-row :gutter="16">
              <el-col :xs="24" :sm="8">
                <el-form-item label="最低价(¥)">
                  <el-input-number v-model="searchForm.min_price" :min="0" :step="5" controls-position="right" style="width:100%" />
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8">
                <el-form-item label="最高价(¥)">
                  <el-input-number v-model="searchForm.max_price" :min="0" :step="5" controls-position="right" style="width:100%" />
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8">
                <el-form-item label="搜索数量">
                  <el-select v-model="searchForm.limit">
                    <el-option :value="10" label="10个" />
                    <el-option :value="20" label="20个" />
                    <el-option :value="40" label="40个" />
                    <el-option :value="60" label="60个" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>

            <el-form-item>
              <el-button type="primary" size="large" @click="doSearch" :loading="searching" icon="Search" round>
                {{ searchResults.length > 0 ? '重新搜索' : '搜索商品' }}
              </el-button>
              <el-text type="info" style="margin-left: 12px;">
                搜索后勾选商品，点击「导入选中」批量入库
              </el-text>
            </el-form-item>
          </el-form>

          <!-- 搜索结果：商品卡片网格（可勾选） -->
          <div v-if="searchResults.length > 0" class="search-results-section">
            <div class="result-header">
              <div class="result-header-left">
                <span style="font-weight: 600; font-size: 15px;">搜索结果</span>
                <el-tag style="margin-left: 8px;" type="info">
                  {{ searchResults.length }} 个商品
                </el-tag>
                <el-checkbox
                  v-if="!importingActive"
                  v-model="selectAll"
                  :indeterminate="isIndeterminate"
                  style="margin-left: 12px;"
                  @change="handleSelectAll"
                >
                  全选
                </el-checkbox>
              </div>
              <div class="result-header-right">
                <el-text type="info" size="small" v-if="selectedIds.length > 0">
                  已选 <strong style="color:#409eff;">{{ selectedIds.length }}</strong> 个
                </el-text>
                <el-button
                  type="primary"
                  size="default"
                  :disabled="selectedIds.length === 0"
                  :loading="importingActive"
                  @click="importSelected"
                  round
                >
                  <el-icon style="margin-right:4px"><Upload /></el-icon>
                  导入选中 ({{ selectedIds.length }})
                </el-button>
              </div>
            </div>

            <div class="product-grid">
              <div
                v-for="(item, idx) in searchResults"
                :key="item.product_id || idx"
                class="product-card"
                :class="{ 'is-selected': selectedIds.includes(idx) }"
                @click="toggleSelect(idx)"
              >
                <div class="card-check" @click.stop>
                  <el-checkbox :model-value="selectedIds.includes(idx)" />
                </div>
                <div class="card-img-wrap">
                  <el-image
                    :src="item.image || (item.images?.[0]) || ''"
                    fit="cover"
                    class="card-img"
                    loading="lazy"
                  >
                    <template #error>
                      <div class="img-placeholder">
                        <el-icon :size="28"><Picture /></el-icon>
                      </div>
                    </template>
                  </el-image>
                </div>
                <div class="card-body">
                  <div class="card-title" :title="item.title">{{ item.title }}</div>
                  <div class="card-meta">
                    <span class="card-price">¥{{ item.price || '?' }}</span>
                    <span class="card-seller">{{ item.seller || '' }}</span>
                  </div>
                  <div class="card-extras">
                    <span v-if="item.sales" class="card-sales">{{ item.sales }}</span>
                    <span v-if="item.ali_ship_from" class="card-ship">{{ item.ali_ship_from }}</span>
                  </div>
                  <el-tag v-if="item._source && item._source.startsWith('mock_')" size="small" type="warning" effect="plain" style="margin-top:4px;width:100%;">
                    ⚠️ {{ item._mock_note || '模拟数据' }}
                  </el-tag>
                </div>
              </div>
            </div>
          </div>

          <!-- 搜索为空 -->
          <el-empty v-else-if="searchAttempted && !searching" description="未搜索到商品，请尝试其他关键词" :image-size="100" />
        </el-tab-pane>

        <!-- Tab 2: 链接导入 -->
        <el-tab-pane label="链接导入" name="url">
          <el-form>
            <el-form-item label="1688商品链接">
              <el-input
                v-model="urlInput"
                type="textarea"
                :rows="6"
                placeholder="每行一个1688商品链接&#10;https://detail.1688.com/offer/xxx.html&#10;https://detail.1688.com/offer/yyy.html"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" size="large" @click="importByUrls" :loading="importingActive" icon="Link" round>
                导入链接
              </el-button>
              <el-text type="info" style="margin-left: 12px;">
                直接通过商品链接从1688导入，最多20个
              </el-text>
            </el-form-item>
          </el-form>
        </el-tab-pane>

        <!-- Tab 3: 热门品类推荐 -->
        <el-tab-pane label="热门品类推荐" name="trending">
          <div class="trending-grid">
            <div
              v-for="cat in trendingCategories"
              :key="cat.name"
              class="trending-card"
              @click="searchForm.keyword = cat.name; activeTab = 'search'; doSearch()"
            >
              <el-icon :size="24" color="#409eff"><TrendCharts /></el-icon>
              <div class="cat-name">{{ cat.name }}</div>
              <div class="cat-desc">{{ cat.desc }}</div>
              <el-tag size="small" :type="cat.trend === 'up' ? 'danger' : 'success'" effect="plain">
                {{ cat.trend === 'up' ? '📈 上升' : '🔥 热门' }}
              </el-tag>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { post } from '../api/request'

const activeTab = ref('search')
const searching = ref(false)
const searchAttempted = ref(false)

// ----- 搜索表单 -----
const searchForm = ref({
  keyword: '',
  min_price: 0,
  max_price: 0,
  limit: 20,
})

// ----- 搜索结果 -----
const searchResults = ref([])
const selectedIds = ref([])

const selectAll = ref(false)
const isIndeterminate = ref(false)

// ----- 链接导入 -----
const urlInput = ref('')

// ----- 热门品类 -----
const trendingCategories = [
  { name: '手机配件', desc: '手机壳、支架、充电器', trend: 'hot' },
  { name: '家居日用', desc: '收纳、厨房、清洁', trend: 'hot' },
  { name: '宠物用品', desc: '猫狗零食、玩具、护理', trend: 'up' },
  { name: '美妆个护', desc: '护肤品、化妆工具', trend: 'hot' },
  { name: '服饰鞋包', desc: '女装、男装、配饰', trend: 'hot' },
  { name: '母婴用品', desc: '婴儿用品、玩具', trend: 'up' },
  { name: '数码3C', desc: '耳机、配件、小家电', trend: 'up' },
  { name: '运动户外', desc: '健身器械、露营装备', trend: 'up' },
]

// ----- 日志 / 进度（统一面板）-----
const logs = ref([])
const logContainer = ref(null)
const logPanelVisible = ref(false)
const logMinimized = ref(false)
const importingActive = ref(false)
const importProgress = ref(0)
const currentStatusText = ref('')
const logPanelTitle = ref('导入日志')
const importStats = ref({ total: 0, imported: 0, failed: 0 })
const importError = ref(false)

// ----- 搜索 -----
async function doSearch() {
  if (!searchForm.value.keyword.trim()) {
    ElMessage.warning('请输入搜索关键词')
    return
  }

  selectedIds.value = []
  selectAll.value = false
  isIndeterminate.value = false
  searchAttempted.value = false

  searching.value = true
  try {
    const res = await post('/api/products/search', {
      keyword: searchForm.value.keyword.trim(),
      limit: searchForm.value.limit,
      min_price: searchForm.value.min_price,
      max_price: searchForm.value.max_price,
    })
    if (res.items && res.items.length > 0) {
      searchResults.value = res.items
      searchAttempted.value = true
      ElMessage.success(`搜索到 ${res.total} 个商品，请勾选后点击「导入选中」`)
    } else {
      searchResults.value = []
      searchAttempted.value = true
      ElMessage.info('未搜索到商品，请尝试其他关键词')
    }
  } catch (e) {
    ElMessage.error('搜索失败: ' + e.message)
    searchResults.value = []
  } finally {
    searching.value = false
  }
}

// ----- 选择逻辑 -----
function toggleSelect(idx) {
  const i = selectedIds.value.indexOf(idx)
  if (i >= 0) {
    selectedIds.value.splice(i, 1)
  } else {
    selectedIds.value.push(idx)
  }
  updateSelectAllState()
}

function handleSelectAll(val) {
  if (val) {
    selectedIds.value = searchResults.value.map((_, i) => i)
  } else {
    selectedIds.value = []
  }
  isIndeterminate.value = false
}

function updateSelectAllState() {
  const count = selectedIds.value.length
  const total = searchResults.value.length
  selectAll.value = count === total && total > 0
  isIndeterminate.value = count > 0 && count < total
}

// ----- 统一日志面板 -----
function resetLogPanel(title, statsTotal) {
  logs.value = []
  importProgress.value = 0
  importStats.value = { total: statsTotal, imported: 0, failed: 0 }
  currentStatusText.value = ''
  logPanelTitle.value = title
  importError.value = false
  logMinimized.value = false
  logPanelVisible.value = true
  importingActive.value = true
}

function closeLogPanel() {
  logPanelVisible.value = false
}

function addLog(level, message) {
  logs.value.push({ level, message })
  scrollLog()
}

function scrollLog() {
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight
    }
  })
}

// ----- 流式导入（SSE）-----
function streamImport(url, body) {
  return new Promise((resolve, reject) => {
    let buffer = ''
    let resolved = false

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (response) => {
      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: response.statusText }))
        reject(new Error(errData.error || errData.detail || `请求失败 (${response.status})`))
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      function processLine(line) {
        if (!line || line.startsWith(':')) return
        if (line.startsWith('data: ')) {
          const dataStr = line.slice(6)
          let data
          try {
            data = JSON.parse(dataStr)
          } catch {
            return
          }
          handleSSEEvent(data)
        }
      }

      function handleSSEEvent(data) {
        // start
        if (data.total !== undefined && data.imported === undefined && data.message) {
          importStats.value.total = data.total
          logPanelTitle.value = data.message || '导入中...'
          addLog('info', data.message)
          return
        }
        // progress
        if (data.current !== undefined && data.percent !== undefined) {
          importProgress.value = data.percent
          currentStatusText.value = data.message || ''
          return
        }
        // log
        if (data.level && data.message) {
          addLog(data.level, data.message)
          return
        }
        // complete
        if (data.imported !== undefined || data.complete) {
          importStats.value.imported = data.imported || 0
          importStats.value.failed = data.failed || 0
          importProgress.value = 100
          currentStatusText.value = data.message || ''
          logPanelTitle.value = data.message || '导入完成'
          addLog(data.failed > 0 ? 'warn' : 'success', data.message || '导入完成')
          return
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()

        for (const line of lines) {
          processLine(line.trim())
        }
      }

      if (buffer.trim()) {
        processLine(buffer.trim())
      }

      resolved = true
      resolve(importStats.value)
    }).catch((e) => {
      if (!resolved) reject(e)
    })
  })
}

// ----- 导入选中（关键词搜索结果）-----
async function importSelected() {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请至少选择一个商品')
    return
  }

  const items = selectedIds.value.map(i => searchResults.value[i])
  const total = items.length

  resetLogPanel(`正在导入 ${total} 个商品...`, total)

  try {
    // 先显示准备信息
    addLog('info', `准备导入 ${total} 个商品...`)
    addLog('info', '开始从1688采集商品详情并下载图片...')

    await streamImport('/api/products/import-selected', { items })
    ElMessage.success(`导入完成：成功 ${importStats.value.imported} 个，失败 ${importStats.value.failed} 个`)

    // 清除已导入的选择
    selectedIds.value = []
    selectAll.value = false
    isIndeterminate.value = false
  } catch (e) {
    ElMessage.error('导入失败: ' + e.message)
    importError.value = true
    addLog('error', '导入失败: ' + e.message)
    logPanelTitle.value = '导入失败'
    currentStatusText.value = '导入过程中出现错误'
  } finally {
    importingActive.value = false
  }
}

// ----- 链接导入 -----
async function importByUrls() {
  const urls = urlInput.value.split('\n').filter(u => u.trim())
  if (urls.length === 0) {
    ElMessage.warning('请输入1688商品链接')
    return
  }
  if (urls.length > 20) {
    ElMessage.warning('一次最多导入20个链接')
    return
  }

  resetLogPanel(`正在导入 ${urls.length} 个链接...`, urls.length)

  try {
    addLog('info', `准备导入 ${urls.length} 个链接...`)
    addLog('info', '开始采集各链接的商品详情...')

    await streamImport('/api/products/import', { urls })
    ElMessage.success(`导入完成：成功 ${importStats.value.imported} 个，失败 ${importStats.value.failed} 个`)
    urlInput.value = ''
  } catch (e) {
    ElMessage.error('导入失败: ' + e.message)
    importError.value = true
    addLog('error', '导入失败: ' + e.message)
    logPanelTitle.value = '导入失败'
    currentStatusText.value = '导入过程中出现错误'
  } finally {
    importingActive.value = false
  }
}

function handleTabChange() {
  // 切换到trending不触发额外操作
}
</script>

<style scoped>
.page-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 20px;
}

/* ========================================
   统一进度日志面板
   ======================================== */
.log-panel {
  margin-bottom: 20px;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  transition: all 0.2s;
}
.log-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  cursor: pointer;
  background: linear-gradient(135deg, #f0f7ff 0%, #e8f4fd 100%);
  border-bottom: 1px solid #e4e7ed;
  user-select: none;
}
.log-panel-header:hover {
  background: linear-gradient(135deg, #e6f0ff 0%, #dceefc 100%);
}
.log-panel-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}
.log-panel-title {
  font-weight: 600;
  font-size: 14px;
  color: #303133;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.log-panel-header-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.log-panel-body {
  padding: 14px 16px;
}

/* 进度区域 */
.progress-section {
  margin-bottom: 12px;
}
.progress-text {
  font-size: 12px;
  font-weight: 600;
}
.progress-status {
  font-size: 12px;
  color: #909399;
  margin-top: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 日志列表 */
.log-list {
  max-height: 300px;
  overflow-y: auto;
  background: #f8f9fb;
  border-radius: 6px;
  padding: 8px;
  border: 1px solid #ebeef5;
}
.log-item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 5px 8px;
  font-size: 13px;
  line-height: 1.5;
  border-radius: 4px;
  margin-bottom: 2px;
  transition: background 0.15s;
}
.log-item:hover {
  background: rgba(0,0,0,0.02);
}
.log-item.log-info { color: #606266; }
.log-item.log-success { color: #67c23a; }
.log-item.log-warn { color: #e6a23c; }
.log-item.log-error { color: #f56c6c; background: #fef0f0; }
.log-item:last-child { margin-bottom: 0; }

.log-icon {
  flex-shrink: 0;
  margin-top: 2px;
  width: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.log-msg {
  flex: 1;
  word-break: break-all;
  min-width: 0;
}
.log-empty {
  text-align: center;
  color: #c0c4cc;
  padding: 16px;
  font-size: 13px;
}

/* ========================================
   搜索表单
   ======================================== */
.trending-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.trending-card {
  background: #fafafa;
  border: 1px solid #eee;
  border-radius: 8px;
  padding: 16px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}
.trending-card:hover {
  border-color: #409eff;
  background: #f0f7ff;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(64, 158, 255, 0.15);
}
.cat-name {
  font-weight: 600;
  margin-top: 4px;
  font-size: 14px;
}
.cat-desc {
  font-size: 12px;
  color: #909399;
}

/* ========================================
   搜索结果卡片网格
   ======================================== */
.search-results-section {
  margin-top: 16px;
  border-top: 1px solid #ebeef5;
  padding-top: 16px;
}
.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.result-header-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.result-header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.product-card {
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}
.product-card:hover {
  border-color: #409eff;
  box-shadow: 0 4px 16px rgba(64, 158, 255, 0.12);
  transform: translateY(-2px);
}
.product-card.is-selected {
  border-color: #409eff;
  background: #ecf5ff;
  box-shadow: 0 0 0 2px rgba(64, 158, 255, 0.25);
}
.card-check {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  background: rgba(255,255,255,0.85);
  border-radius: 4px;
  padding: 2px;
}
.card-img-wrap {
  width: 100%;
  height: 180px;
  overflow: hidden;
  background: #f5f7fa;
}
.card-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.img-placeholder {
  width: 100%;
  height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #c0c4cc;
}
.card-body {
  padding: 10px;
}
.card-title {
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  line-height: 1.4;
  min-height: 36px;
}
.card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
}
.card-price {
  color: #f56c6c;
  font-weight: 700;
  font-size: 16px;
}
.card-seller {
  font-size: 12px;
  color: #909399;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100px;
}
.card-extras {
  display: flex;
  gap: 8px;
  margin-top: 4px;
  font-size: 11px;
  color: #c0c4cc;
}

/* 旋转加载动画 */
.rotating {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 响应式 */
@media (max-width: 768px) {
  .product-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .trending-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 480px) {
  .product-grid {
    grid-template-columns: 1fr;
  }
  .trending-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .result-header {
    flex-direction: column;
    align-items: flex-start;
  }
  .result-header-right {
    width: 100%;
  }
  .result-header-right .el-button {
    flex: 1;
  }
}
</style>
