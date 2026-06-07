import React, { useState, useEffect, useCallback } from 'react';
import { db } from '../firebase';
import { collection, query, where, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';

function VotingPage({ user }) {
  const [candidatesByPosition, setCandidatesByPosition] = useState({});
  const [selected, setSelected] = useState({});
  const [voteCounts, setVoteCounts] = useState({});
  const [hasVoted, setHasVoted] = useState(false);
  const [voteReceipt, setVoteReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [positions, setPositions] = useState([]);
  const [showSummary, setShowSummary] = useState(false);

  const fetchOrgConfig = useCallback(async () => {
    const orgDoc = await getDoc(doc(db, 'organizations', user.orgId));
    if (orgDoc.exists()) {
      const config = orgDoc.data().electionConfig;
      const sortedPositions = config.positions.sort((a, b) => a.order - b.order);
      setPositions(sortedPositions);
      return sortedPositions;
    }
    return [];
  }, [user.orgId]);

  const loadCandidates = useCallback(async (currentPositions) => {
    const q = query(collection(db, 'candidates'), where('orgId', '==', user.orgId));
    const snap = await getDocs(q);
    const grouped = {};
    currentPositions.forEach(p => grouped[p.name] = []);
    snap.forEach(doc => {
      const c = doc.data();
      if (grouped[c.position]) grouped[c.position].push({ id: doc.id, ...c });
    });
    setCandidatesByPosition(grouped);
    const initSelected = {};
    const initCounts = {};
    currentPositions.forEach(p => {
      initSelected[p.name] = [];
      initCounts[p.name] = 0;
    });
    setSelected(initSelected);
    setVoteCounts(initCounts);
  }, [user.orgId]);

  const checkExistingVote = useCallback(async () => {
    const voteDoc = await getDoc(doc(db, 'votes', user.uid));
    if (voteDoc.exists()) {
      setHasVoted(true);
      setVoteReceipt(voteDoc.data());
    }
  }, [user.uid]);

  useEffect(() => {
    const initialize = async () => {
      const currentPositions = await fetchOrgConfig();
      await Promise.all([loadCandidates(currentPositions), checkExistingVote()]);
      setLoading(false);
    };
    initialize();
  }, [fetchOrgConfig, loadCandidates, checkExistingVote]);

  const handleSelect = (position, candidateId) => {
    if (hasVoted) return alert('You have already voted.');
    const current = selected[position];
    const max = positions.find(p => p.name === position).maxSelections;
    if (current.includes(candidateId)) {
      setSelected({ ...selected, [position]: current.filter(id => id !== candidateId) });
      setVoteCounts({ ...voteCounts, [position]: voteCounts[position] - 1 });
    } else if (current.length < max) {
      setSelected({ ...selected, [position]: [...current, candidateId] });
      setVoteCounts({ ...voteCounts, [position]: voteCounts[position] + 1 });
    } else {
      alert(`You can select only ${max} candidate(s) for ${position}`);
    }
  };

  const openSummary = () => {
    for (const pos of positions) {
      if (selected[pos.name].length !== pos.maxSelections) {
        alert(`Please select exactly ${pos.maxSelections} candidate(s) for ${pos.name}`);
        return;
      }
    }
    setShowSummary(true);
  };

  const confirmSubmit = async () => {
    setShowSummary(false);
    try {
      const voteRef = doc(db, 'votes', user.uid);
      const existing = await getDoc(voteRef);
      if (existing.exists()) return alert('You already voted.');
      // update candidate vote counts
      for (const pos of positions) {
        for (const candId of selected[pos.name]) {
          const candRef = doc(db, 'candidates', candId);
          const candSnap = await getDoc(candRef);
          if (candSnap.exists()) {
            await setDoc(candRef, { votes: (candSnap.data().votes || 0) + 1 }, { merge: true });
          }
        }
      }
      await setDoc(voteRef, {
        orgId: user.orgId,
        userId: user.uid,
        userName: user.name,
        votes: selected,
        timestamp: new Date().toISOString()
      });
      setHasVoted(true);
      setVoteReceipt({ votes: selected, timestamp: new Date() });
      alert('✅ Vote recorded!');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('voterSession');
    window.location.href = '/';
  };

  if (loading) return <div className="loading">Loading positions...</div>;

  if (hasVoted && voteReceipt) {
    return (
      <div className="receipt-card">
        <h2>Thank you, {user.name}!</h2>
        {Object.entries(voteReceipt.votes).map(([pos, candIds]) => (
          <div key={pos}>
            <h3>{pos}</h3>
            {candIds.map(id => {
              const cand = candidatesByPosition[pos]?.find(c => c.id === id);
              return <p key={id}>{cand?.name} ({cand?.party})</p>;
            })}
          </div>
        ))}
        <div className="action-buttons" style={{ marginTop: '20px' }}>
          <button onClick={handleLogout} className="logout-btn">Logout</button>
          <button onClick={() => window.location.href = '/results'} className="live-results-btn">View Live Results</button>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <h2>🗳️ Vote – {user.orgName}</h2>
      {positions.map(pos => (
        <div key={pos.name} className="position-section">
          <h3>{pos.name} (select {pos.maxSelections})</h3>
          <div className="candidates-grid">
            {candidatesByPosition[pos.name]?.map(c => (
              <div key={c.id} className={`candidate-card ${selected[pos.name].includes(c.id) ? 'selected' : ''}`}
                   onClick={() => handleSelect(pos.name, c.id)}>
                <div className="candidate-symbol">{c.symbol}</div>
                <h4>{c.name}</h4>
                <p>{c.party}</p>
              </div>
            ))}
          </div>
          <p>Selected: {voteCounts[pos.name]} / {pos.maxSelections}</p>
        </div>
      ))}
      <button onClick={openSummary} className="submit-btn">Review & Submit Vote</button>

      {showSummary && (
        <div className="modal-overlay" onClick={() => setShowSummary(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>📋 Vote Summary</h2>
            {positions.map(pos => (
              <div key={pos.name} className="summary-position">
                <h4>{pos.name}</h4>
                {selected[pos.name].map(candId => {
                  const cand = candidatesByPosition[pos.name]?.find(c => c.id === candId);
                  return <p key={candId}>✓ {cand?.name} ({cand?.party})</p>;
                })}
              </div>
            ))}
            <div className="modal-buttons">
              <button onClick={() => setShowSummary(false)} className="cancel-btn">Go Back</button>
              <button onClick={confirmSubmit} className="confirm-btn">✅ Confirm & Submit</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default VotingPage;