// app/register.js
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import Script from 'next/script';

export default function Register() {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [googleScriptLoaded, setGoogleScriptLoaded] = useState(false);
    const router = useRouter();
    const { login } = useAuth();
    const googleInitialized = useRef(false);

    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    // Debug log
    useEffect(() => {
        console.log('Google Client ID (register):', googleClientId);
        if (!googleClientId) {
            console.error('Missing NEXT_PUBLIC_GOOGLE_CLIENT_ID in environment variables');
            setError('Google sign-up not configured. Please contact support.');
        }
    }, [googleClientId]);

    // Initialize Google button only after script loads and clientId exists
    useEffect(() => {
        const initGoogleButton = () => {
            if (!googleScriptLoaded || !googleClientId || !window.google || googleInitialized.current) return;
            const container = document.getElementById('googleSignupBtn');
            if (!container) return;

            try {
                window.google.accounts.id.initialize({
                    client_id: googleClientId,
                    callback: handleGoogleResponse,
                });
                window.google.accounts.id.renderButton(container, {
                    theme: 'outline',
                    size: 'large',
                    width: 400,
                    text: 'signup_with',
                    shape: 'rectangular',
                    logo_alignment: 'left'
                });
                googleInitialized.current = true;
                console.log('Google sign-up button rendered');
            } catch (err) {
                console.error('Google init error:', err);
            }
        };

        initGoogleButton();

        // Safety timeout: if script loaded but button not rendered after 1 second, try again
        if (googleScriptLoaded && googleClientId && !googleInitialized.current) {
            const timer = setTimeout(initGoogleButton, 1000);
            return () => clearTimeout(timer);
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
                setError(data.message || 'Google sign-up failed');
            }
        } catch (err) {
            console.error('Google sign-up fetch error:', err);
            setError('Google sign-up error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!agreedToTerms) {
            setError('You must agree to the Terms & Conditions and Privacy Policy');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await fetch('http://localhost:5000/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password, agreedToTerms: true })
            });
            const data = await res.json();
            if (data.success) {
                login(data.user, data.token);
                router.push('/dashboard');
            } else {
                setError(data.message || 'Registration failed');
            }
        } catch (error) {
            setError('Server error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Script
                src="https://accounts.google.com/gsi/client"
                strategy="afterInteractive"
                onLoad={() => setGoogleScriptLoaded(true)}
                onError={() => setError('Failed to load Google sign-up. Please refresh.')}
            />
            <div className="auth-page">
                <div className="auth-card">
                    <div className="brand">QuickNotes</div>
                    <div className="tagline">✨ Start your journey ✨</div>
                    <h2 className="form-title">Create an account</h2>
                    {error && <div className="error-message">{error}</div>}
                    <form onSubmit={handleSubmit}>
                        <div className="input-group">
                            <label>Username</label>
                            <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="e.g., alex_notes" required className="auth-input" autoComplete="username" />
                        </div>
                        <div className="input-group">
                            <label>Email</label>
                            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="balamia@gmail.com" required className="auth-input" autoComplete="email" />
                        </div>
                        <div className="input-group">
                            <label>Password</label>
                            <div className="password-wrapper">
                                <input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Choose a strong password" required className="auth-input" autoComplete="new-password" />
                                <button type="button" className="toggle-pwd" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "🙈" : "👁️"}</button>
                            </div>
                        </div>
                        <div className="terms-group">
                            <label className="checkbox-label">
                                <input type="checkbox" checked={agreedToTerms} onChange={e => setAgreedToTerms(e.target.checked)} />
                                <span>I agree to the <Link href="/terms" target="_blank">Terms & Conditions</Link> and <Link href="/privacy" target="_blank">Privacy Policy</Link></span>
                            </label>
                        </div>
                        <button type="submit" className="auth-btn" disabled={loading || !agreedToTerms}>{loading ? 'Creating account...' : 'Create account'}</button>
                    </form>
                    <div className="divider"><span className="line"></span><span>or sign up with</span><span className="line"></span></div>
                    <div id="googleSignupBtn" className="google-btn-container"></div>
                    {!googleClientId && <div className="error-message">⚠️ Google sign-up not configured.</div>}
                    <div className="switch-footer">Already have an account? <Link href="/login" className="switch-link">Log in</Link></div>
                </div>
                <style jsx>{`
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
                    }
                    .brand {
                        text-align: center;
                        font-size: 2.2rem;
                        font-weight: 800;
                        background: linear-gradient(135deg, #1E1B4B, #4f46e5);
                        -webkit-background-clip: text;
                        background-clip: text;
                        color: transparent;
                    }
                    .tagline {
                        text-align: center;
                        font-size: 0.9rem;
                        font-weight: 500;
                        color: #5b6e8c;
                        margin: 0.4rem 0 1.5rem 0;
                        border-bottom: 1px dashed #e2e8f0;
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
                    }
                    .terms-group {
                        margin: 1rem 0 1.2rem;
                    }
                    .checkbox-label {
                        display: flex;
                        align-items: center;
                        gap: 0.6rem;
                        font-size: 0.85rem;
                        color: #334155;
                        cursor: pointer;
                    }
                    .checkbox-label a {
                        color: #4f46e5;
                        text-decoration: none;
                    }
                    .checkbox-label a:hover {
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
                    @media (max-width: 500px) {
                        .auth-card { padding: 1.5rem; }
                        .form-title { font-size: 1.4rem; }
                        .google-btn-container > div {
                            max-width: 280px;
                        }
                    }
                `}</style>
            </div>
        </>
    );
}