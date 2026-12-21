export type Session = { userId: string; email: string };

export type AuthError =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'too_many_requests'
  | 'captcha_failed'
  | 'same_password'
  | 'weak_password'
  | 'session_expired'
  | 'network'
  | 'unknown';

export type AuthResult = { ok: true; session: Session } | { ok: false; error: AuthError };

export type ActionResult = { ok: true } | { ok: false; error: AuthError };

export type SignUpResult = AuthResult | { ok: true; needsConfirmation: true };

export type AuthGateway = {
  signIn(email: string, password: string, captchaToken?: string): Promise<AuthResult>;
  signUp(email: string, password: string, captchaToken?: string): Promise<SignUpResult>;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, captchaToken?: string): Promise<ActionResult>;
  updatePassword(password: string): Promise<ActionResult>;
  onSessionChange(cb: (s: Session | null) => void): () => void;
};
