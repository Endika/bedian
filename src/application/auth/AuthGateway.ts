export type Session = { userId: string; email: string };

export type AuthError = 'invalid_credentials' | 'email_not_confirmed' | 'network' | 'unknown';

export type AuthResult = { ok: true; session: Session } | { ok: false; error: AuthError };

export type SignUpResult = AuthResult | { ok: true; needsConfirmation: true };

export type AuthGateway = {
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(email: string, password: string): Promise<SignUpResult>;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  onSessionChange(cb: (s: Session | null) => void): () => void;
};
