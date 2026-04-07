'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import dynamic from 'next/dynamic';
import html2pdf from 'html2pdf.js';
import { io } from 'socket.io-client';

const RichTextEditor = dynamic(
    () => import('../components/RichTextEditor'),
    { ssr: false }
);

export default function Dashboard() {
    const { user, loading: authLoading, logout } = useAuth();
    const router = useRouter();
    const socketRef = useRef(null);

    // --- Sidebar state ---
    const [sidebarOpen, setSidebarOpen] = useState(false);

    // --- Socket.IO connection state ---
    const [socketConnected, setSocketConnected] = useState(false);
    const [activeUsers, setActiveUsers] = useState([]);
    const [currentViewingNoteId, setCurrentViewingNoteId] = useState(null);
    const [isEditingAllowed, setIsEditingAllowed] = useState(false);

    // Redirect if not logged in
    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    // --- Socket.IO initialization ---
    useEffect(() => {
        if (user && !socketRef.current) {
            const token = localStorage.getItem('token');
            const socket = io('http://localhost:5000', {
                auth: { token }
            });
            socketRef.current = socket;

            socket.on('connect', () => {
                console.log('Socket connected');
                setSocketConnected(true);
            });

            socket.on('connect_error', (err) => {
                console.error('Socket connection error:', err);
                setSocketConnected(false);
            });

            socket.on('user-joined', (userData) => {
                setActiveUsers(prev => {
                    if (!prev.find(u => u.userId === userData.userId)) {
                        return [...prev, userData];
                    }
                    return prev;
                });
            });

            socket.on('user-left', (userData) => {
                setActiveUsers(prev => prev.filter(u => u.userId !== userData.userId));
            });

            socket.on('room-users', (users) => {
                setActiveUsers(users);
            });

            socket.on('note-updated', ({ content, updatedBy }) => {
                if (currentViewingNoteId && editingNote && editingNote._id === currentViewingNoteId) {
                    setEditorContent(content);
                    setMessage({ type: 'info', text: `${updatedBy} made changes` });
                    setTimeout(() => setMessage(null), 2000);
                }
            });

            return () => {
                socket.off('connect');
                socket.off('connect_error');
                socket.off('user-joined');
                socket.off('user-left');
                socket.off('room-users');
                socket.off('note-updated');
                socket.disconnect();
                socketRef.current = null;
            };
        }
    }, [user]);

    // --- Clean up socket on logout ---
    const handleLogout = () => {
        if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
        }
        logout();
        router.push('/login');
    };

    // --- Existing states ---
    const [notes, setNotes] = useState([]);
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('personal');
    const [reminder, setReminder] = useState('');
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState(null);
    const [editingNote, setEditingNote] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [deletingId, setDeletingId] = useState(null);
    const [editorContent, setEditorContent] = useState('');
    const [showShareModal, setShowShareModal] = useState(false);
    const [shareNoteId, setShareNoteId] = useState(null);
    const [shareNoteTitle, setShareNoteTitle] = useState('');
    const [selectedNotes, setSelectedNotes] = useState([]);
    const [isBulkMode, setIsBulkMode] = useState(false);
    const [sendEmailReminder, setSendEmailReminder] = useState(false);
    const [draggedIndex, setDraggedIndex] = useState(null);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [historyNoteId, setHistoryNoteId] = useState(null);
    const [versions, setVersions] = useState([]);
    const [loadingVersions, setLoadingVersions] = useState(false);
    const [showSummaryModal, setShowSummaryModal] = useState(false);
    const [summaryContent, setSummaryContent] = useState('');
    const [summarizingNoteId, setSummarizingNoteId] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(false);

    const categories = useMemo(() => [
        { value: 'work', label: '💼 Work' },
        { value: 'personal', label: '🏠 Personal' },
        { value: 'ideas', label: '💡 Ideas' },
        { value: 'todo', label: '✅ Todo' },
        { value: 'other', label: '📌 Other' }
    ], []);

    const fetchNotes = async () => {
        const token = localStorage.getItem('token');
        if (!token) return;
        setLoadingNotes(true);
        try {
            const res = await fetch('http://localhost:5000/api/notes', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) { handleLogout(); return; }
            const data = await res.json();
            if (data.success) {
                const notesWithOrder = data.data.map((note, idx) => ({
                    ...note,
                    order: note.order !== undefined ? note.order : idx
                }));
                setNotes(notesWithOrder);
            }
        } catch (error) {
            setMessage({ type: 'error', text: 'Backend connection failed' });
        } finally {
            setLoadingNotes(false);
        }
    };

    useEffect(() => {
        if (user) fetchNotes();
    }, [user]);

    useEffect(() => {
        if (user && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }, [user]);

    useEffect(() => {
        const checkReminders = () => {
            if (!notes.length) return;
            const now = new Date();
            notes.forEach(note => {
                if (note.reminder && new Date(note.reminder) <= now) {
                    if (Notification.permission === 'granted') {
                        new Notification(`⏰ Reminder: ${note.title}`, {
                            body: note.content.replace(/<[^>]*>/g, '').substring(0, 100),
                            icon: '/favicon.ico'
                        });
                    }
                }
            });
        };
        const interval = setInterval(checkReminders, 60000);
        checkReminders();
        return () => clearInterval(interval);
    }, [notes]);

    const handlePin = async (id, currentPinned) => {
        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:5000/api/notes/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ pinned: !currentPinned })
            });
            const data = await res.json();
            if (data.success) fetchNotes();
        } catch (error) {
            console.error('Pin error:', error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim()) {
            setMessage({ type: 'error', text: 'Title is required' });
            return;
        }
        const content = editorContent;
        if (!content || content === '<p></p>') {
            setMessage({ type: 'error', text: 'Content is required' });
            return;
        }
        setSubmitting(true);
        try {
            const token = localStorage.getItem('token');
            const url = editingNote
                ? `http://localhost:5000/api/notes/${editingNote._id}`
                : 'http://localhost:5000/api/notes';
            const res = await fetch(url, {
                method: editingNote ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ title, content, category, reminder, sendEmailReminder })
            });
            if (res.status === 401) { handleLogout(); return; }
            const data = await res.json();
            if (data.success) {
                setMessage({ type: 'success', text: 'Note Saved!' });
                resetForm();
                fetchNotes();
                setTimeout(() => setMessage(null), 2000);
            }
        } catch (err) {
            setMessage({ type: 'error', text: 'Save failed' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('Delete this note?')) return;
        setDeletingId(id);
        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:5000/api/notes/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setNotes(prevNotes => prevNotes.filter(note => note._id !== id));
                setSelectedNotes(prev => prev.filter(nid => nid !== id));
                setMessage({ type: 'success', text: 'Note deleted!' });
                setTimeout(() => setMessage(null), 1500);
            } else {
                throw new Error(data.message || 'Delete failed');
            }
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed. Try again.' });
            setTimeout(() => setMessage(null), 2000);
        } finally {
            setDeletingId(null);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedNotes.length === 0) {
            setMessage({ type: 'error', text: 'No notes selected.' });
            setTimeout(() => setMessage(null), 2000);
            return;
        }
        if (!confirm(`Delete ${selectedNotes.length} selected note(s)?`)) return;
        const token = localStorage.getItem('token');
        let successCount = 0;
        for (const id of selectedNotes) {
            try {
                const res = await fetch(`http://localhost:5000/api/notes/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (res.ok && data.success) successCount++;
            } catch (error) {
                console.error(`Failed to delete note ${id}`, error);
            }
        }
        await fetchNotes();
        setSelectedNotes([]);
        setIsBulkMode(false);
        setMessage({ type: 'success', text: `${successCount} note(s) deleted.` });
        setTimeout(() => setMessage(null), 2000);
    };

    const resetForm = () => {
        if (socketRef.current && currentViewingNoteId) {
            socketRef.current.emit('leave-note');
        }
        setTitle('');
        setCategory('personal');
        setReminder('');
        setEditingNote(null);
        setEditorContent('');
        setCurrentViewingNoteId(null);
        setIsEditingAllowed(false);
        setActiveUsers([]);
        setSendEmailReminder(false);
    };

    const copyShareLink = async (noteId) => {
        const shareUrl = `${window.location.origin}/share/${noteId}`;
        await navigator.clipboard.writeText(shareUrl);
        setMessage({ type: 'success', text: 'Link copied to clipboard!' });
        setTimeout(() => setMessage(null), 2000);
        setShowShareModal(false);
    };

    const fetchVersions = async (noteId) => {
        const token = localStorage.getItem('token');
        setLoadingVersions(true);
        try {
            const res = await fetch(`http://localhost:5000/api/notes/${noteId}/versions`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) setVersions(data.data);
            else setVersions([]);
        } catch (error) {
            console.error('Error fetching versions:', error);
            setVersions([]);
        } finally {
            setLoadingVersions(false);
        }
    };

    const restoreVersion = async (noteId, versionId) => {
        if (!confirm('Restore this version? Current note will be saved as a new version.')) return;
        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:5000/api/notes/${noteId}/versions/${versionId}/restore`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setMessage({ type: 'success', text: 'Note restored!' });
                fetchNotes();
                setShowHistoryModal(false);
                setTimeout(() => setMessage(null), 2000);
            } else {
                throw new Error('Restore failed');
            }
        } catch (error) {
            setMessage({ type: 'error', text: 'Restore failed' });
            setTimeout(() => setMessage(null), 2000);
        }
    };

    const fetchSummary = async (noteId) => {
        setSummarizingNoteId(noteId);
        setSummaryLoading(true);
        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`http://localhost:5000/api/notes/${noteId}/summarize`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setSummaryContent(data.summary);
                setShowSummaryModal(true);
            } else {
                alert(data.message || 'Failed to summarize');
            }
        } catch (error) {
            console.error('Summarize error:', error);
            alert('Network error');
        } finally {
            setSummarizingNoteId(null);
            setSummaryLoading(false);
        }
    };

    const highlightText = (text, search) => {
        if (!search.trim()) return text;
        const regex = new RegExp(`(${search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        return text.replace(regex, '<mark>$1</mark>');
    };

    const exportAsMarkdown = () => {
        if (filteredNotes.length === 0) {
            setMessage({ type: 'error', text: 'No notes to export!' });
            setTimeout(() => setMessage(null), 2000);
            return;
        }
        let markdown = `# Notes Export\n\nExported: ${new Date().toLocaleString()}\n\n`;
        filteredNotes.forEach(note => {
            markdown += `## ${note.title}\n`;
            markdown += `- Category: ${note.category}\n`;
            markdown += `- Created: ${new Date(note.createdAt).toLocaleDateString()}\n`;
            const plainContent = note.content.replace(/<[^>]*>/g, '');
            markdown += `${plainContent}\n\n---\n\n`;
        });
        const blob = new Blob([markdown], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `notes-${new Date().toISOString().split('T')[0]}.md`;
        a.click();
        URL.revokeObjectURL(url);
        setMessage({ type: 'success', text: 'Exported as Markdown!' });
        setTimeout(() => setMessage(null), 2000);
    };

    const saveOrder = async (reorderedNotes) => {
        const token = localStorage.getItem('token');
        const orders = reorderedNotes.map((note, idx) => ({ id: note._id, order: idx }));
        try {
            await fetch('http://localhost:5000/api/notes/reorder', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ orders })
            });
        } catch (error) {
            console.error('Failed to save order:', error);
        }
    };

    const onDragStart = (e, index) => {
        setDraggedIndex(index);
        e.dataTransfer.effectAllowed = 'move';
    };
    const onDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };
    const onDrop = (e, dropIndex) => {
        e.preventDefault();
        if (draggedIndex === null) return;
        const reorderedFiltered = [...filteredNotes];
        const [draggedItem] = reorderedFiltered.splice(draggedIndex, 1);
        reorderedFiltered.splice(dropIndex, 0, draggedItem);
        const otherNotes = notes.filter(n => !filteredNotes.includes(n));
        const newNotes = [...otherNotes, ...reorderedFiltered];
        setNotes(newNotes);
        saveOrder(reorderedFiltered);
        setDraggedIndex(null);
    };

    const filteredNotes = useMemo(() => {
        let filtered = notes
            .filter(n => (selectedCategory === 'all' || n.category === selectedCategory))
            .filter(n => n.title.toLowerCase().includes(searchTerm.toLowerCase()));
        filtered.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (a.order || 0) - (b.order || 0);
        });
        return filtered;
    }, [notes, selectedCategory, searchTerm]);

    const escapeHtml = (str) => {
        return str.replace(/[&<>]/g, function (m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    };

    const exportToPDF = useCallback(() => {
        if (filteredNotes.length === 0) {
            setMessage({ type: 'error', text: 'No notes to export!' });
            setTimeout(() => setMessage(null), 2000);
            return;
        }
        const element = document.createElement('div');
        element.style.padding = '2rem';
        element.style.fontFamily = 'Arial, sans-serif';
        element.innerHTML = `
      <h1 style="color: #667eea;">📝 Notes Export</h1>
      <p>Exported on: ${new Date().toLocaleString()}</p>
      <p>Total notes: ${filteredNotes.length}</p>
      <hr/>
      ${filteredNotes.map(note => `
        <div style="margin-bottom: 2rem; padding: 1rem; border-left: 4px solid #667eea;">
          <h2 style="margin: 0 0 0.5rem 0;">${escapeHtml(note.title)}</h2>
          <div style="color: #666;">${note.content}</div>
          <p style="font-size: 0.8rem; color: #999;">Category: ${note.category} | Created: ${new Date(note.createdAt).toLocaleDateString()}</p>
        </div>
      `).join('')}
    `;
        html2pdf().set({
            margin: [0.5, 0.5, 0.5, 0.5],
            filename: `notes-${new Date().toISOString().split('T')[0]}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2 },
            jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
        }).from(element).save();
    }, [filteredNotes]);

    const toggleNoteSelection = (noteId) => {
        setSelectedNotes(prev =>
            prev.includes(noteId) ? prev.filter(id => id !== noteId) : [...prev, noteId]
        );
    };

    const toggleSelectAll = () => {
        if (selectedNotes.length === filteredNotes.length) {
            setSelectedNotes([]);
        } else {
            setSelectedNotes(filteredNotes.map(n => n._id));
        }
    };

    const handleEditNote = (note) => {
        if (socketRef.current && currentViewingNoteId) {
            socketRef.current.emit('leave-note');
        }
        setEditingNote(note);
        setTitle(note.title);
        setCategory(note.category);
        setEditorContent(note.content);
        setReminder(note.reminder || '');
        setCurrentViewingNoteId(note._id);
        const isOwner = note.userId === user.id;
        setIsEditingAllowed(isOwner);
        setSendEmailReminder(false);
        if (socketRef.current && socketConnected) {
            socketRef.current.emit('join-note', note._id);
        }
    };

    const handleEditorChange = (html) => {
        setEditorContent(html);
        if (socketRef.current && currentViewingNoteId && isEditingAllowed && socketConnected) {
            socketRef.current.emit('note-update', {
                noteId: currentViewingNoteId,
                content: html
            });
        }
    };

    if (authLoading || !user) {
        return (
            <div className="loading-container">
                <div className="spinner"></div>
                <p>Verifying Session...</p>
            </div>
        );
    }

    return (
        <div className="dashboard-wrapper">
            {/* Sidebar overlay */}
            <div className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} onClick={() => setSidebarOpen(false)}></div>

            {/* Sidebar */}
            <div className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-header">
                    <h3>Quick Notes</h3>
                    <button className="close-sidebar" onClick={() => setSidebarOpen(false)}>✕</button>
                </div>
                <div className="sidebar-nav">
                    <Link href="/profile" className="sidebar-link" onClick={() => setSidebarOpen(false)}>
                        👤 Profile
                    </Link>
                    <button onClick={() => { exportToPDF(); setSidebarOpen(false); }} className="sidebar-link">
                        📄 Export PDF
                    </button>
                    <button onClick={() => { exportAsMarkdown(); setSidebarOpen(false); }} className="sidebar-link">
                        📝 Export Markdown
                    </button>
                    <button onClick={() => { setIsBulkMode(!isBulkMode); setSidebarOpen(false); }} className="sidebar-link">
                        {isBulkMode ? '✓ Cancel Bulk' : '🗑️ Bulk Delete'}
                    </button>
                    <button onClick={handleLogout} className="sidebar-link logout-link">
                        🚪 Logout
                    </button>
                </div>
            </div>

            {/* Top Bar */}
            <div className="top-bar">
                <button className="hamburger" onClick={() => setSidebarOpen(true)}>☰</button>
                <h3 className="welcome-msg">Welcome, {user.username} 👋</h3>
            </div>

            {/* Share Modal */}
            {showShareModal && (
                <div className="modal-overlay" onClick={() => setShowShareModal(false)}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>🔗 Share Note</h3>
                            <button className="close-modal" onClick={() => setShowShareModal(false)}>✕</button>
                        </div>
                        <p>Anyone with this link can view this note (read-only).</p>
                        <div className="share-link-container">
                            <input
                                type="text"
                                value={`${window.location.origin}/share/${shareNoteId}`}
                                readOnly
                                className="share-link"
                            />
                            <button onClick={() => copyShareLink(shareNoteId)} className="copy-btn">
                                📋 Copy
                            </button>
                        </div>
                        <div className="share-note-title">
                            <strong>Note:</strong> {shareNoteTitle}
                        </div>
                    </div>
                </div>
            )}

            {/* Version History Modal */}
            {showHistoryModal && (
                <div className="modal-overlay" onClick={() => setShowHistoryModal(false)}>
                    <div className="modal-content history-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>📜 Version History</h3>
                            <button className="close-modal" onClick={() => setShowHistoryModal(false)}>✕</button>
                        </div>
                        {loadingVersions ? (
                            <div className="dashboard-loading"><div className="dashboard-spinner"></div></div>
                        ) : versions.length === 0 ? (
                            <p>No previous versions found.</p>
                        ) : (
                            <div className="versions-list">
                                {versions.map((version) => (
                                    <div key={version._id} className="version-item">
                                        <div className="version-header">
                                            <strong>Version {version.versionNumber}</strong>
                                            <span>{new Date(version.createdAt).toLocaleString()}</span>
                                        </div>
                                        <div className="version-title">{version.title}</div>
                                        <div className="version-preview" dangerouslySetInnerHTML={{ __html: version.content.substring(0, 100) + '...' }} />
                                        <button onClick={() => restoreVersion(historyNoteId, version._id)} className="restore-version-btn">
                                            Restore this version
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* AI Summary Modal */}
            {showSummaryModal && (
                <div className="modal-overlay" onClick={() => setShowSummaryModal(false)}>
                    <div className="modal-content summary-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>✨ AI Summary</h3>
                            <button className="close-modal" onClick={() => setShowSummaryModal(false)}>✕</button>
                        </div>
                        <div className="summary-content">{summaryContent}</div>
                        <button className="close-summary-btn" onClick={() => setShowSummaryModal(false)}>Close</button>
                    </div>
                </div>
            )}

            <div className="dashboard-container">
                {currentViewingNoteId && activeUsers.length > 0 && (
                    <div className="active-users">
                        <span>👥 Editing now: </span>
                        {activeUsers.map(u => (
                            <span key={u.userId} className="user-badge">{u.username}</span>
                        ))}
                    </div>
                )}

                <div className="dashboard-form-card">
                    <h2>{editingNote ? '✏️ Edit Note' : '📝 New Note'}</h2>
                    {message && <div className={`dashboard-alert ${message.type}`}>{message.text}</div>}
                    <form onSubmit={handleSubmit}>
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            placeholder="Title"
                            required
                            disabled={editingNote && !isEditingAllowed}
                        />
                        <select
                            value={category}
                            onChange={e => setCategory(e.target.value)}
                            disabled={editingNote && !isEditingAllowed}
                        >
                            {categories.map(cat => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
                        </select>
                        <input
                            type="datetime-local"
                            value={reminder}
                            onChange={e => setReminder(e.target.value)}
                            className="reminder-input"
                            placeholder="Set reminder (optional)"
                            disabled={editingNote && !isEditingAllowed}
                        />
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem' }}>
                            <input
                                type="checkbox"
                                checked={sendEmailReminder}
                                onChange={e => setSendEmailReminder(e.target.checked)}
                                disabled={editingNote && !isEditingAllowed}
                            />
                            Send me an email reminder
                        </label>
                        <RichTextEditor
                            content={editingNote?.content || ''}
                            onChange={handleEditorChange}
                            readOnly={editingNote && !isEditingAllowed}
                        />
                        <button
                            type="submit"
                            disabled={submitting || (editingNote && !isEditingAllowed)}
                            className="dashboard-submit-btn"
                        >
                            {submitting ? 'Saving...' : editingNote ? 'Update Note' : 'Add Note'}
                        </button>
                        {editingNote && (
                            <>
                                <button type="button" onClick={resetForm} className="dashboard-cancel-btn">
                                    Cancel
                                </button>
                                {!isEditingAllowed && (
                                    <div className="readonly-notice">
                                        🔒 You are viewing a read-only version. Only the note owner can edit.
                                    </div>
                                )}
                            </>
                        )}
                    </form>
                </div>

                <div className="dashboard-controls">
                    <input
                        className="dashboard-search"
                        placeholder="🔍 Search notes..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                    />
                    <select
                        value={selectedCategory}
                        onChange={e => setSelectedCategory(e.target.value)}
                        className="dashboard-filter"
                    >
                        <option value="all">All Categories</option>
                        {categories.map(cat => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
                    </select>
                </div>

                {isBulkMode && selectedNotes.length > 0 && (
                    <div className="bulk-bar">
                        <span>{selectedNotes.length} note(s) selected</span>
                        <button onClick={handleBulkDelete} className="bulk-delete-confirm">Confirm Delete</button>
                    </div>
                )}

                {loadingNotes ? (
                    <div className="dashboard-loading"><div className="dashboard-spinner"></div></div>
                ) : (
                    <div className="dashboard-notes-grid">
                        {isBulkMode && filteredNotes.length > 0 && (
                            <div className="select-all">
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={selectedNotes.length === filteredNotes.length && filteredNotes.length > 0}
                                        onChange={toggleSelectAll}
                                    />
                                    Select All
                                </label>
                            </div>
                        )}
                        {filteredNotes.map((note, idx) => (
                            <div
                                key={note._id}
                                className="dashboard-note-card"
                                draggable={!isBulkMode}
                                onDragStart={(e) => !isBulkMode && onDragStart(e, idx)}
                                onDragOver={onDragOver}
                                onDrop={(e) => !isBulkMode && onDrop(e, idx)}
                            >
                                {isBulkMode && (
                                    <input
                                        type="checkbox"
                                        checked={selectedNotes.includes(note._id)}
                                        onChange={() => toggleNoteSelection(note._id)}
                                        className="note-select-checkbox"
                                    />
                                )}
                                <div className="note-card-header">
                                    <span className="dashboard-badge">{note.category}</span>
                                    <button
                                        className="pin-btn"
                                        onClick={() => handlePin(note._id, note.pinned)}
                                        title={note.pinned ? 'Unpin' : 'Pin'}
                                    >
                                        {note.pinned ? '📌' : '📍'}
                                    </button>
                                </div>
                                <h4>{note.title}</h4>
                                <div
                                    className="dashboard-note-content"
                                    dangerouslySetInnerHTML={{
                                        __html: note.content.length > 150
                                            ? highlightText(note.content.substring(0, 150), searchTerm) + '...'
                                            : highlightText(note.content, searchTerm)
                                    }}
                                />
                                <div className="dashboard-note-footer">
                                    <div className="dashboard-actions">
                                        <button onClick={() => handleEditNote(note)}>Edit</button>
                                        <button onClick={() => handleDelete(note._id)} disabled={deletingId === note._id}>
                                            {deletingId === note._id ? '...' : 'Delete'}
                                        </button>
                                        <button onClick={() => {
                                            setShareNoteId(note._id);
                                            setShareNoteTitle(note.title);
                                            setShowShareModal(true);
                                        }}>🔗 Share</button>
                                        <button onClick={() => {
                                            setHistoryNoteId(note._id);
                                            fetchVersions(note._id);
                                            setShowHistoryModal(true);
                                        }}>📜 History</button>
                                        <button onClick={() => fetchSummary(note._id)} disabled={summarizingNoteId === note._id}>
                                            {summarizingNoteId === note._id ? '...' : '✨ Summarize'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {filteredNotes.length === 0 && <p className="dashboard-empty">No notes found.</p>}
                    </div>
                )}
            </div>

            <style jsx>{`
        .dashboard-wrapper {
          min-height: 100vh;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          padding: 1rem;
        }

        /* Top Bar */
        .top-bar {
          display: flex;
          align-items: center;
          gap: 1rem;
          max-width: 1200px;
          margin: 0 auto 1rem auto;
          background: white;
          border-radius: 12px;
          padding: 0.5rem 1rem;
          box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }
        .hamburger {
          background: none;
          border: none;
          font-size: 1.8rem;
          cursor: pointer;
          color: #667eea;
          transition: 0.2s;
          line-height: 1;
        }
        .hamburger:hover {
          transform: scale(1.05);
        }
        .welcome-msg {
          font-size: 1.2rem;
          color: #333;
          margin: 0;
        }

        /* Sidebar overlay */
        .sidebar-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0,0,0,0.5);
          z-index: 1000;
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.3s ease, visibility 0.3s ease;
        }
        .sidebar-overlay.open {
          opacity: 1;
          visibility: visible;
        }

        /* Sidebar */
        .sidebar {
          position: fixed;
          top: 0;
          left: -280px;
          width: 280px;
          height: 100%;
          background: white;
          box-shadow: 2px 0 10px rgba(0,0,0,0.2);
          z-index: 1001;
          transition: left 0.3s ease;
          display: flex;
          flex-direction: column;
        }
        .sidebar.open {
          left: 0;
        }
        .sidebar-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem;
          border-bottom: 1px solid #e1e5e9;
        }
        .sidebar-header h3 {
          margin: 0;
          color: #667eea;
        }
        .close-sidebar {
          background: none;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: #999;
        }
        .sidebar-nav {
          display: flex;
          flex-direction: column;
          padding: 1rem;
          gap: 0.5rem;
        }
        .sidebar-link {
          display: block;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          text-decoration: none;
          color: #333;
          font-weight: 500;
          transition: background 0.2s;
          background: none;
          border: none;
          width: 100%;
          text-align: left;
          cursor: pointer;
          font-size: 1rem;
        }
        .sidebar-link:hover {
          background: #f0f0f0;
        }
        .logout-link {
          color: #ff4757;
          margin-top: 1rem;
          border-top: 1px solid #e1e5e9;
          padding-top: 1rem;
        }

        /* Rest of the existing styles (unchanged) */
        .dashboard-container { max-width: 1200px; margin: 0 auto; }
        .dashboard-form-card { background: white; border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; box-shadow: 0 10px 30px rgba(0,0,0,0.1); }
        .dashboard-form-card h2 { margin-bottom: 1rem; color: #333; }
        .dashboard-form-card input, .dashboard-form-card select { width: 100%; padding: 10px; margin-bottom: 1rem; border: 2px solid #e1e5e9; border-radius: 10px; }
        .reminder-input { width: 100%; padding: 10px; margin-bottom: 1rem; border: 2px solid #e1e5e9; border-radius: 10px; }
        .dashboard-submit-btn { width: 100%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border: none; padding: 10px; border-radius: 10px; font-weight: 600; cursor: pointer; }
        .dashboard-cancel-btn { width: 100%; background: #95a5a6; color: white; border: none; padding: 10px; border-radius: 10px; margin-top: 0.5rem; cursor: pointer; }
        .dashboard-controls { display: flex; gap: 1rem; margin-bottom: 2rem; flex-wrap: wrap; }
        .dashboard-search { flex: 2; padding: 10px; border: 2px solid rgba(255,255,255,0.3); border-radius: 10px; background: rgba(255,255,255,0.95); }
        .dashboard-filter { flex: 1; padding: 10px; border: 2px solid rgba(255,255,255,0.3); border-radius: 10px; background: rgba(255,255,255,0.95); }
        .dashboard-notes-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1.5rem; }
        .dashboard-note-card { background: white; border-radius: 16px; padding: 1rem; transition: 0.2s; box-shadow: 0 2px 8px rgba(0,0,0,0.1); position: relative; cursor: grab; }
        .dashboard-note-card:active { cursor: grabbing; }
        .dashboard-note-card:hover { transform: translateY(-4px); }
        .note-card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
        .pin-btn { background: none; border: none; font-size: 1.2rem; cursor: pointer; padding: 0; }
        .dashboard-note-card h4 { font-size: 1.1rem; font-weight: 600; margin-bottom: 0.5rem; }
        .dashboard-note-content { color: #666; font-size: 0.9rem; margin-bottom: 1rem; line-height: 1.4; }
        .dashboard-note-content :global(mark) { background-color: #ffeb3b; color: #333; padding: 0 2px; border-radius: 3px; }
        .dashboard-note-footer { display: flex; justify-content: flex-end; align-items: center; }
        .dashboard-badge { background: #4ecdc4; color: white; padding: 4px 10px; border-radius: 20px; font-size: 0.7rem; display: inline-block; margin-bottom: 0.5rem; }
        .dashboard-actions { display: flex; gap: 0.5rem; }
        .dashboard-actions button { padding: 4px 10px; border: none; border-radius: 8px; cursor: pointer; font-size: 0.7rem; }
        .dashboard-actions button:first-child { background: #4a90e2; color: white; }
        .dashboard-actions button:nth-child(2) { background: #ff6b6b; color: white; }
        .dashboard-actions button:nth-child(3) { background: #27ae60; color: white; }
        .dashboard-actions button:nth-child(4) { background: #8e44ad; color: white; }
        .dashboard-actions button:nth-child(5) { background: #f39c12; color: white; }
        .dashboard-alert { padding: 0.75rem; border-radius: 10px; margin-bottom: 1rem; text-align: center; }
        .dashboard-alert.success { background: #00b894; color: white; }
        .dashboard-alert.error { background: #ff4757; color: white; }
        .dashboard-empty { text-align: center; color: white; margin-top: 2rem; }
        .dashboard-loading { text-align: center; padding: 2rem; }
        .dashboard-spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #4ecdc4; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 1rem; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

        .active-users { margin-bottom: 1rem; padding: 0.5rem; background: rgba(255,255,255,0.2); border-radius: 8px; font-size: 0.8rem; color: white; }
        .user-badge { display: inline-block; background: #4ecdc4; color: #333; padding: 2px 8px; border-radius: 12px; margin-left: 5px; font-size: 0.7rem; }
        .readonly-notice { margin-top: 0.5rem; padding: 0.5rem; background: #fff3cd; color: #856404; border-radius: 8px; font-size: 0.8rem; text-align: center; }

        .bulk-bar { background: rgba(255,165,2,0.2); border-radius: 12px; padding: 0.75rem; margin-bottom: 1rem; display: flex; justify-content: space-between; align-items: center; }
        .bulk-delete-confirm { background: #ff4757; color: white; border: none; padding: 6px 12px; border-radius: 8px; cursor: pointer; }
        .select-all { margin-bottom: 0.5rem; text-align: right; }
        .select-all label { color: white; font-size: 0.9rem; cursor: pointer; }
        .note-select-checkbox { position: absolute; top: 12px; left: 12px; transform: scale(1.2); cursor: pointer; z-index: 1; }

        .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(5px); display: flex; justify-content: center; align-items: center; z-index: 1000; }
        .modal-content { background: white; border-radius: 20px; padding: 2rem; max-width: 500px; width: 90%; animation: fadeInUp 0.3s ease; }
        .history-modal { max-width: 700px; max-height: 80vh; overflow-y: auto; }
        .summary-modal { max-width: 500px; }
        .summary-content { margin: 1rem 0; line-height: 1.6; font-size: 1rem; color: #333; }
        .close-summary-btn { background: #667eea; color: white; border: none; padding: 8px 16px; border-radius: 8px; cursor: pointer; width: 100%; margin-top: 0.5rem; }
        .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
        .close-modal { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #999; }
        .share-link-container { display: flex; gap: 10px; margin: 1rem 0; }
        .share-link { flex: 1; padding: 10px; border: 2px solid #e1e5e9; border-radius: 8px; background: #f8f9fa; }
        .copy-btn { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer; }
        .share-note-title { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #e1e5e9; color: #555; }

        .versions-list { display: flex; flex-direction: column; gap: 1rem; }
        .version-item { border: 1px solid #e1e5e9; border-radius: 12px; padding: 1rem; background: #f9f9f9; }
        .version-header { display: flex; justify-content: space-between; font-size: 0.8rem; color: #666; margin-bottom: 0.5rem; }
        .version-title { font-weight: 600; margin-bottom: 0.5rem; }
        .version-preview { font-size: 0.8rem; color: #888; margin-bottom: 0.5rem; }
        .restore-version-btn { background: #4a90e2; color: white; border: none; padding: 6px 12px; border-radius: 8px; cursor: pointer; font-size: 0.8rem; }
        .restore-version-btn:hover { background: #357abd; }

        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }

        @media (max-width: 768px) {
          .dashboard-wrapper { padding: 0.5rem; }
          .dashboard-controls { flex-direction: column; }
          .top-bar { margin: 0 0 1rem 0; }
          .sidebar { width: 260px; left: -260px; }
        }
      `}</style>
        </div>
    );
}