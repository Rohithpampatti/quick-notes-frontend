'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage('');
        try {
            const res = await fetch('http://localhost:5000/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });
            const data = await res.json();
            setMessage(data.message || (data.success ? 'Check your email for the reset link.' : 'Something went wrong.'));
        } catch (err) {
            setMessage('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h1>Forgot Password</h1>
                <p>Enter your email and we'll send you a reset link.</p>
                <form onSubmit={handleSubmit}>
                    <input
                        type="email"
                        placeholder="Your email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        required
                        className="auth-input"
                    />
                    <button type="submit" disabled={loading} className="auth-btn">
                        {loading ? 'Sending...' : 'Send Reset Link'}
                    </button>
                </form>
                {message && <p className="auth-message">{message}</p>}
                <div className="auth-footer">
                    <Link href="/login">Back to Login</Link>
                </div>
            </div>
            <style jsx>{`
        .auth-container { min-height: 100vh; display: flex; justify-content: center; align-items: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 2rem; }
        .auth-card { background: white; border-radius: 24px; padding: 2rem; max-width: 400px; width: 100%; text-align: center; }
        h1 { margin-bottom: 1rem; color: #333; }
        .auth-input { width: 100%; padding: 12px; margin: 1rem 0; border: 2px solid #e1e5e9; border-radius: 12px; }
        .auth-btn { width: 100%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border: none; padding: 12px; border-radius: 30px; font-weight: 600; cursor: pointer; }
        .auth-message { margin-top: 1rem; color: #555; }
        .auth-footer { margin-top: 1rem; }
        .auth-footer a { color: #667eea; text-decoration: none; }
      `}</style>
        </div>
    );
}