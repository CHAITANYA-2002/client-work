import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { BookProvider } from './store'
import { DeskProvider } from './desk/store'
import { SettingsProvider } from './ui/settings'
import { forgetAll } from './desk/keys'
import { Guard } from './ui/kit'
import { ToastProvider } from './ui/Toasts'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element')

createRoot(root).render(
  <StrictMode>
    <BookProvider>
      <SettingsProvider>
        <DeskProvider>
          <ToastProvider>
            <Guard onReset={forgetAll}>
              <App />
            </Guard>
          </ToastProvider>
        </DeskProvider>
      </SettingsProvider>
    </BookProvider>
  </StrictMode>,
)
