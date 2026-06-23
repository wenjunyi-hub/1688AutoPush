import axios from 'axios'

const api = axios.create({
  baseURL: '',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.detail || error.message || '请求失败'
    console.error('API Error:', message)
    return Promise.reject(new Error(message))
  }
)

export async function get(url, params = {}) {
  return api.get(url, { params })
}

export async function post(url, data = {}) {
  return api.post(url, data)
}

export async function put(url, data = {}) {
  return api.put(url, data)
}

export async function del(url) {
  return api.delete(url)
}

export default api
