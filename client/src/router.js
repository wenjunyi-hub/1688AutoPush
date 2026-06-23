import { createRouter, createWebHistory } from 'vue-router'

import Dashboard from './views/Dashboard.vue'
import Products from './views/Products.vue'
import ImportProducts from './views/ImportProducts.vue'
import PublishWizard from './views/PublishWizard.vue'
import Tasks from './views/Tasks.vue'
import Settings from './views/Settings.vue'

const routes = [
  { path: '/', name: 'Dashboard', component: Dashboard },
  { path: '/products', name: 'Products', component: Products },
  { path: '/import', name: 'Import', component: ImportProducts },
  { path: '/publish', name: 'Publish', component: PublishWizard },
  { path: '/tasks', name: 'Tasks', component: Tasks },
  { path: '/settings', name: 'Settings', component: Settings },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router
