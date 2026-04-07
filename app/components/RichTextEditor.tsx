'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import { useState } from 'react';

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
}

export default function RichTextEditor({ content, onChange }: RichTextEditorProps) {
  const [uploading, setUploading] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Write your note here... Use the toolbar to format!',
      }),
      Image.configure({
        inline: true,
        allowBase64: false,
      }),
    ],
    content: content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'tiptap-editor-content',
      },
    },
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('image', file);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:5000/api/upload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });
      const data = await res.json();
      if (data.success && editor) {
        editor.chain().focus().setImage({ src: data.url }).run();
      } else {
        alert('Upload failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error uploading image');
    } finally {
      setUploading(false);
      e.target.value = ''; // allow re-upload same file
    }
  };

  const ToolbarButton = ({ onClick, isActive, children }: any) => (
    <button type="button" onClick={onClick} className={`toolbar-btn ${isActive ? 'active' : ''}`}>
      {children}
    </button>
  );

  return (
    <>
      <div className="tiptap-toolbar">
        <ToolbarButton onClick={() => editor?.chain().focus().toggleBold().run()} isActive={editor?.isActive('bold')}><strong>B</strong></ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleItalic().run()} isActive={editor?.isActive('italic')}><em>I</em></ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleStrike().run()} isActive={editor?.isActive('strike')}><s>S</s></ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} isActive={editor?.isActive('heading', { level: 1 })}>H1</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} isActive={editor?.isActive('heading', { level: 2 })}>H2</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleBulletList().run()} isActive={editor?.isActive('bulletList')}>• List</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleOrderedList().run()} isActive={editor?.isActive('orderedList')}>1. List</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleBlockquote().run()} isActive={editor?.isActive('blockquote')}>" Quote</ToolbarButton>

        {/* Image Upload Button */}
        <label className={`toolbar-btn ${uploading ? 'uploading' : ''}`}>
          {uploading ? '⏳' : '🖼️'}
          <input
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            disabled={uploading}
            style={{ display: 'none' }}
          />
        </label>
      </div>
      <div className="tiptap-editor">
        <EditorContent editor={editor} />
      </div>

      <style jsx>{`
        .tiptap-toolbar {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          padding: 8px;
          background: #f8f9fa;
          border: 1px solid #e1e5e9;
          border-radius: 10px 10px 0 0;
        }
        .toolbar-btn {
          padding: 6px 12px;
          border: 1px solid #ddd;
          background: white;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .toolbar-btn:hover, .toolbar-btn.active {
          background: #667eea;
          color: white;
          border-color: #667eea;
        }
        .toolbar-btn.uploading {
          opacity: 0.6;
          cursor: wait;
        }
        .tiptap-editor {
          border: 1px solid #e1e5e9;
          border-radius: 0 0 10px 10px;
          background: white;
          margin-bottom: 1rem;
        }
        .tiptap-editor-content {
          min-height: 150px;
          padding: 12px;
          outline: none;
        }
        .tiptap-editor-content :global(p) { margin: 0 0 0.5rem 0; }
        .tiptap-editor-content :global(ul), .tiptap-editor-content :global(ol) { padding-left: 1.5rem; }
        .tiptap-editor-content :global(h1) { font-size: 1.5rem; font-weight: bold; }
        .tiptap-editor-content :global(h2) { font-size: 1.3rem; font-weight: bold; }
        .tiptap-editor-content :global(blockquote) { border-left: 3px solid #667eea; padding-left: 1rem; margin: 0.5rem 0; color: #666; }
        .tiptap-editor-content :global(img) {
          max-width: 100%;
          height: auto;
          margin: 0.5rem 0;
          border-radius: 8px;
        }
      `}</style>
    </>
  );
}