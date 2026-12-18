import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts load from Google Fonts (see index.html): only the weights the UI uses,
// and the browser fetches only the Latin / Vietnamese subsets a page needs.
import './styles/tokens.css'
import './styles/app.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
