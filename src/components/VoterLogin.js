import React, { useState } from 'react';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../firebase';
import OrgAdminRegister from './OrgAdminRegister';

function VoterLogin({ setUser, setRole }) {
  const [mode, setMode] = useState('voter'); // 'voter', 'adminLogin', 'adminRegister'
  const [orgInput, setOrgInput] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [orgData, setOrgData] = useState(null);

  // Helper to find organization by name or ID
  const findOrganization = async (input) => {
    // Try as document ID first (org_...)
    const orgDocRef = doc(db, 'organizations', input);
    const orgDoc = await getDoc(orgDocRef);
    if (orgDoc.exists()) {
      return { id: orgDoc.id, ...orgDoc.data() };
    }
    // Then try by name field
    const nameQuery = query(collection(db, 'organizations'), where('name', '==', input));
    const nameSnap = await getDocs(nameQuery);
    if (!nameSnap.empty) {
      const doc = nameSnap.docs[0];
      return { id: doc.id, ...doc.data() };
    }
    return null;
  };

  const handleVoterLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      // First find organization
      const org = await findOrganization(orgInput);
      if (!org) throw new Error('Organization not found. Please check the name or ID.');
      if (org.status !== 'approved') throw new Error('Organization not yet approved');
      
      // Find voter in that organization
      const voterQuery = query(
        collection(db, 'voters'),
        where('email', '==', email.toLowerCase()),
        where('orgId', '==', org.id)
      );
      const voterSnap = await getDocs(voterQuery);
      if (voterSnap.empty) throw new Error('Email not registered for this organization');
      
      const voter = voterSnap.docs[0].data();
      const session = {
        uid: voterSnap.docs[0].id,
        email: voter.email,
        name: voter.name,
        orgId: org.id,
        orgName: org.name,
        electionConfig: org.electionConfig,
        role: 'voter'
      };
      localStorage.setItem('voterSession', JSON.stringify(session));
      setUser(session);
      setRole('voter');
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;
      const userDoc = await getDoc(doc(db, 'users', uid));
      if (!userDoc.exists() || userDoc.data().role !== 'org_admin') {
        throw new Error('Not an organization admin');
      }
      const orgId = userDoc.data().orgId;
      const orgDoc = await getDoc(doc(db, 'organizations', orgId));
      const adminSession = {
        uid,
        email,
        role: 'org_admin',
        orgId,
        orgName: orgDoc.data().name,
        status: orgDoc.data().status
      };
      localStorage.setItem('adminSession', JSON.stringify(adminSession));
      setUser(adminSession);
      setRole('org_admin');
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  if (mode === 'adminRegister') {
    return <OrgAdminRegister onBack={() => setMode('voter')} />;
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h2>🗳️ Election Voting System</h2>
        <div className="mode-selector">
          <button className={mode === 'voter' ? 'active-mode' : ''} onClick={() => setMode('voter')}>🗳️ I am a Voter</button>
          <button className={mode === 'adminLogin' ? 'active-mode' : ''} onClick={() => setMode('adminLogin')}>🔐 Admin Login</button>
          <button className={mode === 'adminRegister' ? 'active-mode' : ''} onClick={() => setMode('adminRegister')}>🏢 Register Organization</button>
        </div>

        {mode === 'voter' && (
          <form onSubmit={handleVoterLogin}>
            <h3>Voter Login</h3>
            <input
              type="text"
              placeholder="Organization Name or ID (e.g., ABC School or org_17345...)"
              value={orgInput}
              onChange={e => setOrgInput(e.target.value)}
              required
            />
            <input
              type="email"
              placeholder="Your registered email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <button type="submit" disabled={loading}>{loading ? 'Verifying...' : 'Vote Now'}</button>
            {error && <div className="error">{error}</div>}
          </form>
        )}

        {mode === 'adminLogin' && (
          <form onSubmit={handleAdminLogin}>
            <h3>Admin Login</h3>
            <input type="email" placeholder="Admin email" value={email} onChange={e => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
            <button type="submit" disabled={loading}>{loading ? 'Logging in...' : 'Access Admin Panel'}</button>
            {error && <div className="error">{error}</div>}
            <p className="hint">Don't have an admin account? <button type="button" onClick={() => setMode('adminRegister')}>Register your organization</button></p>
          </form>
        )}
      </div>
    </div>
  );
}

export default VoterLogin;