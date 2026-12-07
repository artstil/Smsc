import React, { useState } from 'react';
import { X, UserPlus, AlertCircle } from 'lucide-react';
import { Seminarian, StageOfFormation } from '../types/ledger';

interface AddSeminarianModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddSeminarian: (seminarian: Omit<Seminarian, 'id'>) => void;
  existingCount: number;
}

export const AddSeminarianModal: React.FC<AddSeminarianModalProps> = ({
  isOpen,
  onClose,
  onAddSeminarian,
  existingCount,
}) => {
  if (!isOpen) return null;

  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [stage, setStage] = useState<StageOfFormation>('Discipleship (Philosophy)');
  const [yearLevel, setYearLevel] = useState('Philosophy I');
  const [diocese, setDiocese] = useState('Archdiocese of Cebu');
  const [roomNumber, setRoomNumber] = useState('St. John Mary Vianney Hall, Rm 210');
  const [studentId, setStudentId] = useState(`SEM-2026-0${existingCount + 10}`);
  const [weeklyAllowanceQuota, setWeeklyAllowanceQuota] = useState('200');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim()) {
      setError('Please provide both Last Name and First Name.');
      return;
    }

    const fullName = `${lastName.trim()}, ${firstName.trim()}${middleName.trim() ? ' ' + middleName.trim() : ''}`;
    const quotaNum = parseFloat(weeklyAllowanceQuota) || 200;

    const colors = [
      'from-blue-600 to-indigo-800',
      'from-emerald-600 to-teal-800',
      'from-purple-600 to-violet-800',
      'from-amber-600 to-amber-800',
      'from-rose-600 to-pink-800',
      'from-cyan-600 to-blue-800',
    ];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    onAddSeminarian({
      name: fullName,
      stage,
      yearLevel,
      diocese,
      roomNumber,
      studentId: studentId.trim() || `SEM-2026-0${Math.floor(10 + Math.random() * 89)}`,
      weeklyAllowanceQuota: quotaNum,
      status: 'active',
      avatarColor,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg border border-blue-500/30">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Enroll New Seminarian</h2>
              <p className="text-xs text-slate-400">Add to Seminary Procurator Ledger Roster</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-lg flex items-center space-x-2 border border-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Name Fields: Last Name, First Name, Middle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-sem-lastname" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Last Name *
              </label>
              <input
                id="new-sem-lastname"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Adolfo"
                className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="new-sem-firstname" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                First &amp; Middle Name *
              </label>
              <input
                id="new-sem-firstname"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Lennard Tura"
                className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
          </div>

          {/* Stage & Year Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-sem-stage" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Formation Stage
              </label>
              <select
                id="new-sem-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as StageOfFormation)}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              >
                <option value="Propedeutic">Propedeutic</option>
                <option value="Discipleship (Philosophy)">Discipleship (Philosophy)</option>
                <option value="Configuration (Theology)">Configuration (Theology)</option>
                <option value="Pastoral / Regency">Pastoral / Regency</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-sem-year" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Year Level
              </label>
              <input
                id="new-sem-year"
                type="text"
                value={yearLevel}
                onChange={(e) => setYearLevel(e.target.value)}
                placeholder="e.g. Philosophy II"
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
          </div>

          {/* Diocese & Room */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-sem-diocese" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Diocese / Archdiocese
              </label>
              <input
                id="new-sem-diocese"
                type="text"
                value={diocese}
                onChange={(e) => setDiocese(e.target.value)}
                placeholder="e.g. Archdiocese of Cebu"
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="new-sem-room" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Hall &amp; Room
              </label>
              <input
                id="new-sem-room"
                type="text"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="e.g. Vianney Hall Rm 204"
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
          </div>

          {/* Student ID & Weekly Quota */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-sem-id" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Seminary ID
              </label>
              <input
                id="new-sem-id"
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 font-mono-numbers"
              />
            </div>
            <div>
              <label htmlFor="new-sem-quota" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Weekly Quota (PHP)
              </label>
              <input
                id="new-sem-quota"
                type="number"
                value={weeklyAllowanceQuota}
                onChange={(e) => setWeeklyAllowanceQuota(e.target.value)}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 font-mono-numbers"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-sm transition"
            >
              Enroll Seminarian
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
