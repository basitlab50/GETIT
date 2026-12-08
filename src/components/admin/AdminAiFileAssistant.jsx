import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Plus,
  Send,
  Sparkles,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  Folder,
  File,
  Search,
  Download,
  Trash2,
  Eye,
  X,
  UploadCloud,
  ArrowUpDown,
} from 'lucide-react';

const VAULT_STORAGE_KEY = 'getit_ai_file_vault_v1';

function detectFileCategory(fileName = '', mimeType = '') {
  const lowerName = String(fileName).toLowerCase();
  const lowerMime = String(mimeType).toLowerCase();
  if (lowerMime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|heic)$/i.test(lowerName)) {
    return 'Images';
  }
  if (lowerMime.includes('pdf') || /\.pdf$/i.test(lowerName)) {
    return 'PDFs';
  }
  if (
    lowerMime.includes('spreadsheet') ||
    lowerMime.includes('excel') ||
    lowerMime.includes('csv') ||
    /\.(csv|xlsx?|ods|json)$/i.test(lowerName)
  ) {
    return 'Spreadsheets';
  }
  if (
    lowerMime.includes('word') ||
    lowerMime.startsWith('text/') ||
    /\.(docx?|txt|md|rtf)$/i.test(lowerName)
  ) {
    return 'Documents';
  }
  return 'Other';
}

function formatBytes(bytes = 0) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-NG', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function readFileAsTextPreview(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const txt = typeof reader.result === 'string' ? reader.result : '';
      resolve(txt.slice(0, 1200));
    };
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

export default function AdminAiFileAssistant({
  activeStaff,
  supabaseClient,
  hqStats = {},
  recordAudit,
  notify,
  brand = {},
}) {
  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);

  const [vaultFiles, setVaultFiles] = useState(() => {
    try {
      const raw = localStorage.getItem(VAULT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [stagedFiles, setStagedFiles] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST'); // 'NEWEST' | 'NAME' | 'CATEGORY' | 'SIZE'
  const [searchQuery, setSearchQuery] = useState('');
  const [previewFile, setPreviewFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      sender: 'ai',
      time: new Date().toISOString(),
      text:
        'Welcome to GETIT AI Command & File Hub! Tap the "+" button beside the text box to attach images, PDFs, Word docs, Excel/CSV sheets, or any files.\n\nYou can tell me things like:\n• "Upload all files"\n• "Sort by category" or "Sort by size"\n• "Show file info & summary"\n• "Find invoice" or "Show images only"',
    },
  ]);

  // Persist vault metadata safely (skip huge base64 strings if storage quota is tight)
  useEffect(() => {
    try {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vaultFiles));
    } catch {
      try {
        const slim = vaultFiles.map((f) => ({
          ...f,
          dataUrl: f.size > 350000 ? '' : f.dataUrl,
        }));
        localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(slim));
      } catch {}
    }
  }, [vaultFiles]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const appendMessage = (sender, text, attachedNames = []) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender,
        text,
        attachedNames,
        time: new Date().toISOString(),
      },
    ]);
  };

  const handleStageIncomingFiles = async (fileList) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;

    const prepared = await Promise.all(
      arr.map(async (file) => {
        const category = detectFileCategory(file.name, file.type);
        const shouldInline = file.size <= 2.5 * 1024 * 1024;
        const dataUrl = shouldInline ? await readFileAsDataUrl(file) : '';
        const textPreview =
          (category === 'Documents' || category === 'Spreadsheets') &&
          /\.(txt|csv|json|md)$/i.test(file.name) &&
          file.size <= 512 * 1024
            ? await readFileAsTextPreview(file)
            : '';

        return {
          tempId: `stg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          rawFile: file,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          category,
          dataUrl,
          textPreview,
        };
      })
    );

    setStagedFiles((prev) => [...prev, ...prepared]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadStagedFilesToVault = async (filesToUpload = stagedFiles) => {
    if (!filesToUpload || filesToUpload.length === 0) {
      return { uploadedCount: 0, breakdown: {} };
    }
    setIsUploading(true);
    const nowIso = new Date().toISOString();
    const uploader = activeStaff?.fullName
      ? `${activeStaff.fullName} (${activeStaff.staffId || 'HQ'})`
      : 'GETIT Admin';

    const savedRecords = [];
    for (const item of filesToUpload) {
      let publicUrl = '';
      // Best-effort upload to Supabase Storage bucket `getit-vault` if available
      if (supabaseClient && item.rawFile) {
        try {
          const safePath = `${item.category.toLowerCase()}/${Date.now()}_${item.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const { error: upErr } = await supabaseClient.storage
            .from('getit-vault')
            .upload(safePath, item.rawFile, { upsert: true });
          if (!upErr) {
            const { data: urlData } = supabaseClient.storage.from('getit-vault').getPublicUrl(safePath);
            publicUrl = urlData?.publicUrl || '';
          }
        } catch {}
      }

      savedRecords.push({
        id: `FILE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        name: item.name,
        size: item.size,
        mimeType: item.mimeType,
        category: item.category,
        dataUrl: item.dataUrl || '',
        publicUrl,
        textPreview: item.textPreview || '',
        uploadedAt: nowIso,
        uploadedBy: uploader,
      });
    }

    setVaultFiles((prev) => [...savedRecords, ...prev]);
    setStagedFiles([]);
    setIsUploading(false);

    const breakdown = savedRecords.reduce((acc, rec) => {
      acc[rec.category] = (acc[rec.category] || 0) + 1;
      return acc;
    }, {});

    if (recordAudit) {
      recordAudit({
        module: 'AI File Hub',
        actionType: 'BULK_FILE_UPLOAD',
        targetEntity: `${savedRecords.length} file(s)`,
        previousValue: 'Staged',
        newValue: Object.entries(breakdown)
          .map(([k, v]) => `${v} ${k}`)
          .join(', '),
        reason: `Uploaded & auto-sorted via GETIT AI Assistant by ${uploader}`,
      });
    }
    if (notify) {
      notify(
        'Files Uploaded & Sorted',
        `${savedRecords.length} file(s) uploaded and automatically sorted into your GETIT File Vault.`,
        'success'
      );
    }

    return { uploadedCount: savedRecords.length, breakdown, savedRecords };
  };

  const buildVaultSummaryText = (filesList) => {
    if (!filesList || filesList.length === 0) {
      return 'Your GETIT File Vault is currently empty. Click the "+" button below to attach images, PDFs, Word docs, or spreadsheets, then tell me "upload all files".';
    }
    const totalBytes = filesList.reduce((s, f) => s + (Number(f.size) || 0), 0);
    const byCat = filesList.reduce((acc, f) => {
      acc[f.category] = (acc[f.category] || 0) + 1;
      return acc;
    }, {});
    const catLines = Object.entries(byCat)
      .map(([cat, count]) => `• ${cat}: ${count}`)
      .join('\n');
    const latest = filesList
      .slice(0, 5)
      .map((f) => `  - ${f.name} (${f.category}, ${formatBytes(f.size)})`)
      .join('\n');

    return `📊 File Vault Information & Summary\n• Total Files Stored: ${filesList.length}\n• Total Size: ${formatBytes(totalBytes)}\n\nSorted Breakdown:\n${catLines}\n\nLatest Files:\n${latest}`;
  };

  const handleSendCommand = async (customText) => {
    const prompt = String(customText !== undefined ? customText : inputText).trim();
    const hasStaged = stagedFiles.length > 0;
    if (!prompt && !hasStaged) return;

    const lower = prompt.toLowerCase();
    const attachedNames = stagedFiles.map((f) => f.name);
    appendMessage('user', prompt || `Attached ${stagedFiles.length} file(s)`, attachedNames);
    if (customText === undefined) setInputText('');

    // 1. BULK UPLOAD COMMAND (or user attached files & hit send)
    const wantsUpload =
      /\b(upload|save|store|add|import)\b/.test(lower) &&
      (hasStaged || /\b(all|files?|them|these|images?|docs?)\b/.test(lower));

    if (wantsUpload || (hasStaged && !/\b(clear|cancel|remove)\b/.test(lower))) {
      if (!hasStaged) {
        appendMessage(
          'ai',
          'No pending files are staged yet. Click the "+" button next to the text box to pick one or multiple files, then tell me "upload all files" and I will upload and sort them automatically.'
        );
        return;
      }
      const { uploadedCount, breakdown } = await uploadStagedFilesToVault(stagedFiles);
      const summaryLine = Object.entries(breakdown)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ');
      appendMessage(
        'ai',
        `✅ Uploaded and auto-sorted ${uploadedCount} file(s) into the GETIT File Vault!\n\nSorted into: ${summaryLine}.\nYou can inspect, preview, search, or download them anytime on the right panel.`
      );
      return;
    }

    // 2. SORT COMMANDS
    if (/\bsort\b/.test(lower)) {
      if (lower.includes('name') || lower.includes('a-z') || lower.includes('alpha')) {
        setSortBy('NAME');
        appendMessage('ai', `🔤 Sorted all ${vaultFiles.length} file(s) alphabetically (A → Z).`);
        return;
      }
      if (lower.includes('size') || lower.includes('largest') || lower.includes('biggest')) {
        setSortBy('SIZE');
        appendMessage('ai', `📏 Sorted all ${vaultFiles.length} file(s) by file size (largest first).`);
        return;
      }
      if (lower.includes('category') || lower.includes('type') || lower.includes('folder')) {
        setSortBy('CATEGORY');
        appendMessage('ai', `📂 Sorted all ${vaultFiles.length} file(s) by category (Images, PDFs, Documents, Spreadsheets, Other).`);
        return;
      }
      setSortBy('NEWEST');
      appendMessage('ai', `🕒 Sorted all ${vaultFiles.length} file(s) by most recently uploaded.`);
      return;
    }

    // 3. FILTER BY CATEGORY COMMANDS
    if (/\b(image|images|photo|photos|picture|pictures)\b/.test(lower) && /\b(show|only|filter|view)\b/.test(lower)) {
      setCategoryFilter('Images');
      const count = vaultFiles.filter((f) => f.category === 'Images').length;
      appendMessage('ai', `🖼️ Filtered File Vault to Images (${count} found).`);
      return;
    }
    if (/\b(pdf|pdfs)\b/.test(lower) && /\b(show|only|filter|view)\b/.test(lower)) {
      setCategoryFilter('PDFs');
      const count = vaultFiles.filter((f) => f.category === 'PDFs').length;
      appendMessage('ai', `📄 Filtered File Vault to PDFs (${count} found).`);
      return;
    }
    if (/\b(spreadsheet|excel|csv)\b/.test(lower) && /\b(show|only|filter|view)\b/.test(lower)) {
      setCategoryFilter('Spreadsheets');
      const count = vaultFiles.filter((f) => f.category === 'Spreadsheets').length;
      appendMessage('ai', `📊 Filtered File Vault to Spreadsheets (${count} found).`);
      return;
    }
    if (/\b(show all|all files|reset filter)\b/.test(lower)) {
      setCategoryFilter('ALL');
      setSearchQuery('');
      appendMessage('ai', `📂 Showing all ${vaultFiles.length} file(s) in the File Vault.`);
      return;
    }

    // 4. SEARCH / FIND FILE COMMAND
    const findMatch = prompt.match(/(?:find|search|locate)\s+(.+)/i);
    if (findMatch && findMatch[1]) {
      const term = findMatch[1].trim();
      setSearchQuery(term);
      setCategoryFilter('ALL');
      const hits = vaultFiles.filter((f) =>
        [f.name, f.category, f.textPreview, f.uploadedBy].join(' ').toLowerCase().includes(term.toLowerCase())
      );
      appendMessage(
        'ai',
        hits.length > 0
          ? `🔍 Found ${hits.length} file(s) matching "${term}":\n` +
              hits.slice(0, 6).map((h) => `• ${h.name} (${h.category}, ${formatBytes(h.size)})`).join('\n')
          : `🔍 No uploaded files matched "${term}".`
      );
      return;
    }

    // 5. CLEAR STAGED FILES
    if (/\b(clear staged|remove staged|cancel upload)\b/.test(lower)) {
      setStagedFiles([]);
      appendMessage('ai', 'Cleared all pending staged attachments.');
      return;
    }

    // 6. FILE INFO & SUMMARY
    if (/\b(info|summary|details|how many|count|list|status|files?)\b/.test(lower)) {
      appendMessage('ai', buildVaultSummaryText(vaultFiles));
      return;
    }

    // 7. LIVE GETIT HQ STATS FALLBACK
    appendMessage(
      'ai',
      `Here's a quick live snapshot of GETIT HQ:\n• Regional Managers: ${hqStats.managers ?? 0}\n• Field Agents: ${hqStats.agents ?? 0}\n• Registered Shoppers: ${hqStats.shoppers ?? 0}\n• Verified Stores: ${hqStats.stores ?? 0}\n• Vault Files Stored: ${vaultFiles.length}\n\nTip: Click the "+" button beside the input box to attach files, then type "upload all files", "sort by category", or "file info".`
    );
  };

  const categoryCounts = useMemo(() => {
    const counts = { ALL: vaultFiles.length, Images: 0, PDFs: 0, Documents: 0, Spreadsheets: 0, Other: 0 };
    vaultFiles.forEach((f) => {
      counts[f.category] = (counts[f.category] || 0) + 1;
    });
    return counts;
  }, [vaultFiles]);

  const displayedVaultFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = vaultFiles.filter((f) => {
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
      if (!q) return true;
      return [f.name, f.category, f.uploadedBy, f.textPreview].join(' ').toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'NAME') return String(a.name).localeCompare(String(b.name));
      if (sortBy === 'CATEGORY') return String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name));
      if (sortBy === 'SIZE') return (Number(b.size) || 0) - (Number(a.size) || 0);
      return new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0);
    });
  }, [vaultFiles, categoryFilter, searchQuery, sortBy]);

  const handleDownloadFile = (fileObj) => {
    const href = fileObj.publicUrl || fileObj.dataUrl;
    if (!href) {
      alert('Download preview is unavailable for this large local file.');
      return;
    }
    const a = document.createElement('a');
    a.href = href;
    a.download = fileObj.name;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDeleteVaultFile = (fileId) => {
    setVaultFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const getCategoryIcon = (cat) => {
    if (cat === 'Images') return <ImageIcon size={16} color="#0F766E" />;
    if (cat === 'Spreadsheets') return <FileSpreadsheet size={16} color="#15803D" />;
    if (cat === 'PDFs' || cat === 'Documents') return <FileText size={16} color="#4338CA" />;
    return <File size={16} color="#64748B" />;
  };

  const cardStyle = {
    background: brand.cardBg || '#FFFFFF',
    borderRadius: '18px',
    border: `1px solid ${brand.cardBorder || '#E2E8F0'}`,
    boxShadow: brand.cardShadow || '0 6px 24px rgba(15, 23, 42, 0.05)',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.json,.zip,audio/*,video/*"
        style={{ display: 'none' }}
        onChange={(e) => handleStageIncomingFiles(e.target.files)}
      />

      {/* Top Banner */}
      <div
        style={{
          ...cardStyle,
          background: 'linear-gradient(135deg, #042F2E 0%, #0F766E 100%)',
          color: '#FFFFFF',
          padding: '20px 24px',
          border: 'none',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Sparkles size={20} color="#FCD34D" />
            <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: '#FFFFFF' }}>
              GETIT AI Command &amp; File Hub
            </h2>
            <span style={{ fontSize: '10.5px', fontWeight: 800, padding: '3px 9px', borderRadius: '999px', background: 'rgba(255,255,255,0.18)' }}>
              AUTO-SORTING &amp; BULK UPLOAD
            </span>
          </div>
          <p style={{ fontSize: '12.5px', color: '#CCFBF1', margin: '6px 0 0', maxWidth: '720px', lineHeight: 1.5 }}>
            Tap the <strong>"+"</strong> button beside the AI text input to attach images, PDFs, spreadsheets, or documents. Ask the AI to <strong>upload all files</strong>, <strong>sort by category/size/name</strong>, or show <strong>file information &amp; summaries</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{
            padding: '10px 16px',
            borderRadius: '10px',
            background: '#FFFFFF',
            color: '#042F2E',
            border: 'none',
            fontSize: '12.5px',
            fontWeight: 900,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Plus size={16} />
          <span>Add Files / Images</span>
        </button>
      </div>

      {/* Main 2-Column Workspace: Left = AI Chat + "+" Input | Right = Auto-Sorted File Vault */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* LEFT PANEL: AI TEXT & "+" UPLOAD COMMAND SIDE */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer?.files?.length) {
              handleStageIncomingFiles(e.dataTransfer.files);
            }
          }}
          style={{
            ...cardStyle,
            display: 'flex',
            flexDirection: 'column',
            minHeight: '560px',
            maxHeight: '680px',
            overflow: 'hidden',
            border: isDragOver ? '2px dashed #0F766E' : `1px solid ${brand.cardBorder || '#E2E8F0'}`,
          }}
        >
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={16} color="#0F766E" />
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#0F172A' }}>GETIT AI Text Assistant</span>
            </div>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#0F766E' }}>
              Drop files anywhere or tap +
            </span>
          </div>

          {/* Chat Feed */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#FFFFFF' }}>
            {messages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div key={m.id} style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
                  <div
                    style={{
                      maxWidth: '88%',
                      padding: '12px 14px',
                      borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      background: isUser ? '#0F766E' : '#F1F5F9',
                      color: isUser ? '#FFFFFF' : '#0F172A',
                      fontSize: '13px',
                      lineHeight: 1.55,
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {m.attachedNames && m.attachedNames.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '8px' }}>
                        {m.attachedNames.map((n, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: 'rgba(255,255,255,0.2)',
                              color: '#FFFFFF',
                            }}
                          >
                            📎 {n}
                          </span>
                        ))}
                      </div>
                    )}
                    <div>{m.text}</div>
                    <div style={{ fontSize: '10px', opacity: 0.7, marginTop: '5px', textAlign: 'right' }}>
                      {formatDate(m.time)}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Staged Files Strip (before uploading) */}
          {stagedFiles.length > 0 && (
            <div style={{ padding: '10px 14px', background: '#F0FDFA', borderTop: '1px solid #99F6E4', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', fontWeight: 800, color: '#0F766E' }}>
                <span>📎 {stagedFiles.length} file(s) ready — type "upload all files" or click Upload Now</span>
                <button
                  type="button"
                  onClick={() => handleSendCommand('Upload all files')}
                  disabled={isUploading}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '7px',
                    background: '#0F766E',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {isUploading ? 'Uploading...' : '📤 Upload All Now'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px' }}>
                {stagedFiles.map((f) => (
                  <div
                    key={f.tempId}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 8px',
                      borderRadius: '10px',
                      background: '#FFFFFF',
                      border: '1px solid #CCFBF1',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#0F172A',
                      flexShrink: 0,
                    }}
                  >
                    {f.category === 'Images' && f.dataUrl ? (
                      <img src={f.dataUrl} alt={f.name} style={{ width: '22px', height: '22px', borderRadius: '5px', objectFit: 'cover' }} />
                    ) : (
                      getCategoryIcon(f.category)
                    )}
                    <span style={{ maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.name}
                    </span>
                    <span style={{ fontSize: '10px', color: '#64748B' }}>({f.category})</span>
                    <button
                      type="button"
                      onClick={() => setStagedFiles((prev) => prev.filter((x) => x.tempId !== f.tempId))}
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: 0 }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Command Chips */}
          <div style={{ padding: '8px 14px', borderTop: '1px solid #F1F5F9', background: '#FAFAFA', display: 'flex', gap: '6px', overflowX: 'auto' }}>
            {[
              { label: '📤 Upload all files', cmd: 'Upload all files' },
              { label: '📂 Sort by category', cmd: 'Sort by category' },
              { label: '📊 File info & summary', cmd: 'Show file info and summary' },
              { label: '🖼️ Images only', cmd: 'Show images only' },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleSendCommand(chip.cmd)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '999px',
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  color: '#334155',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* AI Input Bar WITH THE "+" UPLOAD BUTTON */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendCommand();
            }}
            style={{
              padding: '12px 14px',
              borderTop: '1px solid #E2E8F0',
              background: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach images, PDFs, Word docs, spreadsheets, or any files"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: '#0F766E',
                color: '#FFFFFF',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                boxShadow: '0 4px 10px rgba(15, 118, 110, 0.25)',
              }}
            >
              <Plus size={20} strokeWidth={2.6} />
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder='Ask AI or type "upload all files", "sort by category", "file info"...'
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '12px',
                border: '1.5px solid #CBD5E1',
                fontSize: '13px',
                outline: 'none',
                minWidth: 0,
              }}
            />

            <button
              type="submit"
              disabled={isUploading || (!inputText.trim() && stagedFiles.length === 0)}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: inputText.trim() || stagedFiles.length > 0 ? '#042F2E' : '#CBD5E1',
                color: '#FFFFFF',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: inputText.trim() || stagedFiles.length > 0 ? 'pointer' : 'default',
                flexShrink: 0,
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>

        {/* RIGHT PANEL: AUTO-SORTED FILE VAULT & INFORMATION */}
        <div style={{ ...cardStyle, padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ fontSize: '15.5px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
                🗂️ Sorted File Vault ({displayedVaultFiles.length})
              </h3>
              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                Auto-sorted by Images, PDFs, Documents, Spreadsheets &amp; Other
              </div>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ArrowUpDown size={13} color="#64748B" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  background: '#FFFFFF',
                }}
              >
                <option value="NEWEST">Newest First</option>
                <option value="CATEGORY">Sort by Category</option>
                <option value="NAME">Sort by Name (A–Z)</option>
                <option value="SIZE">Largest Size First</option>
              </select>
            </div>
          </div>

          {/* Search & Category Pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search uploaded files..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '10px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
              <Search size={14} style={{ position: 'absolute', left: '11px', top: '10px', color: '#64748B' }} />
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['ALL', 'Images', 'PDFs', 'Documents', 'Spreadsheets', 'Other'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: categoryFilter === cat ? 'none' : '1px solid #CBD5E1',
                    background: categoryFilter === cat ? '#042F2E' : '#FFFFFF',
                    color: categoryFilter === cat ? '#FFFFFF' : '#334155',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {cat === 'ALL' ? 'All' : cat} ({categoryCounts[cat] || 0})
                </button>
              ))}
            </div>
          </div>

          {/* Uploaded Files List */}
          {displayedVaultFiles.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: '38px 16px',
                textAlign: 'center',
                borderRadius: '14px',
                background: '#F8FAFC',
                border: '1.5px dashed #CBD5E1',
                cursor: 'pointer',
              }}
            >
              <UploadCloud size={32} color="#94A3B8" style={{ marginBottom: '8px' }} />
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#334155' }}>
                No Files in Vault Yet
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                Click here or tap the <strong>"+"</strong> button in the AI text box to upload and auto-sort files.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '440px', overflowY: 'auto' }}>
              {displayedVaultFiles.map((f) => (
                <div
                  key={f.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '12px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    {f.category === 'Images' && (f.publicUrl || f.dataUrl) ? (
                      <img
                        src={f.publicUrl || f.dataUrl}
                        alt={f.name}
                        style={{ width: '38px', height: '38px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, border: '1px solid #CBD5E1' }}
                      />
                    ) : (
                      <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: '#FFFFFF', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {getCategoryIcon(f.category)}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {f.name}
                      </div>
                      <div style={{ fontSize: '10.5px', color: '#64748B', marginTop: '2px' }}>
                        <strong style={{ color: '#0F766E' }}>{f.category}</strong> • {formatBytes(f.size)} • {formatDate(f.uploadedAt)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', gap: '5px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(f)}
                      title="Inspect file details & preview"
                      style={{ padding: '6px', borderRadius: '7px', background: '#FFFFFF', border: '1px solid #CBD5E1', color: '#334155', cursor: 'pointer' }}
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(f)}
                      title="Download file"
                      style={{ padding: '6px', borderRadius: '7px', background: '#F0FDFA', border: '1px solid #99F6E4', color: '#0F766E', cursor: 'pointer' }}
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVaultFile(f.id)}
                      title="Delete from vault"
                      style={{ padding: '6px', borderRadius: '7px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', cursor: 'pointer' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* File Info & Preview Modal */}
      {previewFile && (
        <div
          onClick={() => setPreviewFile(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            zIndex: 10080,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '18px',
              maxWidth: '640px',
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              padding: '22px',
              boxShadow: '0 24px 70px rgba(0,0,0,0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
                  {previewFile.category} • {previewFile.id}
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 900, margin: '3px 0 0', color: '#0F172A', wordBreak: 'break-word' }}>
                  {previewFile.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                style={{ background: '#F1F5F9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#475569' }}
              >
                <X size={18} />
              </button>
            </div>

            {previewFile.category === 'Images' && (previewFile.publicUrl || previewFile.dataUrl) && (
              <img
                src={previewFile.publicUrl || previewFile.dataUrl}
                alt={previewFile.name}
                style={{ width: '100%', maxHeight: '340px', objectFit: 'contain', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}
              />
            )}

            {previewFile.textPreview && (
              <pre
                style={{
                  background: '#0F172A',
                  color: '#E2E8F0',
                  padding: '12px',
                  borderRadius: '10px',
                  fontSize: '11.5px',
                  maxHeight: '220px',
                  overflow: 'auto',
                  margin: 0,
                }}
              >
                {previewFile.textPreview}
              </pre>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', background: '#F8FAFC', padding: '12px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
              <div><strong>Size:</strong> {formatBytes(previewFile.size)}</div>
              <div><strong>Type:</strong> {previewFile.mimeType}</div>
              <div><strong>Uploaded:</strong> {formatDate(previewFile.uploadedAt)}</div>
              <div><strong>Uploaded By:</strong> {previewFile.uploadedBy}</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleDownloadFile(previewFile)}
                style={{ padding: '9px 16px', borderRadius: '8px', background: '#0F766E', color: '#FFFFFF', border: 'none', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
              >
                ⬇️ Download File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
