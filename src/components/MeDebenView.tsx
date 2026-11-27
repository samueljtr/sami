import React, { useState } from 'react';
import { DebtAccount, UserSettings } from '../types/finance';
import { formatCurrency } from '../utils/storage';
import { formatShortDebtDate } from '../utils/debts';
import {
  PiggyBank,
  ArrowDown,
  ArrowUp,
  ArrowDownLeft,
  ArrowUpRight,
  MessageCircle,
  CheckCircle2,
  Plane,
  Users,
  ChevronDown,
  ChevronUp,
  Plus,
  UserPlus,
  Trash2,
  ReceiptText,
} from 'lucide-react';
import { SAMI_LOGO_DATA_URL } from '../constants/logo';

interface MeDebenViewProps {
  debts: DebtAccount[];
  settings: UserSettings;
  onOpenAddPerson: () => void;
  onOpenAddMovementForPerson: (debt: DebtAccount) => void;
  onDeleteMovement: (debtId: string, movementId: string) => void;
  onDeletePerson: (debtId: string) => void;
  onSettleDebt: (debtId: string) => void;
  onPayDebt: (debtId: string) => void;
  onWhatsAppReminder: (debt: DebtAccount) => void;
}

export const MeDebenView: React.FC<MeDebenViewProps> = ({
  debts,
  settings,
  onOpenAddPerson,
  onOpenAddMovementForPerson,
  onDeleteMovement,
  onDeletePerson,
  onSettleDebt,
  onPayDebt,
  onWhatsAppReminder,
}) => {
  const currencySymbol = settings.currencySymbol || '$';
  const [filter, setFilter] = useState<'todos' | 'te_deben' | 'debes'>('todos');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Real calculations across all people
  const theyOweMe = debts
    .filter((d) => d.type === 'owe_me')
    .reduce((sum, d) => sum + d.amount, 0);

  const iOwe = debts
    .filter((d) => d.type === 'i_owe')
    .reduce((sum, d) => sum + d.amount, 0);

  const netBalance = Math.round((theyOweMe - iOwe) * 100) / 100;

  // Filter accounts
  const filteredDebts = debts.filter((d) => {
    if (filter === 'todos') return true;
    if (filter === 'te_deben') return d.type === 'owe_me';
    if (filter === 'debes') return d.type === 'i_owe';
    return true;
  });

  const countOweMe = debts.filter((d) => d.type === 'owe_me').length;
  const countIOwe = debts.filter((d) => d.type === 'i_owe').length;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      {/* 1. Hero Summary Card */}
      <div className="bg-gradient-to-br from-indigo-50/90 via-sky-50/60 to-blue-50/80 border border-indigo-100/70 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-neutral-600 block">
              Balance neto general
            </span>
            <h2
              className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5 ${
                netBalance > 0
                  ? 'text-blue-600'
                  : netBalance < 0
                  ? 'text-rose-600'
                  : 'text-neutral-800'
              }`}
            >
              {netBalance > 0 ? '+' : ''}
              {formatCurrency(netBalance, currencySymbol)}
            </h2>
          </div>

          <div className="bg-white/90 border border-neutral-200/70 shadow-2xs rounded-full px-3.5 py-1.5 flex items-center gap-2 shrink-0">
            <PiggyBank className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="text-xs font-bold text-neutral-800 whitespace-nowrap">
              {netBalance > 0
                ? 'Te deben en total'
                : netBalance < 0
                ? 'Debes en total'
                : 'Al día'}
            </span>
          </div>
        </div>

        {/* Inner 2 chips */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {/* Green chip: Te deben */}
          <div className="bg-emerald-100/80 rounded-2xl p-3 flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <div>
              <span className="text-[11px] font-semibold text-emerald-950 block">
                Te deben:
              </span>
              <span className="text-sm sm:text-base font-bold text-emerald-900 block mt-0.5">
                {formatCurrency(theyOweMe, currencySymbol)}
              </span>
            </div>
          </div>

          {/* Red chip: Tú debes */}
          <div className="bg-rose-100/70 rounded-2xl p-3 flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
            <div>
              <span className="text-[11px] font-semibold text-rose-950 block">
                Tú debes:
              </span>
              <span className="text-sm sm:text-base font-bold text-rose-900 block mt-0.5">
                {formatCurrency(iOwe, currencySymbol)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Primary Action Button: Añadir Persona / Deuda */}
      <button
        type="button"
        onClick={onOpenAddPerson}
        className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
      >
        <UserPlus className="w-4 h-4 shrink-0" />
        <span>Añadir persona o deuda</span>
      </button>

      {/* 3. Filter Segmented Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('todos')}
          className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            filter === 'todos'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200/90'
          }`}
        >
          Todos ({debts.length})
        </button>

        <button
          type="button"
          onClick={() => setFilter('te_deben')}
          className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            filter === 'te_deben'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200/90'
          }`}
        >
          Te deben ({countOweMe})
        </button>

        <button
          type="button"
          onClick={() => setFilter('debes')}
          className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            filter === 'debes'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200/90'
          }`}
        >
          Debes ({countIOwe})
        </button>
      </div>

      {/* 4. Subheader: Cuentas por persona */}
      <div className="flex items-center justify-between pt-1">
        <h3 className="text-sm font-bold text-neutral-900 tracking-tight">
          Cuentas por persona
        </h3>
        <span className="bg-neutral-100 text-neutral-600 text-xs font-semibold px-3 py-1 rounded-full">
          {filteredDebts.length} {filteredDebts.length === 1 ? 'persona' : 'personas'}
        </span>
      </div>

      {/* 5. Debt Cards */}
      <div className="space-y-3">
        {filteredDebts.length === 0 ? (
          <div className="bg-white rounded-3xl p-8 text-center border border-dashed border-neutral-200 shadow-xs space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-neutral-800">
                {filter === 'todos'
                  ? 'Aún no tienes personas registradas'
                  : filter === 'te_deben'
                  ? 'Nadie te debe dinero'
                  : 'No debes nada a nadie'}
              </h4>
              <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                Añade una persona y registra sus préstamos, deudas o abonos para sumar el total automáticamente.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddPerson}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir primera persona
            </button>
          </div>
        ) : (
          filteredDebts.map((item) => {
            const isOweMe = item.type === 'owe_me';
            const isIOwe = item.type === 'i_owe';
            const isSettled = item.type === 'settled';
            const movements = item.movements || [];
            const isExpanded = Boolean(expandedIds[item.id]);
            const isConfirmingDelete = confirmDeleteId === item.id;

            const totalOweMePerson = movements
              .filter((m) => m.type === 'owe_me')
              .reduce((s, m) => s + m.amount, 0);
            const totalIOwePerson = movements
              .filter((m) => m.type === 'i_owe')
              .reduce((s, m) => s + m.amount, 0);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-3xl border border-neutral-100 p-4 sm:p-5 shadow-xs space-y-3.5 transition-all ${
                  isOweMe
                    ? 'border-l-4 border-l-emerald-500'
                    : isIOwe
                    ? 'border-l-4 border-l-rose-500'
                    : 'border-l-4 border-l-neutral-300'
                }`}
              >
                {/* Top row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      {item.isGroup ? (
                        <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center shadow-xs">
                          <Plane className="w-6 h-6" />
                        </div>
                      ) : item.avatarUrl ? (
                        <img
                          src={item.avatarUrl}
                          alt={item.personName}
                          className="w-12 h-12 rounded-2xl object-cover shadow-xs border border-neutral-100"
                        />
                      ) : (
                        <div
                          className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${
                            item.avatarColor || 'from-emerald-400 to-teal-500'
                          } text-white font-bold flex items-center justify-center text-sm shadow-xs`}
                        >
                          {item.avatarInitials || 'PE'}
                        </div>
                      )}

                      {/* Badge icon on bottom right */}
                      {item.isGroup ? (
                        <div className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[9px] absolute -bottom-0.5 -right-0.5 shadow-xs">
                          <Users className="w-2.5 h-2.5" />
                        </div>
                      ) : isOweMe ? (
                        <div className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px] absolute -bottom-0.5 -right-0.5 shadow-xs">
                          <ArrowDown className="w-2.5 h-2.5" />
                        </div>
                      ) : isIOwe ? (
                        <div className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center text-[9px] absolute -bottom-0.5 -right-0.5 shadow-xs">
                          <ArrowUp className="w-2.5 h-2.5" />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded-full bg-neutral-400 text-white flex items-center justify-center text-[9px] absolute -bottom-0.5 -right-0.5 shadow-xs">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-neutral-900 truncate">
                        {item.personName}
                      </h4>
                      <p className="text-xs text-neutral-500 mt-0.5 truncate">
                        {item.concept} • {item.timeAgo}
                      </p>
                      <span className="text-[11px] font-semibold text-indigo-600 inline-flex items-center gap-1 mt-0.5">
                        <ReceiptText className="w-3 h-3" />
                        {movements.length}{' '}
                        {movements.length === 1 ? 'movimiento' : 'movimientos'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm sm:text-base font-extrabold block ${
                        isOweMe
                          ? 'text-emerald-700'
                          : isIOwe
                          ? 'text-rose-600'
                          : 'text-neutral-600'
                      }`}
                    >
                      {isOweMe ? '+' : isIOwe ? '-' : ''}
                      {formatCurrency(item.amount, currencySymbol)}
                    </span>

                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-block mt-0.5 ${
                        isOweMe
                          ? 'bg-emerald-100/90 text-emerald-800'
                          : isIOwe
                          ? 'bg-rose-100/90 text-rose-800'
                          : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {item.statusText}
                    </span>
                  </div>
                </div>

                {/* Primary per-person controls: + Movimiento + Ver movimientos */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenAddMovementForPerson(item)}
                    className="flex-1 py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-98"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir movimiento
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleExpanded(item.id)}
                    className="py-2 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>Detalle ({movements.length})</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Expandable Per-Person Movements List & Sum Breakdown */}
                {isExpanded && (
                  <div className="pt-2.5 border-t border-neutral-100 space-y-2.5 animate-in fade-in duration-150">
                    {/* Breakdown bar */}
                    {movements.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-emerald-50/80 border border-emerald-100 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                          <span className="text-emerald-800 font-medium">Te debe:</span>
                          <span className="font-bold text-emerald-900">
                            +{formatCurrency(totalOweMePerson, currencySymbol)}
                          </span>
                        </div>
                        <div className="bg-rose-50/80 border border-rose-100 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                          <span className="text-rose-800 font-medium">Le debes:</span>
                          <span className="font-bold text-rose-900">
                            -{formatCurrency(totalIOwePerson, currencySymbol)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Individual movements */}
                    {movements.length === 0 ? (
                      <p className="text-xs text-neutral-400 text-center py-2">
                        Todavía no hay movimientos con {item.personName}.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                        {movements.map((mov) => {
                          const movOweMe = mov.type === 'owe_me';
                          return (
                            <div
                              key={mov.id}
                              className="flex items-center justify-between gap-2 bg-slate-50/90 border border-slate-100 rounded-xl px-3 py-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                    movOweMe
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-rose-100 text-rose-600'
                                  }`}
                                >
                                  {movOweMe ? (
                                    <ArrowDownLeft className="w-3.5 h-3.5" />
                                  ) : (
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-neutral-800 truncate">
                                    {mov.concept}
                                  </p>
                                  <p className="text-[10px] text-neutral-500">
                                    {movOweMe ? 'Me debe' : 'Le debo / Abono'} •{' '}
                                    {formatShortDebtDate(mov.date)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`text-xs font-bold ${
                                    movOweMe ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                                >
                                  {movOweMe ? '+' : '-'}
                                  {formatCurrency(mov.amount, currencySymbol)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onDeleteMovement(item.id, mov.id)}
                                  title="Eliminar movimiento"
                                  className="p-1 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Delete Person inline confirmation */}
                    <div className="pt-1 flex items-center justify-end">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-rose-700 font-semibold">
                            ¿Eliminar a {item.personName}?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePerson(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                          >
                            Sí, eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold rounded-lg cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="text-[11px] font-semibold text-neutral-400 hover:text-rose-600 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Eliminar persona
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Action buttons row (only when pending balance > 0) */}
                {!isSettled && (
                  <div className="flex items-center gap-2 pt-1 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => onWhatsAppReminder(item)}
                      className="flex-1 py-2 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 text-neutral-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-neutral-600" />
                      {isOweMe ? 'Recordar WhatsApp' : 'Avisar pago'}
                    </button>

                    {isOweMe ? (
                      <button
                        type="button"
                        onClick={() => onSettleDebt(item.id)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer active:scale-98"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Saldar en 1 clic
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPayDebt(item.id)}
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer active:scale-98"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pagar ahora
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 6. Consejo Sami Card */}
      <div className="bg-indigo-50/80 border border-indigo-100 rounded-3xl p-4 flex items-start gap-4 shadow-xs">
        <div className="w-15 h-15 rounded-2xl bg-white border border-indigo-200/80 p-1 shrink-0 shadow-xs flex items-center justify-center overflow-hidden">
          <img
            src={SAMI_LOGO_DATA_URL}
            alt="Sami Logo Oficial"
            className="w-full h-full object-contain"
          />
        </div>
        <div>
          <h4 className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
            <span>Consejo Sami</span>
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 inline-block" />
          </h4>
          <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">
            Agrega cada préstamo o abono dentro de cada persona y Sami sumará el saldo neto automáticamente.
          </p>
        </div>
      </div>
    </div>
  );
};
