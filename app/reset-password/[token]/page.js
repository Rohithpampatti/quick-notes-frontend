'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

export default function ResetPassword() {
    const { token } = useParams();
    const router = useRouter();
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setMessage('Passwords do not match');
            return;
        }
        if (newPassword.length < 6) {
            setMessage('Password must be at least 6 characters');
            return;
        }
        setLoading(true);
        try {
            const res = await fetch('http://localhost:5000/api/auth/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword })
            });
            const data = await res.json();
            if (data.success) {
                setMessage('Password reset successfully! Redirecting to login...');
                setTimeout(() => router.push('/login'), 2000);
            } else {
                setMessage(data.message || 'Reset failed');
            }
        } catch (err) {
            setMessage('Network error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="reset-container">
            <div className="reset-card">
                <h1>Set New Password</h1>
                <form onSubmit={handleSubmit}>
                    <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="New password (min 6 chars)"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        required
                        className="reset-input"
                    />
                    <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="Confirm new password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        required
                        className="reset-input"
                    />
                    <button type="submit" disabled={loading} className="reset-btn">
                        {loading ? 'Resetting...' : 'Reset Password'}
                    </button>
                </form>
                {message && <p className="reset-message">{message}</p>}
                <div className="reset-footer">
                    <Link href="/login">Back to Login</Link>
                </div>
            </div>
            <style jsx>{`
        .reset-container { min-height: 100vh; display: flex; justify-content: center; align-items: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 2rem; }
        .reset-card { background: white; border-radius: 24px; padding: 2rem; max-width: 400px; width: 100%; text-align: center; }
        h1 { margin-bottom: 1rem; color: #333; }
        .reset-input { width: 100%; padding: 12px; margin: 1rem 0; border: 2px solid #e1e5e9; border-radius: 12px; }
        .reset-btn { width: 100%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border: none; padding: 12px; border-radius: 30px; font-weight: 600; cursor: pointer; }
        .reset-message { margin-top: 1rem; color: #555; }
        .reset-footer { margin-top: 1rem; }
        .reset-footer a { color: #667eea; text-decoration: none; }
      `}</style>
        </div>
    );
}