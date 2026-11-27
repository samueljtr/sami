import { DebtAccount, DebtMovement } from '../types/finance';

const AVATAR_GRADIENTS = [
  'from-emerald-400 to-teal-500',
  'from-indigo-500 to-blue-500',
  'from-violet-500 to-purple-500',
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-500',
  'from-cyan-500 to-sky-500',
];

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export function getPersonInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PE';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function pickAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function formatShortDebtDate(dateStr: string): string {
  if (!dateStr) return 'Hoy';
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (dateStr === todayStr) return 'Hoy';

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (dateStr === yesterdayStr) return 'Ayer';

  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const day = Number(parts[2]);
    const monthIdx = Number(parts[1]) - 1;
    if (!Number.isNaN(day) && monthIdx >= 0 && monthIdx < 12) {
      return `${day} ${SHORT_MONTHS_ES[monthIdx]}`;
    }
  }
  return dateStr;
}

/**
 * Returns the signed net balance for a person based on all their movements.
 * Positive => they owe me (owe_me)
 * Negative => I owe them (i_owe)
 * Zero => settled (al día)
 */
export function computePersonSignedTotal(account: Pick<DebtAccount, 'movements' | 'type' | 'amount'>): number {
  if (Array.isArray(account.movements)) {
    const net = account.movements.reduce((acc, m) => {
      const val = Number(m.amount) || 0;
      return m.type === 'owe_me' ? acc + val : acc - val;
    }, 0);
    return Math.round(net * 100) / 100;
  }

  // Legacy record without movements array
  const amt = Number(account.amount) || 0;
  if (account.type === 'owe_me') return amt;
  if (account.type === 'i_owe') return -amt;
  return 0;
}

/**
 * Normalizes a DebtAccount so its `amount`, `type`, `statusText`, `concept`, and `timeAgo`
 * always match the exact sum of its `movements`.
 */
export function recalculateDebtAccount(account: DebtAccount): DebtAccount {
  const movements: DebtMovement[] = Array.isArray(account.movements)
    ? [...account.movements].sort((a, b) => {
        const dDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dDiff !== 0) return dDiff;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      })
    : account.amount > 0 && account.type !== 'settled'
    ? [
        {
          id: `dm_legacy_${account.id}`,
          type: account.type,
          amount: account.amount,
          concept: account.concept || 'Saldo inicial',
          date: new Date().toISOString().split('T')[0],
          createdAt: account.createdAt || new Date().toISOString(),
        },
      ]
    : [];

  const signedNet = computePersonSignedTotal({ ...account, movements });
  let nextType: DebtAccount['type'] = 'settled';
  let statusText = 'Al día';
  let amount = 0;

  if (signedNet > 0.005) {
    nextType = 'owe_me';
    statusText = 'Te debe';
    amount = Math.round(signedNet * 100) / 100;
  } else if (signedNet < -0.005) {
    nextType = 'i_owe';
    statusText = 'Le debes';
    amount = Math.round(Math.abs(signedNet) * 100) / 100;
  }

  const latest = movements[0];
  const concept = latest
    ? latest.concept || (latest.type === 'owe_me' ? 'Préstamo / Me debe' : 'Deuda / Le debo')
    : 'Sin movimientos aún';
  const timeAgo = latest ? formatShortDebtDate(latest.date) : 'Nuevo contacto';

  return {
    ...account,
    movements,
    type: nextType,
    statusText,
    amount,
    concept,
    timeAgo,
    avatarInitials: account.avatarInitials || getPersonInitials(account.personName),
    avatarColor: account.avatarColor || pickAvatarGradient(account.personName),
    updatedAt: new Date().toISOString(),
  };
}
