import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './lib/AppContext.jsx';
import { TipProvider } from './components/Charts.jsx';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Buyers from './pages/Buyers.jsx';
import Quality from './pages/Quality.jsx';
import ApiExport from './pages/ApiExport.jsx';
import ManualEntry from './pages/ManualEntry.jsx';
import Import from './pages/Import.jsx';
import Export from './pages/Export.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <TipProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="buyers" element={<Buyers />} />
              <Route path="quality" element={<Quality />} />
              <Route path="api-export" element={<ApiExport />} />
              <Route path="manual" element={<ManualEntry />} />
              <Route path="import" element={<Import />} />
              <Route path="export" element={<Export />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </TipProvider>
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
