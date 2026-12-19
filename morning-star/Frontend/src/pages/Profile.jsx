import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Profile_style.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import { api, authApi, mediaUrl } from '../Api.jsx';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Masks an email address: wizard@gmail.com → wiz***@gmail.com */
const getMaskedEmail = (email) => {
    if (!email || !email.includes('@')) return email;
    const [name, domain] = email.split('@');
    return `${name.substring(0, 3)}***@${domain}`;
};

// ─── Icons ────────────────────────────────────────────────────────────────────

const MailIcon = () => (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round">
        <rect x="2" y="4" width="22" height="18" rx="3" />
        <path d="M3 7l10 8 10-8" />
    </svg>
);

const GoogleIcon = () => <span className="pf-google-icon">G</span>;

const LockIcon = () => (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 018 0v4" />
    </svg>
);

const UserIcon = () => (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
);

const ScrollIcon = () => (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 4h14v11l-5 5H5z" />
        <path d="M14 20v-5h5" />
    </svg>
);

const PenButton = ({ onClick, title }) => (
    <button type="button" className="pf-pen" onClick={onClick} title={title} aria-label={title}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffb02e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20l4-1 11-11a2.5 2.5 0 00-4-4L4 15l-1 4z" />
            <path d="M13 6l4 4" />
        </svg>
    </button>
);

const IconButton = ({ onClick, title, children }) => (
    <button type="button" className="pf-pen" onClick={onClick} title={title} aria-label={title}>
        {children}
    </button>
);

/** Down-arrow-into-tray icon (SVG: emoji glyphs aren't in the site font). */
const IconDownload = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 20h16" />
    </svg>
);

/** File name for a character download: its name without characters file systems dislike. */
const characterFileName = (name, ext) => `${(name || 'character').replace(/[\\/:*?"<>|]+/g, '').trim() || 'character'}.${ext}`;

/** Saves a Blob as a file download. */
const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
};

/** Fetches an image and returns it as a data: URL (null if it can't be loaded). */
const imageAsDataUrl = async (src) => {
    if (!src) return null;
    try {
        const res = await fetch(mediaUrl(src));
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload  = () => resolve(reader.result);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
};

// ─── Editable info row ────────────────────────────────────────────────────────

const InfoRow = ({ icon, label, value, fallback, editable = true, onSave, onEdit, type = 'text' }) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft]     = useState(value || '');
    const inputRef = useRef(null);

    useEffect(() => {
        if (editing && inputRef.current) inputRef.current.focus();
    }, [editing]);

    const commit = () => {
        if (draft.trim() !== (value || '') && onSave) onSave(draft.trim());
        setEditing(false);
    };

    return (
        <div className="pf-row">
            <div className="pf-row-icon">{icon}</div>
            <div className="pf-row-text">
                <span className="pf-row-label">{label}</span>
                {editing ? (
                    <input
                        ref={inputRef}
                        type={type}
                        className="pf-row-input"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onBlur={commit}
                        onKeyDown={e => {
                            if (e.key === 'Enter') commit();
                            if (e.key === 'Escape') { setDraft(value || ''); setEditing(false); }
                        }}
                    />
                ) : (
                    <span className="pf-row-value">{value || fallback}</span>
                )}
            </div>
            {editable && (
                <PenButton
                    title={label}
                    onClick={onEdit || (() => { setDraft(value || ''); setEditing(true); })}
                />
            )}
        </div>
    );
};

// ─── Modals ───────────────────────────────────────────────────────────────────

const Modal = ({ title, onClose, children }) => (
    <div className="pf-overlay" onClick={onClose}>
        <div className="pf-modal" onClick={e => e.stopPropagation()}>
            <button type="button" className="pf-modal-close" onClick={onClose} aria-label="Close">×</button>
            <h2 className="pf-modal-title">{title}</h2>
            {children}
        </div>
    </div>
);

/** Create room (name only — backend /table/create/ takes just a name). */
const CreateRoomModal = ({ onClose, t }) => {
    const navigate = useNavigate();
    const [name, setName]   = useState('');
    const [busy, setBusy]   = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        if (!name.trim()) return;
        setBusy(true);
        setError('');
        try {
            const res = await authApi.post('/table/create/', { name: name.trim() });
            navigate(`/table/${res.data.code}`);
        } catch {
            setError(t('pfCreateError'));
            setBusy(false);
        }
    };

    return (
        <Modal title={t('pfCreateRoom')} onClose={onClose}>
            <label className="pf-modal-label" htmlFor="room-name">{t('pfRoomName')}</label>
            <input
                id="room-name"
                className="pf-modal-input"
                type="text"
                placeholder="DeadValley"
                value={name}
                autoFocus
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submit()}
            />
            {error && <p className="pf-error">{error}</p>}
            <button type="button" className="pf-btn-big" onClick={submit} disabled={busy || !name.trim()}>
                {busy ? '...' : t('pfCreate')}
            </button>
        </Modal>
    );
};

/** Join a room by its code. */
const ConnectRoomModal = ({ onClose, t }) => {
    const navigate = useNavigate();
    const [code, setCode]   = useState('');
    const [busy, setBusy]   = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        if (!code.trim()) return;
        setBusy(true);
        setError('');
        try {
            const res = await authApi.post('/table/join/', { code: code.trim().toUpperCase() });
            navigate(`/table/${res.data.code}`);
        } catch (err) {
            setError(err.response?.status === 404 ? t('pfJoinNotFound') : t('pfJoinError'));
            setBusy(false);
        }
    };

    return (
        <Modal title={t('pfConnectRoom')} onClose={onClose}>
            <label className="pf-modal-label" htmlFor="room-code">{t('pfRoomCode')}</label>
            <input
                id="room-code"
                className="pf-modal-input pf-code-input"
                type="text"
                placeholder="ABC123"
                value={code}
                autoFocus
                onChange={e => setCode(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && submit()}
            />
            {error && <p className="pf-error">{error}</p>}
            <button type="button" className="pf-btn-big" onClick={submit} disabled={busy || !code.trim()}>
                {busy ? '...' : t('pfConnect')}
            </button>
        </Modal>
    );
};

const DURATION_OPTIONS = [
    { value: '1h',  label: '1 Hour'   },
    { value: '24h', label: '24 Hours' },
    { value: '7d',  label: '7 Days'   },
    { value: '30d', label: '30 Days'  },
];

/** Generates a shareable read-only link for a character. */
const ShareModal = ({ characterId, onClose, t, language }) => {
    const [duration, setDuration]         = useState('24h');
    const [htmlBusy, setHtmlBusy]         = useState(false);
    const [generatedUrl, setGeneratedUrl] = useState(null);
    const [isLoading, setIsLoading]       = useState(false);
    const [copied, setCopied]             = useState(false);
    const [error, setError]               = useState('');

    const handleGenerate = async () => {
        setIsLoading(true);
        setError('');
        try {
            const res = await authApi.post(`/characters/${characterId}/share/`, { permission: 'view', duration });
            setGeneratedUrl(`${window.location.origin}/shared/${res.data.token}`);
        } catch (err) {
            setError('Failed to generate link. Try again.');
            console.error('Share token error:', err);
        } finally {
            setIsLoading(false);
        }
    };

    /** Builds a standalone .html sheet in the browser (spell texts and translations live here). */
    const handleDownloadHtml = async () => {
        setHtmlBusy(true);
        setError('');
        try {
            const [{ data: character }, { buildCharacterHtml }] = await Promise.all([
                authApi.get(`/character-info/${characterId}/`),
                import('../utils/characterHtml.jsx'),
            ]);
            const avatarDataUrl = await imageAsDataUrl(character.avatar);
            const html = buildCharacterHtml(character, { t, language, avatarDataUrl });
            downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), characterFileName(character.name, 'html'));
        } catch (err) {
            console.error('HTML export error:', err);
            setError(t('pfHtmlError'));
        } finally {
            setHtmlBusy(false);
        }
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(generatedUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <Modal title={`🔗 ${t('pfShare')}`} onClose={onClose}>
            <label className="pf-modal-label" htmlFor="share-duration">Link expires in</label>
            <select
                id="share-duration"
                className="pf-modal-input"
                value={duration}
                onChange={e => setDuration(e.target.value)}
            >
                {DURATION_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>

            {generatedUrl && (
                <div className="pf-copy-row">
                    <input type="text" readOnly className="pf-modal-input" value={generatedUrl} />
                    <button type="button" className="pf-btn-outline" onClick={handleCopy}>
                        {copied ? '✓ Copied!' : 'Copy'}
                    </button>
                </div>
            )}
            {error && <p className="pf-error">{error}</p>}

            {!generatedUrl
                ? <button type="button" className="pf-btn-big" onClick={handleGenerate} disabled={isLoading}>
                      {isLoading ? '...' : 'Generate Link'}
                  </button>
                : <button type="button" className="pf-btn-big" onClick={() => setGeneratedUrl(null)}>
                      Generate New
                  </button>}

            <div className="pf-share-or"><span>{t('pfOr')}</span></div>
            <button type="button" className="pf-btn-big pf-btn-html" onClick={handleDownloadHtml} disabled={htmlBusy}>
                {htmlBusy ? '...' : t('pfDownloadHtml')}
            </button>
            <p className="pf-share-hint">{t('pfDownloadHtmlHint')}</p>
        </Modal>
    );
};

/** Sends a password-reset link to the account email. */
const ChangePasswordModal = ({ email, onClose, t }) => {
    const [status, setStatus] = useState('idle'); // idle | sending | sent
    const [error, setError]   = useState('');

    const handleSendLink = async () => {
        setStatus('sending');
        setError('');
        try {
            await api.post('/password-reset/', { email });
            setStatus('sent');
        } catch {
            setError(t('resetLinkError'));
            setStatus('idle');
        }
    };

    return (
        <Modal title={t('arcaneSecurity')} onClose={onClose}>
            <p className="pf-modal-text">
                {status === 'sent' ? t('resetLinkSent') : (
                    <>{t('securityMsg')}<br /><span className="pf-highlight">{getMaskedEmail(email)}</span></>
                )}
            </p>
            {error && <p className="pf-error">{error}</p>}
            {status === 'sent'
                ? <button type="button" className="pf-btn-big" onClick={onClose}>{t('close')}</button>
                : <button type="button" className="pf-btn-big" onClick={handleSendLink} disabled={status === 'sending'}>
                      {t('sendResetLink')}
                  </button>}
        </Modal>
    );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const Profile = () => {
    const { t, language } = useLanguage();
    const navigate        = useNavigate();
    const avatarInputRef  = useRef(null);

    const [user, setUser]                   = useState(null);
    const [masterSessions, setMasterSessions] = useState([]);
    const [joinedSessions, setJoinedSessions] = useState([]);
    const [activeTab, setActiveTab]         = useState('your'); // 'your' | 'joined'
    const [modal, setModal]                 = useState(null);   // 'create' | 'connect' | 'password' | {share: id} | {importError: msg}
    const [importing, setImporting]         = useState(false);
    const importInputRef = useRef(null);

    useEffect(() => {
        authApi.get('/profile/')
            .then(res => setUser(res.data))
            .catch(err => console.error('GET /profile error:', err));
        authApi.get('/table/my/')
            .then(res => {
                setMasterSessions(res.data.master ?? []);
                setJoinedSessions(res.data.joined ?? []);
            })
            .catch(err => console.error('GET /table/my error:', err));
    }, []);

    const patchProfile = (data) =>
        authApi.patch('/profile/', data)
            .then(res => setUser(res.data))
            .catch(err => console.error('PATCH /profile error:', err));

    const handleAvatarUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('avatar', file);
        authApi.patch('/profile/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
            .then(res => setUser(res.data))
            .catch(err => console.error('Avatar upload error:', err));
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('refresh');
        navigate('/');
    };

    const handleCreateCharacter = async () => {
        try {
            const res = await authApi.post('/characters/create/', { name: 'New Character' });
            navigate(`/character-info/${res.data.id}/edit`);
        } catch (error) {
            console.error('Create character error:', error);
        }
    };

    /** Downloads the character as a .json file (the API needs the auth header, so no plain link). */
    const handleExportCharacter = async (e, char) => {
        e.stopPropagation();
        try {
            const res = await authApi.get(`/characters/${char.id}/export/`, { responseType: 'blob' });
            downloadBlob(new Blob([res.data], { type: 'application/json' }), characterFileName(char.name, 'json'));
        } catch (err) {
            console.error('Export character error:', err);
            setModal({ importError: t('pfExportError') });
        }
    };

    /** Creates a new character from an exported .json file, then refreshes the list. */
    const handleImportFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';            // allow picking the same file again
        if (!file) return;
        setImporting(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            await authApi.post('/characters/import/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            const res = await authApi.get('/profile/');
            setUser(res.data);
        } catch (err) {
            console.error('Import character error:', err.response?.data || err);
            const msg = err.response?.data?.error || '';
            setModal({ importError: msg.startsWith('Too many') ? t('pfImportLimit') : t('pfImportBadFile') });
        } finally {
            setImporting(false);
        }
    };

    const handleDeleteSession = async (e, pk) => {
        e.stopPropagation();
        if (!window.confirm(t('pfDeleteTableConfirm'))) return;
        try {
            await authApi.delete(`/table/my/${pk}/`);
            setMasterSessions(prev => prev.filter(s => s.id !== pk));
        } catch (err) {
            console.error(err);
        }
    };

    if (!user) return <div className="pf-page"><Header /><p className="pf-loading">Loading...</p></div>;

    const visibleRooms = activeTab === 'your' ? masterSessions : joinedSessions;

    return (
        <div className={`pf-page ${language === 'uk' ? 'lang-uk' : ''}`}>
            <Header />

            <main className="pf-container">
                <div className="pf-top-grid">
                    {/* Left column */}
                    <div className="pf-left-col">
                        <section className="pf-card">
                            <h2 className="pf-card-title">{t('pfAccount')}</h2>

                            <InfoRow icon={<MailIcon />} label="Email" value={user.email} editable={false} />
                            <InfoRow
                                icon={<GoogleIcon />}
                                label="Google"
                                value={user.google_connected ? t('pfConnected') : ''}
                                fallback={t('pfNotConnected')}
                                editable={false}
                            />
                            <InfoRow
                                icon={<LockIcon />}
                                label={t('pfPassword')}
                                value="••••••••"
                                onEdit={() => setModal('password')}
                            />

                            <button type="button" className="pf-btn-outline pf-center-btn" onClick={handleLogout}>
                                {t('pfSignOut')}
                            </button>
                        </section>

                        <section className="pf-card">
                            <h2 className="pf-card-title">{t('pfProfile')}</h2>

                            <div className="pf-row">
                                <div className="pf-row-icon">
                                    {user.avatar
                                        ? <img className="pf-avatar" src={user.avatar} alt="" onError={e => { e.target.style.display = 'none'; }} />
                                        : <span className="pf-avatar pf-avatar-letter">{user.username?.charAt(0)}</span>}
                                </div>
                                <div className="pf-row-text">
                                    <span className="pf-row-label">{t('pfAvatar')}</span>
                                    <span className="pf-row-value">{t('changePortrait')}</span>
                                </div>
                                <PenButton title={t('changePortrait')} onClick={() => avatarInputRef.current.click()} />
                                <input type="file" accept="image/*" ref={avatarInputRef} hidden onChange={handleAvatarUpload} />
                            </div>

                            <InfoRow
                                icon={<UserIcon />}
                                label={t('pfNickname')}
                                value={user.username}
                                onSave={v => v && patchProfile({ username: v })}
                            />
                            <InfoRow
                                icon={<ScrollIcon />}
                                label={t('pfBio')}
                                value={user.bio}
                                fallback="..."
                                onSave={v => patchProfile({ bio: v })}
                            />
                        </section>
                    </div>

                    {/* Right column: tables */}
                    <section className="pf-card pf-tables-card">
                        <h2 className="pf-card-title">{t('pfTables')}</h2>

                        <div className="pf-tables-box">
                            <div className="pf-tabs" role="tablist">
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'your'}
                                    className={`pf-tab ${activeTab === 'your' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('your')}
                                >
                                    {t('pfYourTables')}
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'joined'}
                                    className={`pf-tab ${activeTab === 'joined' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('joined')}
                                >
                                    {t('pfJoinedTables')}
                                </button>
                            </div>

                            <div className="pf-rooms-list">
                                {visibleRooms.length === 0 && <p className="pf-empty">{t('pfNoTables')}</p>}
                                {visibleRooms.map(room => (
                                    <div
                                        key={room.id}
                                        className="pf-room"
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => navigate(`/table/${room.code}`)}
                                        onKeyDown={e => e.key === 'Enter' && navigate(`/table/${room.code}`)}
                                    >
                                        <span className="pf-room-name">{room.name}</span>
                                        <span className="pf-room-meta">
                                            <span className="pf-room-code">{room.code}</span>
                                            {activeTab === 'your' && (
                                                <IconButton title={t('pfDeleteTable')} onClick={e => handleDeleteSession(e, room.id)}>
                                                    <span className="pf-x">×</span>
                                                </IconButton>
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            className="pf-btn-big pf-tables-btn"
                            onClick={() => setModal(activeTab === 'your' ? 'create' : 'connect')}
                        >
                            {activeTab === 'your' ? t('pfCreateRoom') : t('pfConnectRoom')}
                        </button>
                    </section>
                </div>

                {/* Characters */}
                <section className="pf-card pf-characters-card">
                    <h2 className="pf-card-title">{t('pfCharacters')}</h2>
                    <div className="pf-characters-box">
                        {(user.characters ?? []).map(char => (
                            <div
                                key={char.id}
                                className="pf-char"
                                role="button"
                                tabIndex={0}
                                style={char.avatar ? { backgroundImage: `url(${mediaUrl(char.avatar)})` } : undefined}
                                onClick={() => navigate(`/character-info/${char.id}/edit`)}
                                onKeyDown={e => e.key === 'Enter' && navigate(`/character-info/${char.id}/edit`)}
                            >
                                <span className="pf-char-lvl">{char.level}</span>
                                <div className="pf-char-footer">
                                    <span className="pf-char-text">
                                        <span className="pf-char-name">{char.name}</span>
                                        <span className="pf-char-sub">
                                            {char.race} · {t(char.class_type?.toLowerCase()) === char.class_type?.toLowerCase()
                                                ? char.class_type
                                                : t(char.class_type?.toLowerCase())}
                                        </span>
                                    </span>
                                    <div className="pf-char-actions">
                                        <IconButton title={t('pfExport')} onClick={e => handleExportCharacter(e, char)}>
                                            <IconDownload />
                                        </IconButton>
                                        <IconButton
                                            title={t('pfShare')}
                                            onClick={e => { e.stopPropagation(); setModal({ share: char.id }); }}
                                        >
                                            <span className="pf-share-ico">🔗</span>
                                        </IconButton>
                                    </div>
                                </div>
                            </div>
                        ))}
                        <button type="button" className="pf-char pf-char-new" onClick={handleCreateCharacter}>
                            <span className="pf-char-plus">+</span>
                            <span className="pf-char-new-text">{t('forgeLegend')}</span>
                        </button>
                        <button type="button" className="pf-char pf-char-new" disabled={importing}
                            onClick={() => importInputRef.current?.click()}>
                            <span className="pf-char-plus pf-char-import-ico"><IconDownload /></span>
                            <span className="pf-char-new-text">{importing ? t('pfImporting') : t('pfImport')}</span>
                        </button>
                        <input ref={importInputRef} type="file" accept=".json,application/json" hidden onChange={handleImportFile} />
                    </div>
                </section>
            </main>

            {modal === 'create'   && <CreateRoomModal onClose={() => setModal(null)} t={t} />}
            {modal === 'connect'  && <ConnectRoomModal onClose={() => setModal(null)} t={t} />}
            {modal === 'password' && <ChangePasswordModal email={user.email} onClose={() => setModal(null)} t={t} />}
            {modal?.importError && (
                <Modal title={t('pfImportErrorTitle')} onClose={() => setModal(null)}>
                    <p className="pf-import-msg">{modal.importError}</p>
                    <button type="button" className="pf-btn-outline pf-import-ok" onClick={() => setModal(null)}>OK</button>
                </Modal>
            )}
            {modal?.share && <ShareModal characterId={modal.share} onClose={() => setModal(null)} t={t} language={language} />}

            <Footer />
        </div>
    );
};

export default Profile;
