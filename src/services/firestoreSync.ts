import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { Category, DebtAccount, Transaction, UserSettings } from '../types/finance';

/**
 * Checks if the client has an active Firebase Auth session matching the target UID.
 * Firestore rules require request.auth.uid == userId.
 */
export function isCloudAuthReady(targetUid?: string | null): boolean {
  return Boolean(targetUid && auth.currentUser && auth.currentUser.uid === targetUid);
}

/**
 * Removes undefined properties recursively so Firestore never rejects a write.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, any> = {};
    Object.entries(value as Record<string, any>).forEach(([key, val]) => {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    });
    return cleaned as T;
  }
  return value;
}

// ==========================================
// USER PROFILE / SETTINGS
// ==========================================
export async function saveFirestoreUserProfile(
  uid: string,
  settings: UserSettings,
  email?: string | null
) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      stripUndefined({
        uid,
        email: email || auth.currentUser?.email || '',
        displayName: settings.personName || auth.currentUser?.displayName || 'Usuario',
        currency: settings.currency || 'USD',
        currencySymbol: settings.currencySymbol || '$',
        monthlyBudgetTotal: settings.monthlyBudgetTotal ?? 2000,
        monthlySavingsTarget: settings.monthlySavingsTarget ?? 500,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeFirestoreUserProfile(
  uid: string,
  onUpdate: (settings: Partial<UserSettings>) => void
): Unsubscribe {
  if (!isCloudAuthReady(uid)) return () => {};
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        onUpdate({
          personName: typeof data.displayName === 'string' && data.displayName ? data.displayName : undefined,
          currency: typeof data.currency === 'string' ? data.currency : undefined,
          currencySymbol: typeof data.currencySymbol === 'string' ? data.currencySymbol : undefined,
          monthlyBudgetTotal:
            typeof data.monthlyBudgetTotal === 'number' ? data.monthlyBudgetTotal : undefined,
          monthlySavingsTarget:
            typeof data.monthlySavingsTarget === 'number' ? data.monthlySavingsTarget : undefined,
        });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

// ==========================================
// TRANSACTIONS
// ==========================================
export async function loadFirestoreTransactions(uid: string): Promise<Transaction[]> {
  if (!isCloudAuthReady(uid)) return [];
  const path = `users/${uid}/transactions`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'transactions'));
    return snap.docs
      .map((d) => ({ ...(d.data() as Transaction), id: d.id }))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return [];
  }
}

export function subscribeFirestoreTransactions(
  uid: string,
  onUpdate: (transactions: Transaction[]) => void
): Unsubscribe {
  if (!isCloudAuthReady(uid)) return () => {};
  const path = `users/${uid}/transactions`;
  return onSnapshot(
    collection(db, 'users', uid, 'transactions'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as Transaction), id: d.id }))
        .sort((a, b) => {
          const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (dateDiff !== 0) return dateDiff;
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveFirestoreTransaction(uid: string, tx: Transaction) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'transactions', tx.id),
      stripUndefined({
        ...tx,
        userId: uid,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreTransaction(uid: string, txId: string) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAllTransactionsToFirestore(uid: string, transactions: Transaction[]) {
  if (!isCloudAuthReady(uid) || transactions.length === 0) return;
  const path = `users/${uid}/transactions`;
  try {
    const batch = writeBatch(db);
    transactions.forEach((tx) => {
      const ref = doc(db, 'users', uid, 'transactions', tx.id);
      batch.set(ref, stripUndefined({ ...tx, userId: uid }));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// DEBTS
// ==========================================
export async function loadFirestoreDebts(uid: string): Promise<DebtAccount[]> {
  if (!isCloudAuthReady(uid)) return [];
  const path = `users/${uid}/debts`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'debts'));
    return snap.docs.map((d) => ({ ...(d.data() as DebtAccount), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return [];
  }
}

export function subscribeFirestoreDebts(
  uid: string,
  onUpdate: (debts: DebtAccount[]) => void
): Unsubscribe {
  if (!isCloudAuthReady(uid)) return () => {};
  const path = `users/${uid}/debts`;
  return onSnapshot(
    collection(db, 'users', uid, 'debts'),
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as DebtAccount), id: d.id }));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveFirestoreDebt(uid: string, debt: DebtAccount) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/debts/${debt.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'debts', debt.id),
      stripUndefined({
        ...debt,
        userId: uid,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreDebt(uid: string, debtId: string) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', debtId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAllDebtsToFirestore(uid: string, debts: DebtAccount[]) {
  if (!isCloudAuthReady(uid) || debts.length === 0) return;
  const path = `users/${uid}/debts`;
  try {
    const batch = writeBatch(db);
    debts.forEach((debt) => {
      const ref = doc(db, 'users', uid, 'debts', debt.id);
      batch.set(ref, stripUndefined({ ...debt, userId: uid }));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// CATEGORIES
// ==========================================
export function subscribeFirestoreCategories(
  uid: string,
  onUpdate: (categories: Category[]) => void
): Unsubscribe {
  if (!isCloudAuthReady(uid)) return () => {};
  const path = `users/${uid}/categories`;
  return onSnapshot(
    collection(db, 'users', uid, 'categories'),
    (snap) => {
      if (snap.docs.length > 0) {
        const list = snap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }));
        onUpdate(list);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveFirestoreCategory(uid: string, cat: Category) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/categories/${cat.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'categories', cat.id),
      stripUndefined({
        ...cat,
        userId: uid,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreCategory(uid: string, catId: string) {
  if (!isCloudAuthReady(uid)) return;
  const path = `users/${uid}/categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAllCategoriesToFirestore(uid: string, categories: Category[]) {
  if (!isCloudAuthReady(uid) || categories.length === 0) return;
  const path = `users/${uid}/categories`;
  try {
    const batch = writeBatch(db);
    categories.forEach((cat) => {
      const ref = doc(db, 'users', uid, 'categories', cat.id);
      batch.set(ref, stripUndefined({ ...cat, userId: uid }));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
