// App.js
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { auth, db } from './firebase';
import { doc, getDoc, updateDoc, collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import AdminPanel from './components/AdminPanel';
import VoterLogin from './components/VoterLogin';
import VotingPage from './components/VotingPage';
import CandidateDashboard from './components/CandidateDashboard';
import LiveResults from './components/LiveResults';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setUserRole(userDoc.data().role);
          setUser(user);
        }
      } else {
        setUser(null);
        setUserRole(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) return <div className="loading">Loading...</div>;

  return (
    <Router>
      <Routes>
        <Route path="/" element={!user ? <VoterLogin setUser={setUser} /> : <Navigate to={userRole === 'admin' ? '/admin' : userRole === 'candidate' ? '/candidate' : '/vote'} />} />
        <Route path="/admin" element={user && userRole === 'admin' ? <AdminPanel /> : <Navigate to="/" />} />
        <Route path="/vote" element={user && userRole === 'voter' ? <VotingPage user={user} /> : <Navigate to="/" />} />
        <Route path="/candidate" element={user && userRole === 'candidate' ? <CandidateDashboard user={user} /> : <Navigate to="/" />} />
        <Route path="/results" element={<LiveResults />} />
      </Routes>
    </Router>
  );
}

export default App;