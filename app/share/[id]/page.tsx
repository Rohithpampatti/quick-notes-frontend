'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';

export default function SharedNote() {
  const { id } = useParams();
  const [note, setNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchSharedNote = async () => {
      try {
        const res = await fetch(`http://localhost:5000/api/notes/share/${id}`);
        const data = await res.json();
        if (data.success) {
          setNote(data.data);
        } else {
          setError('Note not found or has been deleted.');
        }
      } catch (err) {
        setError('Failed to load note.');
      } finally {
        setLoading(false);
      }
    };
    fetchSharedNote();
  }, [id]);

  if (loading) {
    return (
      <div className="shared-loading">
        <div className="spinner"></div>
        <p>Loading shared note...</p>
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="shared-error">
        <h2>🔒 Note Not Found</h2>
        <p>{error || 'The note you are looking for does not exist.'}</p>
      </div>
    );
  }

  return (
    <div className="shared-wrapper">
      <div className="shared-container">
        <div className="shared-card">
          <div className="shared-badge">📄 Shared Note</div>
          <h1 className="shared-title">{note.title}</h1>
          <div className="shared-content" dangerouslySetInnerHTML={{ __html: note.content }} />
          <div className="shared-meta">
            <span>📅 Created: {new Date(note.createdAt).toLocaleDateString()}</span>
            {note.category && <span className="shared-category">🏷️ {note.category}</span>}
          </div>
          <div className="shared-footer">
            <p>✨ Shared from <strong>Quick Notes App</strong></p>
          </div>
        </div>
      </div>

      <style jsx>{`
        .shared-wrapper { min-height: 100vh; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 2rem; }
        .shared-container { max-width: 800px; margin: 0 auto; }
        .shared-card { background: white; border-radius: 24px; padding: 2rem; box-shadow: 0 20px 40px rgba(0,0,0,0.1); }
        .shared-badge { display: inline-block; background: #667eea; color: white; padding: 4px 12px; border-radius: 20px; font-size: 0.8rem; margin-bottom: 1rem; }
        .shared-title { font-size: 2rem; color: #333; margin-bottom: 1rem; }
        .shared-content { color: #555; line-height: 1.6; margin: 1.5rem 0; }
        .shared-meta { display: flex; gap: 1rem; font-size: 0.8rem; color: #999; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #e0e0e0; }
        .shared-category { background: #f0f0f0; padding: 2px 8px; border-radius: 12px; }
        .shared-footer { text-align: center; margin-top: 2rem; color: #667eea; font-size: 0.9rem; }
        .shared-loading, .shared-error { min-height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; }
        .spinner { width: 50px; height: 50px; border: 4px solid rgba(255,255,255,0.3); border-top: 4px solid white; border-radius: 50%; animation: spin 1s linear infinite; margin-bottom: 1rem; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @media (max-width: 768px) { .shared-wrapper { padding: 1rem; } .shared-card { padding: 1rem; } .shared-title { font-size: 1.5rem; } }
      `}</style>
    </div>
  );
}