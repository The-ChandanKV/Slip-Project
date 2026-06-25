import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Grid, FileText, Receipt, Users, Shield, LogOut } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePermission } from '../../hooks/usePermission';
import { Badge } from '../ui/Badge';

export const AppShell: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: <Grid size={20} />, show: true },
    { name: 'Police Slip Details', path: '/slips', icon: <FileText size={20} />, show: hasPermission('slips:read') },
    { name: 'Invoices & Reconciliation', path: '/invoices', icon: <Receipt size={20} />, show: hasPermission('invoices:read') },
    { name: 'User Management', path: '/admin/users', icon: <Users size={20} />, show: hasPermission('users:*') },
    { name: 'Role Management', path: '/admin/roles', icon: <Shield size={20} />, show: user?.role?.name === 'NG Super Admin' },
  ];

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 transform ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:translate-x-0 transition-transform duration-200 ease-in-out`}
      >
        <div className="h-15 flex items-center justify-center border-b border-gray-200 px-4">
          <h1 className="text-xl font-bold text-primary">PDM System</h1>
        </div>
        <nav className="p-4 space-y-1">
          {navItems.filter((item) => item.show).map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center px-4 py-3 rounded-md transition-colors ${
                  isActive
                    ? 'bg-primary-light bg-opacity-10 text-primary border-l-4 border-primary'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              <span className="mr-3">{item.icon}</span>
              {item.name}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-15 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-gray-500 hover:text-gray-700 focus:outline-none md:hidden"
            >
              <Menu size={24} />
            </button>
            <h1 className="ml-4 text-xl font-bold text-gray-800 md:hidden">PDM System</h1>
          </div>
          <div className="flex items-center space-x-4">
            <div className="hidden sm:flex flex-col items-end">
              <span className="text-sm font-medium text-gray-900">{user?.name}</span>
              <span className="text-xs text-gray-500">{user?.organisation?.name}</span>
            </div>
            {user?.role?.name && <Badge status={user.role.name} size="sm" />}
            <button
              onClick={handleLogout}
              className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
              title="Logout"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        ></div>
      )}
    </div>
  );
};
