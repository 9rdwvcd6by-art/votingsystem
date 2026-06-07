import React, { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

function OrgAdminRegister({ onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState('school');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const validateForm = () => {
    if (!email.trim()) return 'Admin email is required';
    if (!password.trim()) return 'Password is required';
    if (password.length < 6) return 'Password must be at least 6 characters';
    if (!orgName.trim()) return 'Organization name is required';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const userCred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;
      const orgId = `org_${Date.now()}_${uid.slice(0, 6)}`;
      
      // Default election configuration (admin will edit later)
      const defaultPositions = [
        { name: 'Position 1', maxSelections: 1, order: 1 }
      ];
      
      await setDoc(doc(db, 'organizations', orgId), {
        name: orgName,
        type: orgType,
        adminEmail: email,
        adminUid: uid,
        status: 'pending',
        electionConfig: { positions: defaultPositions },
        createdAt: new Date().toISOString()
      });
      
      await setDoc(doc(db, 'users', uid), {
        email,
        role: 'org_admin',
        orgId,
        status: 'pending'
      });
      
      const adminSession = {
        uid,
        email,
        role: 'org_admin',
        orgId,
        status: 'pending',
        orgName
      };
      localStorage.setItem('adminSession', JSON.stringify(adminSession));
      setSuccess(true);
      setTimeout(() => {
        window.location.href = '/admin';
      }, 2000);
    } catch (err) {
      let message = err.message;
      if (message.includes('auth/email-already-in-use')) {
        message = 'Email already registered. Please use a different email or login.';
      } else if (message.includes('auth/weak-password')) {
        message = 'Password is too weak. Use at least 6 characters.';
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="login-container">
        <div className="login-card success-card">
          <div className="success-icon">✅</div>
          <h2>Registration Successful!</h2>
          <p>Your organization <strong>{orgName}</strong> has been submitted for approval.</p>
          <p>You will be redirected to the admin panel in a moment.</p>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h2>🏢 Register Organization</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Admin Email *</label>
            <input 
              type="email" 
              placeholder="admin@example.com" 
              value={email} 
              onChange={e => setEmail(e.target.value)} 
              required 
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label>Password (min 6 characters) *</label>
            <input 
              type="password" 
              placeholder="••••••" 
              value={password} 
              onChange={e => setPassword(e.target.value)} 
              required 
              minLength="6"
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label>Organization Name *</label>
            <input 
              type="text" 
              placeholder="e.g., ABC School, Tech Corp" 
              value={orgName} 
              onChange={e => setOrgName(e.target.value)} 
              required 
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label>Organization Type</label>
            <select value={orgType} onChange={e => setOrgType(e.target.value)} disabled={loading}>
              <option value="school">🏫 School / University</option>
              <option value="company">🏢 Company / Corporation</option>
              <option value="chapter">📖 Chapter / Association</option>
            </select>
          </div>

          <button type="submit" disabled={loading} className="submit-btn">
            {loading ? <span className="spinner-small"></span> : 'Submit for Approval'}
          </button>
          {error && <div className="error">{error}</div>}
        </form>
        <button onClick={onBack} className="link-btn" disabled={loading}>← Back to Login</button>
      </div>
    </div>
  );
}

export default OrgAdminRegister;