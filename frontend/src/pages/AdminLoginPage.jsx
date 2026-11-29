import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import MapIcon from '../components/MapIcon';
import '../login.css';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const handleSubmit = async e => {
    e.preventDefault();
    setError(''); setIsSubmitting(true);
    try {
      await api.login(phone.replace(/[\s()-]/g, ''), password);
      navigate('/admin');
    } catch (err) { setError(err.message || 'Unable to log in. Please try again.'); }
    finally { setIsSubmitting(false); }
  };
  return <div className="login-page">
    <main className="login-card">
      <div className="login-brand"><MapIcon name="map" /><span>Idoma Lifeline</span></div>
      <h1>Coordinator login</h1>
      <p className="login-intro">Review community reports and keep local help up to date.</p>
      {error && <p className="login-error" role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="phone">Phone number</label>
        <div className="login-field"><MapIcon name="phone" /><input id="phone" name="phone" type="tel" autoComplete="username" placeholder="+234 801 234 5678" required value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <label htmlFor="password">Access code</label>
        <div className="login-field"><MapIcon name="lock" /><input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></div>
        <button className="login-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Verifying…' : 'Log in'}</button>
      </form>
      <aside className="login-demo"><strong>Prototype demo account</strong><p>Use sample information only.</p><dl><dt>Phone</dt><dd>+2348012345678</dd><dt>Access code</dt><dd>123456</dd></dl></aside>
      <button className="login-back" onClick={() => navigate('/')}>Back to public map</button>
    </main>
  </div>;
}
