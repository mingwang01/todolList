<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'

const fs = window.require ? window.require('fs') : null
const path = window.require ? window.require('path') : null
const os = window.require ? window.require('os') : null

// 将任务数据保存在用户的文档目录下，以防应用打包后在安装目录没有写入权限
const dataFilePath = path && os ? path.join(os.homedir(), 'TodoList_Tasks.json') : null

const loadTasks = () => {
  if (fs && dataFilePath && fs.existsSync(dataFilePath)) {
    try {
      const data = fs.readFileSync(dataFilePath, 'utf-8')
      return JSON.parse(data)
    } catch (e) {
      console.error('Failed to load tasks', e)
    }
  }
  return [] // 返回空数组作为初始值
}

const saveTasks = () => {
  if (fs && dataFilePath) {
    try {
      fs.writeFileSync(dataFilePath, JSON.stringify(tasks.value, null, 2))
    } catch (e) {
      console.error('Failed to save tasks', e)
    }
  }
}

const tasks = ref(loadTasks())

// 监听任务变化自动保存
watch(tasks, () => {
  saveTasks()
}, { deep: true })

const showAddModal = ref(false)
const searchQuery = ref('')
const newTaskTitle = ref('')
const newTaskDescription = ref('')
const newTaskPriority = ref('medium')
const newTaskReminder = ref('')

const editingTaskId = ref(null)
const editTitle = ref('')
const editDescription = ref('')
const editPriority = ref('medium')
const editReminder = ref('')
const draggedTask = ref(null)

const sortedTasks = computed(() => {
  let filtered = tasks.value
  
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase()
    filtered = filtered.filter(t => 
      t.title.toLowerCase().includes(query) || 
      t.createdAt.includes(query)
    )
  }

  // 分离已完成和未完成
  const incomplete = filtered.filter(t => !t.completed)
  const completed = filtered.filter(t => t.completed)

  // 未完成任务置顶逻辑
  const pinned = incomplete.filter(t => t.pinned)
  const unpinned = incomplete.filter(t => !t.pinned)
  
  // 已完成的放在最后
  return [...pinned, ...unpinned, ...completed]
})

const addTask = () => {
  if (!newTaskTitle.value || !newTaskTitle.value.trim()) return

  const task = {
    id: Date.now(),
    title: newTaskTitle.value.trim(),
    description: newTaskDescription.value ? newTaskDescription.value.trim() : '',
    priority: newTaskPriority.value,
    reminderTime: newTaskReminder.value || null,
    notified: false,
    pinned: false,
    completed: false,
    createdAt: new Date().toLocaleString()
  }

  tasks.value.push(task)
  newTaskTitle.value = ''
  newTaskDescription.value = ''
  newTaskPriority.value = 'medium'
  newTaskReminder.value = ''
  showAddModal.value = false
}

const togglePin = (taskId) => {
  const task = tasks.value.find(t => t.id === taskId)
  if (task) {
    task.pinned = !task.pinned
  }
}

const toggleComplete = (taskId) => {
  const task = tasks.value.find(t => t.id === taskId)
  if (task) {
    task.completed = !task.completed
  }
}

const deleteTask = (taskId) => {
  tasks.value = tasks.value.filter(t => t.id !== taskId)
}

const startEdit = (task) => {
  editingTaskId.value = task.id
  editTitle.value = task.title
  editDescription.value = task.description || ''
  editPriority.value = task.priority || 'medium'
  editReminder.value = task.reminderTime || ''
}

const saveEdit = (taskId) => {
  const task = tasks.value.find(t => t.id === taskId)
  if (task && editTitle.value && editTitle.value.trim()) {
    task.title = editTitle.value.trim()
    task.description = editDescription.value ? editDescription.value.trim() : ''
    task.priority = editPriority.value
    // 如果修改了提醒时间，重置 notified 状态
    if (task.reminderTime !== editReminder.value) {
      task.notified = false
    }
    task.reminderTime = editReminder.value || null
  }
  editingTaskId.value = null
}

const cancelEdit = () => {
  editingTaskId.value = null
}

const blurInput = (event) => {
  if (event && event.target) {
    // 延迟失去焦点，防止原生时间面板处理冲突导致崩溃
    setTimeout(() => {
      try {
        event.target.blur()
      } catch (e) {
        console.error('blur error', e)
      }
    }, 100)
  }
}

const handleDragStart = (e, task) => {
  draggedTask.value = task
  e.dataTransfer.effectAllowed = 'move'
  e.target.classList.add('dragging')
}

const handleDragEnd = (e) => {
  e.target.classList.remove('dragging')
  draggedTask.value = null
}

const handleDragOver = (e) => {
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
}

const handleDrop = (e, targetTask) => {
  e.preventDefault()

  if (!draggedTask.value || draggedTask.value.id === targetTask.id) return

  const draggedIndex = tasks.value.findIndex(t => t.id === draggedTask.value.id)
  const targetIndex = tasks.value.findIndex(t => t.id === targetTask.id)

  if (draggedIndex !== -1 && targetIndex !== -1) {
    tasks.value.splice(draggedIndex, 1)

    const newIndex = tasks.value.findIndex(t => t.id === targetTask.id)
    tasks.value.splice(newIndex, 0, draggedTask.value)
  }
}
const formatReminderTime = (timeStr) => {
  if (!timeStr) return ''
  const date = new Date(timeStr)
  if (isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const getPriorityColor = (priority) => {
  switch (priority) {
    case 'high': return '#d13438' // 微软红
    case 'low': return '#107c41'  // 微软绿
    case 'medium': 
    default: return '#605e5c'
  }
}

let reminderInterval = null

const checkReminders = () => {
  if (!('Notification' in window)) return;
  
  const now = new Date().getTime()
  tasks.value.forEach(task => {
    if (task.reminderTime && !task.notified) {
      const taskTime = new Date(task.reminderTime).getTime()
      if (isNaN(taskTime)) return;
      
      // 如果当前时间已经达到或超过提醒时间，并且相差在 1 分钟以内
      // 防止程序重启后弹出过期的历史通知
      if (now >= taskTime && now - taskTime < 60000) {
        if (Notification.permission === 'granted') {
          new Notification('任务提醒', {
            body: task.title + (task.description ? `\n${task.description}` : ''),
            icon: '/vite.svg'
          })
        }
        task.notified = true // 标记为已提醒
      }
    }
  })
}

onMounted(() => {
  // 请求通知权限
  if ('Notification' in window) {
    if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission().catch(err => console.error(err))
    }
  }
  // 每 10 秒检查一次
  reminderInterval = setInterval(checkReminders, 10000)
})

onUnmounted(() => {
  if (reminderInterval) {
    clearInterval(reminderInterval)
  }
})
</script>

<template>
  <div class="app-container">
    <div class="main-content">
      <header class="app-header">
        <div class="header-top">
          <h1 class="app-title">我的一天</h1>
          <div class="header-actions">
            <button class="icon-btn add-btn" @click="showAddModal = true" title="添加新任务">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
            <div class="search-box">
              <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              <input 
                v-model="searchQuery" 
                type="text" 
                placeholder="搜索" 
              />
            </div>
          </div>
        </div>
        <p class="current-date">{{ new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }) }}</p>
      </header>

      <!-- 弹窗：新增任务 -->
      <div v-if="showAddModal" class="modal-overlay" @click.self="showAddModal = false">
        <div class="modal-content">
          <h2>新建任务</h2>
          <form class="add-task-form" @submit.prevent="addTask">
            <input
              v-model="newTaskTitle"
              type="text"
              placeholder="添加任务"
              required
              autofocus
            />
            <textarea
              v-model="newTaskDescription"
              placeholder="添加步骤、提醒或备注"
              rows="3"
            ></textarea>
            <div class="form-row">
              <select v-model="newTaskPriority" class="priority-select">
                <option value="low">🟢 低优先级</option>
                <option value="medium">🟡 中优先级</option>
                <option value="high">🔴 高优先级</option>
              </select>
              <input 
                v-model="newTaskReminder" 
                type="datetime-local" 
                class="reminder-input"
                title="设置提醒时间"
              />
            </div>
            <div class="modal-actions">
              <button type="button" class="modal-cancel-btn" @click="showAddModal = false">取消</button>
              <button type="submit" class="modal-submit-btn" :disabled="!newTaskTitle || !newTaskTitle.trim()">添加</button>
            </div>
          </form>
        </div>
      </div>

      <div class="tasks-scroll-area">
        <div v-if="tasks.length === 0" class="empty-state">
          <div class="empty-icon">📝</div>
          <h2>关注重要事宜</h2>
          <p>添加任务以计划你的一天</p>
        </div>

        <div v-else class="task-list">
          <div
            v-for="task in sortedTasks"
            :key="task.id"
            class="task-item"
            :class="{ pinned: task.pinned, completed: task.completed }"
            draggable="true"
            @dragstart="handleDragStart($event, task)"
            @dragend="handleDragEnd"
            @dragover="handleDragOver"
            @drop="handleDrop($event, task)"
          >
            <template v-if="editingTaskId === task.id">
              <div class="task-edit-mode">
                <div class="edit-inputs">
                  <input v-model="editTitle" type="text" placeholder="任务标题" autofocus />
                  <input v-model="editDescription" type="text" placeholder="备注" />
                  <div class="form-row edit-row">
                    <select v-model="editPriority" class="priority-select">
                      <option value="low">低优先级</option>
                      <option value="medium">中优先级</option>
                      <option value="high">高优先级</option>
                    </select>
                    <input 
                      v-model="editReminder" 
                      type="datetime-local" 
                      class="reminder-input" 
                    />
                  </div>
                </div>
                <div class="edit-actions">
                  <button class="icon-btn" @click="saveEdit(task.id)" title="保存">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2564cf" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  </button>
                  <button class="icon-btn" @click="cancelEdit" title="取消">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                  </button>
                </div>
              </div>
            </template>

            <template v-else>
              <button 
                class="checkbox-btn" 
                :class="{ 'is-checked': task.completed }"
                @click="toggleComplete(task.id)"
                :title="task.completed ? '标记为未完成' : '标记为完成'"
              ></button>
              
              <div class="task-content">
                <div class="task-title-area">
                  <span class="task-title" :class="{ 'text-strike': task.completed }">{{ task.title }}</span>
                  <span v-if="task.description" class="task-desc-preview">{{ task.description }}</span>
                </div>
                <div class="task-meta">
                  <span class="task-tag" :style="{ color: getPriorityColor(task.priority) }">
                    {{ task.priority === 'high' ? '🔴 高' : task.priority === 'low' ? '🟢 低' : '🟡 中' }}
                  </span>
                  <span v-if="task.reminderTime" class="task-tag reminder-tag">
                    ⏰ {{ formatReminderTime(task.reminderTime) }}
                  </span>
                </div>
              </div>

              <div class="task-controls">
                <button class="icon-btn hover-show" @click="startEdit(task)" title="编辑">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                </button>
                <button class="icon-btn hover-show delete-icon-btn" @click="deleteTask(task.id)" title="删除">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d13438" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
                <button
                  class="icon-btn star-btn"
                  :class="{ active: task.pinned }"
                  @click="togglePin(task.id)"
                  title="标记为重要"
                >
                  <svg v-if="task.pinned" width="18" height="18" viewBox="0 0 24 24" fill="#2564cf" stroke="#2564cf" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                  <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                </button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container {
  max-width: 1400px;
  margin: 0 auto;
}
</style>