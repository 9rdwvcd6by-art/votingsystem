import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { auth, db } from './firebase';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import VoterLogin from './components/VoterLogin';
import VotingPage from './components/VotingPage';
import AdminPanel from './components/AdminPanel';
import SuperAdminPanel from './components/SuperAdminPanel';
import OrgAdminRegister from './components/OrgAdminRegister';
import LiveResults from './components/LiveResults';

function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check local sessions first
    const voterSession = localStorage.getItem('voterSession');
    if (voterSession) {
      const data = JSON.parse(voterSession);
      setUser(data);
      setRole('voter');
      setLoading(false);
      return;
    }
    const adminSession = localStorage.getItem('adminSession');
    if (adminSession) {
      const data = JSON.parse(adminSession);
      setUser(data);
      setRole('org_admin');
      setLoading(false);
      return;
    }
    const superSession = localStorage.getItem('superAdminSession');
    if (superSession) {
      setUser(JSON.parse(superSession));
      setRole('super_admin');
      setLoading(false);
      return;
    }

    // Firebase Auth listener
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          const roleData = userDoc.data();
          if (roleData.role === 'super_admin') {
            setRole('super_admin');
            setUser(firebaseUser);
            localStorage.setItem('superAdminSession', JSON.stringify({ uid: firebaseUser.uid, email: firebaseUser.email }));
          } else if (roleData.role === 'org_admin' && roleData.status === 'approved') {
            setRole('org_admin');
            setUser({ ...firebaseUser, orgId: roleData.orgId });
            localStorage.setItem('adminSession', JSON.stringify({ uid: firebaseUser.uid, email: firebaseUser.email, orgId: roleData.orgId }));
          }
        }
      } else {
        setUser(null);
        setRole(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) return <div className="loading">Loading...</div>;

  if (!user) {
    return <VoterLogin setUser={setUser} setRole={setRole} />;
  }

  if (role === 'voter') return <VotingPage user={user} />;
  if (role === 'org_admin') return <AdminPanel user={user} />;
  if (role === 'super_admin') return <SuperAdminPanel />;
  return <Navigate to="/" />;
}

export default App;