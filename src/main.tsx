import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import 'reactflow/dist/style.css';
import './index.css';

import { AuthProvider } from '../contexts/AuthContext';
import AppRouter from './AppRouter';
import './workspace.css';
import './modules.css';
import { ErrorBoundary } from './components/ErrorBoundary';

const root = document.getElementById('root');

if (!root) {
    throw new Error('ANTITODE root element is missing.');
}

createRoot(root).render(
    <StrictMode>
        <ErrorBoundary fullScreen>
            <AuthProvider>
                <AppRouter />
            </AuthProvider>
        </ErrorBoundary>
    </StrictMode>,
);
