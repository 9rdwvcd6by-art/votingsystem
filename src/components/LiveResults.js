import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where, doc, getDoc } from 'firebase/firestore';
import * as XLSX from 'xlsx';

function LiveResults() {
  const [orgId, setOrgId] = useState('');
  const [orgName, setOrgName] = useState('');
  const [positions, setPositions] = useState([]);
  const [results, setResults] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Get orgId from URL or session storage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orgParam = params.get('org');
    if (orgParam) {
      setOrgId(orgParam);
    } else {
      const session = localStorage.getItem('voterSession');
      if (session) {
        const data = JSON.parse(session);
        setOrgId(data.orgId);
      } else {
        setError('No organization specified. Please use the link provided by your administrator.');
        setLoading(false);
      }
    }
  }, []);

  // Fetch results when orgId changes
  useEffect(() => {
    if (!orgId) return;
    const fetchResults = async () => {
      setLoading(true);
      try {
        const orgDoc = await getDoc(doc(db, 'organizations', orgId));
        if (!orgDoc.exists()) {
          setError('Organization not found');
          setLoading(false);
          return;
        }
        const orgData = orgDoc.data();
        setOrgName(orgData.name);
        setPositions(orgData.electionConfig.positions || []);

        const candidatesQuery = query(collection(db, 'candidates'), where('orgId', '==', orgId));
        const candidatesSnap = await getDocs(candidatesQuery);
        const grouped = {};
        candidatesSnap.forEach(docSnap => {
          const c = docSnap.data();
          if (!grouped[c.position]) grouped[c.position] = [];
          grouped[c.position].push({ id: docSnap.id, ...c });
        });
        // Sort each position by votes descending
        for (const pos in grouped) {
          grouped[pos].sort((a, b) => b.votes - a.votes);
        }
        setResults(grouped);
        setError('');
      } catch (err) {
        console.error(err);
        setError('Failed to load results');
      } finally {
        setLoading(false);
      }
    };
    fetchResults();

    // Optional: auto-refresh every 10 seconds
    const interval = setInterval(fetchResults, 10000);
    return () => clearInterval(interval);
  }, [orgId]);

  // Export results to Excel
  const exportToExcel = () => {
    const allData = [];
    positions.forEach(pos => {
      const positionResults = results[pos.name] || [];
      positionResults.forEach(candidate => {
        allData.push({
          Position: pos.name,
          Candidate: candidate.name,
          Party: candidate.party,
          Symbol: candidate.symbol,
          Votes: candidate.votes,
          Percentage: ((candidate.votes / (positionResults[0]?.votes || 1)) * 100).toFixed(1) + '%'
        });
      });
      // Add a blank row between positions for readability
      allData.push({});
    });
    const ws = XLSX.utils.json_to_sheet(allData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Election Results');
    XLSX.writeFile(wb, `${orgName || 'results'}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (loading) return <div className="loading">Loading results...</div>;
  if (error) return <div className="error" style={{ textAlign: 'center', padding: '50px' }}>{error}</div>;

  return (
    <div className="results-container">
      <div className="results-header">
        <h1>📊 Live Election Results – {orgName}</h1>
        <button onClick={exportToExcel} className="export-results-btn">📥 Export to Excel</button>
      </div>
      {positions.length === 0 && <p>No positions defined for this election.</p>}
      {positions.map(pos => (
        <div key={pos.name} className="position-section">
          <h2>{pos.name}</h2>
          <div className="results-bars">
            {results[pos.name]?.length ? (
              results[pos.name].map((c, idx) => {
                const maxVotes = results[pos.name][0]?.votes || 1;
                const width = (c.votes / maxVotes) * 100;
                return (
                  <div key={c.id} className="result-bar-container">
                    <div className="result-label">
                      <span className="rank">{idx + 1}.</span>
                      <span className="candidate-name">{c.name} ({c.party})</span>
                      <span className="vote-count">{c.votes} votes</span>
                    </div>
                    <div className="bar-wrapper">
                      <div className="result-bar" style={{ width: `${width}%` }}>
                        <span className="percentage">{width.toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p>No candidates found for this position.</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default LiveResults;