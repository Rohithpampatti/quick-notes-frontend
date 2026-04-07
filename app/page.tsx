'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import dynamic from 'next/dynamic';
// REMOVED: import html2pdf from 'html2pdf.js';
import { io } from 'socket.io-client';

const RichTextEditor = dynamic(
  () => import('./components/RichTextEditor'),
  { ssr: false }
);

export default function Home() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const socketRef = useRef(null);

  // Backend URL from environment variable (set in Vercel)
  const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';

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
      const socket = io(BACKEND_URL, {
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
  }, [user, BACKEND_URL]);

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
  const [showEditorModal, setShowEditorModal] = useState(false);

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
      const res = await fetch(`${BACKEND_URL}/api/notes`, {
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
      const res = await fetch(`${BACKEND_URL}/api/notes/${id}`, {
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
        ? `${BACKEND_URL}/api/notes/${editingNote._id}`
        : `${BACKEND_URL}/api/notes`;
      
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
        setShowEditorModal(false);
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
      const res = await fetch(`${BACKEND_URL}/api/notes/${id}`, {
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
        const res = await fetch(`${BACKEND_URL}/api/notes/${id}`, {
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
    setShowEditorModal(false);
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
      const res = await fetch(`${BACKEND_URL}/api/notes/${noteId}/versions`, {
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
      const res = await fetch(`${BACKEND_URL}/api/notes/${noteId}/versions/${versionId}/restore`, {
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
      await fetch(`${BACKEND_URL}/api/notes/reorder`, {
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
    return str.replace(/[&<>]/g, function(m) {
      if (m === '&') return '&amp;';
      if (m === '<') return '&lt;';
      if (m === '>') return '&gt;';
      return m;
    });
  };

  // ✅ FIXED: Dynamic import for html2pdf to avoid TypeScript error
  const exportToPDF = useCallback(async () => {
    if (filteredNotes.length === 0) {
      setMessage({ type: 'error', text: 'No notes to export!' });
      setTimeout(() => setMessage(null), 2000);
      return;
    }

    // Dynamically import html2pdf only when needed
    const html2pdf = (await import('html2pdf.js')).default;

    const element = document.createElement('div');
    element.style.padding = '2rem';
    element.style.fontFamily = 'Arial, sans-serif';
    element.innerHTML = `
      <h1 style="color: #1a73e8;">📝 Notes Export</h1>
      <p>Exported on: ${new Date().toLocaleString()}</p>
      <p>Total notes: ${filteredNotes.length}</p>
      <hr/>
      ${filteredNotes.map(note => `
        <div style="margin-bottom: 2rem; padding: 1rem; border-left: 4px solid #1a73e8;">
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
    setShowEditorModal(true);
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

  const openNewNote = () => {
    resetForm();
    setEditingNote(null);
    setTitle('');
    setCategory('personal');
    setEditorContent('');
    setReminder('');
    setCurrentViewingNoteId(null);
    setIsEditingAllowed(true);
    setShowEditorModal(true);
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

      {/* Sidebar - Google Material style */}
      <div className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <span className="logo-icon">📝</span>
            <h3>Quick Notes</h3>
          </div>
          <button className="close-sidebar" onClick={() => setSidebarOpen(false)}>✕</button>
        </div>

        <div className="sidebar-profile" onClick={() => router.push('/profile')}>
          <div className="profile-avatar">
            {user?.avatar ? (
              <img src={user.avatar} alt={user.username} />
            ) : (
              <div className="avatar-placeholder">
                {user?.username?.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="profile-info">
            <p className="profile-name">{user?.username}</p>
            <p className="profile-email">{user?.email}</p>
          </div>
        </div>

        <div className="sidebar-nav">
          <Link href="/profile" className="sidebar-link" onClick={() => setSidebarOpen(false)}>
            👤 Profile & 2FA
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

      {/* Top App Bar */}
      <div className="top-bar">
        <button className="hamburger" onClick={() => setSidebarOpen(true)}>☰</button>
        <div className="search-container">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Search notes..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>
        <div className="top-actions">
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="category-filter"
          >
            <option value="all">All Categories</option>
            {categories.map(cat => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
          </select>
        </div>
      </div>

      {/* Floating Action Button */}
      <button className="fab" onClick={openNewNote} aria-label="Add note">+</button>

      {/* Editor Modal */}
      {showEditorModal && (
        <div className="modal-overlay" onClick={() => setShowEditorModal(false)}>
          <div className="editor-modal" onClick={(e) => e.stopPropagation()}>
            <div className="editor-header">
              <h3>{editingNote ? 'Edit Note' : 'New Note'}</h3>
              <button className="close-modal" onClick={() => setShowEditorModal(false)}>✕</button>
            </div>
            {message && <div className={`dashboard-alert ${message.type}`}>{message.text}</div>}
            <form onSubmit={handleSubmit}>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Title"
                required
                disabled={editingNote && !isEditingAllowed}
                className="editor-title"
              />
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                disabled={editingNote && !isEditingAllowed}
                className="editor-category"
              >
                {categories.map(cat => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
              </select>
              <input
                type="datetime-local"
                value={reminder}
                onChange={e => setReminder(e.target.value)}
                placeholder="Set reminder (optional)"
                disabled={editingNote && !isEditingAllowed}
                className="editor-reminder"
              />
              <label className="checkbox-label">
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
              <div className="editor-actions">
                <button type="submit" disabled={submitting || (editingNote && !isEditingAllowed)} className="save-btn">
                  {submitting ? 'Saving...' : editingNote ? 'Update' : 'Add'}
                </button>
                {editingNote && (
                  <button type="button" onClick={resetForm} className="cancel-btn">Cancel</button>
                )}
              </div>
              {editingNote && !isEditingAllowed && (
                <div className="readonly-notice">🔒 You are viewing a read-only version. Only the owner can edit.</div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Active users indicator */}
      {currentViewingNoteId && activeUsers.length > 0 && (
        <div className="active-users-bar">
          <span>👥 Editing now: </span>
          {activeUsers.map(u => (
            <span key={u.userId} className="user-badge">{u.username}</span>
          ))}
        </div>
      )}

      {/* Bulk delete bar */}
      {isBulkMode && selectedNotes.length > 0 && (
        <div className="bulk-bar">
          <span>{selectedNotes.length} note(s) selected</span>
          <button onClick={handleBulkDelete} className="bulk-delete-btn">Confirm Delete</button>
        </div>
      )}

      {/* Notes Grid */}
      <div className="notes-container">
        {loadingNotes ? (
          <div className="loading-state"><div className="spinner"></div></div>
        ) : (
          <div className="notes-grid">
            {isBulkMode && filteredNotes.length > 0 && (
              <div className="select-all-bar">
                <label>
                  <input type="checkbox" checked={selectedNotes.length === filteredNotes.length && filteredNotes.length > 0} onChange={toggleSelectAll} />
                  Select All
                </label>
              </div>
            )}
            {filteredNotes.map((note, idx) => (
              <div
                key={note._id}
                className={`note-card ${note.pinned ? 'pinned' : ''}`}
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
                    className="note-checkbox"
                  />
                )}
                <div className="note-header">
                  <span className="note-category">{note.category}</span>
                  <button className="pin-button" onClick={() => handlePin(note._id, note.pinned)} title={note.pinned ? 'Unpin' : 'Pin'}>
                    {note.pinned ? '📌' : '📍'}
                  </button>
                </div>
                <h4 className="note-title">{note.title}</h4>
                <div
                  className="note-preview"
                  dangerouslySetInnerHTML={{
                    __html: note.content.length > 150
                      ? highlightText(note.content.substring(0, 150), searchTerm) + '...'
                      : highlightText(note.content, searchTerm)
                  }}
                />
                <div className="note-footer">
                  <button onClick={() => handleEditNote(note)} className="action-btn edit">Edit</button>
                  <button onClick={() => handleDelete(note._id)} disabled={deletingId === note._id} className="action-btn delete">
                    {deletingId === note._id ? '...' : 'Delete'}
                  </button>
                  <button onClick={() => {
                    setShareNoteId(note._id);
                    setShareNoteTitle(note.title);
                    setShowShareModal(true);
                  }} className="action-btn share">Share</button>
                  <button onClick={() => {
                    setHistoryNoteId(note._id);
                    fetchVersions(note._id);
                    setShowHistoryModal(true);
                  }} className="action-btn history">History</button>
                </div>
              </div>
            ))}
            {filteredNotes.length === 0 && (
              <div className="empty-state">
                <span className="empty-icon">📭</span>
                <p>No notes found. Click the + button to create one.</p>
              </div>
            )}
          </div>
        )}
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
              <input type="text" value={`${window.location.origin}/share/${shareNoteId}`} readOnly className="share-link" />
              <button onClick={() => copyShareLink(shareNoteId)} className="copy-btn">📋 Copy</button>
            </div>
            <div className="share-note-title"><strong>Note:</strong> {shareNoteTitle}</div>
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
              <div className="loading-state"><div className="spinner"></div></div>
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
                    <button onClick={() => restoreVersion(historyNoteId, version._id)} className="restore-btn">Restore this version</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        /* Google Material Design 3 styles – unchanged, kept as in original */
        .dashboard-wrapper {
          min-height: 100vh;
          background: #f8f9fa;
          font-family: 'Google Sans', 'Roboto', system-ui, sans-serif;
        }
        .top-bar {
          position: sticky;
          top: 0;
          background: white;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 24px;
          height: 64px;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05), 0 1px 3px rgba(0,0,0,0.1);
          z-index: 100;
        }
        .hamburger {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: #5f6368;
          padding: 8px;
          border-radius: 50%;
          transition: background 0.2s;
        }
        .hamburger:hover { background: #f1f3f4; }
        .search-container {
          flex: 1;
          max-width: 720px;
          margin: 0 24px;
          position: relative;
        }
        .search-icon {
          position: absolute;
          left: 12px;
          top: 50%;
          transform: translateY(-50%);
          color: #5f6368;
          font-size: 18px;
        }
        .search-input {
          width: 100%;
          padding: 10px 12px 10px 40px;
          border: 1px solid #e0e0e0;
          border-radius: 24px;
          font-size: 14px;
          background: #f1f3f4;
          transition: background 0.2s, box-shadow 0.2s;
        }
        .search-input:focus {
          background: white;
          outline: none;
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
          border-color: transparent;
        }
        .top-actions { display: flex; gap: 12px; }
        .category-filter {
          padding: 8px 16px;
          border: 1px solid #e0e0e0;
          border-radius: 24px;
          background: white;
          font-size: 14px;
          cursor: pointer;
        }
        .sidebar-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0,0,0,0.4);
          z-index: 1000;
          opacity: 0;
          visibility: hidden;
          transition: 0.2s;
        }
        .sidebar-overlay.open { opacity: 1; visibility: visible; }
        .sidebar {
          position: fixed;
          top: 0;
          left: -280px;
          width: 280px;
          height: 100%;
          background: white;
          box-shadow: 2px 0 8px rgba(0,0,0,0.15);
          z-index: 1001;
          transition: left 0.3s cubic-bezier(0.2, 0.9, 0.4, 1.1);
          display: flex;
          flex-direction: column;
        }
        .sidebar.open { left: 0; }
        .sidebar-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 20px 16px;
          border-bottom: 1px solid #e8eaed;
        }
        .sidebar-logo { display: flex; align-items: center; gap: 8px; }
        .logo-icon { font-size: 24px; }
        .sidebar-header h3 { margin: 0; font-size: 20px; font-weight: 500; color: #1a73e8; }
        .close-sidebar {
          background: none;
          border: none;
          font-size: 20px;
          cursor: pointer;
          color: #5f6368;
          padding: 8px;
          border-radius: 50%;
        }
        .close-sidebar:hover { background: #f1f3f4; }
        .sidebar-profile {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 20px 16px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .sidebar-profile:hover { background: #f1f3f4; }
        .profile-avatar {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: #1a73e8;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .avatar-placeholder { color: white; font-size: 20px; font-weight: 500; }
        .profile-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .profile-info { flex: 1; }
        .profile-name { font-weight: 500; margin: 0 0 4px; }
        .profile-email { font-size: 12px; color: #5f6368; margin: 0; word-break: break-all; }
        .sidebar-nav {
          flex: 1;
          display: flex;
          flex-direction: column;
          padding: 8px;
          gap: 4px;
        }
        .sidebar-link {
          display: block;
          padding: 12px 16px;
          border-radius: 24px;
          text-decoration: none;
          color: #202124;
          font-weight: 500;
          transition: background 0.2s;
          background: none;
          border: none;
          width: 100%;
          text-align: left;
          cursor: pointer;
        }
        .sidebar-link:hover { background: #f1f3f4; }
        .logout-link { color: #d93025; margin-top: auto; }
        .fab {
          position: fixed;
          bottom: 24px;
          right: 24px;
          width: 56px;
          height: 56px;
          border-radius: 28px;
          background: #1a73e8;
          color: white;
          border: none;
          font-size: 28px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.2), 0 4px 12px rgba(0,0,0,0.2);
          transition: background 0.2s, transform 0.1s;
          z-index: 90;
        }
        .fab:hover { background: #1557b0; transform: scale(1.02); }
        .fab:active { transform: scale(0.98); }
        .notes-container { max-width: 1400px; margin: 0 auto; padding: 24px; }
        .notes-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }
        .note-card {
          background: white;
          border-radius: 12px;
          padding: 16px;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05), 0 1px 3px rgba(0,0,0,0.1);
          transition: box-shadow 0.2s, transform 0.1s;
          cursor: grab;
          position: relative;
        }
        .note-card:active { cursor: grabbing; }
        .note-card:hover { box-shadow: 0 4px 8px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.08); transform: translateY(-2px); }
        .pinned { border-left: 4px solid #fbbc04; }
        .note-checkbox {
          position: absolute;
          top: 12px;
          left: 12px;
          transform: scale(1.2);
          cursor: pointer;
          z-index: 2;
        }
        .note-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .note-category {
          font-size: 12px;
          color: #5f6368;
          background: #f1f3f4;
          padding: 4px 8px;
          border-radius: 16px;
        }
        .pin-button {
          background: none;
          border: none;
          font-size: 18px;
          cursor: pointer;
          padding: 4px;
          border-radius: 50%;
          transition: background 0.2s;
        }
        .pin-button:hover { background: #f1f3f4; }
        .note-title { font-size: 18px; font-weight: 500; margin: 0 0 8px; color: #202124; }
        .note-preview {
          font-size: 14px;
          color: #5f6368;
          line-height: 1.4;
          margin-bottom: 16px;
          overflow: hidden;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
        }
        .note-footer { display: flex; gap: 12px; justify-content: flex-end; }
        .action-btn {
          background: none;
          border: none;
          font-size: 13px;
          cursor: pointer;
          padding: 6px 12px;
          border-radius: 20px;
          transition: background 0.2s;
          color: #5f6368;
        }
        .action-btn:hover { background: #f1f3f4; }
        .action-btn.edit:hover { color: #1a73e8; }
        .action-btn.delete:hover { color: #d93025; }
        .action-btn.share:hover { color: #0d652d; }
        .action-btn.history:hover { color: #8e24aa; }
        .editor-modal {
          background: white;
          border-radius: 28px;
          width: 90%;
          max-width: 600px;
          max-height: 85vh;
          overflow-y: auto;
          padding: 24px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.2);
        }
        .editor-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }
        .editor-header h3 { font-size: 20px; font-weight: 500; margin: 0; }
        .editor-title, .editor-category, .editor-reminder {
          width: 100%;
          padding: 12px;
          margin-bottom: 16px;
          border: 1px solid #e0e0e0;
          border-radius: 8px;
          font-size: 14px;
        }
        .checkbox-label {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 16px;
          font-size: 14px;
        }
        .editor-actions { display: flex; gap: 12px; margin-top: 20px; }
        .save-btn, .cancel-btn {
          padding: 10px 20px;
          border-radius: 24px;
          border: none;
          font-weight: 500;
          cursor: pointer;
        }
        .save-btn { background: #1a73e8; color: white; }
        .save-btn:hover { background: #1557b0; }
        .cancel-btn { background: #f1f3f4; color: #5f6368; }
        .cancel-btn:hover { background: #e8eaed; }
        .bulk-bar, .active-users-bar {
          background: #e8f0fe;
          border-radius: 24px;
          padding: 8px 16px;
          margin: 0 24px 16px 24px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 14px;
        }
        .bulk-delete-btn {
          background: #d93025;
          color: white;
          border: none;
          padding: 6px 12px;
          border-radius: 20px;
          cursor: pointer;
        }
        .user-badge {
          background: white;
          padding: 2px 8px;
          border-radius: 16px;
          margin-left: 6px;
        }
        .select-all-bar {
          text-align: right;
          margin-bottom: 8px;
          grid-column: 1 / -1;
        }
        .empty-state {
          grid-column: 1 / -1;
          text-align: center;
          padding: 48px;
          color: #5f6368;
        }
        .empty-icon { font-size: 64px; display: block; margin-bottom: 16px; }
        .loading-state { text-align: center; padding: 48px; }
        .spinner {
          width: 40px;
          height: 40px;
          border: 3px solid #e0e0e0;
          border-top: 3px solid #1a73e8;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
          margin: 0 auto;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.6);
          backdrop-filter: blur(4px);
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 2000;
        }
        .modal-content {
          background: white;
          border-radius: 28px;
          padding: 24px;
          max-width: 500px;
          width: 90%;
        }
        .history-modal { max-width: 700px; max-height: 80vh; overflow-y: auto; }
        .modal-header { display: flex; justify-content: space-between; margin-bottom: 16px; }
        .share-link-container { display: flex; gap: 12px; margin: 16px 0; }
        .share-link { flex: 1; padding: 10px; border: 1px solid #e0e0e0; border-radius: 8px; background: #f8f9fa; }
        .copy-btn, .restore-btn { background: #1a73e8; color: white; border: none; padding: 8px 16px; border-radius: 20px; cursor: pointer; }
        .versions-list { display: flex; flex-direction: column; gap: 12px; }
        .version-item { border: 1px solid #e0e0e0; border-radius: 12px; padding: 12px; }
        .version-header { display: flex; justify-content: space-between; font-size: 12px; color: #5f6368; }
        .version-title { font-weight: 500; margin: 8px 0; }
        .version-preview { font-size: 12px; color: #5f6368; margin-bottom: 8px; }
        .readonly-notice { background: #fef7e0; padding: 8px; border-radius: 8px; margin-top: 12px; text-align: center; font-size: 12px; }
        @media (max-width: 600px) {
          .top-bar { padding: 0 12px; }
          .search-container { margin: 0 12px; }
          .notes-container { padding: 16px; }
          .notes-grid { gap: 12px; }
          .fab { bottom: 16px; right: 16px; width: 48px; height: 48px; font-size: 24px; }
        }
      `}</style>
    </div>
  );
}