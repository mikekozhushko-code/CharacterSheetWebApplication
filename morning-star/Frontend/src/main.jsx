import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './styles/Main_styles.css'

import App from './App.jsx'

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const routedApp = (
  <BrowserRouter>
    <App />
  </BrowserRouter>
);

// Without a client ID (e.g. no domain yet for Google Cloud Console's
// authorized origins), skip the provider entirely so it doesn't load
// Google's script for a feature that can't work yet.
const rootTree = googleClientId
  ? <GoogleOAuthProvider clientId={googleClientId}>{routedApp}</GoogleOAuthProvider>
  : routedApp;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {rootTree}
  </React.StrictMode>,
)
