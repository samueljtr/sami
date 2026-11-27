import React, { useState, useEffect } from 'react';
import { DebtAccount } from '../types/finance';
import { formatCurrency } from '../utils/storage';
import { computePersonSignedTotal } from '../utils/debts';
import {
  X,
  UserPlus,
  User,
  Phone,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  FileText,
  Plus,
} from 'lucide-react';

export interface NewDebtPersonPayload {
  personName: string;
  phone?: string;
  initialMovement?: {
    type: 'owe_me' | 'i_owe';
    amount: number;
    concept: string;
    date: string;
  };
}

export interface NewDebtMovementPayload {
  debtId: string;
  type: 'owe_me' | 'i_owe';
  amount: number;
  concept: string;
  date: string;
}

interface DebtModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingDebts: DebtAccount[];
  targetDebt: DebtAccount | null; // If set, opens directly in "add movement for this person" mode
  currencySymbol: string;
  onAddPerson: (payload: NewDebtPersonPayload) => void;
  onAddMovement: (payload: NewDebtMovementPayload) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export const DebtModal: React.FC<DebtModalProps> = ({
  isOpen,
  onClose,
  existingDebts,
  targetDebt,
  currencySymbol,
  onAddPerson,
  onAddMovement,
}) => {
  const [mode, setMode] = useState<'new_person' | 'existing_person'>('new_person');
  const [selectedDebtId, setSelectedDebtId] = useState<string>('');
  const [personName, setPersonName] = useState('');
  const [phone, setPhone] = useState('');
  const [includeInitialMovement, setIncludeInitialMovement] = useState(true);

  const [movementType, setMovementType] = useState<'owe_me' | 'i_owe'>('owe_me');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [date, setDate] = useState<string>(() => getTodayDateString());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAmount('');
    setConcept('');
    setDate(getTodayDateString());

    if (targetDebt) {
      setMode('existing_person');
      setSelectedDebtId(targetDebt.id);
      setMovementType(targetDebt.type === 'i_owe' ? 'i_owe' : 'owe_me');
    } else {
      setMode('new_person');
      setSelectedDebtId(existingDebts[0]?.id || '');
      setPersonName('');
      setPhone('');
      setIncludeInitialMovement(true);
      setMovementType('owe_me');
    }
  }, [isOpen, targetDebt, existingDebts]);

  if (!isOpen) return null;

  const activeExistingDebt =
    targetDebt || existingDebts.find((d) => d.id === selectedDebtId) || null;

  const parsedAmount = parseFloat(amount.replace(',', '.')) || 0;
  const currentSigned = activeExistingDebt ? computePersonSignedTotal(activeExistingDebt) : 0;
  const delta = movementType === 'owe_me' ? parsedAmount : -parsedAmount;
  const projectedSigned = Math.round((currentSigned + delta) * 100) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'existing_person') {
      if (!activeExistingDebt) {
        setError('Selecciona una persona para agregar el movimiento.');
        return;
      }
      if (parsedAmount <= 0) {
        setError('Ingresa un monto mayor a 0.');
        return;
      }
      onAddMovement({
        debtId: activeExistingDebt.id,
        type: movementType,
        amount: Math.round(parsedAmount * 100) / 100,
        concept:
          concept.trim() ||
          (movementType === 'owe_me' ? 'Préstamo / Me debe' : 'Deuda / Abono'),
        date: date || getTodayDateString(),
      });
      onClose();
      return;
    }

    // New person mode
    if (!personName.trim()) {
      setError('Escribe el nombre de la persona.');
      return;
    }

    if (includeInitialMovement) {
      if (parsedAmount <= 0) {
        setError('Ingresa un monto mayor a 0 o desactiva el movimiento inicial.');
        return;
      }
      onAddPerson({
        personName: personName.trim(),
        phone: phone.trim() || undefined,
        initialMovement: {
          type: movementType,
          amount: Math.round(parsedAmount * 100) / 100,
          concept:
            concept.trim() ||
            (movementType === 'owe_me' ? 'Préstamo / Me debe' : 'Deuda / Le debo'),
          date: date || getTodayDateString(),
        },
      });
    } else {
      onAddPerson({
        personName: personName.trim(),
        phone: phone.trim() || undefined,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-neutral-200/80 p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              {mode === 'existing_person' ? (
                <Plus className="w-5 h-5" />
              ) : (
                <UserPlus className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-neutral-900 truncate">
                {targetDebt
                  ? `Movimiento con ${targetDebt.personName}`
                  : mode === 'new_person'
                  ? 'Añadir Persona / Deuda'
                  : 'Agregar Movimiento'}
              </h3>
              <p className="text-xs text-neutral-500">
                Los movimientos se suman automáticamente por persona.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode toggle when not locked to a specific person and people already exist */}
        {!targetDebt && existingDebts.length > 0 && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('new_person');
                setError(null);
              }}
              className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'new_person'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              Nueva persona
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('existing_person');
                if (!selectedDebtId && existingDebts[0]) {
                  setSelectedDebtId(existingDebts[0].id);
                }
                setError(null);
              }}
              className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'existing_person'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              Persona existente
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'new_person' ? (
            <>
              <div>
                <label className="text-xs font-bold text-neutral-800 block mb-1">
                  Nombre de la persona
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    placeholder="Ej. Carlos Méndez, Mamá, Sofía"
                    className="w-full pl-10 pr-3 py-2.5 text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-800 block mb-1">
                  WhatsApp / Teléfono <span className="text-neutral-400 font-normal">(opcional)</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                  <input
                    type="tel"
                    maxLength={50}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ej. +507 6000-0000"
                    className="w-full pl-10 pr-3 py-2.5 text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Optional toggle for initial movement */}
              <label className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/80 rounded-2xl cursor-pointer">
                <span className="text-xs font-bold text-neutral-800">
                  Registrar primer movimiento ahora
                </span>
                <input
                  type="checkbox"
                  checked={includeInitialMovement}
                  onChange={(e) => setIncludeInitialMovement(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                />
              </label>
            </>
          ) : (
            !targetDebt && (
              <div>
                <label className="text-xs font-bold text-neutral-800 block mb-1">
                  Selecciona la persona
                </label>
                <select
                  value={selectedDebtId}
                  onChange={(e) => setSelectedDebtId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  {existingDebts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.personName} ({d.statusText}: {formatCurrency(d.amount, currencySymbol)})
                    </option>
                  ))}
                </select>
              </div>
            )
          )}

          {/* Movement fields */}
          {(mode === 'existing_person' || includeInitialMovement) && (
            <div className="space-y-3 pt-1">
              {/* Type selector: Me debe vs Le debo */}
              <div>
                <label className="text-xs font-bold text-neutral-800 block mb-1.5">
                  Tipo de movimiento
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMovementType('owe_me')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      movementType === 'owe_me'
                        ? 'border-emerald-500 bg-emerald-50/90 text-emerald-900 shadow-2xs'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        movementType === 'owe_me'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      <ArrowDownLeft className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold block leading-tight">Me debe</span>
                      <span className="text-[10px] opacity-75 block leading-tight mt-0.5">
                        Le presté / pagué
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMovementType('i_owe')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      movementType === 'i_owe'
                        ? 'border-rose-500 bg-rose-50/90 text-rose-900 shadow-2xs'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        movementType === 'i_owe'
                          ? 'bg-rose-500 text-white'
                          : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold block leading-tight">Le debo</span>
                      <span className="text-[10px] opacity-75 block leading-tight mt-0.5">
                        Me prestó / abonó
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Amount + Date */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-neutral-800 block mb-1">
                    Monto ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 text-sm font-bold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-neutral-800 block mb-1">
                    Fecha
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-2.5 text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Concept */}
              <div>
                <label className="text-xs font-bold text-neutral-800 block mb-1">
                  Concepto / Nota
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    maxLength={200}
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                    placeholder="Ej. Almuerzo, Préstamo gasolina, Abono"
                    className="w-full pl-10 pr-3 py-2.5 text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Live accumulated total preview for existing person */}
              {mode === 'existing_person' && activeExistingDebt && parsedAmount > 0 && (
                <div className="p-3 bg-indigo-50/80 border border-indigo-100 rounded-2xl flex items-center justify-between text-xs">
                  <span className="text-indigo-900 font-semibold">
                    Nuevo total con {activeExistingDebt.personName}:
                  </span>
                  <span
                    className={`font-extrabold ${
                      projectedSigned > 0.005
                        ? 'text-emerald-700'
                        : projectedSigned < -0.005
                        ? 'text-rose-600'
                        : 'text-neutral-700'
                    }`}
                  >
                    {projectedSigned > 0.005
                      ? `Te debe ${formatCurrency(projectedSigned, currencySymbol)}`
                      : projectedSigned < -0.005
                      ? `Le debes ${formatCurrency(Math.abs(projectedSigned), currencySymbol)}`
                      : `Al día (${formatCurrency(0, currencySymbol)})`}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold rounded-2xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <Plus className="w-4 h-4" />
            <span>
              {mode === 'existing_person'
                ? 'Guardar movimiento y sumar'
                : includeInitialMovement
                ? 'Guardar persona y deuda'
                : 'Guardar persona'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
