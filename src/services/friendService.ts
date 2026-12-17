import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';
import {
  FriendRequest,
  Friendship,
  NotificationType,
  Room,
  UserProfile,
} from '../types';
import { buildFriendshipId } from '../utils/zakovat';
import { AppError } from '../utils/appError';

export async function searchUsers(searchTerm: string, maxLimit = 20): Promise<UserProfile[]> {
  const clean = searchTerm.trim().toLowerCase();
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => d.data() as UserProfile).filter((u) => !u.isBlocked);
    if (!clean) return all.slice(0, maxLimit);
    return all
      .filter(
        (u) =>
          u.usernameLower.includes(clean) ||
          u.displayName.toLowerCase().includes(clean)
      )
      .slice(0, maxLimit);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function sendFriendRequest(
  sender: UserProfile,
  receiver: UserProfile
): Promise<void> {
  if (sender.uid === receiver.uid) {
    throw new AppError('errors.selfFriendRequest', 'You cannot send a friend request to yourself.');
  }

  const requestId = buildFriendshipId(sender.uid, receiver.uid);
  const batch = writeBatch(db);

  batch.set(doc(db, 'friendRequests', requestId), {
    requestId,
    senderUid: sender.uid,
    senderUsername: sender.username,
    senderDisplayName: sender.displayName,
    senderPhotoURL: sender.photoURL,
    receiverUid: receiver.uid,
    receiverUsername: receiver.username,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const notifRef = doc(collection(db, 'notifications'));
  batch.set(notifRef, {
    notificationId: notifRef.id,
    userUid: receiver.uid,
    senderUid: sender.uid,
    type: 'friend_request',
    title: 'New Friend Request',
    message: `${sender.displayName} (@${sender.username}) wants to add you as a friend.`,
    link: '/friends',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendRequests/${requestId}`);
  }
}

export async function respondToFriendRequest(
  request: FriendRequest,
  accept: boolean,
  currentUser: UserProfile
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'friendRequests', request.requestId), {
    status: accept ? 'accepted' : 'rejected',
    updatedAt: serverTimestamp(),
  });

  if (accept) {
    const friendshipId = buildFriendshipId(request.senderUid, request.receiverUid);
    batch.set(doc(db, 'friendships', friendshipId), {
      friendshipId,
      userUids: [request.senderUid, request.receiverUid].sort(),
      createdAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      notificationId: notifRef.id,
      userUid: request.senderUid,
      senderUid: currentUser.uid,
      type: 'friend_request',
      title: 'Friend Request Accepted',
      message: `${currentUser.displayName} (@${currentUser.username}) accepted your friend request.`,
      link: '/friends',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${request.requestId}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function listFriendships(uid: string): Promise<Friendship[]> {
  try {
    const q = query(
      collection(db, 'friendships'),
      where('userUids', 'array-contains', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Friendship);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'friendships');
  }
}

export async function listFriendRequests(uid: string): Promise<{
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}> {
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'friendRequests'),
          where('receiverUid', '==', uid),
          where('status', '==', 'pending'),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, 'friendRequests'),
          where('senderUid', '==', uid),
          where('status', '==', 'pending'),
          limit(50)
        )
      ),
    ]);
    return {
      incoming: inSnap.docs.map((d) => d.data() as FriendRequest),
      outgoing: outSnap.docs.map((d) => d.data() as FriendRequest),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'friendRequests');
  }
}

export async function sendNotification(params: {
  userUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
}): Promise<void> {
  const notifRef = doc(collection(db, 'notifications'));
  try {
    await setDoc(notifRef, {
      notificationId: notifRef.id,
      userUid: params.userUid,
      senderUid: params.senderUid,
      type: params.type,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 400),
      link: params.link.slice(0, 256),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifRef.id}`);
  }
}

export async function inviteFriendToRoom(
  sender: UserProfile,
  friendUid: string,
  room: Room
): Promise<void> {
  await sendNotification({
    userUid: friendUid,
    senderUid: sender.uid,
    type: 'room_invite',
    title: 'Room Invitation',
    message: `${sender.displayName} invited you to "${room.name}" (${room.format}). Code: ${room.roomCode}`,
    link: `/lobby/${room.roomId}`,
  });
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function listAdminReports(maxLimit = 100) {
  try {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}
