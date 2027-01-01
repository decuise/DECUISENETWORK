import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  getRedirectResult,
  fetchSignInMethodsForEmail,
  GoogleAuthProvider,
  OAuthProvider,
  sendPasswordResetEmail,
  sendEmailVerification,
  confirmPasswordReset,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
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

export interface NativeOAuthTokens {
  idToken?: string | null;
  accessToken?: string | null;
}

export class DecuiseFirebaseService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private storage: FirebaseStorage | null = null;
  private nativeGoogleSignInHandler: (() => Promise<NativeOAuthTokens>) | null = null;
  private nativeSignOutHandler: (() => Promise<void>) | null = null;
  public readonly isConfigured: boolean;

  public setNativeAuthHandlers(handlers: {
    googleSignIn?: () => Promise<NativeOAuthTokens>;
    signOut?: () => Promise<void>;
  }): void {
    this.nativeGoogleSignInHandler = handlers.googleSignIn ?? null;
    this.nativeSignOutHandler = handlers.signOut ?? null;
  }

  constructor(config: FirebaseConfig) {
    this.isConfigured = Boolean(config.apiKey && config.projectId && !config.apiKey.startsWith('your_'));
    if (this.isConfigured) {
      this.app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
      this.auth = getAuth(this.app);
      setPersistence(this.auth, browserLocalPersistence).catch(() => {});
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

  private isNativeCapacitor(): boolean {
    if (typeof window === 'undefined') return false;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  }

  public async getRedirectLoginResult() {
    if (!this.auth) return null;
    try {
      return await getRedirectResult(this.auth);
    } catch {
      return null;
    }
  }

  public async checkEmailExists(email: string): Promise<boolean> {
    if (!this.auth) return false;
    try {
      const methods = await fetchSignInMethodsForEmail(this.auth, email.trim().toLowerCase());
      return methods.length > 0;
    } catch {
      return false;
    }
  }

  public async loginWithGoogle() {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    if (this.isNativeCapacitor() && this.nativeGoogleSignInHandler) {
      const tokens = await this.nativeGoogleSignInHandler();
      if (!tokens.idToken && !tokens.accessToken) {
        throw new Error('Google Sign-In did not return a valid token.');
      }
      const credential = GoogleAuthProvider.credential(
        tokens.idToken ?? undefined,
        tokens.accessToken ?? undefined
      );
      return signInWithCredential(this.auth, credential);
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (this.isNativeCapacitor()) {
      await signInWithRedirect(this.auth, provider);
      return null;
    }
    return signInWithPopup(this.auth, provider);
  }

  public async loginWithApple() {
    if (!this.auth) throw new Error('Firebase Auth is not configured.');
    const provider = new OAuthProvider('apple.com');
    provider.addScope('email');
    provider.addScope('name');
    if (this.isNativeCapacitor()) {
      await signInWithRedirect(this.auth, provider);
      return null;
    }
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
    if (this.isNativeCapacitor() && this.nativeSignOutHandler) {
      try {
        await this.nativeSignOutHandler();
      } catch {
        // ignore native sign-out errors
      }
    }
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
