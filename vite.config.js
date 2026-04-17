import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 必须将 base 设为 './'，这样打包后的文件路径才能在 Electron 文件协议中正常加载
  base: './',
  server: {
    port: 5177,
    strictPort: true // 如果端口被占用则直接退出，保证 Electron 加载地址准确
  }
})