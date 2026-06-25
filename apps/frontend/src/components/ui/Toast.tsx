import toast, { Toaster } from 'react-hot-toast';

export { toast };

export const ToastProvider: React.FC = () => {
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 4000,
        style: {
          borderRadius: '10px',
          padding: '12px 16px',
          fontSize: '14px',
          fontFamily: 'Inter, sans-serif',
        },
        success: {
          style: {
            background: '#1B5E20',
            color: '#fff',
          },
          iconTheme: {
            primary: '#fff',
            secondary: '#1B5E20',
          },
        },
        error: {
          style: {
            background: '#B71C1C',
            color: '#fff',
          },
          iconTheme: {
            primary: '#fff',
            secondary: '#B71C1C',
          },
        },
      }}
    />
  );
};
