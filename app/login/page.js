// app/login.js
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import Script from 'next/script';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [tempToken, setTempToken] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [googleScriptLoaded, setGoogleScriptLoaded] = useState(false);
    const router = useRouter();
    const { login } = useAuth();

    // Get client ID from env with fallback for debugging
    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    // Debug: log the client ID to console (remove in production)
    useEffect(() => {
        console.log('Google Client ID:', googleClientId);
        if (!googleClientId) {
            console.error('Missing NEXT_PUBLIC_GOOGLE_CLIENT_ID in environment variables');
            setError('Google login not configured. Please contact support.');
        }
    }, [googleClientId]);

    // Initialize Google button only after script loads and clientId exists
    useEffect(() => {
        if (googleScriptLoaded && googleClientId && window.google) {
            try {
                window.google.accounts.id.initialize({
                    client_id: googleClientId,
                    callback: handleGoogleResponse,
                });
                window.google.accounts.id.renderButton(
                    document.getElementById('googleLoginBtn'),
                    {
                        theme: 'outline',
                        size: 'large',
                        width: 400,                     // ✅ fixed: numeric value instead of '100%'
                        text: 'continue_with',
                        shape: 'rectangular',
                        logo_alignment: 'left'
                    }
                );
            } catch (err) {
                console.error('Google init error:', err);
            }
        }
    }, [googleScriptLoaded, googleClientId]);

    const handleGoogleResponse = async (response) => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch('http://localhost:5000/api/auth/google', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ credential: response.credential })
            });
            const data = await res.json();
            if (data.success) {
                login(data.user, data.token);
                router.push('/dashboard');
            } else {
                setError(data.message || 'Google login failed');
            }
        } catch (err) {
            console.error('Google login fetch error:', err);
            setError('Google login error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const res = await fetch('http://localhost:5000/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (data.success) {
                if (data.requiresTwoFactor) {
                    setTempToken(data.tempToken);
                } else {
                    login(data.user, data.token);
                    router.push('/dashboard');
                }
            } else {
                setError(data.message || 'Login failed');
            }
        } catch (err) {
            setError('Server error');
        } finally {
            setLoading(false);
        }
    };

    const verify2FA = async () => {
        if (!otp) return;
        setLoading(true);
        try {
            const res = await fetch('http://localhost:5000/api/auth/login/verify-2fa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tempToken, otp })
            });
            const data = await res.json();
            if (data.success) {
                login(data.user, data.token);
                router.push('/dashboard');
            } else {
                setError('Invalid OTP');
            }
        } catch (err) {
            setError('Verification failed');
        } finally {
            setLoading(false);
        }
    };

    if (tempToken) {
        return (
            <div className="auth-page">
                <div className="auth-card">
                    <div className="brand">Quick Notes</div>
                    <div className="tagline">🔐 Two‑Factor Authentication</div>
                    <div className="otp-message">Enter the 6‑digit code from your authenticator app</div>
                    <input
                        type="text"
                        maxLength="6"
                        value={otp}
                        onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="auth-input"
                        autoFocus
                    />
                    {error && <div className="error-message">{error}</div>}
                    <button onClick={verify2FA} disabled={loading} className="auth-btn">
                        {loading ? 'Verifying...' : 'Verify & continue'}
                    </button>
                    <div className="switch-footer" style={{ marginTop: '1rem' }}>
                        <button onClick={() => setTempToken(null)} className="text-link">← Back to login</button>
                    </div>
                </div>
                <style jsx>{styles}</style>
            </div>
        );
    }

    return (
        <>
            <Script
                src="https://accounts.google.com/gsi/client"
                strategy="afterInteractive"
                onLoad={() => setGoogleScriptLoaded(true)}
                onError={() => setError('Failed to load Google login. Please refresh.')}
            />
            <div className="auth-page">
                <div className="auth-card">
                    <div className="brand">Quick Notes</div>
                    <div className="tagline">✨ Start your journey ✨</div>
                    <h2 className="form-title">Login to your account</h2>
                    {error && <div className="error-message">{error}</div>}
                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="input-group">
                            <label>Email</label>
                            <input
                                type="email"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                placeholder="Enter your e-mail here"
                                required
                                className="auth-input"
                                autoComplete="email"
                            />
                        </div>
                        <div className="input-group">
                            <label>Password</label>
                            <div className="password-wrapper">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    required
                                    className="auth-input"
                                    autoComplete="current-password"
                                />
                                <button
                                    type="button"
                                    className="toggle-pwd"
                                    onClick={() => setShowPassword(!showPassword)}
                                >
                                    {showPassword ? "🙈" : "👁️"}
                                </button>
                            </div>
                        </div>
                        <div className="forgot-row">
                            <Link href="/forgot-password" className="forgot-link">Forgot?</Link>
                        </div>
                        <button type="submit" className="auth-btn" disabled={loading}>
                            {loading ? 'Logging in...' : 'Login now'}
                        </button>
                    </form>
                    <div className="divider">
                        <span className="line"></span>
                        <span>or continue with</span>
                        <span className="line"></span>
                    </div>
                    <div id="googleLoginBtn" className="google-btn-container"></div>
                    {!googleClientId && (
                        <div className="error-message" style={{ marginTop: '0.5rem' }}>
                            ⚠️ Google login is not configured. Please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env.local
                        </div>
                    )}
                    <div className="switch-footer">
                        Don't have an account?{' '}
                        <Link href="/register" className="switch-link">Sign up now with us</Link>
                    </div>
                </div>
                <style jsx>{styles}</style>
            </div>
        </>
    );
}

const styles = `
    .auth-page {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(145deg, #f8fafc 0%, #eef2f7 100%);
        padding: 1.5rem;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
    }
    .auth-card {
        max-width: 480px;
        width: 100%;
        background: rgba(255, 255, 255, 0.98);
        border-radius: 2rem;
        padding: 2rem 2rem 2.2rem;
        box-shadow: 0 25px 45px -12px rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255,255,255,0.6);
        transition: transform 0.2s;
    }
    .brand {
        text-align: center;
        font-size: 2.2rem;
        font-weight: 800;
        background: linear-gradient(135deg, #1E1B4B, #4f46e5);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        letter-spacing: -0.5px;
    }
    .tagline {
        text-align: center;
        font-size: 0.9rem;
        font-weight: 500;
        color: #5b6e8c;
        margin: 0.4rem 0 1.5rem 0;
        border-bottom: 1px dashed #e2e8f0;
        display: inline-block;
        width: auto;
        padding-bottom: 0.5rem;
        width: 100%;
    }
    .form-title {
        font-size: 1.6rem;
        font-weight: 600;
        margin-bottom: 1.5rem;
        color: #0f172a;
        text-align: center;
    }
    .input-group {
        margin-bottom: 1.2rem;
    }
    .input-group label {
        display: block;
        font-size: 0.85rem;
        font-weight: 600;
        color: #1e293b;
        margin-bottom: 0.4rem;
    }
    .auth-input {
        width: 100%;
        padding: 0.85rem 1rem;
        border: 1.5px solid #e2e8f0;
        border-radius: 1.2rem;
        font-size: 0.95rem;
        outline: none;
        transition: all 0.2s;
        background: white;
    }
    .auth-input:focus {
        border-color: #8b5cf6;
        box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.15);
    }
    .password-wrapper {
        position: relative;
        display: flex;
        align-items: center;
    }
    .password-wrapper .auth-input {
        padding-right: 3rem;
    }
    .toggle-pwd {
        position: absolute;
        right: 1rem;
        background: none;
        border: none;
        cursor: pointer;
        font-size: 1.2rem;
        opacity: 0.6;
    }
    .forgot-row {
        text-align: right;
        margin: -0.2rem 0 1.2rem 0;
    }
    .forgot-link {
        font-size: 0.8rem;
        color: #4f46e5;
        text-decoration: none;
        font-weight: 500;
    }
    .forgot-link:hover {
        text-decoration: underline;
    }
    .auth-btn {
        width: 100%;
        background: linear-gradient(105deg, #4f46e5, #7c3aed);
        border: none;
        padding: 0.9rem;
        border-radius: 2rem;
        font-weight: 700;
        font-size: 1rem;
        color: white;
        cursor: pointer;
        transition: 0.2s;
        margin-top: 0.5rem;
        box-shadow: 0 4px 8px rgba(79, 70, 229, 0.2);
    }
    .auth-btn:hover:not(:disabled) {
        transform: translateY(-1px);
        background: linear-gradient(105deg, #4338ca, #6d28d9);
    }
    .auth-btn:disabled {
        opacity: 0.7;
        cursor: not-allowed;
    }
    .divider {
        display: flex;
        align-items: center;
        gap: 0.8rem;
        margin: 1.5rem 0 1rem;
        color: #94a3b8;
        font-size: 0.75rem;
    }
    .line {
        flex: 1;
        height: 1px;
        background: #e2e8f0;
    }
    .google-btn-container {
        width: 100%;
        display: flex;
        justify-content: center;
        margin-bottom: 1.2rem;
        min-height: 48px;
    }
    /* ✅ Fix for Google button width and centering */
    .google-btn-container > div {
        margin: 0 auto;
        width: 100% !important;
        max-width: 400px;
    }
    .switch-footer {
        text-align: center;
        font-size: 0.85rem;
        color: #475569;
    }
    .switch-link {
        color: #4f46e5;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
    }
    .switch-link:hover {
        text-decoration: underline;
    }
    .error-message {
        background: #fee2e2;
        color: #b91c1c;
        padding: 0.7rem;
        border-radius: 1rem;
        font-size: 0.8rem;
        margin-bottom: 1rem;
        text-align: center;
    }
    .otp-message {
        text-align: center;
        margin: 0.5rem 0 1rem;
        color: #334155;
    }
    .text-link {
        background: none;
        border: none;
        color: #4f46e5;
        font-weight: 500;
        cursor: pointer;
        font-size: 0.85rem;
    }
    @media (max-width: 500px) {
        .auth-card { padding: 1.5rem; }
        .form-title { font-size: 1.4rem; }
        .google-btn-container > div {
            max-width: 280px;
        }
    }
`;