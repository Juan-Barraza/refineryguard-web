import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './app/router/App'
import { AppProviders } from './app/providers/AppProviders'
import '@fontsource-variable/sora'
import '@fontsource-variable/manrope'
import '@fontsource-variable/jetbrains-mono'
import './tailwind.css'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </React.StrictMode>,
)
