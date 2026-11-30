import { Link } from 'react-router-dom';
import type { LedgerMember } from '../../api/ledger';

export default function DeviceMemberSection({ members, deviceMember, storedDeviceMember, ready, busy, onDeviceMemberChange }: {
  members: LedgerMember[];
  deviceMember: string;
  storedDeviceMember: string;
  ready: boolean;
  busy: boolean;
  onDeviceMemberChange: (id: string) => void;
}) {
  return (
    <section className="card">
      <h2>This phone / device</h2>
      <div className="form-group">
        <label htmlFor="ledger-device-member">This device belongs to</label>
        <select id="ledger-device-member" value={deviceMember} disabled={!ready || busy} onChange={e => onDeviceMemberChange(e.target.value)}>
          <option value="">No default member</option>
          {members.map(member => <option value={member.id} key={member.id}>{member.name}</option>)}
        </select>
      </div>
      <p className="text-muted">Saved only on this device for this login. New SMS imports use it when the account owner is unknown, or when it is a joint owner. A sole account owner takes precedence. Review every suggestion.</p>
      {ready && storedDeviceMember && !deviceMember && <p className="text-danger">The saved device member no longer exists. Choose a member again.</p>}
      {ready && members.length === 0 && <p>Add members on the <Link to="/family">Family</Link> page first.</p>}
    </section>
  );
}
