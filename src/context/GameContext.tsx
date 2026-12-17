import React, { createContext, useContext, useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useAuth } from './AuthContext';
import { AppNotification } from '../types';
import { markNotificationRead } from '../services/friendService';

interface GameContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  activeRoomId: string | null;
  setActiveRoomId: (id: string | null) => void;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const GameContext = createContext<GameContextValue>({
  notifications: [],
  unreadCount: 0,
  activeRoomId: null,
  setActiveRoomId: () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
});

export function GameProvider({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !authReady || !firebaseUser?.uid) {
      setNotifications([]);
      return;
    }

    let fallbackUnsub: (() => void) | undefined;

    const q = query(
      collection(db, 'notifications'),
      where('userUid', '==', firebaseUser.uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setNotifications(snap.docs.map((d) => d.data() as AppNotification));
      },
      () => {
        const simpleQ = query(
          collection(db, 'notifications'),
          where('userUid', '==', firebaseUser.uid),
          limit(25)
        );
        fallbackUnsub = onSnapshot(simpleQ, (snap) => {
          const list = snap.docs
            .map((d) => d.data() as AppNotification)
            .sort((a, b) => {
              const msA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
              const msB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
              return msB - msA;
            });
          setNotifications(list);
        });
      }
    );

    return () => {
      unsubscribe();
      if (fallbackUnsub) fallbackUnsub();
    };
  }, [authReady, firebaseUser?.uid]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (notificationId: string) => {
    await markNotificationRead(notificationId);
  };

  const markAllAsRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    await Promise.all(unread.map((n) => markNotificationRead(n.notificationId)));
  };

  return (
    <GameContext.Provider
      value={{
        notifications,
        unreadCount,
        activeRoomId,
        setActiveRoomId,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  return useContext(GameContext);
}
