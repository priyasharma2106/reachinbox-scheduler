
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent, CSSProperties } from 'react';
import {
  getEmails,
  scheduleEmail,
  googleLogin,
  getCurrentUser,
  logout,
} from './api';

type User = {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
};

type Email = {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  scheduledAt: string;
  sentAt?: string | null;
  status: string;
};

type View = 'SENT' | 'SCHEDULED' | 'COMPOSE';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<View>('SENT');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [recipients, setRecipients] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [startTime, setStartTime] = useState('');
  const [delaySeconds, setDelaySeconds] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(100);
  const [csvCount, setCsvCount] = useState(0);
  const [csvName, setCsvName] = useState('');

  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));

    const params = new URLSearchParams(window.location.search);
    if (params.get('login') === 'failed') {
      setError('Google login failed. Please try again.');
    }
    if (params.has('login')) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    if (user) loadEmails();
  }, [user]);

  async function loadEmails() {
    try {
      setLoading(true);
      const data = await getEmails();
      setEmails(Array.isArray(data) ? data : []);
    } catch (e) {
      setError('Unable to load emails. Check the backend connection.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
      setUser(null);
      setEmails([]);
    } catch {
      setError('Logout failed. Please try again.');
    }
  }

  function handleCSV(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvName(file.name);
    const reader = new FileReader();

    reader.onload = () => {
      const text = String(reader.result || '');
      const found = text.match(
        /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
      ) || [];
      const unique = [...new Set(found.map(x => x.toLowerCase()))];
      setRecipients(unique.join(', '));
      setCsvCount(unique.length);
    };

    reader.readAsText(file);
  }

  async function handleSchedule(e: FormEvent) {
    e.preventDefault();
    setError('');

    const list = [...new Set(
      recipients.split(/[,;\n]+/)
        .map(x => x.trim().toLowerCase())
        .filter(Boolean)
    )];

    if (!list.length) return setError('Enter at least one recipient.');
    if (!subject.trim() || !body.trim() || !startTime)
      return setError('Complete all required fields.');
    if (new Date(startTime).getTime() <= Date.now())
      return setError('Select a future scheduling time.');
    if (!user) return setError('Please sign in first.');

    try {
      setSubmitting(true);

      await scheduleEmail({
        senderEmail: user.email,
        recipients: list,
        subject: subject.trim(),
        body: body.trim(),
        scheduledAt: new Date(startTime).toISOString(),
        delaySeconds: Number(delaySeconds),
        hourlyLimit: Number(hourlyLimit),
      });

      setRecipients('');
      setSubject('');
      setBody('');
      setStartTime('');
      setCsvName('');
      setCsvCount(0);

      await loadEmails();
      setView('SCHEDULED');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not schedule emails.');
    } finally {
      setSubmitting(false);
    }
  }

  const sent = emails.filter(x => x.status === 'SENT');
  const scheduled = emails.filter(
    x => x.status === 'SCHEDULED' || x.status === 'PROCESSING'
  );
  const failed = emails.filter(x => x.status === 'FAILED');

  const currentEmails = view === 'SENT' ? [...sent, ...failed] : scheduled;

  const visibleEmails = currentEmails.filter(x =>
    `${x.recipient} ${x.subject}`.toLowerCase().includes(search.toLowerCase())
  );

  if (authLoading) {
    return <div style={styles.center}>Loading ReachInbox...</div>;
  }

  if (!user) {
    return (
      <div style={styles.loginPage}>
        <div style={styles.loginCard}>
          <div style={styles.logo}>ONB</div>
          <h1>Welcome to ReachInbox</h1>
          <p>Sign in to manage and schedule your email campaigns.</p>
          <button style={styles.greenButton} onClick={googleLogin}>
            Continue with Google
          </button>
          {error && <p style={styles.error}>{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <aside style={styles.sidebar}>
        <div style={styles.logo}>ONB</div>

        <div style={styles.userBox}>
          {user.avatar && <img src={user.avatar} style={styles.avatar} />}
          <div style={{ minWidth: 0 }}>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
        </div>

        <button
          style={styles.composeButton}
          onClick={() => { setError(''); setView('COMPOSE'); }}
        >
          + Compose
        </button>

        <div style={styles.sectionLabel}>CORE</div>

        <button
          style={view === 'SCHEDULED' ? styles.activeNav : styles.nav}
          onClick={() => { setView('SCHEDULED'); setError(''); }}
        >
          ◷ &nbsp; Scheduled <span>{scheduled.length}</span>
        </button>

        <button
          style={view === 'SENT' ? styles.activeNav : styles.nav}
          onClick={() => { setView('SENT'); setError(''); }}
        >
          ➤ &nbsp; Sent <span>{sent.length}</span>
        </button>

        <div style={{ flex: 1 }} />

        <button style={styles.logoutButton} onClick={handleLogout}>
          ↪ Logout
        </button>
      </aside>

      <main style={styles.content}>
        <header style={styles.topbar}>
          <input
            style={styles.search}
            placeholder="⌕  Search emails..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button style={styles.iconButton} onClick={loadEmails}>↻</button>
          <div style={styles.headerProfile}>
            {user.avatar && <img src={user.avatar} style={styles.avatar} />}
            <div>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
          </div>
        </header>

        {view === 'COMPOSE' ? (
          <section style={styles.composeArea}>
            <div style={styles.composeHeader}>
              <button style={styles.backButton} onClick={() => setView('SENT')}>
                ←
              </button>
              <h2>Compose New Email</h2>
              <span style={{ flex: 1 }} />
              <button
                style={styles.greenButton}
                disabled={submitting}
                onClick={() => {
                  const form = document.getElementById('compose-form') as HTMLFormElement;
                  form?.requestSubmit();
                }}
              >
                {submitting ? 'Scheduling...' : 'Schedule'}
              </button>
            </div>

            <form id="compose-form" onSubmit={handleSchedule}>
              <div style={styles.fieldRow}>
                <label>From</label>
                <div style={styles.readonly}>{user.email}</div>
              </div>

              <div style={styles.fieldRow}>
                <label>To</label>
                <input
                  style={styles.lineInput}
                  value={recipients}
                  onChange={e => setRecipients(e.target.value)}
                  placeholder="recipient@example.com (separate multiple with commas)"
                  required
                />
              </div>

              <div style={styles.fieldRow}>
                <label>Subject</label>
                <input
                  style={styles.lineInput}
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="Subject"
                  required
                />
              </div>

              <div style={styles.settingsRow}>
                <label>Delay between emails</label>
                <input
                  type="number"
                  min="1"
                  style={styles.smallInput}
                  value={delaySeconds}
                  onChange={e => setDelaySeconds(Number(e.target.value))}
                />
                <label>Hourly Limit</label>
                <input
                  type="number"
                  min="1"
                  style={styles.smallInput}
                  value={hourlyLimit}
                  onChange={e => setHourlyLimit(Number(e.target.value))}
                />
              </div>

              <div style={styles.fieldRow}>
                <label>Start time</label>
                <input
                  type="datetime-local"
                  style={styles.lineInput}
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                  required
                />
              </div>

              <div style={styles.uploadArea}>
                <label style={styles.uploadLabel}>
                  ↑ Upload CSV / TXT leads
                  <input
                    type="file"
                    accept=".csv,.txt,text/plain,text/csv"
                    onChange={handleCSV}
                    style={{ display: 'none' }}
                  />
                </label>
                {csvName && (
                  <span style={styles.fileInfo}>
                    {csvName} · {csvCount} email addresses detected
                  </span>
                )}
              </div>

              <textarea
                style={styles.messageBody}
                value={body}
                onChange={e => setBody(e.target.value)}
                placeholder="Type your reply..."
                required
              />

              {error && <p style={styles.error}>{error}</p>}

              <div style={styles.composeFooter}>
                <span style={styles.muted}>
                  {recipients.split(/[,;\n]+/).filter(x => x.trim()).length} recipients
                </span>
                <button style={styles.greenButton} type="submit" disabled={submitting}>
                  {submitting ? 'Scheduling...' : 'Schedule Emails'}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section>
            <div style={styles.listHeading}>
              <div>
                <h2>{view === 'SENT' ? 'Sent Emails' : 'Scheduled Emails'}</h2>
                <p style={styles.muted}>
                  {view === 'SENT'
                    ? 'View your sent and failed emails.'
                    : 'Manage your upcoming scheduled emails.'}
                </p>
              </div>
              <button style={styles.greenButton} onClick={() => setView('COMPOSE')}>
                + Compose New Email
              </button>
            </div>

            {error && <p style={styles.error}>{error}</p>}

            {loading ? (
              <div style={styles.empty}>Loading emails...</div>
            ) : visibleEmails.length === 0 ? (
              <div style={styles.empty}>
                <div style={{ fontSize: 30 }}>✉</div>
                <h3>No {view === 'SENT' ? 'sent' : 'scheduled'} emails yet</h3>
                <p>Your email activity will appear here.</p>
                <button style={styles.greenButton} onClick={() => setView('COMPOSE')}>
                  Compose New Email
                </button>
              </div>
            ) : (
              <div style={styles.emailList}>
                {visibleEmails.map(email => (
                  <div key={email.id} style={styles.emailRow}>
                    <div style={styles.recipient}>
                      <strong>To: {email.recipient}</strong>
                      <small>{email.subject}</small>
                    </div>
                    <span style={{
                      ...styles.status,
                      background: email.status === 'SENT' ? '#e5f6ed' :
                        email.status === 'FAILED' ? '#fee2e2' : '#edf0f7',
                      color: email.status === 'SENT' ? '#16834a' :
                        email.status === 'FAILED' ? '#b42318' : '#64718a',
                    }}>
                      {email.status}
                    </span>
                    <div style={styles.preview}>
                      {email.body?.slice(0, 85)}
                    </div>
                    <small style={styles.date}>
                      {new Date(
                        view === 'SENT' && email.sentAt
                          ? email.sentAt
                          : email.scheduledAt
                      ).toLocaleString()}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  app: {
    display: 'flex',
    minHeight: '100vh',
    background: '#fff',
    color: '#273142',
    fontFamily: 'Inter, Arial, sans-serif',
  },
  sidebar: {
    width: 205,
    minWidth: 205,
    background: '#fff',
    borderRight: '1px solid #edf0f0',
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 9,
  },
  logo: { fontSize: 28, fontWeight: 900, letterSpacing: -2, color: '#151515', marginBottom: 10 },
  userBox: {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    background: '#f4f7f6',
    borderRadius: 12,
    padding: 9,
    overflow: 'hidden',
  },
  avatar: { width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' },
  userName: { fontSize: 12 },
  composeButton: {
    border: '1px solid #27bb70',
    color: '#13a65c',
    background: '#fff',
    borderRadius: 25,
    padding: 11,
    marginTop: 5,
    cursor: 'pointer',
    fontWeight: 600,
  },
  sectionLabel: { fontSize: 10, color: '#a0a7ad', marginTop: 18, paddingLeft: 12 },
  nav: {
    border: 0,
    background: '#fff',
    padding: 11,
    textAlign: 'left',
    color: '#657080',
    borderRadius: 9,
    cursor: 'pointer',
  },
  activeNav: {
    border: 0,
    background: '#e5f6ed',
    padding: 11,
    textAlign: 'left',
    color: '#16834a',
    borderRadius: 9,
    cursor: 'pointer',
    fontWeight: 600,
  },
  logoutButton: {
    background: '#fff',
    border: '1px solid #eee',
    borderRadius: 8,
    padding: 10,
    color: '#6b7280',
    cursor: 'pointer',
  },
  content: { flex: 1, minWidth: 0 },
  topbar: {
    height: 76,
    display: 'flex',
    alignItems: 'center',
    gap: 18,
    padding: '0 28px',
    borderBottom: '1px solid #f0f1f3',
  },
  search: {
    flex: 1,
    maxWidth: 650,
    border: 0,
    outline: 0,
    borderRadius: 30,
    padding: '13px 18px',
    background: '#f4f7f6',
  },
  iconButton: {
    border: 0,
    background: '#fff',
    fontSize: 20,
    cursor: 'pointer',
    color: '#82909a',
  },
  headerProfile: { display: 'flex', alignItems: 'center', gap: 9, marginLeft: 'auto' },
  listHeading: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 15,
    padding: '27px 30px',
  },
  greenButton: {
    border: '1px solid #22b86b',
    background: '#fff',
    color: '#13a65c',
    borderRadius: 20,
    padding: '10px 20px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  emailList: { width: '100%' },
  emailRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 15,
    minHeight: 62,
    padding: '12px 28px',
    borderTop: '1px solid #f0f1f3',
    flexWrap: 'wrap',
  },
  recipient: { minWidth: 160, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 },
  preview: { color: '#a0a8b5', fontSize: 12, flex: 1, minWidth: 100 },
  status: { padding: '5px 12px', borderRadius: 20, fontSize: 11 },
  date: { color: '#8b95a1', fontSize: 11 },
  empty: {
    margin: '40px auto',
    padding: 45,
    maxWidth: 430,
    textAlign: 'center',
    color: '#8b95a1',
  },
  composeArea: { padding: '25px 30px', maxWidth: 950 },
  composeHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    borderBottom: '1px solid #eee',
    paddingBottom: 20,
    marginBottom: 12,
  },
  backButton: { border: 0, background: '#fff', cursor: 'pointer', fontSize: 20 },
  fieldRow: {
    display: 'grid',
    gridTemplateColumns: '90px 1fr',
    alignItems: 'center',
    borderBottom: '1px solid #f0f0f0',
    minHeight: 48,
    fontSize: 12,
  },
  readonly: { background: '#f5f7f7', borderRadius: 8, padding: 8, width: 'fit-content' },
  lineInput: { border: 0, outline: 0, padding: 13, width: '100%', minWidth: 0 },
  settingsRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    padding: '14px 0',
    fontSize: 12,
  },
  smallInput: { width: 65, border: '1px solid #e5e7eb', borderRadius: 6, padding: 7 },
  uploadArea: { padding: '16px 0', display: 'flex', gap: 15, flexWrap: 'wrap' },
  uploadLabel: { cursor: 'pointer', color: '#159b5b', fontSize: 13 },
  fileInfo: { color: '#687385', fontSize: 12 },
  messageBody: {
    display: 'block',
    width: '100%',
    minHeight: 230,
    padding: 16,
    border: '1px solid #eee',
    borderRadius: 8,
    outlineColor: '#20b76a',
    resize: 'vertical',
    fontFamily: 'inherit',
  },
  composeFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
  },
  muted: { color: '#9aa2ae', fontSize: 12 },
  error: { color: '#b42318', background: '#fff0f0', padding: 12, borderRadius: 8 },
  center: { padding: 60, textAlign: 'center' },
  loginPage: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    background: '#f7f9f8',
    fontFamily: 'Inter, Arial, sans-serif',
  },
  loginCard: {
    width: 'min(90%, 400px)',
    padding: 35,
    background: '#fff',
    borderRadius: 15,
    boxShadow: '0 5px 30px #0000000a',
    textAlign: 'center',
  },
};
