import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, onSnapshot } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

function CandidateDashboard({ user }) {
  const [myStats, setMyStats] = useState({ votes: 0, rank: 0, totalVoters: 0, percentage: 0 });
  const [allCandidates, setAllCandidates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const allCandidatesSnap = await getDocs(collection(db, 'candidates'));
      const candidatesList = allCandidatesSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        party: doc.data().party,
        votes: doc.data().votes || 0
      })).sort((a, b) => b.votes - a.votes);
      
      setAllCandidates(candidatesList);
      
      // Find current candidate (using name from user)
      const myCandidate = candidatesList.find(c => 
        c.name.toLowerCase() === (user.displayName || user.email?.split('@')[0])?.toLowerCase()
      );
      
      if (myCandidate) {
        const rank = candidatesList.findIndex(c => c.id === myCandidate.id) + 1;
        const totalVotes = candidatesList.reduce((sum, c) => sum + c.votes, 0);
        const percentage = totalVotes > 0 ? ((myCandidate.votes / totalVotes) * 100).toFixed(1) : 0;
        
        setMyStats({
          votes: myCandidate.votes,
          rank: rank,
          totalVoters: totalVotes,
          percentage: percentage
        });
      }
      setLoading(false);
    };

    fetchStats();

    const unsubscribe = onSnapshot(collection(db, 'candidates'), () => {
      fetchStats();
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogout = async () => {
    await signOut(auth);
    localStorage.removeItem('voterSession');
    window.location.href = '/';
  };

  if (loading) return <div className="loading">Loading dashboard...</div>;

  return (
    <div className="candidate-container">
      <div className="candidate-header">
        <h1>Candidate Dashboard</h1>
        <button onClick={handleLogout} className="logout-btn">Logout</button>
      </div>
      
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Your Votes</h3>
          <div className="stat-number">{myStats.votes}</div>
        </div>
        <div className="stat-card">
          <h3>Current Rank</h3>
          <div className="stat-number">#{myStats.rank}</div>
        </div>
        <div className="stat-card">
          <h3>Vote Share</h3>
          <div className="stat-number">{myStats.percentage}%</div>
        </div>
        <div className="stat-card">
          <h3>Total Votes Cast</h3>
          <div className="stat-number">{myStats.totalVoters}</div>
        </div>
      </div>

      <div className="leaderboard">
        <h2>Live Leaderboard</h2>
        <table className="leaderboard-table">
          <thead>
            <tr><th>Rank</th><th>Candidate</th><th>Party</th><th>Votes</th><th>Progress</th></tr>
          </thead>
          <tbody>
            {allCandidates.map((candidate, idx) => {
              const maxVotes = allCandidates[0]?.votes || 1;
              const width = (candidate.votes / maxVotes) * 100;
              return (
                <tr key={candidate.id}>
                  <td>{idx + 1}{idx === 0 && ' 🏆'}</td>
                  <td>{candidate.name}</td>
                  <td>{candidate.party}</td>
                  <td>{candidate.votes}</td>
                  <td><div className="progress-bar"><div className="progress-fill" style={{ width: `${width}%` }}></div></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default CandidateDashboard;
