import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="text-center bg-white p-12 rounded-xl shadow-sm border border-gray-200">
        <h1 className="text-6xl font-bold text-gray-900 mb-4">404</h1>
        <p className="text-xl text-gray-600 mb-8 font-medium">Page not found</p>
        <Button onClick={() => navigate('/dashboard')} variant="primary" size="lg">
          Go to Dashboard
        </Button>
      </div>
    </div>
  );
};
