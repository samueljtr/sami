import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AppTab,
  Category,
  DebtAccount,
  MonthData,
  Transaction,
  TransactionType,
  UserSettings,
} from './types/finance';
import {
  loadStoredTransactions,
  saveStoredTransactions,
  loadStoredCategories,
  saveStoredCategories,
  loadStoredSettings,
  saveStoredSettings,
  loadStoredDebts,
  saveStoredDebts,
  formatCurrency,
} from './utils/storage';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, MONTH_NAMES_ES } from './utils/constants';

import { useAuth } from './context/AuthContext';
import { cloudFetchUserData, cloudSyncUserData } from './services/cloudApi';
import {
  subscribeFirestoreTransactions,
  subscribeFirestoreDebts,
  subscribeFirestoreCategories,
  subscribeFirestoreUserProfile,
  saveFirestoreTransaction,
  deleteFirestoreTransaction,
  saveFirestoreDebt,
  deleteFirestoreDebt,
  saveFirestoreCategory,
  deleteFirestoreCategory,
  saveFirestoreUserProfile,
  syncAllTransactionsToFirestore,
  syncAllCategoriesToFirestore,
} from './services/firestoreSync';
import { recalculateDebtAccount } from './utils/debts';

import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { ResumenView } from './components/ResumenView';
import { MovimientosView } from './components/MovimientosView';
import { GraficosView } from './components/GraficosView';
import { PresupuestosView } from './components/PresupuestosView';
import { MeDebenView } from './components/MeDebenView';

import { UserProfileModal } from './components/UserProfileModal';
import { AuthModal } from './components/AuthModal';
import { MovementTypeModal } from './components/MovementTypeModal';
import { TransactionModal } from './components/TransactionModal';
import { CategoryModal } from './components/CategoryModal';
import {
  DebtModal,
  NewDebtMovementPayload,
  NewDebtPersonPayload,
} from './components/DebtModal';
import { SAMI_LOGO_DATA_URL } from './constants/logo';
import { ExportModal } from './components/ExportModal';
import { Sparkles, UserPlus } from 'lucide-react';

export default function App() {
  const { user, isFirebaseCloudUser, initialCloudData, redirectPending, redirectError } = useAuth();

  // Core persistent states
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadStoredTransactions());
  const [categories, setCategories] = useState<Category[]>(() => loadStoredCategories());
  const [settings, setSettings] = useState<UserSettings>(() => loadStoredSettings());
  const [debts, setDebts] = useState<DebtAccount[]>(() => loadStoredDebts());

  // Navigation tab state (defaults to 'resumen')
  const [activeTab, setActiveTab] = useState<AppTab>('resumen');

  // UI modal states
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authRequiredNotice, setAuthRequiredNotice] = useState<string | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isMovementTypeModalOpen, setIsMovementTypeModalOpen] = useState(false);
  const [selectedMovementType, setSelectedMovementType] = useState<TransactionType>('expense');
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [targetDebtForMovement, setTargetDebtForMovement] = useState<DebtAccount | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Month navigation state
  const today = new Date();
  const currentRealKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentRealKey);

  // Toast helper
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Keep a ref of latest uid so logout cleanly clears stale session data from view
  const prevUidRef = useRef<string | null>(user?.uid || null);
  useEffect(() => {
    if (prevUidRef.current && !user?.uid) {
      // User explicitly logged out -> reset view to empty defaults so next user starts clean
      setTransactions([]);
      setDebts([]);
      setCategories(DEFAULT_CATEGORIES);
      setSettings(DEFAULT_SETTINGS);
      saveStoredTransactions([]);
      saveStoredDebts([]);
    }
    prevUidRef.current = user?.uid || null;
  }, [user?.uid]);

  // Auto-open AuthModal if returning from a Google redirect with a browser error
  useEffect(() => {
    if (redirectError && !user) {
      setIsAuthModalOpen(true);
    }
  }, [redirectError, user]);

  // =========================================================================
  // 1. REAL-TIME FIREBASE FIRESTORE SYNC (PERMANENT, CACHE-PROOF CLOUD SYNC)
  // =========================================================================
  useEffect(() => {
    if (!isFirebaseCloudUser || !user?.uid) return;

    const uid = user.uid;

    const unsubProfile = subscribeFirestoreUserProfile(uid, (remoteSettings) => {
      setSettings((prev) => {
        const merged: UserSettings = {
          ...prev,
          ...(remoteSettings.personName ? { personName: remoteSettings.personName } : {}),
          ...(remoteSettings.currency ? { currency: remoteSettings.currency } : {}),
          ...(remoteSettings.currencySymbol
            ? { currencySymbol: remoteSettings.currencySymbol }
            : {}),
          ...(remoteSettings.monthlyBudgetTotal !== undefined
            ? { monthlyBudgetTotal: remoteSettings.monthlyBudgetTotal }
            : {}),
          ...(remoteSettings.monthlySavingsTarget !== undefined
            ? { monthlySavingsTarget: remoteSettings.monthlySavingsTarget }
            : {}),
        };
        saveStoredSettings(merged);
        return merged;
      });
    });

    const unsubTransactions = subscribeFirestoreTransactions(uid, (cloudTxs) => {
      setTransactions(cloudTxs);
      saveStoredTransactions(cloudTxs);
    });

    const unsubDebts = subscribeFirestoreDebts(uid, (cloudDebts) => {
      setDebts(cloudDebts);
      saveStoredDebts(cloudDebts);
    });

    const unsubCategories = subscribeFirestoreCategories(uid, (cloudCats) => {
      if (cloudCats.length > 0) {
        setCategories(cloudCats);
        saveStoredCategories(cloudCats);
      }
    });

    // Ensure profile document exists with user displayName/email on first login
    if (user.displayName) {
      setSettings((prev) => {
        if (!prev.personName || prev.personName === 'Josué') {
          const next = { ...prev, personName: user.displayName || prev.personName };
          saveFirestoreUserProfile(uid, next, user.email).catch(() => {});
          return next;
        }
        return prev;
      });
    }

    return () => {
      unsubProfile();
      unsubTransactions();
      unsubDebts();
      unsubCategories();
    };
  }, [isFirebaseCloudUser, user?.uid, user?.email, user?.displayName]);

  // =========================================================================
  // 2. FALLBACK BACKEND CLOUD SYNC (for non-Firebase Email/Password sessions)
  // =========================================================================
  useEffect(() => {
    if (isFirebaseCloudUser || !initialCloudData) return;

    if (Array.isArray(initialCloudData.transactions)) {
      setTransactions(initialCloudData.transactions);
      saveStoredTransactions(initialCloudData.transactions);
    }
    if (Array.isArray(initialCloudData.debts)) {
      setDebts(initialCloudData.debts);
      saveStoredDebts(initialCloudData.debts);
    }
    if (Array.isArray(initialCloudData.categories) && initialCloudData.categories.length > 0) {
      setCategories(initialCloudData.categories);
      saveStoredCategories(initialCloudData.categories);
    }
    if (initialCloudData.settings) {
      setSettings(initialCloudData.settings);
      saveStoredSettings(initialCloudData.settings);
    }
  }, [isFirebaseCloudUser, initialCloudData]);

  useEffect(() => {
    if (isFirebaseCloudUser || !user?.uid) return;

    const pullLatestCloud = () => {
      if (document.visibilityState === 'visible' && user?.uid) {
        cloudFetchUserData(user.uid, user.email)
          .then((cloud) => {
            if (cloud) {
              if (Array.isArray(cloud.transactions)) {
                setTransactions(cloud.transactions);
                saveStoredTransactions(cloud.transactions);
              }
              if (Array.isArray(cloud.debts)) {
                setDebts(cloud.debts);
                saveStoredDebts(cloud.debts);
              }
              if (Array.isArray(cloud.categories) && cloud.categories.length > 0) {
                setCategories(cloud.categories);
                saveStoredCategories(cloud.categories);
              }
              if (cloud.settings) {
                setSettings(cloud.settings);
                saveStoredSettings(cloud.settings);
              }
            }
          })
          .catch(() => {});
      }
    };

    pullLatestCloud();
    window.addEventListener('focus', pullLatestCloud);
    document.addEventListener('visibilitychange', pullLatestCloud);
    const interval = setInterval(pullLatestCloud, 12000);

    return () => {
      window.removeEventListener('focus', pullLatestCloud);
      document.removeEventListener('visibilitychange', pullLatestCloud);
      clearInterval(interval);
    };
  }, [isFirebaseCloudUser, user?.uid, user?.email]);

  // Persist local cache and push fallback server sync on non-Firebase sessions
  const isFirstMount = useRef(true);
  const syncTimer = useRef<any>(null);

  useEffect(() => {
    saveStoredTransactions(transactions);
    saveStoredCategories(categories);
    saveStoredSettings(settings);
    saveStoredDebts(debts);

    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }

    // For non-Firebase sessions, keep backend sync active
    if (!isFirebaseCloudUser && user?.uid) {
      if (syncTimer.current) clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(() => {
        cloudSyncUserData(user.uid, user.email, {
          transactions,
          debts,
          categories,
          settings,
        }).catch((err) => console.warn('Cloud sync error:', err));
      }, 500);
    }
  }, [transactions, categories, settings, debts, isFirebaseCloudUser, user?.uid, user?.email]);

  // Current selected month's transactions
  const currentMonthTransactions = useMemo(() => {
    return transactions.filter((t) => t.date.startsWith(selectedMonthKey));
  }, [transactions, selectedMonthKey]);

  // Dynamically compute spent per category for current month
  const categoriesWithSpent = useMemo(() => {
    const spentMap = new Map<string, number>();
    currentMonthTransactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const key = t.category.toLowerCase();
        spentMap.set(key, (spentMap.get(key) || 0) + t.amount);
      });

    return categories.map((cat) => ({
      ...cat,
      spent: spentMap.get(cat.name.toLowerCase()) || 0,
    }));
  }, [categories, currentMonthTransactions]);

  // Current selected month data
  const currentMonthData = useMemo<MonthData>(() => {
    const [yStr, mStr] = selectedMonthKey.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10) - 1;
    const label = `${MONTH_NAMES_ES[month]} ${year}`;

    const totalIncome = currentMonthTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = currentMonthTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? (Math.max(netSavings, 0) / totalIncome) * 100 : 0;

    return {
      year,
      month,
      key: selectedMonthKey,
      label,
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
      transactionsCount: currentMonthTransactions.length,
    };
  }, [selectedMonthKey, currentMonthTransactions]);

  // Category breakdown for expenses in selected month
  const categoryExpenses = useMemo(() => {
    const expenseTrans = currentMonthTransactions.filter((t) => t.type === 'expense');
    const totalExp = expenseTrans.reduce((sum, t) => sum + t.amount, 0);

    const map = new Map<string, { amount: number; count: number }>();
    expenseTrans.forEach((t) => {
      const existing = map.get(t.category) || { amount: 0, count: 0 };
      map.set(t.category, {
        amount: existing.amount + t.amount,
        count: existing.count + 1,
      });
    });

    const categoryMap = new Map<string, Category>();
    categories.forEach((c) => categoryMap.set(c.name, c));

    const list = Array.from(map.entries()).map(([catName, data]) => {
      const catObj = categoryMap.get(catName);
      const color = catObj ? catObj.color : '#94A3B8';
      const percentage = totalExp > 0 ? (data.amount / totalExp) * 100 : 0;
      return {
        name: catName,
        amount: data.amount,
        percentage,
        count: data.count,
        color,
      };
    });

    return list.sort((a, b) => b.amount - a.amount);
  }, [currentMonthTransactions, categories]);

  // Settings update handler (persists directly to Firestore when authenticated)
  const handleUpdateSettings = (newSettings: UserSettings) => {
    setSettings(newSettings);
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreUserProfile(user.uid, newSettings, user.email).catch((err) =>
        console.warn('Firestore profile write failed:', err)
      );
    }
  };

  // Transaction mutations
  const handleSaveTransaction = (
    data: Omit<Transaction, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      let updatedTx: Transaction | null = null;
      setTransactions((prev) =>
        prev.map((t) => {
          if (t.id === existingId) {
            updatedTx = { ...t, ...data };
            return updatedTx;
          }
          return t;
        })
      );
      if (updatedTx && isFirebaseCloudUser && user?.uid) {
        saveFirestoreTransaction(user.uid, updatedTx).catch((err) =>
          console.warn('Firestore tx update failed:', err)
        );
      }
      showToast('Movimiento actualizado y guardado en la nube');
    } else {
      const newTx: Transaction = {
        ...data,
        id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        createdAt: new Date().toISOString(),
      };
      setTransactions((prev) => [newTx, ...prev]);
      if (isFirebaseCloudUser && user?.uid) {
        saveFirestoreTransaction(user.uid, newTx).catch((err) =>
          console.warn('Firestore tx create failed:', err)
        );
      }
      showToast('Movimiento registrado y guardado en la nube');
    }
    setIsTransactionModalOpen(false);
    setEditingTransaction(null);
  };

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (isFirebaseCloudUser && user?.uid) {
      deleteFirestoreTransaction(user.uid, id).catch((err) =>
        console.warn('Firestore tx delete failed:', err)
      );
    }
    showToast('Movimiento eliminado');
  };

  // Debt & per-person movement handlers
  const handleOpenAddDebtPerson = () => {
    if (!user) {
      setAuthRequiredNotice(
        'Inicia sesión con tu Cuenta de Google para registrar personas y deudas sincronizadas en la nube.'
      );
      setIsAuthModalOpen(true);
      return;
    }
    setTargetDebtForMovement(null);
    setIsDebtModalOpen(true);
  };

  const handleOpenAddDebtMovement = (debt: DebtAccount) => {
    if (!user) {
      setAuthRequiredNotice(
        'Inicia sesión con tu Cuenta de Google para agregar movimientos a esta persona.'
      );
      setIsAuthModalOpen(true);
      return;
    }
    setTargetDebtForMovement(debt);
    setIsDebtModalOpen(true);
  };

  const handleAddDebtPerson = (payload: NewDebtPersonPayload) => {
    const nowIso = new Date().toISOString();
    const cleanName = payload.personName.trim();
    const existing = debts.find(
      (d) => d.personName.trim().toLowerCase() === cleanName.toLowerCase()
    );

    if (existing) {
      // If person already exists, append initial movement to them and recalculate their total
      const nextMovements = [...(existing.movements || [])];
      if (payload.initialMovement) {
        nextMovements.unshift({
          id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: payload.initialMovement.type,
          amount: payload.initialMovement.amount,
          concept: payload.initialMovement.concept,
          date: payload.initialMovement.date,
          createdAt: nowIso,
        });
      }
      const updated = recalculateDebtAccount({
        ...existing,
        phone: payload.phone || existing.phone,
        movements: nextMovements,
      });
      setDebts((prev) => prev.map((d) => (d.id === existing.id ? updated : d)));
      if (isFirebaseCloudUser && user?.uid) {
        saveFirestoreDebt(user.uid, updated).catch((err) =>
          console.warn('Firestore debt update failed:', err)
        );
      }
      showToast(`Movimiento sumado a ${updated.personName}`);
      return;
    }

    const newId = `debt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const initialMovements = payload.initialMovement
      ? [
          {
            id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: payload.initialMovement.type,
            amount: payload.initialMovement.amount,
            concept: payload.initialMovement.concept,
            date: payload.initialMovement.date,
            createdAt: nowIso,
          },
        ]
      : [];

    const newDebt = recalculateDebtAccount({
      id: newId,
      type: 'settled',
      personName: cleanName,
      concept: 'Sin movimientos aún',
      timeAgo: 'Hoy',
      amount: 0,
      statusText: 'Al día',
      phone: payload.phone,
      movements: initialMovements,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    setDebts((prev) => [newDebt, ...prev]);
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreDebt(user.uid, newDebt).catch((err) =>
        console.warn('Firestore debt create failed:', err)
      );
    }
    showToast(
      initialMovements.length > 0
        ? `${newDebt.personName} añadido con su movimiento`
        : `${newDebt.personName} añadido a Debo / Me deben`
    );
  };

  const handleAddDebtMovement = (payload: NewDebtMovementPayload) => {
    const existing = debts.find((d) => d.id === payload.debtId);
    if (!existing) return;

    const nowIso = new Date().toISOString();
    const base = recalculateDebtAccount(existing);
    const newMovement = {
      id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: payload.type,
      amount: payload.amount,
      concept: payload.concept,
      date: payload.date,
      createdAt: nowIso,
    };
    const updatedDebt = recalculateDebtAccount({
      ...base,
      movements: [newMovement, ...(base.movements || [])],
    });

    setDebts((prev) => prev.map((d) => (d.id === payload.debtId ? updatedDebt : d)));
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreDebt(user.uid, updatedDebt).catch((err) =>
        console.warn('Firestore debt movement save failed:', err)
      );
    }
    showToast(`Movimiento sumado a ${updatedDebt.personName}`);
  };

  const handleDeleteDebtMovement = (debtId: string, movementId: string) => {
    const existing = debts.find((d) => d.id === debtId);
    if (!existing) return;

    const base = recalculateDebtAccount(existing);
    const remaining = (base.movements || []).filter((m) => m.id !== movementId);
    const updatedDebt = recalculateDebtAccount({
      ...base,
      movements: remaining,
    });

    setDebts((prev) => prev.map((d) => (d.id === debtId ? updatedDebt : d)));
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreDebt(user.uid, updatedDebt).catch((err) =>
        console.warn('Firestore debt movement delete failed:', err)
      );
    }
    showToast('Movimiento eliminado y total recalculado');
  };

  const handleDeleteDebtPerson = (debtId: string) => {
    const target = debts.find((d) => d.id === debtId);
    setDebts((prev) => prev.filter((d) => d.id !== debtId));
    if (isFirebaseCloudUser && user?.uid) {
      deleteFirestoreDebt(user.uid, debtId).catch((err) =>
        console.warn('Firestore debt delete failed:', err)
      );
    }
    showToast(`Cuenta de ${target?.personName || 'persona'} eliminada`);
  };

  const handleSettleDebt = (debtId: string) => {
    const existing = debts.find((d) => d.id === debtId);
    if (!existing) return;

    const base = recalculateDebtAccount(existing);
    if (base.amount <= 0) return;

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const settleMovement = {
      id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: (base.type === 'owe_me' ? 'i_owe' : 'owe_me') as 'owe_me' | 'i_owe',
      amount: base.amount,
      concept: 'Liquidación / Pago recibido',
      date: todayStr,
      createdAt: nowIso,
    };
    const updatedDebt = recalculateDebtAccount({
      ...base,
      movements: [settleMovement, ...(base.movements || [])],
    });

    setDebts((prev) => prev.map((d) => (d.id === debtId ? updatedDebt : d)));
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreDebt(user.uid, updatedDebt).catch(() => {});
    }
    showToast('¡Cuenta saldada en 1 clic! Finanzas sincronizadas.');
  };

  const handlePayDebt = (debtId: string) => {
    const existing = debts.find((d) => d.id === debtId);
    if (!existing) return;

    const base = recalculateDebtAccount(existing);
    if (base.amount <= 0) return;

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const payMovement = {
      id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: (base.type === 'i_owe' ? 'owe_me' : 'i_owe') as 'owe_me' | 'i_owe',
      amount: base.amount,
      concept: 'Pago realizado',
      date: todayStr,
      createdAt: nowIso,
    };
    const updatedDebt = recalculateDebtAccount({
      ...base,
      movements: [payMovement, ...(base.movements || [])],
    });

    setDebts((prev) => prev.map((d) => (d.id === debtId ? updatedDebt : d)));
    if (isFirebaseCloudUser && user?.uid) {
      saveFirestoreDebt(user.uid, updatedDebt).catch(() => {});
    }
    showToast('¡Pago registrado con éxito! Balance al día.');
  };

  const handleWhatsAppReminder = (debt: DebtAccount) => {
    const textMsg = `Hola ${debt.personName}, te recuerdo con aprecio el pendiente de "${debt.concept}" por ${formatCurrency(debt.amount, settings.currencySymbol || '$')}. ¡Muchas gracias!`;
    const cleanPhone = debt.phone?.replace(/[^0-9]/g, '') || '';
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(textMsg)}`
      : `https://wa.me/?text=${encodeURIComponent(textMsg)}`;

    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(textMsg);
      }
    } catch {
      // ignore clipboard error
    }

    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Abriendo WhatsApp y mensaje copiado al portapapeles');
  };

  const handleApplySavingsChallenge = (amount: number) => {
    const updated: UserSettings = {
      ...settings,
      monthlySavingsTarget: (settings.monthlySavingsTarget || 500) + amount,
    };
    handleUpdateSettings(updated);
    showToast(`¡Reto aplicado! Meta de ahorro aumentada en +$${amount}.`);
  };

  // Category mutations
  const handleAddCategory = (categoryData: Omit<Category, 'id'>) => {
    const newCat: Category = {
      ...categoryData,
      id: `cat_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    };
    const nextList = [...categories, newCat];
    setCategories(nextList);
    if (isFirebaseCloudUser && user?.uid) {
      // Sync all categories on first custom category so default + custom stay unified in Firestore
      syncAllCategoriesToFirestore(user.uid, nextList).catch(() => {
        saveFirestoreCategory(user.uid, newCat).catch(() => {});
      });
    }
    showToast(`Categoría "${newCat.name}" agregada y guardada`);
  };

  const handleDeleteCategory = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    if (isFirebaseCloudUser && user?.uid) {
      deleteFirestoreCategory(user.uid, catId).catch(() => {});
    }
    showToast(`Categoría "${cat?.name || ''}" eliminada`);
  };

  const handleImportBackup = (importedTransactions: Transaction[]) => {
    setTransactions(importedTransactions);
    saveStoredTransactions(importedTransactions);
    if (isFirebaseCloudUser && user?.uid) {
      syncAllTransactionsToFirestore(user.uid, importedTransactions).catch(() => {});
    }
    showToast(`Copia de seguridad restaurada (${importedTransactions.length} movimientos)`);
  };

  // Guarded actions requiring Google authentication
  const handleOpenNewExpense = () => {
    if (!user) {
      setAuthRequiredNotice(
        '¡Inicia sesión con tu Cuenta de Google para guardar tus datos permanentemente en la nube!'
      );
      setIsAuthModalOpen(true);
      return;
    }
    setEditingTransaction(null);
    setIsMovementTypeModalOpen(true);
  };

  const handleSelectMovementType = (chosenType: TransactionType) => {
    setSelectedMovementType(chosenType);
    setIsMovementTypeModalOpen(false);
    setIsTransactionModalOpen(true);
  };

  const handleSelectTransaction = (t: Transaction) => {
    if (!user) {
      setAuthRequiredNotice(
        'Inicia sesión con Google para modificar este movimiento y sincronizarlo en la nube.'
      );
      setIsAuthModalOpen(true);
      return;
    }
    setEditingTransaction(t);
    setSelectedMovementType(t.type);
    setIsTransactionModalOpen(true);
  };

  const handleOpenNewLimit = () => {
    if (!user) {
      setAuthRequiredNotice(
        'Inicia sesión con Google para crear categorías y presupuestos respaldados en la nube.'
      );
      setIsAuthModalOpen(true);
      return;
    }
    setIsCategoryModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-100/70 font-sans text-neutral-900 flex flex-col items-center selection:bg-indigo-500 selection:text-white">
      {/* Centered App Container matching the mobile screenshots fidelity */}
      <div className="w-full max-w-md sm:max-w-xl md:max-w-2xl min-h-screen bg-slate-50 flex flex-col relative shadow-sm border-x border-neutral-200/60">
        {/* Top App Header with tab icon badge and profile avatar */}
        <AppHeader
          activeTab={activeTab}
          settings={settings}
          onOpenProfile={() => setIsProfileModalOpen(true)}
        />

        {/* Main Content Area */}
        <main className="flex-1 px-4 py-4 sm:px-6 pb-28">
          {/* Registration Requirement Notice Banner when not authenticated */}
          {!user && (
            <div className="mb-4 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 rounded-3xl p-4 text-white shadow-md flex items-center justify-between gap-3 animate-in fade-in duration-200">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-16 h-16 rounded-2xl bg-white p-1 shrink-0 shadow-md border border-white/80 flex items-center justify-center overflow-hidden">
                  <img
                    src={SAMI_LOGO_DATA_URL}
                    alt="Sami Logo Oficial"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold tracking-tight text-white truncate">
                    {redirectPending
                      ? 'Completando acceso con Google...'
                      : 'Sincronización Permanente en la Nube'}
                  </h4>
                  <p className="text-[11px] text-blue-100 leading-snug">
                    {redirectPending
                      ? 'Cargando tu cuenta y tus registros guardados en Firebase.'
                      : 'Entra con Google para guardar tus finanzas en Firebase y no perder nada aunque borres el caché.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthRequiredNotice(
                    'Entra con tu Cuenta de Google para respaldar tus registros permanentemente en la nube.'
                  );
                  setIsAuthModalOpen(true);
                }}
                className="shrink-0 px-3.5 py-2 bg-white text-indigo-700 hover:bg-neutral-100 text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Google</span>
              </button>
            </div>
          )}

          {activeTab === 'resumen' && (
            <ResumenView
              currentMonthData={currentMonthData}
              settings={settings}
              transactions={transactions}
              debts={debts}
              onOpenNewExpense={handleOpenNewExpense}
              onNavigateToDebts={() => setActiveTab('medeben')}
              onNavigateToTransactions={() => setActiveTab('movimientos')}
            />
          )}

          {activeTab === 'movimientos' && (
            <MovimientosView
              transactions={transactions}
              categories={categoriesWithSpent}
              settings={settings}
              onOpenNewExpense={handleOpenNewExpense}
              onSelectTransaction={handleSelectTransaction}
            />
          )}

          {activeTab === 'graficos' && (
            <GraficosView
              currentMonthData={currentMonthData}
              settings={settings}
              transactions={transactions}
              onOpenExportModal={() => setIsExportModalOpen(true)}
            />
          )}

          {activeTab === 'presupuestos' && (
            <PresupuestosView
              categories={categoriesWithSpent}
              currentMonthData={currentMonthData}
              settings={settings}
              onOpenNewLimit={handleOpenNewLimit}
              onApplySavingsChallenge={handleApplySavingsChallenge}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {activeTab === 'medeben' && (
            <MeDebenView
              debts={debts}
              settings={settings}
              onOpenAddPerson={handleOpenAddDebtPerson}
              onOpenAddMovementForPerson={handleOpenAddDebtMovement}
              onDeleteMovement={handleDeleteDebtMovement}
              onDeletePerson={handleDeleteDebtPerson}
              onSettleDebt={handleSettleDebt}
              onPayDebt={handlePayDebt}
              onWhatsAppReminder={handleWhatsAppReminder}
            />
          )}
        </main>

        {/* Sticky Bottom Navigation with 5 tabs */}
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
      </div>

      {/* Profile & Settings Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
      />

      {/* Authentication Modal (Google Sign-In / Registration) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthRequiredNotice(null);
        }}
        requiredMessage={authRequiredNotice || undefined}
      />

      {/* Emerging Movement Type Selector Modal: Ingreso o Gasto */}
      <MovementTypeModal
        isOpen={isMovementTypeModalOpen}
        onClose={() => setIsMovementTypeModalOpen(false)}
        onSelectType={handleSelectMovementType}
      />

      {/* New/Edit Movement Modal */}
      <TransactionModal
        isOpen={isTransactionModalOpen}
        onClose={() => {
          setIsTransactionModalOpen(false);
          setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        categories={categories}
        initialTransaction={editingTransaction}
        initialType={selectedMovementType}
        currencySymbol={settings.currencySymbol}
        defaultDate={`${selectedMonthKey}-01`}
        onOpenCategoryManager={() => {
          setIsTransactionModalOpen(false);
          setIsCategoryModalOpen(true);
        }}
      />

      {/* Category / Budget Limit Modal */}
      <CategoryModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onAddCategory={handleAddCategory}
        onDeleteCategory={handleDeleteCategory}
        currencySymbol={settings.currencySymbol}
      />

      {/* Debt Person & Movements Modal */}
      <DebtModal
        isOpen={isDebtModalOpen}
        onClose={() => {
          setIsDebtModalOpen(false);
          setTargetDebtForMovement(null);
        }}
        existingDebts={debts}
        targetDebt={targetDebtForMovement}
        currencySymbol={settings.currencySymbol}
        onAddPerson={handleAddDebtPerson}
        onAddMovement={handleAddDebtMovement}
      />

      {/* Export CSV / PDF Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        transactions={transactions}
        currentMonthTransactions={currentMonthTransactions}
        currentMonthData={currentMonthData}
        settings={settings}
        categoryExpenses={categoryExpenses}
        onImportBackup={handleImportBackup}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 z-50 bg-neutral-900/95 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 border border-neutral-800 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
