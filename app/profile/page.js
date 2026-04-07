'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import QRCode from 'qrcode';

export default function Profile() {
    const { user, token } = useAuth();
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
    const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
    const [secret, setSecret] = useState('');
    const [otp, setOtp] = useState('');
    const [message, setMessage] = useState('');
    const [showSetup, setShowSetup] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user && token) {
            fetch('http://localhost:5000/api/auth/2fa/status', {
                headers: { Authorization: `Bearer ${token}` }
            })
                .then(res => res.json())
                .then(data => {
                    if (data.success) setTwoFactorEnabled(data.enabled);
                })
                .catch(console.error);
        }
    }, [user, token]);

    const setup2FA = async () => {
        setLoading(true);
        try {
            const res = await fetch('http://localhost:5000/api/auth/2fa/setup', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setSecret(data.secret);
                setShowSetup(true);
                setMessage('');

                // Build a shorter otpauth URL (only secret + issuer)
                const shortUrl = `otpauth://totp/QuickNotes?secret=${data.secret}&issuer=QuickNotes`;
                console.log('Short URL length:', shortUrl.length);

                try {
                    const qrDataUrl = await QRCode.toDataURL(shortUrl, {
                        errorCorrectionLevel: 'L',
                        version: 5,
                        margin: 1,
                        width: 250
                    });
                    setQrCodeDataUrl(qrDataUrl);
                } catch (qrErr) {
                    console.error('QR generation error:', qrErr);
                    setMessage('QR generation failed, but you can use the secret key manually.');
                }
            } else {
                setMessage('Error setting up 2FA');
            }
        } catch (err) {
            setMessage('Network error');
        } finally {
            setLoading(false);
        }
    };

    const verifyAndEnable = async () => {
        if (!otp) return;
        setLoading(true);
        try {
            const res = await fetch('http://localhost:5000/api/auth/2fa/verify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ token: otp })
            });
            const data = await res.json();
            if (data.success) {
                setMessage('2FA enabled successfully');
                setTwoFactorEnabled(true);
                setShowSetup(false);
                setOtp('');
                setQrCodeDataUrl('');
            } else {
                setMessage('Invalid OTP');
            }
        } catch (err) {
            setMessage('Verification failed');
        } finally {
            setLoading(false);
        }
    };

    const disable2FA = async () => {
        const otpCode = prompt('Enter your current OTP to disable 2FA:');
        if (!otpCode) return;
        setLoading(true);
        try {
            const res = await fetch('http://localhost:5000/api/auth/2fa/disable', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ token: otpCode })
            });
            const data = await res.json();
            if (data.success) {
                setMessage('2FA disabled');
                setTwoFactorEnabled(false);
            } else {
                setMessage('Invalid OTP');
            }
        } catch (err) {
            setMessage('Error disabling 2FA');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="profile-page">
            <div className="profile-card">
                <h2>Profile Settings</h2>
                <div className="info-group">
                    <label>Username</label>
                    <p>{user?.username}</p>
                </div>
                <div className="info-group">
                    <label>Email</label>
                    <p>{user?.email}</p>
                </div>
                <hr />
                <h3>Two-Factor Authentication</h3>
                {!twoFactorEnabled ? (
                    <button className="btn-enable" onClick={setup2FA} disabled={loading}>
                        {loading ? 'Loading...' : 'Enable 2FA'}
                    </button>
                ) : (
                    <button className="btn-disable" onClick={disable2FA} disabled={loading}>
                        {loading ? 'Loading...' : 'Disable 2FA'}
                    </button>
                )}
                {message && <div className={`message ${message.includes('success') ? 'success' : 'error'}`}>{message}</div>}
                {showSetup && (
                    <div className="setup-container">
                        <p>Scan this QR code with Google Authenticator:</p>
                        <div className="qr-container">
                            {qrCodeDataUrl ? (
                                <img src={qrCodeDataUrl} alt="QR Code" style={{ width: 200, height: 200 }} />
                            ) : (
                                <div className="qr-placeholder">Generating QR...</div>
                            )}
                        </div>
                        <p className="secret-text">Or enter this secret manually: <code>{secret}</code></p>
                        <input
                            type="text"
                            placeholder="Enter 6-digit OTP"
                            value={otp}
                            onChange={e => setOtp(e.target.value)}
                            className="otp-input"
                        />
                        <button className="btn-verify" onClick={verifyAndEnable} disabled={loading}>
                            Verify & Enable
                        </button>
                    </div>
                )}
            </div>

            <style jsx>{`
        .profile-page {
          min-height: 100vh;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 2rem;
        }
        .profile-card {
          max-width: 600px;
          width: 100%;
          background: white;
          border-radius: 24px;
          padding: 2rem;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.1);
          transition: transform 0.2s ease;
        }
        .profile-card:hover {
          transform: translateY(-4px);
        }
        h2 {
          font-size: 1.8rem;
          color: #333;
          margin-bottom: 1.5rem;
          text-align: center;
        }
        h3 {
          font-size: 1.3rem;
          color: #333;
          margin: 1.5rem 0 1rem;
        }
        .info-group {
          margin-bottom: 1rem;
          padding-bottom: 0.5rem;
          border-bottom: 1px solid #e1e5e9;
        }
        .info-group label {
          display: block;
          font-size: 0.8rem;
          font-weight: 600;
          color: #667eea;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 0.25rem;
        }
        .info-group p {
          font-size: 1.1rem;
          color: #333;
          margin: 0;
        }
        hr {
          border: none;
          border-top: 2px solid #e1e5e9;
          margin: 1.5rem 0;
        }
        .btn-enable, .btn-disable, .btn-verify {
          border: none;
          padding: 10px 20px;
          border-radius: 30px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .btn-enable {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }
        .btn-enable:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 5px 15px rgba(102, 126, 234, 0.4);
        }
        .btn-disable {
          background: #ff4757;
          color: white;
        }
        .btn-disable:hover:not(:disabled) {
          background: #ff3838;
          transform: translateY(-2px);
        }
        .btn-verify {
          background: #00b894;
          color: white;
          width: 100%;
          margin-top: 0.5rem;
        }
        .btn-verify:hover:not(:disabled) {
          background: #00a884;
          transform: translateY(-2px);
        }
        button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .message {
          margin-top: 1rem;
          padding: 0.75rem;
          border-radius: 12px;
          text-align: center;
          font-weight: 500;
        }
        .message.success {
          background: #00b894;
          color: white;
        }
        .message.error {
          background: #ff4757;
          color: white;
        }
        .setup-container {
          margin-top: 1.5rem;
          padding: 1rem;
          background: #f8f9fa;
          border-radius: 16px;
        }
        .qr-container {
          display: flex;
          justify-content: center;
          margin: 1rem 0;
          background: white;
          padding: 1rem;
          border-radius: 16px;
          min-height: 240px;
          align-items: center;
        }
        .qr-placeholder {
          width: 200px;
          height: 200px;
          background: #f0f0f0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #666;
        }
        .secret-text {
          font-size: 0.9rem;
          color: #555;
          text-align: center;
          word-break: break-all;
        }
        .secret-text code {
          background: #e9ecef;
          padding: 2px 6px;
          border-radius: 6px;
          font-family: monospace;
        }
        .otp-input {
          width: 100%;
          padding: 12px;
          font-size: 1rem;
          border: 2px solid #e1e5e9;
          border-radius: 12px;
          margin: 0.5rem 0;
          transition: border 0.2s;
        }
        .otp-input:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }
        @media (max-width: 640px) {
          .profile-page { padding: 1rem; }
          .profile-card { padding: 1.5rem; }
          h2 { font-size: 1.5rem; }
        }
      `}</style>
        </div>
    );
}