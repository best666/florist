import { defineUniPages } from '@uni-helper/vite-plugin-uni-pages'

export default defineUniPages({
  globalStyle: {
    navigationBarTitleText: '植愈日记',
    navigationBarTextStyle: 'black',
    navigationBarBackgroundColor: '#F7F5F0',
    backgroundColor: '#F7F5F0',
    styleIsolation: 'apply-shared',
  },
  tabBar: {
    color: '#6B7468',
    selectedColor: '#2E5A43',
    backgroundColor: '#FFFFFF',
    borderStyle: 'white',
    list: [
      {
        pagePath: 'pages/garden/index',
        text: '花园',
        iconPath: 'static/tabbar/garden.png',
        selectedIconPath: 'static/tabbar/garden-active.png',
      },
      {
        pagePath: 'pages/mine/index',
        text: '我的',
        iconPath: 'static/tabbar/mine.png',
        selectedIconPath: 'static/tabbar/mine-active.png',
      },
    ],
  },
  pages: [
    {
      path: 'pages/garden/index',
      type: 'home',
      style: {
        navigationBarTitleText: '花园',
        enablePullDownRefresh: true,
      },
    },
    {
      path: 'pages/flower/index',
      style: {
        navigationBarTitleText: '植物详情',
      },
    },
    {
      path: 'pages/mine/index',
      style: {
        navigationBarTitleText: '我的',
      },
    },
    {
      path: 'pages/auth/scan',
      style: {
        navigationBarTitleText: '确认登录',
      },
    },
    {
      path: 'pages/privacy/index',
      style: {
        navigationBarTitleText: '隐私协议',
      },
    },
    {
      path: 'pages/terms/index',
      style: {
        navigationBarTitleText: '用户协议',
      },
    },
  ],
})
