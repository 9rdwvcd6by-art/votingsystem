import React, { useState, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { db } from '../firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, where, writeBatch, getDoc, updateDoc } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

function AdminPanel({ user }) {
  const [candidates, setCandidates] = useState([]);
  const [voters, setVoters] = useState([]);
  const [positions, setPositions] = useState([]);
  const [orgStatus, setOrgStatus] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState('all');
  const [editablePositions, setEditablePositions] = useState([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgCode, setOrgCode] = useState('');
  const [orgType, setOrgType] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);
  const [totalVoters, setTotalVoters] = useState(0);
  const [totalVotesCast, setTotalVotesCast] = useState(0);
  const [voteTurnout, setVoteTurnout] = useState(0);
  const [votesPerPosition, setVotesPerPosition] = useState({});

  const fetchOrgConfig = useCallback(async () => {
    const orgDoc = await getDoc(doc(db, 'organizations', user.orgId));
    if (orgDoc.exists()) {
      const data = orgDoc.data();
      setPositions(data.electionConfig.positions);
      setEditablePositions(JSON.parse(JSON.stringify(data.electionConfig.positions)));
      setOrgStatus(data.status);
      setOrgName(data.name || '');
      setOrgCode(data.orgCode || user.orgId);
      setOrgType(data.type || 'school');
    }
  }, [user.orgId]);

  const fetchData = useCallback(async () => {
    const votersSnap = await getDocs(query(collection(db, 'voters'), where('orgId', '==', user.orgId)));
    const candidatesSnap = await getDocs(query(collection(db, 'candidates'), where('orgId', '==', user.orgId)));
    setVoters(votersSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    setCandidates(candidatesSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    setTotalVoters(votersSnap.size);
  }, [user.orgId]);

  const fetchStats = useCallback(async () => {
    const votesSnap = await getDocs(query(collection(db, 'votes'), where('orgId', '==', user.orgId)));
    const voteCount = votesSnap.size;
    setTotalVotesCast(voteCount);
    setVoteTurnout(totalVoters > 0 ? ((voteCount / totalVoters) * 100).toFixed(1) : 0);
    const posVotes = {};
    positions.forEach(p => posVotes[p.name] = 0);
    votesSnap.forEach(voteDoc => {
      const voteData = voteDoc.data();
      if (voteData.votes) {
        Object.entries(voteData.votes).forEach(([pos, candIds]) => {
          posVotes[pos] = (posVotes[pos] || 0) + (candIds ? candIds.length : 0);
        });
      }
    });
    setVotesPerPosition(posVotes);
  }, [totalVoters, positions, user.orgId]);

  useEffect(() => {
    fetchOrgConfig();
    fetchData();
  }, [fetchOrgConfig, fetchData]);

  useEffect(() => {
    if (positions.length > 0) fetchStats();
  }, [positions, totalVoters, fetchStats]);

  // Configuration functions
  const addPosition = () => {
    const newOrder = editablePositions.length + 1;
    setEditablePositions([...editablePositions, { name: '', maxSelections: 1, order: newOrder }]);
  };
  const updateEditablePosition = (index, field, value) => {
    const updated = [...editablePositions];
    if (field === 'maxSelections') {
      let num = parseInt(value, 10);
      if (isNaN(num)) num = 1;
      num = Math.min(20, Math.max(1, num));
      updated[index][field] = num;
    } else {
      updated[index][field] = value;
    }
    setEditablePositions(updated);
  };
  const removeEditablePosition = (index) => {
    if (editablePositions.length === 1) { alert('At least one position is required'); return; }
    const updated = editablePositions.filter((_, i) => i !== index);
    updated.forEach((p, idx) => p.order = idx + 1);
    setEditablePositions(updated);
  };
  const saveConfiguration = async () => {
    if (editablePositions.some(p => !p.name.trim())) { alert('All positions must have a name'); return; }
    setSavingConfig(true);
    try {
      const orgRef = doc(db, 'organizations', user.orgId);
      await updateDoc(orgRef, { 'electionConfig.positions': editablePositions });
      setPositions(editablePositions);
      alert('✅ Election configuration saved!');
      fetchStats();
    } catch (err) { alert('Error: ' + err.message); }
    finally { setSavingConfig(false); }
  };

  // Organization settings
  const saveOrgSettings = async () => {
    if (!orgName.trim() || !orgCode.trim()) { alert('Name and code are required'); return; }
    setSavingOrg(true);
    try {
      await updateDoc(doc(db, 'organizations', user.orgId), { name: orgName, orgCode, type: orgType });
      alert('✅ Settings saved!');
    } catch (err) { alert('Error: ' + err.message); }
    finally { setSavingOrg(false); }
  };

  // Reset vote counts
  const resetVoteCounts = async () => {
    if (!window.confirm('⚠️ Reset ALL vote counts? Cannot be undone.')) return;
    const batch = writeBatch(db);
    candidates.forEach(c => batch.update(doc(db, 'candidates', c.id), { votes: 0 }));
    const votesSnap = await getDocs(query(collection(db, 'votes'), where('orgId', '==', user.orgId)));
    votesSnap.forEach(v => batch.delete(v.ref));
    await batch.commit();
    alert('Votes reset.');
    fetchData();
    fetchStats();
  };

  // Import/Export functions (unchanged)
  const exportToExcel = (data, filename) => {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    XLSX.writeFile(wb, `${filename}.xlsx`);
  };
  const exportCandidates = () => {
    const exportData = candidates.map(c => ({ Position: c.position, Name: c.name, Party: c.party, Symbol: c.symbol, Votes: c.votes || 0 }));
    exportToExcel(exportData, `candidates_${new Date().toISOString().split('T')[0]}`);
  };
  const exportVoters = () => {
    const exportData = voters.map(v => ({ Name: v.name, Email: v.email, ChapterId: v.chapterId || '' }));
    exportToExcel(exportData, `voters_${new Date().toISOString().split('T')[0]}`);
  };
  const handleCandidateUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const workbook = XLSX.read(new Uint8Array(event.target.result), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet);
      let success = 0, errors = 0;
      for (const row of rows) {
        try {
          const position = row.Position || row.position;
          const name = row.Name || row.name;
          const party = row.Party || row.party;
          const symbol = row.Symbol || row.symbol || '⭐';
          if (!position || !name || !party) throw new Error();
          await addDoc(collection(db, 'candidates'), { orgId: user.orgId, position, name, party, symbol, votes: 0 });
          success++;
        } catch { errors++; }
      }
      alert(`✅ ${success} added, ⚠️ ${errors} errors`);
      fetchData();
      setUploading(false);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };
  const handleVoterUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const workbook = XLSX.read(new Uint8Array(event.target.result), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet);
      let success = 0, errors = 0;
      for (const row of rows) {
        try {
          const name = row.Name || row.name;
          const email = row.Email || row.email;
          const chapterId = row.ChapterId || row.chapterId || '';
          if (!name || !email) throw new Error();
          await addDoc(collection(db, 'voters'), { orgId: user.orgId, name, email: email.toLowerCase(), chapterId, createdAt: new Date().toISOString() });
          success++;
        } catch { errors++; }
      }
      alert(`✅ ${success} voters added, ⚠️ ${errors} errors`);
      fetchData();
      fetchStats();
      setUploading(false);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };
  const deleteCandidate = async (id) => {
    if (window.confirm('Delete candidate?')) { await deleteDoc(doc(db, 'candidates', id)); fetchData(); fetchStats(); }
  };
  const deleteAllCandidates = async () => {
    if (!window.confirm('Delete ALL candidates?')) return;
    const batch = writeBatch(db);
    candidates.forEach(c => batch.delete(doc(db, 'candidates', c.id)));
    await batch.commit();
    fetchData();
    fetchStats();
  };
  const deleteVoter = async (id) => {
    if (window.confirm('Remove voter?')) { await deleteDoc(doc(db, 'voters', id)); fetchData(); fetchStats(); }
  };
  const deleteAllVoters = async () => {
    if (!window.confirm('Delete ALL voters?')) return;
    const batch = writeBatch(db);
    voters.forEach(v => batch.delete(doc(db, 'voters', v.id)));
    await batch.commit();
    fetchData();
    fetchStats();
  };
  const downloadSampleCandidates = () => {
    const sample = positions.map(p => ({ Position: p.name, Name: 'Example', Party: 'Party', Symbol: '⭐' }));
    exportToExcel(sample, 'sample_candidates');
  };
  const downloadSampleVoters = () => {
    const sample = [{ Name: 'John Doe', Email: 'john@example.com', ChapterId: 'CH001' }];
    exportToExcel(sample, 'sample_voters');
  };
  const filteredCandidates = candidates.filter(c => (selectedPosition === 'all' || c.position === selectedPosition) && (c.name.toLowerCase().includes(searchTerm.toLowerCase()) || c.party.toLowerCase().includes(searchTerm.toLowerCase())));
  const filteredVoters = voters.filter(v => v.name.toLowerCase().includes(searchTerm.toLowerCase()) || v.email.toLowerCase().includes(searchTerm.toLowerCase()));
  const handleLogout = async () => { await signOut(auth); localStorage.clear(); window.location.href = '/'; };
  const openLiveResults = () => { window.open(`/results?org=${user.orgId}`, '_blank'); };

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1>🗳️ Admin Panel – {user.email}</h1>
        <div className="header-buttons">
          <button onClick={openLiveResults} className="live-results-btn">📊 Live Results</button>
          <button onClick={handleLogout} className="logout-btn">🚪 Logout</button>
        </div>
      </div>

      <div className="org-info-card">
        <div className="org-info-content">
          <span className="org-label">🏢 Organization ID:</span>
          <code className="org-id">{user.orgId}</code>
          <button className="copy-id-btn" onClick={() => { navigator.clipboard.writeText(user.orgId); alert('Copied!'); }}>📋 Copy</button>
        </div>
        <p className="org-hint">Voters can log in using the Organization Name or Code (see Settings).</p>
      </div>

      {orgStatus === 'pending' && <div className="pending-banner">⏳ Your organization is pending approval. You can fully configure now. Voting will start after approval.</div>}
      {orgStatus === 'approved' && <div className="approved-banner">✅ Your organization is approved. Voters can now cast their votes.</div>}

      <div className="tabs">
        <button className={activeTab === 'dashboard' ? 'active' : ''} onClick={() => setActiveTab('dashboard')}>📊 Dashboard</button>
        <button className={activeTab === 'upload' ? 'active' : ''} onClick={() => setActiveTab('upload')}>📤 Import</button>
        <button className={activeTab === 'candidates' ? 'active' : ''} onClick={() => setActiveTab('candidates')}>🗳️ Candidates</button>
        <button className={activeTab === 'voters' ? 'active' : ''} onClick={() => setActiveTab('voters')}>👥 Voters</button>
        <button className={activeTab === 'config' ? 'active' : ''} onClick={() => setActiveTab('config')}>⚙️ Config</button>
        <button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>🏢 Settings</button>
      </div>

      {/* Dashboard Tab */}
      {activeTab === 'dashboard' && (
        <div className="dashboard-section">
          <div className="stats-grid">
            <div className="stat-card"><h3>Total Voters</h3><div className="stat-number">{totalVoters}</div></div>
            <div className="stat-card"><h3>Votes Cast</h3><div className="stat-number">{totalVotesCast}</div></div>
            <div className="stat-card"><h3>Turnout</h3><div className="stat-number">{voteTurnout}%</div></div>
          </div>
          <div className="data-table">
            <h3>Votes per Position</h3>
            <table>
              <thead><tr><th>Position</th><th>Total Votes Cast</th></tr></thead>
              <tbody>
                {positions.map(pos => (
                  <tr key={pos.name}>
                    <td>{pos.name}</td>
                    <td>{votesPerPosition[pos.name] || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="action-buttons" style={{ marginTop: 20 }}>
            <button onClick={resetVoteCounts} className="danger-btn">🔄 Reset All Vote Counts</button>
          </div>
        </div>
      )}

      {/* Upload Tab */}
      {activeTab === 'upload' && (
        <div className="upload-section">
          <div className="upload-card">
            <h3>📊 Import Voters (Excel)</h3>
            <p>Columns: <strong>Name, Email, ChapterId</strong></p>
            <input type="file" accept=".xlsx, .csv" onChange={handleVoterUpload} disabled={uploading} />
            <button onClick={downloadSampleVoters}>Download Sample Template</button>
          </div>
          <div className="upload-card">
            <h3>🗳️ Import Candidates (Excel)</h3>
            <p>Columns: <strong>Position, Name, Party, Symbol</strong></p>
            <input type="file" accept=".xlsx, .csv" onChange={handleCandidateUpload} disabled={uploading} />
            <button onClick={downloadSampleCandidates}>Download Sample Template</button>
          </div>
        </div>
      )}

      {/* Candidates Tab */}
      {activeTab === 'candidates' && (
        <div className="data-table">
          <div className="table-controls">
            <input type="text" placeholder="🔍 Search..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            <select value={selectedPosition} onChange={e => setSelectedPosition(e.target.value)}>
              <option value="all">All Positions</option>
              {positions.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
            <button onClick={exportCandidates}>📥 Export</button>
            <button onClick={deleteAllCandidates} className="delete-all-btn">🗑️ Delete All</button>
          </div>
          <table>
            <thead><tr><th>Position</th><th>Name</th><th>Party</th><th>Symbol</th><th>Votes</th><th>Actions</th></tr></thead>
            <tbody>
              {filteredCandidates.map(c => (
                <tr key={c.id}>
                  <td>{c.position}</td>
                  <td>{c.name}</td>
                  <td>{c.party}</td>
                  <td>{c.symbol}</td>
                  <td>{c.votes || 0}</td>
                  <td><button onClick={() => deleteCandidate(c.id)} className="delete-btn">❌</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Voters Tab */}
      {activeTab === 'voters' && (
        <div className="data-table">
          <div className="table-controls">
            <input type="text" placeholder="🔍 Search..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            <button onClick={exportVoters}>📥 Export</button>
            <button onClick={deleteAllVoters} className="delete-all-btn">🗑️ Delete All</button>
          </div>
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Chapter</th><th>Actions</th></tr></thead>
            <tbody>
              {filteredVoters.map(v => (
                <tr key={v.id}>
                  <td>{v.name}</td>
                  <td>{v.email}</td>
                  <td>{v.chapterId || '-'}</td>
                  <td><button onClick={() => deleteVoter(v.id)} className="delete-btn">❌</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Config Tab */}
      {activeTab === 'config' && (
        <div className="config-section">
          <div className="config-card">
            <h3>⚙️ Election Configuration</h3>
            <div className="positions-list">
              {editablePositions.map((pos, idx) => (
                <div key={idx} className="position-row">
                  <input type="text" placeholder="Position name" value={pos.name} onChange={e => updateEditablePosition(idx, 'name', e.target.value)} disabled={savingConfig} />
                  <div className="max-select">
                    <label>Select up to:</label>
                    <input type="number" min="1" max="20" value={pos.maxSelections} onChange={e => updateEditablePosition(idx, 'maxSelections', e.target.value)} disabled={savingConfig} />
                    <span>candidate(s)</span>
                  </div>
                  {editablePositions.length > 1 && <button type="button" onClick={() => removeEditablePosition(idx)} className="remove-btn" disabled={savingConfig}>❌</button>}
                </div>
              ))}
            </div>
            <button type="button" onClick={addPosition} className="add-btn" disabled={savingConfig}>+ Add Position</button>
            <button onClick={saveConfiguration} className="save-config-btn" disabled={savingConfig}>{savingConfig ? 'Saving...' : '💾 Save Configuration'}</button>
          </div>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <div className="config-section">
          <div className="config-card">
            <h3>🏢 Organization Settings</h3>
            <div className="form-group">
              <label>Organization Name *</label>
              <input type="text" value={orgName} onChange={e => setOrgName(e.target.value)} disabled={savingOrg} />
              <small>Display name for voters</small>
            </div>
            <div className="form-group">
              <label>Organization Code *</label>
              <input type="text" value={orgCode} onChange={e => setOrgCode(e.target.value)} disabled={savingOrg} />
              <small>Short code (e.g., ABC2024)</small>
            </div>
            <div className="form-group">
              <label>Organization Type</label>
              <select value={orgType} onChange={e => setOrgType(e.target.value)} disabled={savingOrg}>
                <option value="school">🏫 School</option>
                <option value="company">🏢 Company</option>
                <option value="chapter">📖 Chapter</option>
              </select>
            </div>
            <button onClick={saveOrgSettings} disabled={savingOrg} className="save-config-btn">{savingOrg ? 'Saving...' : '💾 Save Settings'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPanel;