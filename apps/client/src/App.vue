<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'
import { useAuthStore } from '@/store'

// 初始化 auth store：注册 401 处理与本地登录态恢复
useAuthStore()

onLaunch(() => {
  // 登录态从本地存储恢复，数据在各页面 onShow 时拉取
})
</script>
