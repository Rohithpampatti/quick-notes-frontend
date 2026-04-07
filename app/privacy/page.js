export default function PrivacyPage() {
    return (
        <div className="auth-container">
            <div className="auth-card" style={{ maxWidth: '800px' }}>
                <h1>Privacy Policy</h1>
                <p>Last updated: {new Date().toLocaleDateString()}</p>

                <h2>Information We Collect</h2>
                <p>Email address, username, and notes content.</p>

                <h2>How We Use Information</h2>
                <p>To provide the note-taking service, send reminders, and improve the app.</p>

                <h2>Data Storage</h2>
                <p>Your notes are stored securely in a database. You can delete them anytime.</p>

                <h2>Cookies</h2>
                <p>We use authentication tokens (JWT) stored in localStorage.</p>

                <h2>Third-Party Services</h2>
                <p>We may use email services for reminders (if you opt in).</p>

                <h2>Your Rights</h2>
                <p>You can request deletion of your account and all data.</p>

                <p><a href="/register">← Back to Registration</a></p>
            </div>
        </div>
    );
}