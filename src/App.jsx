import { useEffect, useState } from 'react';
import Login from './components/Login';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';
const WEBSITE_URL = import.meta.env.VITE_WEBSITE_URL || 'http://localhost:3005';
const SERVICES_API = `${API_BASE}/services`;
const ENQUIRIES_API = `${API_BASE}/enquiries`;
const ME_API = `${API_BASE}/admin/me`;
const LOGOUT_API = `${API_BASE}/admin/logout`;

const EMPTY_FORM = {
  title: '',
  category: 'Product',
  icon: 'box',
  description: '',
  linkText: 'Get in Touch',
  linkUrl: '#contact',
};

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('synvaan_admin_token') || '');
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem('synvaan_admin_token')));
  const [activeTab, setActiveTab] = useState('services');
  const [items, setItems] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const authHeaders = (extra = {}) => ({
    ...extra,
    Authorization: `Bearer ${token}`,
  });

  const handleLogout = async () => {
    try {
      await fetch(LOGOUT_API, { method: 'POST', headers: authHeaders() });
    } catch (_) {
      // ignore
    }
    localStorage.removeItem('synvaan_admin_token');
    setToken('');
  };

  const fetchAll = async (currentToken = token) => {
    if (!currentToken) return;
    try {
      setError('');
      const [svcRes, enqRes] = await Promise.all([
        fetch(SERVICES_API),
        fetch(ENQUIRIES_API, { headers: { Authorization: `Bearer ${currentToken}` } }),
      ]);

      if (enqRes.status === 401) {
        localStorage.removeItem('synvaan_admin_token');
        setToken('');
        return;
      }

      if (!svcRes.ok) throw new Error('Failed to load services');
      const svcData = await svcRes.json();
      setItems(svcData);

      if (enqRes.ok) {
        const enqData = await enqRes.json();
        setEnquiries(enqData);
      }
    } catch (err) {
      setError('Cannot connect to backend API at http://localhost:5001. Make sure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }

    fetch(ME_API, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (!res.ok) throw new Error('Invalid session');
        return res.json();
      })
      .then(() => {
        setAuthChecking(false);
        fetchAll(token);
      })
      .catch(() => {
        localStorage.removeItem('synvaan_admin_token');
        setToken('');
        setAuthChecking(false);
      });
  }, [token]);

  const handleLoginSuccess = (newToken) => {
    localStorage.setItem('synvaan_admin_token', newToken);
    setToken(newToken);
  };

  if (authChecking) {
    return (
      <div className="login-page">
        <div className="card">Checking session...</div>
      </div>
    );
  }

  if (!token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) return;

    setSaving(true);
    setError('');

    try {
      const url = editingId ? `${SERVICES_API}/${editingId}` : SERVICES_API;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(form),
      });

      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error('Failed to save');

      await fetchAll();
      showToast(editingId ? 'Updated successfully!' : 'Added successfully!');
      setForm(EMPTY_FORM);
      setEditingId(null);
    } catch (err) {
      setError('Error saving item. Please check backend connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category || 'Service',
      icon: item.icon || 'sparkles',
      description: item.description,
      linkText: item.linkText || 'Get in Touch',
      linkUrl: item.linkUrl || '#contact',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteService = async (id, title) => {
    if (!window.confirm(`Delete "${title}"?`)) return;

    try {
      const res = await fetch(`${SERVICES_API}/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to delete');
      await fetchAll();
      if (editingId === id) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      showToast('Deleted successfully!');
    } catch (err) {
      setError('Error deleting item.');
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      const res = await fetch(`${ENQUIRIES_API}/${id}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      await fetchAll();
      showToast(`Status updated to ${status}`);
    } catch (err) {
      setError('Error updating enquiry status.');
    }
  };

  const handleDeleteEnquiry = async (id, name) => {
    if (!window.confirm(`Delete enquiry from "${name}"?`)) return;
    try {
      const res = await fetch(`${ENQUIRIES_API}/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to delete');
      await fetchAll();
      showToast('Enquiry deleted!');
    } catch (err) {
      setError('Error deleting enquiry.');
    }
  };

  const productsCount = items.filter((i) => i.category === 'Product').length;
  const newEnquiriesCount = enquiries.filter((e) => e.status === 'New').length;

  return (
    <div>
      <header className="admin-header">
        <div className="admin-brand">
          <span className="admin-brand-badge">SYNVAAN</span>
          <h1>Admin Dashboard</h1>
        </div>

        <div className="admin-tabs">
          <button
            type="button"
            className={`admin-tab ${activeTab === 'services' ? 'active' : ''}`}
            onClick={() => setActiveTab('services')}
          >
            Products &amp; Services
            <span className="tab-count">{items.length}</span>
          </button>
          <button
            type="button"
            className={`admin-tab ${activeTab === 'enquiries' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('enquiries');
              fetchAll();
            }}
          >
            Enquiries
            <span className="tab-count">{enquiries.length}</span>
          </button>
        </div>

        <div className="admin-header-actions">
          <a
            className="btn-outline-link"
            href={`${WEBSITE_URL}/#services`}
            target="_blank"
            rel="noreferrer"
          >
            View Live Website ↗
          </a>
          <button type="button" className="btn-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="admin-container">
        {error && <div className="error-banner">{error}</div>}

        <div className="stats-row">
          <div className="stat-box">
            <span>Products</span>
            <strong>{productsCount}</strong>
          </div>
          <div className="stat-box">
            <span>Services</span>
            <strong>{items.length - productsCount}</strong>
          </div>
          <div className="stat-box">
            <span>Enquiries ({newEnquiriesCount} New)</span>
            <strong>{enquiries.length}</strong>
          </div>
        </div>

        {activeTab === 'services' ? (
          <div className="admin-grid">
            <div className="card">
              <h2>{editingId ? 'Edit Product / Service' : 'Add New Product / Service'}</h2>
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label>Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Inventory Management"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Type</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      <option value="Product">Product</option>
                      <option value="Service">Service</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Icon</label>
                    <select
                      value={form.icon}
                      onChange={(e) => setForm({ ...form, icon: e.target.value })}
                    >
                      <option value="box">Box / Inventory</option>
                      <option value="file">Document / DocSmart</option>
                      <option value="code">Code / Web &amp; App</option>
                      <option value="sparkles">Sparkles</option>
                      <option value="users">Users / Team</option>
                      <option value="leaf">Growth / Leaf</option>
                      <option value="shield">Shield / Security</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Description</label>
                  <textarea
                    rows="4"
                    placeholder="Describe this product or service..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    required
                  />
                </div>

                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving
                    ? 'Saving...'
                    : editingId
                    ? 'Update Item'
                    : '+ Add Product / Service'}
                </button>

                {editingId && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditingId(null);
                      setForm(EMPTY_FORM);
                    }}
                  >
                    Cancel Edit
                  </button>
                )}
              </form>
            </div>

            <div className="items-list">
              {loading ? (
                <div className="card">Loading products &amp; services...</div>
              ) : items.length === 0 ? (
                <div className="card">No items yet. Add your first product or service!</div>
              ) : (
                items.map((item, idx) => (
                  <div className="item-card" key={item.id}>
                    <div>
                      <div className="item-meta">
                        <span className="item-index">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`badge ${
                            item.category === 'Product' ? 'badge-product' : 'badge-service'
                          }`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                    <div className="item-actions">
                      <button
                        type="button"
                        className="btn-edit"
                        onClick={() => handleEdit(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-delete"
                        onClick={() => handleDeleteService(item.id, item.title)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="items-list">
            {enquiries.length === 0 ? (
              <div className="card">
                Abhi tak koi enquiry nahi aayi hai. Jab koi website par &ldquo;Get in Touch&rdquo;
                form submit karega, woh yahan dikhega!
              </div>
            ) : (
              enquiries.map((enq) => (
                <div className="enquiry-card" key={enq.id}>
                  <div style={{ flex: 1 }}>
                    <div className="enquiry-header">
                      <span className="enquiry-name">{enq.name}</span>
                      <a className="enquiry-email" href={`mailto:${enq.email}`}>
                        {enq.email}
                      </a>
                      <span className="enquiry-service-badge">{enq.service}</span>
                    </div>
                    {enq.description && (
                      <p className="enquiry-desc">{enq.description}</p>
                    )}
                    <span className="enquiry-date">
                      {new Date(enq.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="item-actions" style={{ alignItems: 'center' }}>
                    <select
                      className="status-select"
                      value={enq.status || 'New'}
                      onChange={(e) => handleStatusChange(enq.id, e.target.value)}
                    >
                      <option value="New">New</option>
                      <option value="Contacted">Contacted</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <button
                      type="button"
                      className="btn-delete"
                      onClick={() => handleDeleteEnquiry(enq.id, enq.name)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
