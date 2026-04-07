export default function TermsPage() {
    return (
        <div className="auth-container">
            <div className="auth-card" style={{ maxWidth: '800px' }}>
                <h1>Terms & Conditions</h1>
                <p>Last updated: {new Date().toLocaleDateString()}</p>

                <h2>1. Acceptance of Terms</h2>
                <p>By using Quick Notes, you agree to these terms.</p>

                <h2>2. User Accounts</h2>
                <p>You are responsible for maintaining the security of your account.</p>

                <h2>3. Content</h2>
                <p>You own your notes. We do not claim ownership.</p>

                <h2>4. Prohibited Activities</h2>
                <p>Do not use the service for illegal purposes, harassment, or sharing malicious content.</p>

                <h2>5. Termination</h2>
                <p>We may suspend or terminate accounts that violate these terms.</p>

                <h2>6. Limitation of Liability</h2>
                <p>We are not liable for data loss or service interruptions.</p>

                <h2>7. Changes to Terms</h2>
                <p>We may update terms – continued use means acceptance.</p>

                <p><a href="/register">← Back to Registration</a></p>
            </div>
        </div>
    );
}