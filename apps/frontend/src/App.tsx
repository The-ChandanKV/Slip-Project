import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';

import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { SlipListPage } from './pages/SlipListPage';
import { SlipFormPage } from './pages/SlipFormPage';
import { SlipDetailPage } from './pages/SlipDetailPage';

import {
  InvoicePage,
  NewInvoicePage,
  InvoiceDetailPage,
  UserManagementPage,
  RoleManagementPage,
} from './pages/Placeholders';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          
          <Route path="/slips" element={<SlipListPage />} />
          <Route path="/slips/new" element={<SlipFormPage />} />
          <Route path="/slips/:id/edit" element={<SlipFormPage />} />
          <Route path="/slips/:id" element={<SlipDetailPage />} />
          
          <Route path="/invoices" element={<InvoicePage />} />
          <Route path="/invoices/new" element={<NewInvoicePage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          
          <Route path="/admin/users" element={<UserManagementPage />} />
          <Route path="/admin/roles" element={<RoleManagementPage />} />
        </Route>
      </Route>
      
      <Route path="*" element={
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">404</h1>
            <p className="text-xl text-gray-600 mb-8">Page not found</p>
            <a href="/" className="text-primary hover:underline">Go back home</a>
          </div>
        </div>
      } />
    </Routes>
  );
}

export default App;
