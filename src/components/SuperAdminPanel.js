import React, { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import { signOut } from 'firebase/auth';

function SuperAdminPanel() {
  const [pendingOrgs, setPendingOrgs] = useState([]);
  const [approvedOrgs, setApprovedOrgs] = useState([]);

  const fetchOrgs = async () => {
    const q = query(collection(db, 'organizations'));
    const snap = await getDocs(q);
    const pending = [], approved = [];
    snap.forEach(doc => {
      const data = doc.data();
      if (data.status === 'pending') pending.push({ id: doc.id, ...data });
      else if (data.status === 'approved') approved.push({ id: doc.id, ...data });
    });
    setPendingOrgs(pending);
    setApprovedOrgs(approved);
  };

  useEffect(() => { fetchOrgs(); }, []);

  const approve = async (id) => {
    await updateDoc(doc(db, 'organizations', id), { status: 'approved' });
    await fetchOrgs();
  };
  const reject = async (id) => {
    await updateDoc(doc(db, 'organizations', id), { status: 'rejected' });
    await fetchOrgs();
  };
  const logout = async () => {
    await signOut(auth);
    localStorage.clear();
    window.location.href = '/';
  };

  return (
    <div className="admin-container">
      <div className="admin-header"><h1>🔧 Super Admin – Approvals</h1><button onClick={logout}>Logout</button></div>
      <h3>Pending Approvals ({pendingOrgs.length})</h3>
      <div className="data-table"><table><thead><tr><th>Name</th><th>Type</th><th>Admin Email</th><th>Actions</th></tr></thead>
        <tbody>{pendingOrgs.map(org => <tr key={org.id}><td>{org.name}</td><td>{org.type}</td><td>{org.adminEmail}</td>
          <td><button onClick={()=>approve(org.id)}>✅ Approve</button><button onClick={()=>reject(org.id)}>❌ Reject</button></td></tr>)}</tbody></table></div>
      <h3>Approved Organizations</h3>
      <div className="data-table"><table><thead><tr><th>Name</th><th>Type</th><th>Admin Email</th></tr></thead>
        <tbody>{approvedOrgs.map(org => <tr key={org.id}><td>{org.name}</td><td>{org.type}</td><td>{org.adminEmail}</td></tr>)}</tbody></table></div>
    </div>
  );
}
export default SuperAdminPanel;