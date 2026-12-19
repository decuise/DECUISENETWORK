import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  sendEmailVerification,
  confirmPasswordReset,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { getStorage, FirebaseStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export class DecuiseFirebaseService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private storage: FirebaseStorage | null = null;
  public readonly isConfigured: boolean;

  constructor(config: FirebaseConfig) {
    this.isConfigured = Boolean(config.apiKey && config.projectId && !config.apiKey.startsWith('your_'));
    if (this.isConfigured) {
      this.app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
      this.auth = getAuth(this.app);
      this.storage = getStorage(this.app);
    }
  }

  public getAuthInstance(): Auth | null {
    return this.auth;
  }

  public async getIdToken(forceRefresh = false): Promise<string | null> {
    if (!this.auth?.currentUser) return null;
    return this.auth.currentUser.getIdToken(forceRefresh);
  }

  public onAuthChange(cb: (user: FirebaseUser | null) => void): () => void {
    if (!this.auth) {
      cb(null);
      return () => {};
    }
    return onAuthStateChanged(this.auth, cb);
  }

  public async login(email: string, password: string) {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    return signInWithEmailAndPassword(this.auth, email, password);
  }

  public async register(email: string, password: string) {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    const cred = await createUserWithEmailAndPassword(this.auth, email, password);
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Do not fail registration if verification email dispatch is throttled
    }
    return cred;
  }

  public async loginWithGoogle() {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(this.auth, provider);
  }

  public async resendVerification() {
    if (!this.auth?.currentUser) throw new Error('No authenticated user.');
    await sendEmailVerification(this.auth.currentUser);
  }

  public async sendPasswordReset(email: string) {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    await sendPasswordResetEmail(this.auth, email);
  }

  public async confirmReset(oobCode: string, newPassword: string) {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    await confirmPasswordReset(this.auth, oobCode, newPassword);
  }

  public async logout() {
    if (this.auth) {
      await signOut(this.auth);
    }
  }

  public async uploadFile(path: string, file: File): Promise<string> {
    if (!this.storage) throw new Error('Firebase Storage is not configured.');
    const storageRef = ref(this.storage, path);
    const snapshot = await uploadBytes(storageRef, file, {
      contentType: file.type,
    });
    return getDownloadURL(snapshot.ref);
  }
}
