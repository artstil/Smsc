import React, { useState, useEffect } from 'react';
import { X, UserPlus, AlertCircle } from 'lucide-react';

interface AddMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddMember: (name: string, creditLimit: number) => void;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  onClose,
  onAddMember,
}) => {
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [creditLimit, setCreditLimit] = useState('1000');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLastName('');
      setFirstName('');
      setCreditLimit('1000');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim()) {
      setError('Please provide both Last Name and First Name.');
      return;
    }
    const fullName = `${lastName.trim()}, ${firstName.trim()}`;
    const limit = parseFloat(creditLimit) || 1000;

    onAddMember(fullName, limit);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <UserPlus className="w-4 h-4 text-[#143d2b]" />
            <h2 className="text-base font-bold text-slate-900">Add Community Member</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add member modal"
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 bg-rose-50 text-rose-700 text-xs rounded-xl flex items-center space-x-2 border border-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="new-member-lastname" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Last Name *
            </label>
            <input
              id="new-member-lastname"
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="e.g. Adolfo"
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#143d2b]/20 focus:border-[#143d2b] text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="new-member-firstname" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              First &amp; Middle Name *
            </label>
            <input
              id="new-member-firstname"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="e.g. Lennard Tura"
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#143d2b]/20 focus:border-[#143d2b] text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="new-member-limit" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Credit Ceiling Limit (PHP)
            </label>
            <input
              id="new-member-limit"
              type="number"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="w-full py-2 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
            />
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-[#143d2b] hover:bg-[#1b4e38] rounded-xl shadow-sm transition"
            >
              Add Member
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
