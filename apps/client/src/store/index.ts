import { createPinia, setActivePinia } from 'pinia'

const store = createPinia()

setActivePinia(store)

export default store

export * from './auth'
export * from './flowers'
export * from './records'
