<template>
  <div class="publish-page">
    <h2 class="page-title">
      <el-icon :size="22"><Promotion /></el-icon>
      发布商品
    </h2>

    <el-steps :active="step" align-center style="margin-bottom: 30px;">
      <el-step title="选择商品" icon="Goods" />
      <el-step title="AI内容编辑" icon="Edit" />
      <el-step title="确认发布" icon="Upload" />
    </el-steps>

    <!-- Step 1: 选择商品 -->
    <el-card v-if="step === 0" shadow="hover">
      <template #header><span style="font-weight: 600;">选择要发布的商品</span></template>
      
      <el-table :data="candidates" stripe @row-click="selectProduct" highlight-current-row>
        <el-table-column type="index" label="#" width="50" />
        <el-table-column label="商品" min-width="300">
          <template #default="{ row }">
            <div class="product-cell">
              <el-image v-if="row.ali_images?.[0]" :src="row.ali_images[0]" style="width: 50px; height: 50px; border-radius: 4px;" fit="cover" />
              <div>
                <div class="product-title">{{ row.ai_title || row.ali_title }}</div>
                <div class="product-meta">¥{{ row.sell_price || row.cost_price }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ai_processed' ? 'primary' : 'info'" size="small">
              {{ row.status === 'ai_processed' ? 'AI已处理' : '待处理' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; text-align: right;">
        <el-button type="primary" @click="selectStep" :disabled="!selectedProduct">
          下一步
        </el-button>
      </div>
    </el-card>

    <!-- Step 2: AI内容编辑 -->
    <el-card v-if="step === 1" shadow="hover">
      <template #header><span style="font-weight: 600;">编辑发布内容</span></template>

      <el-form label-width="100px">
        <el-form-item label="发布平台">
          <el-radio-group v-model="publishPlatform">
            <el-radio value="xiaohongshu">
              <el-icon color="#ff2442"><Chrome /></el-icon> 小红书
            </el-radio>
            <el-radio value="douyin">
              <el-icon color="#000"><VideoCamera /></el-icon> 抖音
            </el-radio>
            <el-radio value="both">双端发布</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="商品标题">
          <el-input v-model="editTitle" type="textarea" :rows="2" />
          <el-button size="small" type="primary" @click="aiOptimize" style="margin-top: 8px;" :loading="optimizing">
            AI优化标题
          </el-button>
        </el-form-item>

        <el-form-item label="商品描述">
          <el-input v-model="editDescription" type="textarea" :rows="6" />
          <el-button size="small" type="primary" @click="aiGenDesc" style="margin-top: 8px;" :loading="genDesc">
            AI生成描述
          </el-button>
        </el-form-item>

        <el-form-item label="商品图片">
          <div class="image-list">
            <div v-for="(img, idx) in editImages" :key="idx" class="image-item">
              <el-image :src="img" style="width: 80px; height: 80px; border-radius: 4px;" fit="cover" />
              <el-button size="small" circle @click="editImages.splice(idx, 1)" style="position: absolute; top: -6px; right: -6px;">
                <el-icon><Close /></el-icon>
              </el-button>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="标签">
          <el-select v-model="editTags" multiple filterable allow-create default-first-option style="width: 100%;">
            <el-option v-for="tag in editTags" :key="tag" :value="tag" />
          </el-select>
        </el-form-item>

        <el-form-item label="售价设置">
          <el-row :gutter="16">
            <el-col :span="8">
              <span class="label">成本：¥{{ selectedProduct?.cost_price || 0 }}</span>
            </el-col>
            <el-col :span="8">
              <span class="label">加价倍率：</span>
              <el-input-number v-model="markdown" :min="1.1" :max="5" :step="0.1" :precision="1" size="small" />
            </el-col>
            <el-col :span="8">
              <span class="label">售价：<strong style="color: #f56c6c;">¥{{ calculatedPrice }}</strong></span>
            </el-col>
          </el-row>
        </el-form-item>
      </el-form>

      <div style="margin-top: 16px; text-align: right;">
        <el-button @click="step = 0">上一步</el-button>
        <el-button type="primary" @click="step = 2">下一步</el-button>
      </div>
    </el-card>

    <!-- Step 3: 确认发布 -->
    <el-card v-if="step === 2" shadow="hover">
      <template #header><span style="font-weight: 600;">确认发布信息</span></template>

      <el-descriptions :column="2" border>
        <el-descriptions-item label="目标平台" :span="2">
          {{ publishPlatform === 'both' ? '小红书 + 抖音' : publishPlatform === 'xiaohongshu' ? '小红书' : '抖音' }}
        </el-descriptions-item>
        <el-descriptions-item label="标题" :span="2">{{ editTitle }}</el-descriptions-item>
        <el-descriptions-item label="描述" :span="2">
          <div class="desc-preview">{{ editDescription }}</div>
        </el-descriptions-item>
        <el-descriptions-item label="标签" :span="2">
          <el-tag v-for="tag in editTags" :key="tag" size="small" style="margin: 2px;">{{ tag }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="成本价">¥{{ selectedProduct?.cost_price || 0 }}</el-descriptions-item>
        <el-descriptions-item label="售价">¥{{ calculatedPrice }}</el-descriptions-item>
        <el-descriptions-item label="利润">¥{{ (calculatedPrice - (selectedProduct?.cost_price || 0)).toFixed(2) }}</el-descriptions-item>
        <el-descriptions-item label="利润率">{{ profitRate }}%</el-descriptions-item>
      </el-descriptions>

      <div style="margin-top: 16px; text-align: right;">
        <el-button @click="step = 1">上一步</el-button>
        <el-button type="success" size="large" @click="doPublish" :loading="publishing">
          {{ publishing ? '发布中...' : '确认发布' }}
        </el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { get, post } from '../api/request'

const route = useRoute()
const step = ref(0)
const candidates = ref([])
const selectedProduct = ref(null)
const publishing = ref(false)
const optimizing = ref(false)
const genDesc = ref(false)

const publishPlatform = ref('xiaohongshu')
const editTitle = ref('')
const editDescription = ref('')
const editImages = ref([])
const editTags = ref([])
const markdown = ref(1.5)

const calculatedPrice = computed(() => {
  const cost = selectedProduct.value?.cost_price || 0
  return (cost * markdown.value).toFixed(2)
})

const profitRate = computed(() => {
  const cost = selectedProduct.value?.cost_price || 0
  const price = parseFloat(calculatedPrice.value)
  if (price <= 0) return 0
  return ((price - cost) / price * 100).toFixed(1)
})

async function loadCandidates() {
  try {
    const res = await get('/api/products/', { page_size: 100 })
    candidates.value = (res.items || []).filter(p => 
      p.status === 'ai_processed' || p.status === 'reviewed' || p.status === 'pending'
    )
    
    // 检查URL参数
    const pid = route.query.product_id
    if (pid) {
      const found = candidates.value.find(p => p.id === parseInt(pid))
      if (found) {
        selectedProduct.value = found
        step.value = 1
        loadProductContent(found)
      }
    }
  } catch (e) {
    ElMessage.error('加载商品失败')
  }
}

function selectProduct(row) {
  selectedProduct.value = row
}

function loadProductContent(product) {
  editTitle.value = product.ai_title || product.ali_title || ''
  editDescription.value = product.ai_description || ''
  editImages.value = product.ai_images || product.ali_images || []
  editTags.value = product.ai_tags || []
  markdown.value = product.markdown_rate || 1.5
}

function selectStep() {
  if (!selectedProduct.value) return
  loadProductContent(selectedProduct.value)
  step.value = 1
}

async function aiOptimize() {
  optimizing.value = true
  try {
    const res = await post('/api/ai/optimize-title', {
      title: selectedProduct.value.ali_title,
      platform: publishPlatform.value,
    })
    if (res.optimized) editTitle.value = res.optimized
    ElMessage.success('标题优化完成')
  } catch (e) {
    ElMessage.error('优化失败: ' + e.message)
  } finally {
    optimizing.value = false
  }
}

async function aiGenDesc() {
  genDesc.value = true
  try {
    const res = await post('/api/ai/generate-description', {
      title: selectedProduct.value.ali_title,
      detail: selectedProduct.value.ali_detail,
      platform: publishPlatform.value,
    })
    if (res.description) editDescription.value = res.description
    ElMessage.success('描述生成完成')
  } catch (e) {
    ElMessage.error('生成失败: ' + e.message)
  } finally {
    genDesc.value = false
  }
}

async function doPublish() {
  if (!selectedProduct.value) return
  
  publishing.value = true
  try {
    const platforms = publishPlatform.value === 'both' 
      ? ['xiaohongshu', 'douyin'] 
      : [publishPlatform.value]
    
    for (const pf of platforms) {
      await post(`/api/platforms/publish/${selectedProduct.value.id}`, {
        platform: pf,
      })
    }
    
    ElMessage.success('发布成功！')
    step.value = 0
    selectedProduct.value = null
    await loadCandidates()
  } catch (e) {
    ElMessage.error('发布失败: ' + e.message)
  } finally {
    publishing.value = false
  }
}

onMounted(loadCandidates)
</script>

<style scoped>
.page-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 20px;
}

.product-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.product-title {
  font-size: 13px;
  font-weight: 500;
}

.product-meta {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}

.image-list {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.image-item {
  position: relative;
  display: inline-block;
}

.desc-preview {
  max-height: 100px;
  overflow-y: auto;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
