import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/registration.css'
import './styles/site.css'
import './styles/previews.css'
import './styles/motion.css'
import './styles/app.css'
import './styles/exam-tools.css'
import './styles/jamb.css'
import './styles/ask-ai.css'
import './styles/news.css'
import './styles/admin.css'
import './styles/courses.css'
import './styles/theme.css'
import './styles/cms.css'
import './styles/exam-review.css'
import './styles/exam-links.css'
import './styles/redesign.css'
import './styles/redesign-site.css'
import App from './App.tsx'
import { reportErrors } from './lib/report-errors'
import { watchForNewVersion } from './lib/stale-reload'
import { ErrorScreen } from './components/ErrorScreen'

reportErrors()
watchForNewVersion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>,
)
