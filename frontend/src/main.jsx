
import React, { useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate
} from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ChartNoAxesCombined,
  CircleHelp,
  ClipboardList,
  HeartPulse,
  History,
  House,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  X
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

import { Auth, AuthProvider } from './AuthContext';
import api from './api';
import './style.css';

function Guard({ children }) {
  const { user } = useContext(Auth);
  return user ? children : <Navigate to="/login" replace />;
}

const menu = [
  { to: '/dashboard', label: 'Overview', icon: House },
  { to: '/predict', label: 'New screening', icon: Activity },
  { to: '/history', label: 'My history', icon: History },
  { to: '/profile', label: 'Profile', icon: UserRound },
  { to: '/model', label: 'About the model', icon: CircleHelp }
];

function Shell({ children }) {
  const { user, signOut } = useContext(Auth);
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <div className="layout">
      <aside className={`sidebar ${open ? 'show' : ''}`}>
        <Link to="/dashboard" className="brand">
          <span className="brandIcon"><HeartPulse size={21} /></span>
          <span>
            Gluco<span className="brandTint">Guide</span>
            <small>SCREENING EDUCATION</small>
          </span>
        </Link>

        <div className="navCaption">WORKSPACE</div>

        <nav>
          {menu.map(item => (
            <Link
              key={item.to}
              onClick={() => setOpen(false)}
              className={loc.pathname === item.to ? 'active' : ''}
              to={item.to}
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          ))}

          {user?.role === 'admin' && (
            <Link to="/admin">
              <ShieldCheck size={18} />
              Admin overview
            </Link>
          )}
        </nav>

        <div className="sideBottom">
          <div className="userBadge">
            {(user?.full_name || 'User').slice(0, 1).toUpperCase()}
          </div>

          <div className="userMeta">
            <strong>{user?.full_name}</strong>
            <small>{user?.email}</small>
          </div>

          <button
            className="iconBtn"
            aria-label="Log out"
            onClick={signOut}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="iconBtn mobileMenu"
            aria-label="Open navigation"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>

          <span className="crumb">
            Health workspace <b>/</b>{' '}
            {menu.find(i => i.to === loc.pathname)?.label || 'Admin overview'}
          </span>

          <div className="topStatus">
            <span className="liveDot" />
            Educational tool
          </div>
        </header>

        <div className="content">{children}</div>

        <footer>
          For learning and research screening only · Not a medical diagnosis ·{' '}
          <Link to="/model">Model limitations</Link>
        </footer>
      </main>
    </div>
  );
}

function PageHead({ eyebrow, title, subtitle, action }) {
  return (
    <div className="pageHead">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function ErrorBox({ children }) {
  return children
    ? <div className="errorBox" role="alert">{children}</div>
    : null;
}

function Dashboard() {
  const { user } = useContext(Auth);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard')
      .then(r => setData(r.data))
      .catch(() => setError('Could not load your dashboard. Check that the API is running.'));
  }, []);

  const chart = data
    ? [
        { name: 'Elevated signal', count: data.positive_screening_signals },
        { name: 'Lower signal', count: data.lower_screening_signals }
      ]
    : [];

  return (
    <>
      <PageHead
        eyebrow="YOUR OVERVIEW"
        title={`Welcome back, ${user?.full_name?.split(' ')[0] || 'there'}.`}
        subtitle="A clear view of your educational screening activity."
        action={
          <Link className="button primary" to="/predict">
            <Activity size={17} /> Start screening
          </Link>
        }
      />

      <ErrorBox>{error}</ErrorBox>

      <div className="notice">
        <ShieldCheck size={19} />
        <span>
          <b>Keep this in perspective.</b> Results are educational estimates
          from a limited historical dataset and cannot diagnose diabetes.
        </span>
        <Link to="/model">Learn more <ArrowRight size={14} /></Link>
      </div>

      {!data ? (
        <div className="loading">Loading your real account data…</div>
      ) : (
        <>
          <div className="statGrid">
            <Stat
              icon={ClipboardList}
              label="Total screenings"
              value={data.total_predictions}
              tone="blue"
            />
            <Stat
              icon={ChartNoAxesCombined}
              label="Elevated signals"
              value={data.positive_screening_signals}
              tone="amber"
            />
            <Stat
              icon={Activity}
              label="Lower signals"
              value={data.lower_screening_signals}
              tone="teal"
            />
          </div>

          <div className="twoCols">
            <section className="panel">
              <div className="panelHead">
                <div>
                  <h2>Your screening distribution</h2>
                  <p>Counts from your saved screenings</p>
                </div>
                <span className="tag">YOUR DATA</span>
              </div>

              {data.total_predictions ? (
                <div className="chart">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart
                      data={chart}
                      margin={{ top: 15, right: 8, bottom: 3, left: -18 }}
                    >
                      <CartesianGrid vertical={false} stroke="#edf1f5" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[7, 7, 0, 0]}>
                        {chart.map((x, i) => (
                          <Cell
                            key={x.name}
                            fill={i ? '#2ab7a9' : '#f0a84a'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <Empty
                  title="Your chart will appear here"
                  detail="Complete an educational screening to see your personal activity."
                />
              )}
            </section>

            <section className="panel latest">
              <div className="panelHead">
                <div>
                  <h2>Latest screening</h2>
                  <p>Your most recent saved result</p>
                </div>
                <History size={19} className="muted" />
              </div>

              {data.latest_prediction ? (
                <>
                  <div className="resultLine">
                    <span className={`resultDot ${data.latest_prediction.result}`} />
                    <strong>
                      {data.latest_prediction.result === 'positive'
                        ? 'Elevated screening signal'
                        : 'Lower screening signal'}
                    </strong>
                  </div>
                  <p className="latestDate">
                    {new Date(data.latest_prediction.created_at).toLocaleString()}
                  </p>
                  <Link to="/history" className="textLink">
                    View your history <ArrowRight size={15} />
                  </Link>
                </>
              ) : (
                <Empty
                  title="No screenings yet"
                  detail="Start with the screening form when you’re ready."
                />
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <article className="stat">
      <div className={`statIcon ${tone}`}>
        <Icon size={20} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function Empty({ title, detail }) {
  return (
    <div className="empty">
      <div className="emptyIcon"><Activity size={20} /></div>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

const fields = [
  { key: 'pregnancies', label: 'Pregnancies', help: 'Number of previous pregnancies', step: '1', min: '0', max: '30' },
  { key: 'glucose', label: 'Glucose', help: 'Plasma glucose concentration (mg/dL)', step: 'any', min: '1', max: '500' },
  { key: 'blood_pressure', label: 'Blood pressure', help: 'Diastolic pressure (mm Hg)', step: 'any', min: '1', max: '300' },
  { key: 'skin_thickness', label: 'Skin thickness', help: 'Triceps skinfold (mm)', step: 'any', min: '1', max: '150' },
  { key: 'insulin', label: 'Insulin', help: '2-hour serum insulin (µU/mL)', step: 'any', min: '1', max: '3000' },
  { key: 'bmi', label: 'BMI', help: 'Body mass index (kg/m²)', step: 'any', min: '0.1', max: '100' },
  { key: 'diabetes_pedigree_function', label: 'Pedigree function', help: 'Dataset family-history score', step: 'any', min: '0.01', max: '10' },
  { key: 'age', label: 'Age', help: 'Age in years (18 or older)', step: '1', min: '18', max: '120' }
];

function Predict() {
  const [values, setValues] = useState(
    Object.fromEntries(fields.map(f => [f.key, '']))
  );
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);

    try {
      const body = Object.fromEntries(
        Object.entries(values).map(([k, v]) => [k, Number(v)])
      );

      const r = await api.post('/predictions', body);
      setResult(r.data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === 'string'
          ? detail
          : 'Could not calculate this screening estimate. Check each value and try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="EDUCATIONAL SCREENING"
        title="Enter your measurements"
        subtitle="All eight dataset inputs are required. Use measurements you have; never guess or enter zero for a missing value."
      />

      <div className="notice">
        <ShieldCheck size={19} />
        <span>
          Results from this form are screening estimates for education.
          They do not diagnose a condition or recommend treatment.
        </span>
        <Link to="/model">About the data <ArrowRight size={14} /></Link>
      </div>

      <div className="formWrap">
        <form className="panel screeningForm" onSubmit={submit}>
          <div className="formIntro">
            <div className="formIcon"><Activity size={20} /></div>
            <div>
              <h2>Health measurements</h2>
              <p>
                Values are validated before submission and securely associated
                with your account.
              </p>
            </div>
          </div>

          <div className="fieldGrid">
            {fields.map(f => (
              <label className="field" key={f.key}>
                <span>{f.label}<i>*</i></span>
                <input
                  required
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={values[f.key]}
                  onChange={e => setValues({
                    ...values,
                    [f.key]: e.target.value
                  })}
                  placeholder="Enter value"
                />
                <small>{f.help}</small>
              </label>
            ))}
          </div>

          <ErrorBox>{error}</ErrorBox>

          <div className="formActions">
            <span>
              <ShieldCheck size={15} />
              Your entries appear in your private account history.
            </span>
            <button disabled={busy} className="button primary">
              {busy ? 'Calculating…' : 'Calculate screening estimate'}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>

      {result && (
        <section className="panel resultPanel">
          <div className={`resultBanner ${result.prediction}`}>
            <div className="resultBigIcon"><Activity /></div>
            <div>
              <div className="eyebrow">
                SCREENING OUTPUT · {result.model_version}
              </div>
              <h2>{result.screening_category}</h2>
              <p>Model label: {result.prediction}</p>
            </div>
          </div>

          <p className="disclaimer">{result.disclaimer}</p>
          <p className="muted">{result.probability_note}</p>

          {result.contributing_factors?.length > 0 && (
            <div className="contributionBox">
              <h3>Model input contributions</h3>
              <p>{result.factor_note}</p>

              {result.contributing_factors.map(f => (
                <div className="contributionRow" key={f.feature}>
                  <span>{f.feature.replaceAll('_', ' ')}</span>
                  <b>{f.direction}</b>
                  <small>{Number(f.log_odds_contribution).toFixed(3)}</small>
                </div>
              ))}
            </div>
          )}

          <small>
            Saved {new Date(result.created_at).toLocaleString()} ·{' '}
            <Link to="/history">Open history</Link>
          </small>
        </section>
      )}
    </>
  );
}

function HistoryPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);

  async function load(from = start, to = end, page = offset) {
    setBusy(true);
    setError('');

    try {
      const params = { limit: 50, offset: page };

      if (from) params.start = new Date(`${from}T00:00:00`).toISOString();
      if (to) params.end = new Date(`${to}T23:59:59`).toISOString();

      const r = await api.get('/predictions', { params });
      setData(r.data);
      setOffset(page);
    } catch {
      setError('Could not load prediction history. Check the selected dates and API connection.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load('', '');
  }, []);

  async function remove(id) {
    if (!window.confirm('Delete this screening record from your account?')) return;

    try {
      await api.delete(`/predictions/${id}`);
      await load(
        start,
        end,
        data?.items.length === 1 ? Math.max(0, offset - 50) : offset
      );
    } catch {
      setError('Could not delete that record.');
    }
  }

  return (
    <>
      <PageHead
        eyebrow="PRIVATE ACCOUNT RECORDS"
        title="Screening history"
        subtitle="Your saved educational screening estimates. These records do not show disease progression."
      />

      <ErrorBox>{error}</ErrorBox>

      <section className="panel tablePanel">
        <div className="panelHead">
          <div>
            <h2>Previous screenings</h2>
            <p>{data?.total ?? '…'} saved records in your account</p>
          </div>
          <Link to="/predict" className="button primary">
            New screening <ArrowRight size={16} />
          </Link>
        </div>

        <div className="historyFilters">
          <label className="field">
            <span>From date</span>
            <input
              type="date"
              value={start}
              onChange={e => setStart(e.target.value)}
            />
          </label>

          <label className="field">
            <span>To date</span>
            <input
              type="date"
              value={end}
              onChange={e => setEnd(e.target.value)}
            />
          </label>

          <button
            className="button secondary"
            disabled={busy}
            onClick={() => load(start, end, 0)}
          >
            Apply dates
          </button>

          <button
            className="clearFilter"
            onClick={() => {
              setStart('');
              setEnd('');
              load('', '', 0);
            }}
          >
            Clear
          </button>
        </div>

        {!data ? (
          <div className="loading">Loading history…</div>
        ) : busy ? (
          <div className="loading">Refreshing records…</div>
        ) : data.items.length === 0 ? (
          <Empty
            title="Nothing here yet"
            detail="No saved screening records match this date range."
          />
        ) : (
          <>
            <div className="tableScroll">
              <table>
                <thead>
                  <tr>
                    <th>Screening</th>
                    <th>Created</th>
                    <th>Model</th>
                    <th>Details</th>
                    <th></th>
                  </tr>
                </thead>

                <tbody>
                  {data.items.map(x => (
                    <tr key={x.id}>
                      <td>
                        <span className={`pill ${x.result}`}>
                          {x.result === 'positive'
                            ? 'Elevated signal'
                            : 'Lower signal'}
                        </span>
                      </td>
                      <td>{new Date(x.created_at).toLocaleString()}</td>
                      <td>{x.model_version}</td>
                      <td>
                        <details className="recordDetails">
                          <summary>
                            View {Object.keys(x.measurements).length} inputs
                          </summary>
                          <dl>
                            {Object.entries(x.measurements).map(([k, v]) => (
                              <div key={k}>
                                <dt>{k.replaceAll('_', ' ')}</dt>
                                <dd>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      </td>
                      <td>
                        <button
                          className="smallDanger"
                          onClick={() => remove(x.id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>
                Showing {offset + 1}–
                {Math.min(offset + data.items.length, data.total)} of {data.total}
              </span>

              <div>
                <button
                  className="button secondary"
                  disabled={busy || offset === 0}
                  onClick={() => load(start, end, Math.max(0, offset - 50))}
                >
                  Previous
                </button>

                <button
                  className="button secondary"
                  disabled={busy || offset + 50 >= data.total}
                  onClick={() => load(start, end, offset + 50)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function Profile() {
  const { user, updateUser } = useContext(Auth);
  const [name, setName] = useState(user?.full_name || '');
  const [note, setNote] = useState('');

  async function save(e) {
    e.preventDefault();

    try {
      const { data } = await api.patch('/profile', { full_name: name });
      updateUser({ ...user, ...data });
      setNote('Your profile was updated.');
    } catch {
      setNote('Could not update profile.');
    }
  }

  return (
    <>
      <PageHead
        eyebrow="ACCOUNT SETTINGS"
        title="Your profile"
        subtitle="Manage the basic account information used by this application."
      />

      <section className="panel profilePanel">
        <form onSubmit={save}>
          <label className="field">
            <span>Full name</span>
            <input
              required
              minLength="2"
              maxLength="120"
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Email address</span>
            <input disabled value={user?.email || ''} />
            <small>Email address changes are not available in this version.</small>
          </label>

          {note && <p className="successText" role="status">{note}</p>}

          <button className="button primary">Save profile</button>
        </form>
      </section>
    </>
  );
}

function ModelInfo() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/model')
      .then(r => setInfo(r.data))
      .catch(() => setError('Model information is not available.'));
  }, []);

  const metrics = info?.evaluation?.holdout;

  return (
    <>
      <PageHead
        eyebrow="TRANSPARENCY & LIMITATIONS"
        title="About this model"
        subtitle="Understand the dataset, evaluation approach, and limits of these educational estimates."
      />

      <ErrorBox>{error}</ErrorBox>

      {info && (
        <section className="panel modelPanel">
          <div className="panelHead">
            <div>
              <h2>
                {info.model_name?.replaceAll('_', ' ')} · {info.model_version}
              </h2>
              <p>Fitted preprocessing and classifier pipeline</p>
            </div>
            <span className="tag">UNCALIBRATED</span>
          </div>

          <p>
            The training pipeline compares four classifiers using stratified
            five-fold cross-validation, then evaluates its selected model on
            a separate stratified holdout set. Missing-value imputation is
            fitted inside each training fold.
          </p>

          <p>
            <b>Data:</b> Pima Indians Diabetes Database (768 historical
            records; eight measurements). Zero-coded unavailable measurements
            are imputed during training.
          </p>

          <div className="metricGrid">
            {metrics && Object.entries({
              Accuracy: metrics.accuracy,
              Precision: metrics.precision,
              Sensitivity: metrics.recall_sensitivity,
              Specificity: metrics.specificity,
              'ROC-AUC': metrics.roc_auc
            }).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{Number(v).toFixed(3)}</b>
              </div>
            ))}
          </div>

          <div className="warning">
            <b>Limitations.</b> This small historical cohort is restricted to
            women of Pima heritage and does not represent other populations
            or current clinical practice. Its outputs are not diagnoses;
            its raw scores are not validated or calibrated clinical
            probabilities. Consult a qualified health professional about
            health concerns.
          </div>

          <h3>Inputs expected</h3>

          <div className="chipList">
            {info.features.map(f => (
              <span key={f}>{f.replaceAll('_', ' ')}</span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Admin() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/overview')
      .then(r => setData(r.data))
      .catch(() => setError('Admin access is required or the overview is unavailable.'));
  }, []);

  const m = data?.evaluation?.holdout;

  const metrics = m
    ? Object.entries({
        Accuracy: m.accuracy,
        Precision: m.precision,
        Sensitivity: m.recall_sensitivity,
        Specificity: m.specificity,
        'ROC-AUC': m.roc_auc
      }).map(([name, value]) => ({ name, value: Number(value) }))
    : [];

  return (
    <>
      <PageHead
        eyebrow="ADMINISTRATION"
        title="Application overview"
        subtitle="Aggregate application and model information. Individual screening records are not included."
      />

      <ErrorBox>{error}</ErrorBox>

      {data && (
        <>
          <div className="statGrid">
            <Stat
              icon={UserRound}
              label="Accounts"
              value={data.user_count}
              tone="blue"
            />
            <Stat
              icon={ClipboardList}
              label="Saved screenings"
              value={data.prediction_count}
              tone="teal"
            />
            <Stat
              icon={Activity}
              label="Active model"
              value={data.model_name}
              tone="amber"
            />
          </div>

          <section className="panel modelPanel">
            <div className="panelHead">
              <div>
                <h2>Current model evaluation</h2>
                <p>{data.model_version} · held-out benchmark split</p>
              </div>
              <Link className="textLink" to="/model">
                Method and limitations <ArrowRight size={14} />
              </Link>
            </div>

            {m ? (
              <>
                <div className="metricGrid">
                  {metrics.map(({ name, value }) => (
                    <div key={name}>
                      <span>{name}</span>
                      <b>{value.toFixed(3)}</b>
                    </div>
                  ))}
                </div>

                <div className="chart">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                      data={metrics}
                      margin={{ top: 10, right: 10, bottom: 5, left: -15 }}
                    >
                      <CartesianGrid vertical={false} stroke="#edf1f5" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 1]} axisLine={false} tickLine={false} />
                      <Tooltip formatter={value => Number(value).toFixed(3)} />
                      <Bar
                        dataKey="value"
                        fill="#4d78dc"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <Empty
                title="Evaluation report unavailable"
                detail="Train and evaluate the documented model to populate metrics."
              />
            )}

            <p>
              These are benchmark results from one held-out split, not clinical
              validation. No individual health records are shown on this page.
            </p>

            <div className="tag">DATABASE · {data.database_status}</div>
          </section>
        </>
      )}
    </>
  );
}

function AuthPage({ mode }) {
  const { user, signIn } = useContext(Auth);
  const nav = useNavigate();
  const isRegister = mode === 'register';

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: ''
  });

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);

    try {
      // Registration requires a name; login accepts only email and password.
      const payload = isRegister
        ? form
        : {
            email: form.email,
            password: form.password
          };

      const { data } = await api.post(
        isRegister ? '/auth/register' : '/auth/login',
        payload
      );

      signIn(data);
      nav('/dashboard');
    } catch (err) {
      const d = err.response?.data?.detail;

      if (typeof d === 'string') {
        setError(d);
      } else if (Array.isArray(d)) {
        setError(d.map(item => item.msg).join(', '));
      } else {
        setError('Please check the information and try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="authPage">
      <Link className="brand authBrand" to="/">
        <span className="brandIcon"><HeartPulse size={21} /></span>
        <span>
          Gluco<span className="brandTint">Guide</span>
          <small>SCREENING EDUCATION</small>
        </span>
      </Link>

      <section className="authCard">
        <div className="authMark"><HeartPulse size={22} /></div>
        <div className="eyebrow">YOUR HEALTH LEARNING SPACE</div>

        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>

        <p>
          {isRegister
            ? 'Keep your educational screening history in one private account.'
            : 'Sign in to continue to your screening workspace.'}
        </p>

        <form onSubmit={submit}>
          {isRegister && (
            <label className="field">
              <span>Full name</span>
              <input
                required
                minLength="2"
                maxLength="120"
                value={form.full_name}
                onChange={e => setForm({
                  ...form,
                  full_name: e.target.value
                })}
                autoComplete="name"
              />
            </label>
          )}

          <label className="field">
            <span>Email address</span>
            <input
              required
              type="email"
              value={form.email}
              onChange={e => setForm({
                ...form,
                email: e.target.value
              })}
              autoComplete="email"
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              required
              minLength={isRegister ? 8 : 1}
              type="password"
              value={form.password}
              onChange={e => setForm({
                ...form,
                password: e.target.value
              })}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
            />

            {isRegister && <small>Use at least 8 characters.</small>}
          </label>

          <ErrorBox>{error}</ErrorBox>

          <button
            disabled={busy}
            className="button primary full"
          >
            {busy
              ? 'Please wait…'
              : isRegister
                ? 'Create account'
                : 'Sign in'}
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="authSwitch">
          {isRegister
            ? 'Already have an account?'
            : 'New to GlucoGuide?'}{' '}
          <Link to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </div>
      </section>

      <p className="authLegal">
        <ShieldCheck size={14} />
        For educational screening only · Not a medical diagnosis
      </p>
    </main>
  );
}

function Landing() {
  const { user } = useContext(Auth);

  return (
    <main className="landing">
      <nav className="landingNav">
        <Link className="brand" to="/">
          <span className="brandIcon"><HeartPulse size={21} /></span>
          <span>
            Gluco<span className="brandTint">Guide</span>
            <small>SCREENING EDUCATION</small>
          </span>
        </Link>

        <div>
          <Link to="/model">About the model</Link>

          {user ? (
            <Link className="button primary" to="/dashboard">
              Open workspace <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link className="button primary" to="/register">
                Get started <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>
      </nav>

      <section className="hero">
        <div>
          <div className="eyebrow">
            <span className="liveDot" /> A learning-first screening tool
          </div>

          <h1>
            Make health data<br />
            <em>easier to understand.</em>
          </h1>

          <p>
            Explore an educational diabetes screening estimate using a
            documented machine-learning benchmark. Keep your own results
            and learn how the model works.
          </p>

          <div className="heroActions">
            <Link
              className="button primary"
              to={user ? '/predict' : '/register'}
            >
              Try the screening form <ArrowRight size={17} />
            </Link>
            <Link className="button secondary" to="/model">
              Explore the model
            </Link>
          </div>

          <div className="heroFoot">
            <ShieldCheck size={17} />
            Built for education. Never a diagnosis.
          </div>
        </div>

        <div className="heroArt">
          <div className="artGlow" />

          <div className="artCard artTop">
            <div className="artIcon"><Activity /></div>
            <span>SCREENING EDUCATION</span>
            <b>Understand your inputs</b>
            <small>Learn what a benchmark model can show.</small>
          </div>

          <div className="artCard artMain">
            <div className="pulseCircle"><HeartPulse size={35} /></div>
            <div className="artBars">
              <i /><i /><i /><i /><i /><i /><i />
            </div>
            <div className="artLine">
              <span>MODEL INSIGHT</span>
              <span>Learn · Explore · Reflect</span>
            </div>
          </div>

          <div className="artCard artFloat">
            <span className="miniCheck"><ShieldCheck size={15} /></span>
            <div>
              <b>Your data, your account</b>
              <small>Personal history stays private</small>
            </div>
          </div>
        </div>
      </section>

      <section className="landingFeatures">
        <div>
          <span className="featureIcon blue"><Activity /></span>
          <h3>Thoughtful screening</h3>
          <p>
            Enter the measurements used by the documented benchmark, with
            clear context for every input.
          </p>
        </div>

        <div>
          <span className="featureIcon teal"><ChartNoAxesCombined /></span>
          <h3>Your actual activity</h3>
          <p>
            View personal history and counts from your saved screening records.
          </p>
        </div>

        <div>
          <span className="featureIcon violet"><CircleHelp /></span>
          <h3>Transparent limitations</h3>
          <p>
            Explore the dataset, measured model metrics, and reasons results
            need professional context.
          </p>
        </div>
      </section>

      <footer className="landingFooter">
        GlucoGuide is an educational research project. Screening outputs are
        not diagnoses. <Link to="/privacy">Privacy & data handling</Link>
      </footer>
    </main>
  );
}

function Privacy() {
  return (
    <main className="authPage">
      <Link className="brand authBrand" to="/">
        <span className="brandIcon"><HeartPulse size={21} /></span>
        <span>
          Gluco<span className="brandTint">Guide</span>
          <small>SCREENING EDUCATION</small>
        </span>
      </Link>

      <article className="panel privacyPanel">
        <div className="eyebrow">PRIVACY & DATA HANDLING</div>
        <h1>Use this demo with care</h1>

        <p>
          This educational project stores account details and the measurements
          submitted with each screening so signed-in users can review their
          own history. The application is not approved for real clinical data
          or care decisions.
        </p>

        <h2>What the application stores</h2>
        <p>
          Registration stores your name, email, and a one-way Argon2 password
          hash. A screening stores the eight submitted measurements, model
          output, model version, timestamp, and account owner. Audit entries
          record account actions without including measurement values.
        </p>

        <h2>Your account and records</h2>
        <p>
          Prediction history is restricted to its owner. You can delete
          individual prediction records from the history page. Account
          deletion and automated retention controls are not implemented
          in this version.
        </p>

        <h2>Security and responsible use</h2>
        <p>
          Use only non-identifying sample information in this academic demo.
          Production use requires HTTPS, a secure deployment secret, access
          reviews, a privacy impact assessment, retention controls, and review
          of applicable Kenya Data Protection Act obligations. Do not use
          model results to diagnose or treat a health condition.
        </p>

        <Link className="button secondary" to="/">
          Return to home
        </Link>
      </article>

      <p className="authLegal">
        <ShieldCheck size={14} />
        Educational screening only · Not a medical diagnosis
      </p>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/model" element={<ModelInfo />} />

          <Route
            path="*"
            element={
              <Guard>
                <Shell>
                  <Routes>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/predict" element={<Predict />} />
                    <Route path="/history" element={<HistoryPage />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/model" element={<ModelInfo />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </Shell>
              </Guard>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

const rootElement = document.getElementById('root');

if (rootElement) {
  createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

export default App;