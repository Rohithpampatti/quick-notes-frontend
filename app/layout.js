'use client';

import { AuthProvider } from '../context/AuthContext';
import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <title>Quick Notes</title>
      </head>
      <body>
        {/* AuthProvider must wrap children to provide login state to the whole app */}
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}